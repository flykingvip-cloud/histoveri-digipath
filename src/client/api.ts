import type {
  AsyncJobRecord,
  AuditTrailRow,
  ChangeRequestRecord,
  CollagenMetricRow,
  DatasetSplit,
  DomainEventRecord,
  DomainKpiSnapshot,
  EdeiBatchPointer,
  GateCheckResult,
  InboxSlideCandidate,
  KnowledgeDocumentRecord,
  OpenBotAssertion,
  PluginRunMode,
  Point2D,
  ReasonCode,
  SafetyRedlineAlert,
  SlideCategory,
  SlideGeometry,
  SlideManifestRow,
  StentMetricRow,
} from '../shared/types';

export interface WorkbenchStatePayload {
  runMode: PluginRunMode;
  principal: OpenBotAssertion;
  slides: SlideManifestRow[];
  stentMetrics: StentMetricRow[];
  collagenMetrics: CollagenMetricRow[];
  geometries: Record<string, SlideGeometry>;
  redlineAlerts: SafetyRedlineAlert[];
  auditTrail: AuditTrailRow[];
  kpiSnapshot: DomainKpiSnapshot;
  knowledgeDocs: KnowledgeDocumentRecord[];
  edeiBatches: EdeiBatchPointer[];
  changeRequests: ChangeRequestRecord[];
  domainEvents: DomainEventRecord[];
  asyncJobs: AsyncJobRecord[];
  feedbackRecords: Array<{
    id: string;
    slide_uid: string;
    entity_id: string;
    field_name: string;
    old_value: string;
    new_value: string;
    reason_code: ReasonCode;
    relayedAt: string;
  }>;
  integrity: {
    hashChain: { valid: boolean; rowCount: number; brokenAtSeqId: string | null };
    animalIsolation: { isolated: boolean; overlappingAnimals: string[] };
  };
}

export interface SessionCredentials {
  token: string;
  assertion: string;
  principal: OpenBotAssertion;
  trustedOrigins: string[];
  runMode: PluginRunMode;
}

// Held strictly in JS memory (never localStorage or sessionStorage)
let activeCredentials: SessionCredentials | null = null;

export function setSessionCredentials(creds: SessionCredentials): void {
  activeCredentials = creds;
}

export function getSessionCredentials(): SessionCredentials | null {
  return activeCredentials;
}

function authHeaders(): Record<string, string> {
  if (!activeCredentials) {
    throw new Error('OpenBot session assertion not initialized');
  }
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${activeCredentials.token}`,
    'X-OpenBot-Assertion': activeCredentials.assertion,
  };
}

export async function bootstrapDemoSession(): Promise<SessionCredentials> {
  const res = await fetch('/api/workbench/demo-session');
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: 'Failed to initialize OpenBot session' }));
    throw new Error(err.message || `HTTP ${res.status}`);
  }
  const data = (await res.json()) as SessionCredentials;
  setSessionCredentials(data);
  return data;
}

export async function fetchWorkbenchState(): Promise<WorkbenchStatePayload> {
  const res = await fetch('/api/workbench/state', { headers: authHeaders() });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: `HTTP ${res.status}` }));
    throw new Error(err.message || `HTTP ${res.status}`);
  }
  return (await res.json()) as WorkbenchStatePayload;
}

export async function callMcpTool<T = Record<string, unknown>>(
  toolName: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const res = await fetch('/api/mcp/rpc', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: `ui-${Date.now()}`,
      method: 'tools/call',
      params: { name: toolName, arguments: args },
    }),
  });
  const json = (await res.json()) as { result?: T; error?: { message?: string; code?: number } };
  if (!res.ok || json.error) {
    throw new Error(json.error?.message || `MCP 调用失败 (HTTP ${res.status})`);
  }
  return json.result as T;
}

export async function saveContourRecalc(params: {
  slide_uid: string;
  contourKey: 'laPolygon' | 'ielPolygon' | 'eelPolygon' | 'implantPolygon' | 'capsulePolygon';
  points: Point2D[];
  reason_code: ReasonCode;
  review_sec: number;
}) {
  const res = await fetch('/api/workbench/contour-recalc', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(params),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || `HTTP ${res.status}`);
  return json;
}

export async function publishControlledReport(slideUid: string) {
  const res = await fetch('/api/workbench/knowledge/publish', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ slide_uid: slideUid }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || `HTTP ${res.status}`);
  return json;
}

export async function tombstoneControlledReport(assetId: string, reason: string) {
  const res = await fetch('/api/workbench/knowledge/tombstone', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ asset_id: assetId, reason }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || `HTTP ${res.status}`);
  return json;
}

export async function searchKnowledgeOs(query: string) {
  const res = await fetch(`/api/workbench/knowledge/search?q=${encodeURIComponent(query)}`, {
    headers: authHeaders(),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || `HTTP ${res.status}`);
  return json as {
    query: string;
    totalActiveDocs: number;
    tombstonedCount: number;
    hits: Array<{ asset_id: string; kb_uri: string; title: string; sha256: string; published_at: string }>;
  };
}

export async function fetchExportBundle() {
  const res = await fetch('/api/export/bundle', { headers: authHeaders() });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || `HTTP ${res.status}`);
  return json as {
    runMode: PluginRunMode;
    edeiPointer: EdeiBatchPointer;
    integrity: {
      hashChain: { valid: boolean; rowCount: number; brokenAtSeqId: string | null };
      animalIsolation: { isolated: boolean; overlappingAnimals: string[] };
    };
    files: Record<string, string>;
    sha256Manifest: Record<string, string>;
    sha256FileText: string;
  };
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function fetchAuthenticatedBinary(url: string): Promise<Blob> {
  const headers = authHeaders();
  delete headers['Content-Type'];
  const res = await fetch(url, { headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: `导出失败 (HTTP ${res.status})` }));
    throw new Error(err.message || `导出失败 (HTTP ${res.status})`);
  }
  return res.blob();
}

export async function downloadReportDocx(assetId: string, filename: string): Promise<void> {
  const blob = await fetchAuthenticatedBinary(`/api/export/report/${encodeURIComponent(assetId)}/docx`);
  triggerBlobDownload(blob, filename.endsWith('.docx') ? filename : `${filename}.docx`);
}

export async function downloadReportHtml(assetId: string, filename: string): Promise<void> {
  const blob = await fetchAuthenticatedBinary(`/api/export/report/${encodeURIComponent(assetId)}/html?download=1`);
  triggerBlobDownload(blob, filename.endsWith('.html') ? filename : `${filename}.html`);
}

export async function fetchReportHtmlForPrint(assetId: string): Promise<string> {
  const headers = authHeaders();
  delete headers['Content-Type'];
  const res = await fetch(`/api/export/report/${encodeURIComponent(assetId)}/html`, { headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: `获取打印文档失败 (HTTP ${res.status})` }));
    throw new Error(err.message || `获取打印文档失败 (HTTP ${res.status})`);
  }
  return res.text();
}

export async function downloadPocWorkbookXlsx(): Promise<void> {
  const blob = await fetchAuthenticatedBinary('/api/export/xlsx');
  triggerBlobDownload(blob, '通和立泰_POC验收统计与审计汇总.xlsx');
}

export async function downloadFullComplianceZip(): Promise<void> {
  const blob = await fetchAuthenticatedBinary('/api/export/package.zip');
  triggerBlobDownload(blob, '通和立泰_POC验收合规交付归档包.zip');
}

export async function fetchPluginManifestAndStandards() {
  const [mRes, sRes] = await Promise.all([
    fetch('/api/integration/openbot/plugin/manifest'),
    fetch('/api/integration/openbot/collaboration-standards'),
  ]);
  return {
    manifest: await mRes.json(),
    standards: await sRes.json(),
  };
}

export async function reviewChangeRequest(id: string, decision: 'APPROVE' | 'REJECT', note: string) {
  const res = await fetch(`/api/integration/openbot/plugin/change-requests/${encodeURIComponent(id)}/review`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ decision, note }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || `HTTP ${res.status}`);
  return json;
}

export async function runSelfTestGates() {
  const res = await fetch('/api/integration/openbot/plugin/self-test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || `HTTP ${res.status}`);
  return json as {
    overallPassed: boolean;
    executedAt: string;
    runMode: PluginRunMode;
    gates: GateCheckResult[];
  };
}

export async function resetDemoSeedData() {
  const res = await fetch('/api/workbench/reset-demo', {
    method: 'POST',
    headers: authHeaders(),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || `HTTP ${res.status}`);
  return json;
}

export interface InboxScanResponse {
  runMode: PluginRunMode;
  inboxDir: string;
  candidates: InboxSlideCandidate[];
}

export interface IngestSlideResult {
  slide: SlideManifestRow;
  auditEntry: AuditTrailRow;
  fileSha256: string;
}

export interface TileTicketResponse {
  slideId: string;
  tileToken: string;
  expiresAt: string;
  dziUrl: string;
  imageUrl: string;
}

export async function fetchInboxCandidates(): Promise<InboxScanResponse> {
  const res = await fetch('/api/ingest/inbox', { headers: authHeaders() });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || `HTTP ${res.status}`);
  return json as InboxScanResponse;
}

export async function registerInboxSlide(payload: {
  fileName: string;
  slide_uid: string;
  animal_uid: string;
  dataset_split: DatasetSplit;
  category: SlideCategory;
  specimen_label: string;
  stain: string;
  mpp: number;
  oblique_axis_ratio?: number;
}): Promise<IngestSlideResult> {
  const res = await fetch('/api/ingest/register', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || `HTTP ${res.status}`);
  return json as IngestSlideResult;
}

export async function uploadLightSlide(payload: {
  fileName: string;
  imageDataBase64: string;
  pixel_width?: number;
  pixel_height?: number;
  slide_uid: string;
  animal_uid: string;
  dataset_split: DatasetSplit;
  category: SlideCategory;
  specimen_label: string;
  stain: string;
  mpp: number;
  oblique_axis_ratio?: number;
}): Promise<IngestSlideResult> {
  const res = await fetch('/api/ingest/upload-light', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || `HTTP ${res.status}`);
  return json as IngestSlideResult;
}

export async function issueTileTicket(slideUid: string): Promise<TileTicketResponse> {
  const res = await fetch(`/api/tiles/${encodeURIComponent(slideUid)}/ticket`, {
    method: 'POST',
    headers: authHeaders(),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || `HTTP ${res.status}`);
  return json as TileTicketResponse;
}

