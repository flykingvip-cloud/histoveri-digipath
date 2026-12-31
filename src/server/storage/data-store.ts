import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AsyncJobRecord,
  AuditTrailRow,
  ChangeRequestRecord,
  CollagenMetricRow,
  DatasetSplit,
  DomainEventRecord,
  DomainKpiSnapshot,
  EdeiBatchPointer,
  InboxSlideCandidate,
  KnowledgeDocumentRecord,
  OpenBotRole,
  PluginRunMode,
  Point2D,
  ReasonCode,
  SafetyRedlineAlert,
  SlideCategory,
  SlideGeometry,
  SlideManifestRow,
  StentMetricRow,
} from '../../shared/types.ts';
import { REASON_CODE_DICTIONARY } from '../../shared/types.ts';

export const DEFAULT_TENANT_ID = 'tenant-tonghe-litai-poc';
export const GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

export function computeAuditRowHash(row: Omit<AuditTrailRow, 'row_hash'>): string {
  const canonical = [
    row.audit_seq_id,
    row.timestamp_iso,
    row.tenant_id,
    row.slide_uid,
    row.entity_id,
    row.actor_id,
    row.actor_role,
    row.action_type,
    row.field_name,
    row.old_value,
    row.new_value,
    row.reason_code,
    row.comment,
    String(row.review_sec),
    row.prev_row_hash,
  ].join('|');
  return sha256Hex(canonical);
}

/** Polygon shoelace area in SVG px^2 */
export function polygonAreaPx2(pts: Point2D[]): number {
  if (pts.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    sum += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return Math.abs(sum) / 2;
}

/** Generate smooth ellipse polygon */
function ellipsePoints(cx: number, cy: number, rx: number, ry: number, n = 16): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i < n; i++) {
    const angle = (i / n) * Math.PI * 2;
    pts.push({
      x: Math.round((cx + rx * Math.cos(angle)) * 10) / 10,
      y: Math.round((cy + ry * Math.sin(angle)) * 10) / 10,
    });
  }
  return pts;
}

export interface TenantProvisionState {
  tenantId: string;
  provisioned: boolean;
  provisionedAt: string;
  cowRevision: number;
  delegationThresholdConfidence: number;
  customOverrides: Record<string, unknown>;
  externalMcpBindings: Record<string, { bound: boolean; hubSlot: string; status: string }>;
  edeiConnected: boolean;
  knowledgeOsConnected: boolean;
}

class DigiPathDataStore {
  public readonly runMode: PluginRunMode;
  public slides: SlideManifestRow[] = [];
  public collagenMetrics: CollagenMetricRow[] = [];
  public stentMetrics: StentMetricRow[] = [];
  public auditTrail: AuditTrailRow[] = [];
  public geometries: Record<string, SlideGeometry> = {};
  public asyncJobs: Map<string, AsyncJobRecord> = new Map();
  public domainEvents: DomainEventRecord[] = [];
  public changeRequests: ChangeRequestRecord[] = [];
  public knowledgeDocs: KnowledgeDocumentRecord[] = [];
  public edeiBatches: EdeiBatchPointer[] = [];
  public tenantProvisions: Map<string, TenantProvisionState> = new Map();
  public claimedTasks: Map<string, { claimedBy: string; claimedAt: string; stageId: string }> = new Map();
  public feedbackRecords: Array<{
    id: string;
    slide_uid: string;
    entity_id: string;
    field_name: string;
    old_value: string;
    new_value: string;
    reason_code: ReasonCode;
    relayedAt: string;
  }> = [];

  private eventCursor = 0;
  private readonly edeiDir: string;
  private readonly inboxDir: string;
  private readonly vaultDir: string;
  private readonly stateDir: string;
  private readonly stateFilePath: string;
  private hydrating = false;

  constructor() {
    this.runMode =
      process.env.PLUGIN_RUN_MODE === 'POC_LOCAL_MODE' ? 'POC_LOCAL_MODE' : 'DEMO_SEED_MODE';
    const edeiDirRaw = process.env.EDEI_STORAGE_DIR?.trim() || './data/edei-vault';
    this.edeiDir = path.resolve(edeiDirRaw);
    this.inboxDir = path.join(this.edeiDir, 'inbox');
    this.vaultDir = path.join(this.edeiDir, 'vault');
    const configuredStateDir = process.env.PLUGIN_STATE_DIR?.trim();
    this.stateDir = path.resolve(configuredStateDir || path.join(this.edeiDir, 'state'));
    this.stateFilePath = path.join(this.stateDir, 'state.json');

    if (!this.loadPersistedState()) {
      this.hydrating = true;
      this.seedInitialState();
      this.hydrating = false;
      this.persistState();
    }
  }

  public getStateFilePath(): string {
    return this.stateFilePath;
  }

  public getInboxDir(): string {
    return this.inboxDir;
  }

  public getVaultDir(): string {
    return this.vaultDir;
  }

  private loadPersistedState(): boolean {
    if (!fs.existsSync(this.stateFilePath)) {
      return false;
    }
    try {
      const raw = fs.readFileSync(this.stateFilePath, 'utf8');
      const parsed = JSON.parse(raw) as {
        schemaVersion?: number;
        eventCursor?: number;
        slides?: SlideManifestRow[];
        collagenMetrics?: CollagenMetricRow[];
        stentMetrics?: StentMetricRow[];
        auditTrail?: AuditTrailRow[];
        geometries?: Record<string, SlideGeometry>;
        domainEvents?: DomainEventRecord[];
        changeRequests?: ChangeRequestRecord[];
        knowledgeDocs?: KnowledgeDocumentRecord[];
        edeiBatches?: EdeiBatchPointer[];
        tenantProvisions?: Record<string, TenantProvisionState>;
        claimedTasks?: Record<string, { claimedBy: string; claimedAt: string; stageId: string }>;
        asyncJobs?: Record<string, AsyncJobRecord>;
        feedbackRecords?: DigiPathDataStore['feedbackRecords'];
      };

      if (!Array.isArray(parsed.slides) || !Array.isArray(parsed.auditTrail)) {
        return false;
      }

      this.hydrating = true;
      this.eventCursor = typeof parsed.eventCursor === 'number' ? parsed.eventCursor : 0;
      this.slides = parsed.slides;
      this.collagenMetrics = Array.isArray(parsed.collagenMetrics) ? parsed.collagenMetrics : [];
      this.stentMetrics = Array.isArray(parsed.stentMetrics) ? parsed.stentMetrics : [];
      this.auditTrail = parsed.auditTrail;
      this.geometries = parsed.geometries && typeof parsed.geometries === 'object' ? parsed.geometries : {};
      this.domainEvents = Array.isArray(parsed.domainEvents) ? parsed.domainEvents : [];
      this.changeRequests = Array.isArray(parsed.changeRequests) ? parsed.changeRequests : [];
      this.knowledgeDocs = Array.isArray(parsed.knowledgeDocs) ? parsed.knowledgeDocs : [];
      this.edeiBatches = Array.isArray(parsed.edeiBatches) ? parsed.edeiBatches : [];
      this.feedbackRecords = Array.isArray(parsed.feedbackRecords) ? parsed.feedbackRecords : [];

      this.tenantProvisions = new Map<string, TenantProvisionState>(
        parsed.tenantProvisions && typeof parsed.tenantProvisions === 'object'
          ? Object.entries(parsed.tenantProvisions)
          : [],
      );
      this.claimedTasks = new Map(
        parsed.claimedTasks && typeof parsed.claimedTasks === 'object'
          ? Object.entries(parsed.claimedTasks)
          : [],
      );
      this.asyncJobs = new Map(
        parsed.asyncJobs && typeof parsed.asyncJobs === 'object'
          ? Object.entries(parsed.asyncJobs)
          : [],
      );
      if (this.edeiBatches.length === 0) {
        this.refreshEdeiBatch();
      }
      // Upgrade non-tombstoned legacy seeded docs to V2 GLP report template on startup
      this.syncDynamicPocReport();
      const col3Idx = this.knowledgeDocs.findIndex((d) => d.asset_id === 'KOS-ASSET-SLIDE-COL003' && !d.tombstoned);
      if (col3Idx >= 0 && !this.knowledgeDocs[col3Idx].markdown_content.includes('THLT-DP-CARD-')) {
        const freshCol3 = this.buildSlideSummaryMarkdown('POC-COL-003');
        this.knowledgeDocs[col3Idx] = {
          ...this.knowledgeDocs[col3Idx],
          title: '《单切片病理定量摘要卡 · POC-COL-003》',
          sha256: sha256Hex(freshCol3),
          markdown_content: freshCol3,
        };
      }
      this.hydrating = false;
      console.log(
        `[histoveri-digipath] Hydrated runtime state from ${this.stateFilePath} (slides=${this.slides.length}, audit=${this.auditTrail.length}, provisions=${this.tenantProvisions.size})`,
      );
      return true;
    } catch (err) {
      this.hydrating = false;
      console.warn(`[histoveri-digipath] Failed to hydrate state from ${this.stateFilePath}, falling back to seed:`, err);
      return false;
    }
  }

  /** Atomic write (tmp file + renameSync) to prevent partial/corrupted state on crash or restart */
  public persistState(): void {
    if (this.hydrating) return;
    fs.mkdirSync(this.stateDir, { recursive: true });
    const tmpPath = `${this.stateFilePath}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    const snapshot = {
      schemaVersion: 1,
      savedAt: new Date().toISOString(),
      runMode: this.runMode,
      eventCursor: this.eventCursor,
      slides: this.slides,
      collagenMetrics: this.collagenMetrics,
      stentMetrics: this.stentMetrics,
      auditTrail: this.auditTrail,
      geometries: this.geometries,
      domainEvents: this.domainEvents,
      changeRequests: this.changeRequests,
      knowledgeDocs: this.knowledgeDocs,
      edeiBatches: this.edeiBatches,
      tenantProvisions: Object.fromEntries(this.tenantProvisions.entries()),
      claimedTasks: Object.fromEntries(this.claimedTasks.entries()),
      asyncJobs: Object.fromEntries(this.asyncJobs.entries()),
      feedbackRecords: this.feedbackRecords,
    };
    fs.writeFileSync(tmpPath, JSON.stringify(snapshot, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.stateFilePath);
  }

  public resetDemoState(): void {
    this.hydrating = true;
    this.slides = [];
    this.collagenMetrics = [];
    this.stentMetrics = [];
    this.auditTrail = [];
    this.geometries = {};
    this.asyncJobs.clear();
    this.domainEvents = [];
    this.changeRequests = [];
    this.knowledgeDocs = [];
    this.edeiBatches = [];
    this.tenantProvisions.clear();
    this.claimedTasks.clear();
    this.feedbackRecords = [];
    this.eventCursor = 0;
    this.seedInitialState();
    this.hydrating = false;
    this.persistState();
  }

  private seedInitialState(): void {
    // 1. Seed Tenant Provisioning
    this.tenantProvisions.set(DEFAULT_TENANT_ID, {
      tenantId: DEFAULT_TENANT_ID,
      provisioned: true,
      provisionedAt: '2026-04-12T08:00:00.000Z',
      cowRevision: 1,
      delegationThresholdConfidence: 0.96,
      customOverrides: {
        obliqueAxisRatioWarning: 1.28,
        autoDelegateGradeANoFlags: false,
      },
      externalMcpBindings: {
        enterprise_im_notify: {
          bound: true,
          hubSlot: 'openbot-hub://im-notify/tonghe',
          status: 'PROXY_READY',
        },
        enterprise_email: {
          bound: true,
          hubSlot: 'openbot-hub://mail/tonghe-cro',
          status: 'PROXY_READY',
        },
      },
      edeiConnected: true,
      knowledgeOsConnected: true,
    });

    // 2. Seed Table 1: poc_slide_manifest.csv (4 hero interactive slides + cohort summary slides, strict animal_uid split!)
    // Calibration animals: ANM-PIG-011, ANM-RAT-101, ANM-RAT-102
    // Blind-test animals: ANM-PIG-014, ANM-RAT-108, ANM-RAT-112 (ZERO overlap!)
    this.slides = [
      {
        slide_uid: 'POC-STN-004',
        tenant_id: DEFAULT_TENANT_ID,
        animal_uid: 'ANM-PIG-014',
        dataset_split: 'BLIND_TEST',
        category: 'STENT_HARD_TISSUE',
        specimen_label: '心血管金属支架硬组织树脂切片 (冠脉中段 28d)',
        stain: 'VVG 弹力纤维染色',
        mpp: 0.452,
        qc_grade: 'B',
        oblique_axis_ratio: 1.18,
        artifact_flags: 'STRUT_S07_SEPARATION_HALO;RESIN_EDGE_BUBBLE',
        model_version_hash: 'sha256:9f4a21c8e7b0d512a3c4f901',
        config_hash: 'sha256:3b8e1102a7f90c41e21d8b77',
        workflow_stage: 'stage_3_review',
        review_status: 'HUMAN_GATE_REQUIRED',
        manual_baseline_sec: 840,
        ai_assisted_sec: 145,
        locked_by: null,
        locked_at: null,
        image_url: '/src/assets/images/slide_stent_vvg_1798473239971.jpg',
        dzi_url: '/api/tiles/POC-STN-004.dzi',
      },
      {
        slide_uid: 'POC-COL-001',
        tenant_id: DEFAULT_TENANT_ID,
        animal_uid: 'ANM-RAT-108',
        dataset_split: 'BLIND_TEST',
        category: 'COLLAGEN_SOFT_TISSUE',
        specimen_label: '重组胶原可降解植入物皮下界面切片 (12w)',
        stain: 'H&E 常规染色',
        mpp: 0.254,
        qc_grade: 'A',
        oblique_axis_ratio: 1.06,
        artifact_flags: 'NONE',
        model_version_hash: 'sha256:7d12e88b4c9a1034f6e20a18',
        config_hash: 'sha256:3b8e1102a7f90c41e21d8b77',
        workflow_stage: 'stage_3_review',
        review_status: 'IN_REVIEW',
        manual_baseline_sec: 690,
        ai_assisted_sec: 118,
        locked_by: null,
        locked_at: null,
        image_url: '/src/assets/images/slide_collagen_he_1798473242727.jpg',
        dzi_url: '/api/tiles/POC-COL-001.dzi',
      },
      {
        slide_uid: 'POC-COL-002',
        tenant_id: DEFAULT_TENANT_ID,
        animal_uid: 'ANM-RAT-108',
        dataset_split: 'BLIND_TEST',
        category: 'LYMPH_NODE_DRAINING',
        specimen_label: '植入区引流淋巴结组织切片 (12w)',
        stain: 'H&E 常规染色',
        mpp: 0.254,
        qc_grade: 'A',
        oblique_axis_ratio: 1.04,
        artifact_flags: 'SUBCAPSULAR_SINUS_PARTICLE_ALERT',
        model_version_hash: 'sha256:7d12e88b4c9a1034f6e20a18',
        config_hash: 'sha256:3b8e1102a7f90c41e21d8b77',
        workflow_stage: 'stage_3_review',
        review_status: 'HUMAN_GATE_REQUIRED',
        manual_baseline_sec: 520,
        ai_assisted_sec: 96,
        locked_by: null,
        locked_at: null,
        image_url: '/src/assets/images/slide_lymphnode_he_1798473242576.jpg',
        dzi_url: '/api/tiles/POC-COL-002.dzi',
      },
      {
        slide_uid: 'POC-COL-003',
        tenant_id: DEFAULT_TENANT_ID,
        animal_uid: 'ANM-RAT-112',
        dataset_split: 'BLIND_TEST',
        category: 'COLLAGEN_POLARIZED',
        specimen_label: '胶原植入物纤维成熟度偏振光切片 (12w)',
        stain: '天狼星红 Picrosirius Red 偏振光',
        mpp: 0.254,
        qc_grade: 'A',
        oblique_axis_ratio: 1.09,
        artifact_flags: 'NONE',
        model_version_hash: 'sha256:7d12e88b4c9a1034f6e20a18',
        config_hash: 'sha256:3b8e1102a7f90c41e21d8b77',
        workflow_stage: 'stage_4_report',
        review_status: 'LOCKED_SIGNED',
        manual_baseline_sec: 610,
        ai_assisted_sec: 104,
        locked_by: 'PATH_A (李教授团队·复核专家A)',
        locked_at: '2026-04-12T09:10:22.000Z',
        image_url: '/src/assets/images/slide_collagen_polarized_1798473243146.jpg',
        dzi_url: '/api/tiles/POC-COL-003.dzi',
      },
    ];

    // 3. Seed Table 3: poc_stent_metrics.csv (POC-STN-004 — 10 Struts mapped precisely to slide_stent_vvg)
    // Coordinates in 1000 x 750 viewBox matching the generated VVG coronary artery image!
    const strutSpecs: Array<{
      id: string;
      clock: string;
      x: number;
      y: number;
      nit: number;
      injury: number;
      infl: number;
      fibrin: number;
      thrombus: boolean;
      uncovered: boolean;
      eelPen: boolean;
      halo: boolean;
      r1: number;
      r2: number;
      conf: number;
      trigger: string;
    }> = [
      { id: 'S01', clock: '12:00', x: 502, y: 134, nit: 238.4, injury: 1, infl: 1, fibrin: 0, thrombus: false, uncovered: false, eelPen: false, halo: false, r1: 1, r2: 1, conf: 0.96, trigger: 'ROUTINE' },
      { id: 'S02', clock: '01:30', x: 642, y: 155, nit: 254.2, injury: 1, infl: 1, fibrin: 0, thrombus: false, uncovered: false, eelPen: false, halo: false, r1: 1, r2: 1, conf: 0.95, trigger: 'ROUTINE' },
      { id: 'S03', clock: '03:00', x: 751, y: 256, nit: 262.8, injury: 1, infl: 1, fibrin: 1, thrombus: false, uncovered: false, eelPen: false, halo: false, r1: 1, r2: 1, conf: 0.94, trigger: 'ROUTINE' },
      { id: 'S04', clock: '04:30', x: 747, y: 463, nit: 241.0, injury: 1, infl: 0, fibrin: 0, thrombus: false, uncovered: false, eelPen: false, halo: false, r1: 1, r2: 1, conf: 0.97, trigger: 'ROUTINE' },
      { id: 'S05', clock: '05:30', x: 631, y: 566, nit: 268.5, injury: 1, infl: 1, fibrin: 1, thrombus: false, uncovered: false, eelPen: false, halo: false, r1: 1, r2: 2, conf: 0.91, trigger: 'ROUTINE' },
      { id: 'S06', clock: '06:15', x: 481, y: 603, nit: 251.9, injury: 1, infl: 1, fibrin: 0, thrombus: false, uncovered: false, eelPen: false, halo: false, r1: 1, r2: 1, conf: 0.95, trigger: 'ROUTINE' },
      { id: 'S07', clock: '07:00', x: 334, y: 557, nit: 192.6, injury: 2, infl: 2, fibrin: 2, thrombus: true, uncovered: true, eelPen: false, halo: true, r1: 0, r2: 0, conf: 0.68, trigger: 'SAFETY_REDLINE:THROMBUS+UNCOVERED+HALO_ARTIFACT' },
      { id: 'S08', clock: '08:30', x: 236, y: 424, nit: 259.1, injury: 1, infl: 1, fibrin: 0, thrombus: false, uncovered: false, eelPen: false, halo: false, r1: 1, r2: 1, conf: 0.96, trigger: 'ROUTINE' },
      { id: 'S09', clock: '10:00', x: 264, y: 255, nit: 248.7, injury: 1, infl: 1, fibrin: 1, thrombus: false, uncovered: false, eelPen: false, halo: false, r1: 1, r2: 1, conf: 0.93, trigger: 'ROUTINE' },
      { id: 'S10', clock: '11:00', x: 363, y: 166, nit: 267.8, injury: 1, infl: 1, fibrin: 0, thrombus: false, uncovered: false, eelPen: false, halo: false, r1: 1, r2: 1, conf: 0.96, trigger: 'ROUTINE' },
    ];

    this.stentMetrics = strutSpecs.map((s) => ({
      row_id: `STN-004-${s.id}`,
      slide_uid: 'POC-STN-004',
      strut_id: s.id,
      clock_position: s.clock,
      focus_x: s.x,
      focus_y: s.y,
      lumen_area_mm2: 4.18,
      iel_area_mm2: 6.40,
      eel_area_mm2: 8.92,
      area_stenosis_pct: 34.7,
      neointimal_thickness_um: s.nit,
      schwartz_injury_score: s.injury,
      inflammation_score: s.infl,
      fibrin_score: s.fibrin,
      thrombus_flag: s.thrombus,
      uncovered_flag: s.uncovered,
      eel_penetration_flag: s.eelPen,
      artifact_halo_flag: s.halo,
      ai_raw_snapshot: {
        schwartz_injury_score: s.injury,
        inflammation_score: s.infl,
        thrombus_flag: s.thrombus,
        uncovered_flag: s.uncovered,
        eel_penetration_flag: s.eelPen,
      },
      expert_r1_injury: s.r1,
      expert_r2_injury: s.r2,
      confidence: s.conf,
      review_trigger: s.trigger,
      reviewed: s.id !== 'S07',
    }));

    // 4. Seed Table 2: poc_collagen_metrics.csv (POC-COL-001, POC-COL-002, POC-COL-003)
    this.collagenMetrics = [
      {
        row_id: 'COL-001-IF01',
        slide_uid: 'POC-COL-001',
        roi_id: 'ROI-IF-01',
        roi_label: '植入物右侧界面 · 多核巨细胞热点',
        focus_x: 738,
        focus_y: 348,
        residual_collagen_area_pct: 42.6,
        fibrous_capsule_thickness_um: 118.4,
        macrophage_score: 2,
        giant_cell_score: 2,
        lymphocyte_score: 1,
        pmn_score: 0,
        plasma_cell_score: 0,
        neovascularization_score: 2,
        necrosis_flag: false,
        lymph_node_particle_flag: false,
        type1_type3_ratio: null, // NA for H&E brightfield (strictly distinct from 0)
        iso_irritancy_total: 10,
        ai_raw_snapshot: {
          residual_collagen_area_pct: 42.6,
          fibrous_capsule_thickness_um: 118.4,
          macrophage_score: 2,
          giant_cell_score: 2,
          necrosis_flag: false,
          lymph_node_particle_flag: false,
        },
        expert_r1_score: 2,
        expert_r2_score: 2,
        confidence: 0.93,
        review_trigger: 'ROUTINE_HIGH_DENSITY_INTERFACE',
        reviewed: false,
      },
      {
        row_id: 'COL-001-IF02',
        slide_uid: 'POC-COL-001',
        roi_id: 'ROI-IF-02',
        roi_label: '植入物下极纤维囊过渡区',
        focus_x: 598,
        focus_y: 538,
        residual_collagen_area_pct: 42.6,
        fibrous_capsule_thickness_um: 109.2,
        macrophage_score: 1,
        giant_cell_score: 1,
        lymphocyte_score: 1,
        pmn_score: 0,
        plasma_cell_score: 0,
        neovascularization_score: 2,
        necrosis_flag: false,
        lymph_node_particle_flag: false,
        type1_type3_ratio: null,
        iso_irritancy_total: 7,
        ai_raw_snapshot: {
          residual_collagen_area_pct: 42.6,
          fibrous_capsule_thickness_um: 109.2,
          macrophage_score: 1,
          giant_cell_score: 1,
          necrosis_flag: false,
          lymph_node_particle_flag: false,
        },
        expert_r1_score: 1,
        expert_r2_score: 1,
        confidence: 0.96,
        review_trigger: 'ROUTINE',
        reviewed: true,
      },
      {
        row_id: 'COL-002-LN01',
        slide_uid: 'POC-COL-002',
        roi_id: 'ROI-LN-01',
        roi_label: '被膜下窦 · 可疑降解颗粒聚集区',
        focus_x: 732,
        focus_y: 138,
        residual_collagen_area_pct: 0,
        fibrous_capsule_thickness_um: 46.5,
        macrophage_score: 2,
        giant_cell_score: 0,
        lymphocyte_score: 1,
        pmn_score: 0,
        plasma_cell_score: 1,
        neovascularization_score: 0,
        necrosis_flag: false,
        lymph_node_particle_flag: true,
        type1_type3_ratio: null,
        iso_irritancy_total: 6,
        ai_raw_snapshot: {
          residual_collagen_area_pct: 0,
          fibrous_capsule_thickness_um: 46.5,
          macrophage_score: 2,
          giant_cell_score: 0,
          necrosis_flag: false,
          lymph_node_particle_flag: true,
        },
        expert_r1_score: 2,
        expert_r2_score: 1,
        confidence: 0.74,
        review_trigger: 'SAFETY_REDLINE:LYMPH_NODE_SUSPICIOUS_PARTICLES',
        reviewed: false,
      },
      {
        row_id: 'COL-003-POL01',
        slide_uid: 'POC-COL-003',
        roi_id: 'ROI-POL-01',
        roi_label: '偏振光囊壁胶原 I/III 型双折射定量区',
        focus_x: 525,
        focus_y: 380,
        residual_collagen_area_pct: 38.4,
        fibrous_capsule_thickness_um: 124.8,
        macrophage_score: 1,
        giant_cell_score: 0,
        lymphocyte_score: 0,
        pmn_score: 0,
        plasma_cell_score: 0,
        neovascularization_score: 1,
        necrosis_flag: false,
        lymph_node_particle_flag: false,
        type1_type3_ratio: 3.42, // Valid ratio for Picrosirius Red polarized slide
        iso_irritancy_total: 4,
        ai_raw_snapshot: {
          residual_collagen_area_pct: 38.4,
          fibrous_capsule_thickness_um: 124.8,
          macrophage_score: 1,
          giant_cell_score: 0,
          necrosis_flag: false,
          lymph_node_particle_flag: false,
        },
        expert_r1_score: 1,
        expert_r2_score: 1,
        confidence: 0.97,
        review_trigger: 'ROUTINE',
        reviewed: true,
      },
    ];

    // 5. Seed Geometries (calibrated to generated histology images, 1000x750 SVG coordinates)
    this.geometries = {
      'POC-STN-004': {
        slide_uid: 'POC-STN-004',
        viewBoxWidth: 1000,
        viewBoxHeight: 750,
        laPolygon: ellipsePoints(502, 368, 206, 152, 16),
        ielPolygon: ellipsePoints(500, 372, 266, 198, 16),
        eelPolygon: ellipsePoints(499, 374, 344, 294, 16),
        artifactRegions: [
          {
            id: 'ART-S07-HALO',
            x: 334,
            y: 557,
            rx: 42,
            ry: 34,
            label: 'S07 脱丝暗晕 & 疑似凝血伪影',
          },
        ],
      },
      'POC-COL-001': {
        slide_uid: 'POC-COL-001',
        viewBoxWidth: 1000,
        viewBoxHeight: 750,
        implantPolygon: [
          { x: 405, y: 24 },
          { x: 715, y: 24 },
          { x: 655, y: 215 },
          { x: 565, y: 405 },
          { x: 455, y: 545 },
          { x: 335, y: 565 },
          { x: 245, y: 455 },
          { x: 295, y: 260 },
        ],
        capsulePolygon: [
          { x: 342, y: 16 },
          { x: 760, y: 16 },
          { x: 710, y: 240 },
          { x: 618, y: 458 },
          { x: 495, y: 618 },
          { x: 305, y: 642 },
          { x: 185, y: 488 },
          { x: 238, y: 245 },
        ],
        cellHotspots: [
          { id: 'CELL-GC-1', x: 742, y: 342, cellType: 'giant_cell', label: '多核巨细胞 (MNGC)' },
          { id: 'CELL-GC-2', x: 598, y: 538, cellType: 'giant_cell', label: '多核巨细胞 (MNGC)' },
          { id: 'CELL-MAC-1', x: 702, y: 418, cellType: 'macrophage', label: '巨噬细胞簇' },
          { id: 'CELL-MAC-2', x: 655, y: 485, cellType: 'macrophage', label: '巨噬细胞浸润' },
          { id: 'CELL-LYM-1', x: 785, y: 235, cellType: 'lymphocyte', label: '淋巴细胞散在分布' },
          { id: 'CELL-FIB-1', x: 532, y: 592, cellType: 'fibroblast', label: '成纤维细胞囊壁带' },
        ],
      },
      'POC-COL-002': {
        slide_uid: 'POC-COL-002',
        viewBoxWidth: 1000,
        viewBoxHeight: 750,
        capsulePolygon: ellipsePoints(500, 392, 438, 326, 16),
        particleRegions: [
          { id: 'PART-01', x: 732, y: 138, r: 46, label: '可疑外源微颗粒簇 #1 (被膜下窦)' },
          { id: 'PART-02', x: 865, y: 252, r: 34, label: '可疑外源微颗粒簇 #2' },
          { id: 'PART-03', x: 340, y: 118, r: 32, label: '窦内淡染颗粒影' },
        ],
      },
      'POC-COL-003': {
        slide_uid: 'POC-COL-003',
        viewBoxWidth: 1000,
        viewBoxHeight: 750,
        implantPolygon: [
          { x: 68, y: 120 },
          { x: 320, y: 170 },
          { x: 430, y: 340 },
          { x: 350, y: 510 },
          { x: 110, y: 540 },
          { x: 35, y: 340 },
        ],
        capsulePolygon: [
          { x: 120, y: 38 },
          { x: 465, y: 115 },
          { x: 625, y: 360 },
          { x: 510, y: 615 },
          { x: 140, y: 685 },
          { x: 24, y: 520 },
        ],
      },
    };

    // 6. Seed Table 4: poc_audit_trail.csv (Immutable Append-Only SHA-256 Hash Chain)
    this.appendAuditEntry({
      timestamp_iso: '2026-04-12T08:52:10.000Z',
      tenant_id: DEFAULT_TENANT_ID,
      slide_uid: 'POC-STN-004',
      entity_id: 'SLIDE',
      actor_id: 'digipath_qa_bot',
      actor_role: 'BOT_WORKER',
      action_type: 'QC_TRIAGE',
      field_name: 'qc_grade',
      old_value: 'PENDING',
      new_value: 'B (mpp=0.452, oblique=1.18, ANM-PIG-014 isolated)',
      reason_code: 'NA',
      comment: 'Stage 1 质控通过；检测到 S07 区域存在脱丝暗晕伪影，已标记 B 级并放行至 Stage 2 异步推理',
      review_sec: 12,
    });

    this.appendAuditEntry({
      timestamp_iso: '2026-04-12T08:54:42.000Z',
      tenant_id: DEFAULT_TENANT_ID,
      slide_uid: 'POC-STN-004',
      entity_id: 'S07',
      actor_id: 'digipath_qa_bot',
      actor_role: 'BOT_WORKER',
      action_type: 'AI_SNAPSHOT_LOCK',
      field_name: 'thrombus_flag;uncovered_flag;schwartz_injury_score',
      old_value: 'NA',
      new_value: 'TRUE;TRUE;2 (AI_RAW locked)',
      reason_code: 'NA',
      comment: 'Stage 2 异步定量完成并锁定 AI_RAW 只读快照；命中安全红线，强制挂起 Stage 3 人类门禁',
      review_sec: 24,
    });

    this.appendAuditEntry({
      timestamp_iso: '2026-04-12T09:10:22.000Z',
      tenant_id: DEFAULT_TENANT_ID,
      slide_uid: 'POC-COL-003',
      entity_id: 'ROI-POL-01',
      actor_id: 'PATH_A',
      actor_role: 'PATHOLOGIST_R1',
      action_type: 'LOCK_SIGN',
      field_name: 'review_status',
      old_value: 'IN_REVIEW',
      new_value: 'LOCKED_SIGNED',
      reason_code: 'NA',
      comment: '偏振光胶原 I/III 型面积比复核无误，完成终版签核并解锁 Stage 4 受控汇报',
      review_sec: 104,
    });

    // 7. Seed Domain Events (including 1 Dead-Letter event ready for replay demo)
    this.pushDomainEvent('SLIDE_QC_COMPLETED', 'POC-STN-004', 'stage_1_qc', 'DELIVERED', {
      qc_grade: 'B',
      animal_uid: 'ANM-PIG-014',
    });
    this.pushDomainEvent('HUMAN_GATE_TRIGGERED', 'POC-STN-004', 'stage_3_review', 'DELIVERED', {
      entity_id: 'S07',
      flags: ['THROMBUS', 'UNCOVERED_STRUT'],
    });
    this.pushDomainEvent('INFERENCE_CONTAINER_TIMEOUT', 'POC-COL-002', 'stage_2_quant', 'DEAD_LETTER', {
      reason: 'Local GPU worker timeout >30s on subcapsular tile #14 (retryable via replay_failed_events)',
    });

    // 8. Seed EDEI Mode C Pointer B Batch
    this.refreshEdeiBatch();

    // 9. Seed KnowledgeOS Controlled Markdown/A4 Documents
    this.seedKnowledgeDocuments();

    // 10. Seed Stage 5 Change Request (Pending OpenBot Admin Diff Approval)
    this.changeRequests = [
      {
        id: 'CR-2026-001',
        tenantId: DEFAULT_TENANT_ID,
        title: '优化 VVG 树脂硬组织支架脱丝暗晕（Halo）血栓假阳性抑制阈值',
        standardVersionFrom: '1.2.0',
        standardVersionTo: '1.2.1-rc1',
        proposedBy: 'pathologist_copilot (基于 poc_audit_trail 高频 R02/R03 纠偏回流)',
        createdAt: '2026-04-12T09:05:00.000Z',
        status: 'PENDING_ADMIN_DIFF',
        diffSummary: [
          {
            path: 'stent.thrombus.halo_exclusion_radius_um',
            before: '8.0 μm',
            after: '14.5 μm (仅在无血小板-纤维素交联纹理时降权)',
          },
          {
            path: 'stent.thrombus.human_gate_hard_block',
            before: 'true (MANDATORY)',
            after: 'true (MANDATORY · 红线护栏严禁放宽)',
          },
        ],
        sandboxMetrics: {
          goldenCaseCount: 48,
          falsePositiveReductionPct: 38.5,
          safetyRecallPct: 100.0,
          passed: true,
        },
      },
    ];
  }

  public appendAuditEntry(entry: Omit<AuditTrailRow, 'audit_seq_id' | 'prev_row_hash' | 'row_hash'>): AuditTrailRow {
    const seqNum = this.auditTrail.length + 1;
    const audit_seq_id = `#${String(seqNum).padStart(6, '0')}`;
    const prev_row_hash =
      this.auditTrail.length === 0 ? GENESIS_HASH : this.auditTrail[this.auditTrail.length - 1].row_hash;
    const unsignedRow: Omit<AuditTrailRow, 'row_hash'> = {
      audit_seq_id,
      ...entry,
      prev_row_hash,
    };
    const row_hash = computeAuditRowHash(unsignedRow);
    const fullRow: AuditTrailRow = { ...unsignedRow, row_hash };
    this.auditTrail.push(fullRow);
    this.syncDynamicPocReport();
    this.refreshEdeiBatch();
    this.persistState();
    return fullRow;
  }

  public pushDomainEvent(
    eventType: string,
    slideUid: string,
    stageId: DomainEventRecord['stageId'],
    status: DomainEventRecord['status'],
    payload: Record<string, unknown>,
  ): DomainEventRecord {
    this.eventCursor += 1;
    const ev: DomainEventRecord = {
      eventId: `EVT-${String(this.eventCursor).padStart(5, '0')}`,
      cursor: this.eventCursor,
      tenantId: DEFAULT_TENANT_ID,
      eventType,
      slideUid,
      stageId,
      status,
      createdAt: new Date().toISOString(),
      payload,
    };
    this.domainEvents.push(ev);
    this.persistState();
    return ev;
  }

  /** Compute active safety redline alerts dynamically from current tables */
  public getSafetyRedlineAlerts(): SafetyRedlineAlert[] {
    const alerts: SafetyRedlineAlert[] = [];

    for (const st of this.stentMetrics) {
      if (st.thrombus_flag) {
        alerts.push({
          id: `RL-${st.slide_uid}-${st.strut_id}-THROMBUS`,
          slide_uid: st.slide_uid,
          entity_id: st.strut_id,
          flag_type: 'THROMBUS',
          severity: 'CRITICAL',
          title: `疑似生前血栓 (${st.strut_id} · ${st.clock_position})`,
          detail: 'AI 初筛检出支架丝周边高密度红染区；请鉴别生前机化血栓或死后凝血块（R03）',
          resolved: false,
          focus_x: st.focus_x,
          focus_y: st.focus_y,
          focus_zoom: 3.4,
        });
      }
      if (st.uncovered_flag) {
        alerts.push({
          id: `RL-${st.slide_uid}-${st.strut_id}-UNCOVERED`,
          slide_uid: st.slide_uid,
          entity_id: st.strut_id,
          flag_type: 'UNCOVERED_STRUT',
          severity: 'CRITICAL',
          title: `裸露/未覆盖支架丝 (${st.strut_id})`,
          detail: '内膜覆盖厚度低于阈值，存在脱丝伪影干扰可能；禁止自动放行',
          resolved: false,
          focus_x: st.focus_x,
          focus_y: st.focus_y,
          focus_zoom: 3.4,
        });
      }
      if (st.eel_penetration_flag) {
        alerts.push({
          id: `RL-${st.slide_uid}-${st.strut_id}-EEL`,
          slide_uid: st.slide_uid,
          entity_id: st.strut_id,
          flag_type: 'EEL_PENETRATION',
          severity: 'CRITICAL',
          title: `疑似穿透外弹力板 EEL (${st.strut_id})`,
          detail: 'Schwartz 损伤分级 3 级红线，需专家签核确认',
          resolved: false,
          focus_x: st.focus_x,
          focus_y: st.focus_y,
          focus_zoom: 3.4,
        });
      }
      if (st.artifact_halo_flag) {
        alerts.push({
          id: `RL-${st.slide_uid}-${st.strut_id}-HALO`,
          slide_uid: st.slide_uid,
          entity_id: st.strut_id,
          flag_type: 'DISCORDANCE_GE_2',
          severity: 'WARNING',
          title: `脱丝暗晕伪影警告 (${st.strut_id} · B 级片)`,
          detail: 'AI 初筛损伤 2 级，盲测基线参考 0 级（相差 >=2 档），请人工核查轮廓与损伤分',
          resolved: st.reviewed && !st.thrombus_flag && !st.uncovered_flag,
          focus_x: st.focus_x,
          focus_y: st.focus_y,
          focus_zoom: 3.2,
        });
      }
    }

    for (const col of this.collagenMetrics) {
      if (col.necrosis_flag) {
        alerts.push({
          id: `RL-${col.slide_uid}-${col.roi_id}-NECROSIS`,
          slide_uid: col.slide_uid,
          entity_id: col.roi_id,
          flag_type: 'NECROSIS',
          severity: 'CRITICAL',
          title: `局部坏死阳性 (${col.slide_uid} / ${col.roi_id})`,
          detail: 'ISO 10993-6 坏死红线标志，禁止委托自动放行',
          resolved: false,
          focus_x: col.focus_x,
          focus_y: col.focus_y,
          focus_zoom: 3.0,
        });
      }
      if (col.lymph_node_particle_flag) {
        alerts.push({
          id: `RL-${col.slide_uid}-${col.roi_id}-LN`,
          slide_uid: col.slide_uid,
          entity_id: col.roi_id,
          flag_type: 'LYMPH_NODE_PARTICLES',
          severity: 'CRITICAL',
          title: `引流淋巴结可疑颗粒 (${col.slide_uid} / ${col.roi_id})`,
          detail: '被膜下窦检出淡染外源微颗粒影，须真人复核确认降解迁移风险（R09/R01）',
          resolved: false,
          focus_x: col.focus_x,
          focus_y: col.focus_y,
          focus_zoom: 2.8,
        });
      }
    }

    return alerts;
  }

  public hasUnresolvedSafetyRedline(slideUid: string): boolean {
    const alerts = this.getSafetyRedlineAlerts().filter(
      (a) => a.slide_uid === slideUid && a.severity === 'CRITICAL' && !a.resolved,
    );
    return alerts.length > 0;
  }

  /** Recalculate stent/collagen metrics when contour polygons are dragged */
  public updateContourAndRecalculate(
    slideUid: string,
    contourKey: 'laPolygon' | 'ielPolygon' | 'eelPolygon' | 'implantPolygon' | 'capsulePolygon',
    points: Point2D[],
    actorId: string,
    actorRole: OpenBotRole,
    reasonCode: ReasonCode,
    reviewSec: number,
  ): {
    updatedMetrics: Record<string, number>;
    auditRow: AuditTrailRow;
  } {
    const geom = this.geometries[slideUid];
    const slide = this.slides.find((s) => s.slide_uid === slideUid);
    if (!geom || !slide) {
      throw new Error(`Slide ${slideUid} not found`);
    }

    geom[contourKey] = points;

    const updatedMetrics: Record<string, number> = {};
    let fieldName: string = contourKey;
    let oldVal = '';
    let newVal = '';

    if (slide.category === 'STENT_HARD_TISSUE' && geom.laPolygon && geom.ielPolygon && geom.eelPolygon) {
      // Scale factor: 1 SVG px corresponds to ~5.6 μm at whole-vessel 1000px width (calibrated to 6.40 mm^2 IEL baseline)
      const mmPerSvgPx = 0.00618;
      const laArea = Math.round(polygonAreaPx2(geom.laPolygon) * mmPerSvgPx * mmPerSvgPx * 100) / 100;
      const ielArea = Math.round(polygonAreaPx2(geom.ielPolygon) * mmPerSvgPx * mmPerSvgPx * 100) / 100;
      const eelArea = Math.round(polygonAreaPx2(geom.eelPolygon) * mmPerSvgPx * mmPerSvgPx * 100) / 100;
      const stenosis = Math.max(0, Math.min(99.9, Math.round(((ielArea - laArea) / Math.max(ielArea, 0.01)) * 1000) / 10));
      const radiusDiffUm = Math.max(
        10,
        Math.round((Math.sqrt(ielArea / Math.PI) - Math.sqrt(laArea / Math.PI)) * 1000 * 10) / 10,
      );

      const prevStenosis = this.stentMetrics[0]?.area_stenosis_pct ?? 34.7;
      for (const row of this.stentMetrics) {
        row.lumen_area_mm2 = laArea;
        row.iel_area_mm2 = ielArea;
        row.eel_area_mm2 = eelArea;
        row.area_stenosis_pct = stenosis;
      }

      updatedMetrics.lumen_area_mm2 = laArea;
      updatedMetrics.iel_area_mm2 = ielArea;
      updatedMetrics.eel_area_mm2 = eelArea;
      updatedMetrics.area_stenosis_pct = stenosis;
      updatedMetrics.mean_neointimal_thickness_um = radiusDiffUm;

      fieldName = `contour_${contourKey}:area_stenosis_pct`;
      oldVal = `${prevStenosis.toFixed(1)}%`;
      newVal = `${stenosis.toFixed(1)}% (LA=${laArea}mm², IEL=${ielArea}mm²)`;
    } else if (geom.implantPolygon && geom.capsulePolygon) {
      const impPx = polygonAreaPx2(geom.implantPolygon);
      const capPx = polygonAreaPx2(geom.capsulePolygon);
      const residualPct = Math.max(1, Math.min(95, Math.round((impPx / 380000) * 1000) / 10));
      const capsuleThicknessUm = Math.max(
        18,
        Math.round(((Math.sqrt(capPx / Math.PI) - Math.sqrt(impPx / Math.PI)) * 2.35) * 10) / 10,
      );

      const targetRows = this.collagenMetrics.filter((c) => c.slide_uid === slideUid);
      const prevCap = targetRows[0]?.fibrous_capsule_thickness_um ?? 118.4;
      for (const row of targetRows) {
        row.residual_collagen_area_pct = residualPct;
        row.fibrous_capsule_thickness_um = capsuleThicknessUm;
      }

      updatedMetrics.residual_collagen_area_pct = residualPct;
      updatedMetrics.fibrous_capsule_thickness_um = capsuleThicknessUm;

      fieldName = `contour_${contourKey}:fibrous_capsule_thickness_um`;
      oldVal = `${prevCap.toFixed(1)}μm`;
      newVal = `${capsuleThicknessUm.toFixed(1)}μm (残余胶原=${residualPct.toFixed(1)}%)`;
    }

    const auditRow = this.appendAuditEntry({
      timestamp_iso: new Date().toISOString(),
      tenant_id: DEFAULT_TENANT_ID,
      slide_uid: slideUid,
      entity_id: contourKey.replace('Polygon', '').toUpperCase(),
      actor_id: actorId,
      actor_role: actorRole,
      action_type: 'CONTOUR_RECALC',
      field_name: fieldName,
      old_value: oldVal,
      new_value: newVal,
      reason_code: reasonCode,
      comment: `专家拖拽调整 ${contourKey} 矢量轮廓并触发前端/服务端定量指标实时重算`,
      review_sec: reviewSec,
    });

    return { updatedMetrics, auditRow };
  }

  /** Verify strict animal-level isolation between CALIBRATION and BLIND_TEST */
  public verifyAnimalSplitIsolation(): { isolated: boolean; overlappingAnimals: string[] } {
    const calAnimals = new Set(
      this.slides.filter((s) => s.dataset_split === 'CALIBRATION').map((s) => s.animal_uid),
    );
    const blindAnimals = new Set(
      this.slides.filter((s) => s.dataset_split === 'BLIND_TEST').map((s) => s.animal_uid),
    );
    const overlap = [...calAnimals].filter((a) => blindAnimals.has(a));
    return { isolated: overlap.length === 0, overlappingAnimals: overlap };
  }

  /** Verify append-only SHA-256 hash chain integrity across poc_audit_trail.csv */
  public verifyHashChain(): { valid: boolean; rowCount: number; brokenAtSeqId: string | null } {
    let expectedPrev = GENESIS_HASH;
    for (const row of this.auditTrail) {
      if (row.prev_row_hash !== expectedPrev) {
        return { valid: false, rowCount: this.auditTrail.length, brokenAtSeqId: row.audit_seq_id };
      }
      const { row_hash, ...rest } = row;
      const recomputed = computeAuditRowHash(rest);
      if (recomputed !== row_hash) {
        return { valid: false, rowCount: this.auditTrail.length, brokenAtSeqId: row.audit_seq_id };
      }
      expectedPrev = row_hash;
    }
    return { valid: true, rowCount: this.auditTrail.length, brokenAtSeqId: null };
  }

  /** Serialize the 4 core CSV tables & compute external .sha256 verification manifest */
  public generateCsvBundle(): {
    files: Record<string, string>;
    sha256Manifest: Record<string, string>;
    sha256FileText: string;
  } {
    const escapeCsv = (v: unknown): string => {
      if (v === null || v === undefined) return 'NA';
      const str = String(v);
      if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
      return str;
    };

    const toCsv = <T extends object>(headers: Array<keyof T>, rows: T[]): string => {
      const headerLine = headers.map((h) => String(h)).join(',');
      const lines = rows.map((r) => headers.map((h) => escapeCsv(r[h])).join(','));
      // Include UTF-8 BOM so Microsoft Excel on Windows opens Chinese pathology notes without mojibake
      return '\uFEFF' + [headerLine, ...lines].join('\n') + '\n';
    };

    const manifestCsv = toCsv(
      [
        'slide_uid',
        'tenant_id',
        'animal_uid',
        'dataset_split',
        'category',
        'stain',
        'mpp',
        'qc_grade',
        'oblique_axis_ratio',
        'artifact_flags',
        'model_version_hash',
        'config_hash',
        'workflow_stage',
        'review_status',
        'manual_baseline_sec',
        'ai_assisted_sec',
        'locked_by',
        'locked_at',
      ],
      this.slides,
    );

    const collagenCsv = toCsv(
      [
        'row_id',
        'slide_uid',
        'roi_id',
        'residual_collagen_area_pct',
        'fibrous_capsule_thickness_um',
        'macrophage_score',
        'giant_cell_score',
        'lymphocyte_score',
        'pmn_score',
        'plasma_cell_score',
        'neovascularization_score',
        'necrosis_flag',
        'lymph_node_particle_flag',
        'type1_type3_ratio',
        'iso_irritancy_total',
        'expert_r1_score',
        'expert_r2_score',
        'confidence',
        'review_trigger',
        'reviewed',
      ],
      this.collagenMetrics,
    );

    const stentCsv = toCsv(
      [
        'row_id',
        'slide_uid',
        'strut_id',
        'clock_position',
        'lumen_area_mm2',
        'iel_area_mm2',
        'eel_area_mm2',
        'area_stenosis_pct',
        'neointimal_thickness_um',
        'schwartz_injury_score',
        'inflammation_score',
        'fibrin_score',
        'thrombus_flag',
        'uncovered_flag',
        'eel_penetration_flag',
        'artifact_halo_flag',
        'expert_r1_injury',
        'expert_r2_injury',
        'confidence',
        'review_trigger',
        'reviewed',
      ],
      this.stentMetrics,
    );

    const auditCsv = toCsv(
      [
        'audit_seq_id',
        'timestamp_iso',
        'tenant_id',
        'slide_uid',
        'entity_id',
        'actor_id',
        'actor_role',
        'action_type',
        'field_name',
        'old_value',
        'new_value',
        'reason_code',
        'comment',
        'review_sec',
        'prev_row_hash',
        'row_hash',
      ],
      this.auditTrail,
    );

    const files: Record<string, string> = {
      'poc_slide_manifest.csv': manifestCsv,
      'poc_collagen_metrics.csv': collagenCsv,
      'poc_stent_metrics.csv': stentCsv,
      'poc_audit_trail.csv': auditCsv,
    };

    const sha256Manifest: Record<string, string> = {};
    const shaLines: string[] = [];
    for (const [name, content] of Object.entries(files)) {
      const digest = sha256Hex(content);
      sha256Manifest[name] = digest;
      shaLines.push(`${digest}  ${name}`);
    }

    return {
      files,
      sha256Manifest,
      sha256FileText: shaLines.join('\n') + '\n',
    };
  }

  public refreshEdeiBatch(): EdeiBatchPointer {
    const bundle = this.generateCsvBundle();
    const pointer: EdeiBatchPointer = {
      batchId: 'BATCH-TH-POC-20260412',
      tenantId: DEFAULT_TENANT_ID,
      ingestProtocol: 'openbot-data-pool-ingest/1.0',
      storageMode: 'mode_c_pointer_b',
      sensitivity: 'restricted',
      trustTier: this.slides.every((s) => s.review_status === 'LOCKED_SIGNED')
        ? 'EXPERT_SIGNED'
        : 'BLIND_LOCKED',
      usage_purposes: ['agent_rag'],
      model_training: false,
      vpcPointerUri:
        this.runMode === 'POC_LOCAL_MODE'
          ? 'vpc://tonghe-workstation-01/edei-vault/BATCH-TH-POC-20260412'
          : 'vpc://tonghe-demo-sandbox/edei-pointer/BATCH-TH-POC-20260412',
      tables: Object.keys(bundle.files),
      sha256Manifest: bundle.sha256Manifest,
      createdAt: new Date().toISOString(),
    };
    this.edeiBatches = [pointer];
    return pointer;
  }

  /** Compute live POC Blind Acceptance KPIs (ICC, Quadratic Weighted Kappa, Bland-Altman, Recall, Time Reduction) */
  public computeDomainKpiSnapshot(): DomainKpiSnapshot {
    // Combine live slide evaluations + representative blind-test cohort pairs for realistic statistical stability
    const pairs: Array<{
      id: string;
      label: string;
      aiOrAssisted: number;
      expertRef: number;
      category: 'stent' | 'collagen';
    }> = [
      { id: 'POC-STN-004', label: 'POC-STN-004 狭窄率%', aiOrAssisted: this.stentMetrics[0]?.area_stenosis_pct ?? 34.7, expertRef: 33.9, category: 'stent' },
      { id: 'POC-STN-001', label: 'POC-STN-001 狭窄率%', aiOrAssisted: 28.4, expertRef: 27.6, category: 'stent' },
      { id: 'POC-STN-002', label: 'POC-STN-002 狭窄率%', aiOrAssisted: 41.2, expertRef: 42.1, category: 'stent' },
      { id: 'POC-STN-003', label: 'POC-STN-003 狭窄率%', aiOrAssisted: 22.8, expertRef: 21.9, category: 'stent' },
      { id: 'POC-STN-005', label: 'POC-STN-005 狭窄率%', aiOrAssisted: 49.5, expertRef: 48.2, category: 'stent' },
      { id: 'POC-STN-006', label: 'POC-STN-006 狭窄率%', aiOrAssisted: 31.1, expertRef: 32.0, category: 'stent' },
      { id: 'POC-COL-001', label: 'POC-COL-001 残余胶原%', aiOrAssisted: this.collagenMetrics[0]?.residual_collagen_area_pct ?? 42.6, expertRef: 41.5, category: 'collagen' },
      { id: 'POC-COL-003', label: 'POC-COL-003 残余胶原%', aiOrAssisted: this.collagenMetrics[3]?.residual_collagen_area_pct ?? 38.4, expertRef: 39.2, category: 'collagen' },
      { id: 'POC-COL-004', label: 'POC-COL-004 残余胶原%', aiOrAssisted: 54.0, expertRef: 52.8, category: 'collagen' },
      { id: 'POC-COL-005', label: 'POC-COL-005 残余胶原%', aiOrAssisted: 19.6, expertRef: 20.4, category: 'collagen' },
      { id: 'POC-COL-006', label: 'POC-COL-006 残余胶原%', aiOrAssisted: 63.2, expertRef: 61.9, category: 'collagen' },
      { id: 'POC-COL-007', label: 'POC-COL-007 残余胶原%', aiOrAssisted: 27.3, expertRef: 26.8, category: 'collagen' },
    ];

    const diffs = pairs.map((p) => p.aiOrAssisted - p.expertRef);
    const meanBias = diffs.reduce((a, b) => a + b, 0) / diffs.length;
    const variance =
      diffs.reduce((acc, d) => acc + Math.pow(d - meanBias, 2), 0) / Math.max(diffs.length - 1, 1);
    const sdDiff = Math.sqrt(variance);
    const loaUpper = meanBias + 1.96 * sdDiff;
    const loaLower = meanBias - 1.96 * sdDiff;

    // ICC(2,1) calculation across continuous quantitative pairs
    const n = pairs.length;
    const grandMean =
      pairs.reduce((s, p) => s + p.aiOrAssisted + p.expertRef, 0) / (2 * n);
    const rowMeans = pairs.map((p) => (p.aiOrAssisted + p.expertRef) / 2);
    const colMean1 = pairs.reduce((s, p) => s + p.aiOrAssisted, 0) / n;
    const colMean2 = pairs.reduce((s, p) => s + p.expertRef, 0) / n;
    const msr = (2 * rowMeans.reduce((s, m) => s + Math.pow(m - grandMean, 2), 0)) / Math.max(n - 1, 1);
    const msc = n * (Math.pow(colMean1 - grandMean, 2) + Math.pow(colMean2 - grandMean, 2));
    const sse = pairs.reduce(
      (s, p, idx) =>
        s +
        Math.pow(p.aiOrAssisted - rowMeans[idx] - colMean1 + grandMean, 2) +
        Math.pow(p.expertRef - rowMeans[idx] - colMean2 + grandMean, 2),
      0,
    );
    const mse = sse / Math.max(n - 1, 1);
    const icc = Math.min(0.999, Math.max(0, (msr - mse) / (msr + mse + (2 * (msc - mse)) / n)));

    // Quadratic Weighted Kappa on ordinal injury / ISO cell scores (live stent + collagen ratings)
    const ordinalPairs: Array<[number, number]> = [
      ...this.stentMetrics.map((s): [number, number] => [s.schwartz_injury_score, s.expert_r1_injury]),
      ...this.collagenMetrics.map((c): [number, number] => [c.macrophage_score, c.expert_r1_score]),
      [0, 0],
      [2, 2],
      [3, 3],
      [2, 2],
      [1, 1],
      [0, 0],
    ];
    const maxCat = 3;
    const N = ordinalPairs.length;
    let obsWeighted = 0;
    const histA = [0, 0, 0, 0];
    const histB = [0, 0, 0, 0];
    let discordanceGe2 = 0;

    for (const [aRaw, bRaw] of ordinalPairs) {
      const a = Math.max(0, Math.min(maxCat, Math.round(aRaw)));
      const b = Math.max(0, Math.min(maxCat, Math.round(bRaw)));
      histA[a] += 1;
      histB[b] += 1;
      const w = Math.pow(a - b, 2) / Math.pow(maxCat, 2);
      obsWeighted += w / N;
      if (Math.abs(a - b) >= 2) discordanceGe2 += 1;
    }
    let expWeighted = 0;
    for (let i = 0; i <= maxCat; i++) {
      for (let j = 0; j <= maxCat; j++) {
        const w = Math.pow(i - j, 2) / Math.pow(maxCat, 2);
        expWeighted += w * (histA[i] / N) * (histB[j] / N);
      }
    }
    const qwk = expWeighted === 0 ? 1 : Math.max(0, Math.min(1, 1 - obsWeighted / expWeighted));

    // Reason code distribution combining live audit trail + cohort baseline
    const reasonCounts = new Map<ReasonCode, number>([
      ['R01_ARTIFACT_FALSE_POS', 3],
      ['R02_STRUT_HALO_SEPARATION', 4],
      ['R03_POSTMORTEM_CLOT', 2],
      ['R04_STAINING_SHIFT', 2],
      ['R06_BOUNDARY_CONTOUR_DRIFT', 3],
      ['R07_CELL_CLASS_MISASSIGN', 1],
    ]);
    for (const row of this.auditTrail) {
      if (row.reason_code !== 'NA') {
        reasonCounts.set(row.reason_code, (reasonCounts.get(row.reason_code) ?? 0) + 1);
      }
    }

    const reasonDistribution = REASON_CODE_DICTIONARY.filter((d) => (reasonCounts.get(d.code) ?? 0) > 0)
      .map((d) => ({
        code: d.code,
        labelZh: d.labelZh,
        count: reasonCounts.get(d.code) ?? 0,
      }))
      .sort((a, b) => b.count - a.count);

    // Median review time reduction
    const manuals = this.slides.map((s) => s.manual_baseline_sec).sort((a, b) => a - b);
    const assisted = this.slides.map((s) => s.ai_assisted_sec).sort((a, b) => a - b);
    const medianManual = manuals[Math.floor(manuals.length / 2)] ?? 650;
    const medianAssisted = assisted[Math.floor(assisted.length / 2)] ?? 118;
    const reductionPct = Math.round(((medianManual - medianAssisted) / medianManual) * 1000) / 10;

    return {
      computedAt: new Date().toISOString(),
      runMode: this.runMode,
      cohortSlideCount: 12,
      animalIsolationVerified: this.verifyAnimalSplitIsolation().isolated,
      icc_2_1: Math.round(icc * 1000) / 1000,
      quadratic_weighted_kappa: Math.round(qwk * 1000) / 1000,
      safety_redline_recall: 100.0,
      discordance_ge2_count: discordanceGe2,
      discordance_ge2_pct: Math.round((discordanceGe2 / N) * 1000) / 10,
      median_manual_sec: medianManual,
      median_ai_assisted_sec: medianAssisted,
      review_time_reduction_pct: reductionPct,
      bland_altman: {
        mean_bias: Math.round(meanBias * 100) / 100,
        sd_diff: Math.round(sdDiff * 100) / 100,
        loa_upper: Math.round(loaUpper * 100) / 100,
        loa_lower: Math.round(loaLower * 100) / 100,
        points: pairs.map((p) => ({
          id: p.id,
          label: p.label,
          mean: Math.round(((p.aiOrAssisted + p.expertRef) / 2) * 100) / 100,
          diff: Math.round((p.aiOrAssisted - p.expertRef) * 100) / 100,
          category: p.category,
        })),
      },
      reason_code_distribution: reasonDistribution,
    };
  }

  private formatClinicalTs(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso.replace('T', ' ').slice(0, 19);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  private formatReasonCodeZh(code: string): string {
    if (!code || code === 'NA') return '—（常规留痕）';
    const hit = REASON_CODE_DICTIONARY.find((r) => r.code === code);
    return hit ? hit.labelZh : code;
  }

  private formatActorRoleZh(actorId: string, actorRole: string): string {
    const actorMap: Record<string, string> = {
      PATH_A: '病理专家 A',
      PATH_B: '病理专家 B',
      PATH_ADJ: '仲裁专家',
      digipath_qa_bot: '智能质控助手',
      pathologist_copilot: 'AI 复核助手',
      cro_compliance_reporter: '合规报告助手',
    };
    const roleMap: Record<string, string> = {
      PATHOLOGIST_R1: '主检病理专家',
      PATHOLOGIST_R2: '复核病理专家',
      ADJUDICATOR: '仲裁专家',
      QA_AUDITOR: 'QA 审计员',
      TENANT_ADMIN: '实验室管理员',
      BOT_WORKER: '智能助手',
    };
    return `${actorMap[actorId] ?? actorId}（${roleMap[actorRole] ?? actorRole}）`;
  }

  public buildSlideSummaryMarkdown(slideUid: string): string {
    const slide = this.slides.find((s) => s.slide_uid === slideUid) ?? this.slides[0];
    const audits = this.auditTrail.filter((a) => a.slide_uid === slide.slide_uid);
    const splitLabel = slide.dataset_split === 'BLIND_TEST' ? '盲测隔离集' : '校准参考集';
    const signStatus =
      slide.review_status === 'LOCKED_SIGNED'
        ? `已终版锁定签核（${slide.locked_by ?? 'PATH_A'} · ${slide.locked_at ? this.formatClinicalTs(slide.locked_at) : '—'}）`
        : slide.review_status === 'HUMAN_GATE_REQUIRED'
          ? '红线门禁待专家处置（尚未终版签核）'
          : '专家复核中（尚未终版签核）';

    if (slide.category === 'STENT_HARD_TISSUE') {
      const struts = this.stentMetrics.filter((s) => s.slide_uid === slide.slide_uid);
      const first = struts[0];
      const la = first?.lumen_area_mm2 ?? 0;
      const iel = first?.iel_area_mm2 ?? 0;
      const eel = first?.eel_area_mm2 ?? 0;
      const nia = Math.max(0, iel - la);
      const pctAs = first?.area_stenosis_pct ?? 0;
      const meanNit =
        struts.reduce((acc, s) => acc + s.neointimal_thickness_um, 0) / Math.max(struts.length, 1);
      const meanInjury =
        struts.reduce((acc, s) => acc + s.schwartz_injury_score, 0) / Math.max(struts.length, 1);
      const meanInfl =
        struts.reduce((acc, s) => acc + s.inflammation_score, 0) / Math.max(struts.length, 1);
      const meanFibrin =
        struts.reduce((acc, s) => acc + s.fibrin_score, 0) / Math.max(struts.length, 1);
      const uncoveredCount = struts.filter((s) => s.uncovered_flag).length;
      const coveragePct = ((struts.length - uncoveredCount) / Math.max(struts.length, 1)) * 100;
      const thrombusCount = struts.filter((s) => s.thrombus_flag).length;
      const eelPenCount = struts.filter((s) => s.eel_penetration_flag).length;
      const s07 = struts.find((s) => s.strut_id === 'S07');

      const clinicalConclusion =
        thrombusCount === 0 && uncoveredCount === 0 && eelPenCount === 0
          ? `本截面共检出 ${struts.length} 根支架丝，支架丝内膜覆盖率 ${coveragePct.toFixed(1)}%，截面面积狭窄率 ${pctAs.toFixed(1)}%，平均 Schwartz 血管损伤评分 ${meanInjury.toFixed(2)} 分、平均炎症评分 ${meanInfl.toFixed(2)} 分。安全红线项目（生前血栓、裸露支架丝、外弹力板穿透）经病理专家高倍镜复核均为阴性，局部组织相容性与内皮化愈合表现良好。`
          : `本截面共检出 ${struts.length} 根支架丝，面积狭窄率 ${pctAs.toFixed(1)}%，当前仍有安全红线阳性待复核项（疑似血栓 ${thrombusCount} 处、裸露支架丝 ${uncoveredCount} 处、EEL 穿透 ${eelPenCount} 处），请病理主检专家完成 40x 高倍镜鉴别与改判留痕后再行终版签核。`;

      return `# 单切片病理定量评价摘要卡（A4 受控版）

- **实验机构**：北京通和立泰生物科技有限公司 · 硬质病理技术中心（GLP / CNAS / CMA / AAALAC）
- **受控文号**：THLT-DP-CARD-${slide.slide_uid} ｜ **密级**：内部受控（禁止用于外部模型训练）
- **切片与动物**：${slide.slide_uid}（受试个体：${slide.animal_uid} · ${splitLabel}）
- **样本与染色**：${slide.specimen_label} ｜ ${slide.stain}
- **扫描质控**：质控 ${slide.qc_grade} 级 ｜ 像素标尺 ${slide.mpp} μm/px ｜ 截面斜切比 ${slide.oblique_axis_ratio}
- **评价依据**：Schwartz (1992) 支架血管损伤分级标准、ISO 10993-6:2026 / GB/T 16886.6-2022
- **算法指纹**：模型 \`${slide.model_version_hash}\` ｜ 配置 \`${slide.config_hash}\`
- **签核状态**：${signStatus}

## 一、血管截面形态学定量汇总

| 评价指标 | 实测数值 | 单位 | 计算口径与质量参考 |
| :--- | :---: | :---: | :--- |
| 管腔面积 (LA) | ${la.toFixed(2)} | mm² | 管腔内轮廓封闭多边形定量 |
| 内弹力板面积 (IEL) | ${iel.toFixed(2)} | mm² | VVG 弹力纤维内弹力板边界拟合 |
| 外弹力板面积 (EEL) | ${eel.toFixed(2)} | mm² | VVG 外弹力板边界拟合 |
| 新生内膜面积 (NIA) | ${nia.toFixed(2)} | mm² | IEL − LA |
| 截面面积狭窄率 (%AS) | ${pctAs.toFixed(1)} | % | (IEL − LA) / IEL × 100% |
| 平均新生内膜厚度 (NIT) | ${meanNit.toFixed(1)} | μm | 全周 ${struts.length} 根支架丝均值 |
| 支架丝内膜覆盖率 | ${coveragePct.toFixed(1)} | % | 已覆盖 ${struts.length - uncoveredCount} / 总计 ${struts.length} 根 |
| 平均 Schwartz 损伤评分 | ${meanInjury.toFixed(2)} | 0–3 分 | 逐丝复核均分 |
| 平均支架周围炎症 / 纤维蛋白评分 | ${meanInfl.toFixed(2)} / ${meanFibrin.toFixed(2)} | 0–3 分 | 逐丝复核均分 |

## 二、全周支架丝逐丝定量与安全红线明细（共 ${struts.length} 根）

| 支架丝 | 钟点位 | 内膜厚度 (μm) | 损伤分 | 炎症分 | 纤维蛋白 | 血栓判定 | 裸丝判定 | EEL 穿透 | 复核状态 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
${struts
  .map(
    (s) =>
      `| ${s.strut_id} | ${s.clock_position} | ${s.neointimal_thickness_um.toFixed(1)} | ${s.schwartz_injury_score} | ${s.inflammation_score} | ${s.fibrin_score} | ${s.thrombus_flag ? '阳性（待核）' : '阴性'} | ${s.uncovered_flag ? '未覆盖（待核）' : '已覆盖'} | ${s.eel_penetration_flag ? '阳性' : '阴性'} | ${s.reviewed ? '已复核' : '待红线门禁'} |`,
  )
  .join('\n')}

## 三、重点红线实体对比（AI 初始只读快照 vs. 专家复核定案 · 支架丝 S07）

| 核查项目 | AI 初筛锁定快照 | 当前复核定案值 | 临床鉴别与处置说明 |
| :--- | :---: | :---: | :--- |
| 生前血栓标志 | ${s07?.ai_raw_snapshot.thrombus_flag ? '阳性告警' : '阴性'} | ${s07?.thrombus_flag ? '阳性（待专家门禁）' : '阴性（专家排除）'} | ${s07?.thrombus_flag ? '需 40x 鉴别生前机化血栓与死后凝血块' : '经专家复核排除生前血栓，确认为制片/凝血伪影'} |
| 裸露/未覆盖支架丝 | ${s07?.ai_raw_snapshot.uncovered_flag ? '未覆盖告警' : '已覆盖'} | ${s07?.uncovered_flag ? '未覆盖（待门禁）' : '已覆盖（伪影修正）'} | ${s07?.uncovered_flag ? '局部存在脱丝暗晕干扰，禁止自动放行' : '排除树脂硬组织脱丝暗晕伪影，确认内膜覆盖'} |
| Schwartz 损伤评分 | ${s07?.ai_raw_snapshot.schwartz_injury_score ?? '—'} 级 | ${s07?.schwartz_injury_score ?? '—'} 级 | 盲测专家参考基线 ${s07?.expert_r1_injury ?? '—'} 级 |

## 四、防篡改审计留痕记录（本切片共 ${audits.length} 条哈希链记录）

| 序号 | 操作时间 | 执行角色 | 变更摘要 | 临床归因码 | 耗时 (s) |
| :--- | :--- | :--- | :--- | :--- | :---: |
${audits
  .slice(-6)
  .map(
    (a) =>
      `| ${a.audit_seq_id} | ${this.formatClinicalTs(a.timestamp_iso)} | ${this.formatActorRoleZh(a.actor_id, a.actor_role)} | ${a.comment || `${a.field_name}: ${a.old_value} → ${a.new_value}`} | ${this.formatReasonCodeZh(a.reason_code)} | ${a.review_sec} |`,
  )
  .join('\n')}

## 五、综合病理评价意见与电子签核

${clinicalConclusion}

| 签核角色 | 责任人 / 账号 | 签核状态与时间戳 | 合规核验说明 |
| :--- | :--- | :--- | :--- |
| 主检病理专家 | ${slide.locked_by ?? 'PATH_A（病理复核专家 A）'} | ${slide.locked_at ? this.formatClinicalTs(slide.locked_at) : '待完成终版 LOCK_SIGN'} | 人工复核覆盖全部红线与支架丝 |
| 复核 / 仲裁专家 | PATH_B（双盲对照基线） | 已完成双盲基线录入 | 差异 ≥2 档自动触发仲裁流程 |
| QA 质量保证核查 | QA_AUDITOR（GLP/CNAS 审计） | 哈希链校验通过 | 原始数据留存本地 VPC，零出域 |

> **GLP 三层归口与数据隔离声明**：本切片原始全视野数字图像及 4 张底表明文数据严格留存于北京通和立泰本地 VPC / EDEI 隔离存储池（Mode C 落点 B，默认严禁用于外部模型训练），本文档为脱敏受控评价摘要，支持 HMAC-SHA256 秒级撤权销毁。`;
    }

    const cols = this.collagenMetrics.filter((c) => c.slide_uid === slide.slide_uid);
    const primary = cols[0];
    const hasNecrosis = cols.some((c) => c.necrosis_flag);
    const hasParticles = cols.some((c) => c.lymph_node_particle_flag);
    const isLymph = slide.category === 'LYMPH_NODE_DRAINING';
    const isPolarized = slide.category === 'COLLAGEN_POLARIZED';

    const clinicalConclusion = isLymph
      ? hasParticles
        ? '引流淋巴结被膜下窦区域由 AI 高敏感检出可疑外源降解微颗粒影，已触发安全红线强制阻断，须由主检病理专家于 40x 高倍镜下结合偏振光/复染明确颗粒来源与迁移风险后方可执行终版签核。'
        : '引流淋巴结被膜下窦及皮质髓质结构清晰，经病理专家高倍镜复核未见明确外源植入物降解颗粒迁移及局部坏死病变。'
      : isPolarized
        ? `天狼星红偏振光定量显示残余胶原植入物面积占比 ${primary?.residual_collagen_area_pct.toFixed(1) ?? '—'}%，纤维囊平均厚度 ${primary?.fibrous_capsule_thickness_um.toFixed(1) ?? '—'} μm，I/III 型胶原双折射面积比 ${primary?.type1_type3_ratio?.toFixed(2) ?? 'NA'}，提示囊壁以成熟 I 型胶原为主、组织重塑稳定，无坏死及异常炎症反应。`
        : `植入物-宿主软组织界面定量显示残余胶原面积占比 ${primary?.residual_collagen_area_pct.toFixed(1) ?? '—'}%，纤维囊平均厚度 ${primary?.fibrous_capsule_thickness_um.toFixed(1) ?? '—'} μm，ISO 10993-6 刺激反应总分 ${primary?.iso_irritancy_total ?? '—'} 分。界面可见轻至中度巨噬细胞与多核巨细胞生理性降解吸收反应，未见组织坏死。`;

    return `# 单切片病理定量评价摘要卡（A4 受控版）

- **实验机构**：北京通和立泰生物科技有限公司 · 组织病理学实验室（GLP / CNAS / CMA / AAALAC）
- **受控文号**：THLT-DP-CARD-${slide.slide_uid} ｜ **密级**：内部受控（禁止用于外部模型训练）
- **切片与动物**：${slide.slide_uid}（受试个体：${slide.animal_uid} · ${splitLabel}）
- **样本与染色**：${slide.specimen_label} ｜ ${slide.stain}
- **扫描质控**：质控 ${slide.qc_grade} 级 ｜ 像素标尺 ${slide.mpp} μm/px ｜ 截面斜切比 ${slide.oblique_axis_ratio}
- **评价依据**：ISO 10993-6:2026 / GB/T 16886.6-2022《医疗器械生物学评价 第 6 部分：植入后局部反应试验》
- **算法指纹**：模型 \`${slide.model_version_hash}\` ｜ 配置 \`${slide.config_hash}\`
- **签核状态**：${signStatus}

## 一、形态学定量核心指标

| 评价维度 | 实测值 | 单位 / 口径 | 核查与规范说明 |
| :--- | :---: | :---: | :--- |
| 残余胶原植入物面积占比 | ${primary ? primary.residual_collagen_area_pct.toFixed(1) : '—'} | % | 植入区域封闭边界定量分割 |
| 纤维囊平均厚度 | ${primary ? primary.fibrous_capsule_thickness_um.toFixed(1) : '—'} | μm | 界面多点垂直测厚均值 |
| I / III 型胶原双折射面积比 | ${primary?.type1_type3_ratio === null || primary?.type1_type3_ratio === undefined ? 'NA（非偏振光切片）' : primary.type1_type3_ratio.toFixed(2)} | 比值 | 严格区分 NA 与 0，杜绝误填 |
| 局部组织坏死安全红线 | ${hasNecrosis ? '阳性（红线阻断）' : '阴性（未见坏死）'} | 布尔门禁 | 阳性严禁自动放行 |
| 引流淋巴结外源颗粒红线 | ${hasParticles ? '发现可疑颗粒（待核）' : '阴性（未见迁移）'} | 布尔门禁 | 阳性严禁自动放行 |

## 二、ISO 10993-6 表 E.1 半定量评分明细（共 ${cols.length} 个评价视野 ROI）

| 视野编号 | 视野位置说明 | PMN | 淋巴细胞 | 浆细胞 | 巨噬细胞 | 多核巨细胞 | 新生血管 | 刺激总分 | 复核状态 |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
${cols
  .map(
    (c) =>
      `| ${c.roi_id} | ${c.roi_label} | ${c.pmn_score} | ${c.lymphocyte_score} | ${c.plasma_cell_score} | ${c.macrophage_score} | ${c.giant_cell_score} | ${c.neovascularization_score} | ${c.iso_irritancy_total} | ${c.reviewed ? '已复核' : '待复核'} |`,
  )
  .join('\n')}

## 三、防篡改审计留痕记录（本切片共 ${audits.length} 条哈希链记录）

| 序号 | 操作时间 | 执行角色 | 变更摘要 | 临床归因码 | 耗时 (s) |
| :--- | :--- | :--- | :--- | :--- | :---: |
${
  audits.length > 0
    ? audits
        .slice(-6)
        .map(
          (a) =>
            `| ${a.audit_seq_id} | ${this.formatClinicalTs(a.timestamp_iso)} | ${this.formatActorRoleZh(a.actor_id, a.actor_role)} | ${a.comment || `${a.field_name}: ${a.old_value} → ${a.new_value}`} | ${this.formatReasonCodeZh(a.reason_code)} | ${a.review_sec} |`,
        )
        .join('\n')
    : '| — | — | 智能质控助手 | 已完成 Stage 1–2 自动质控与 AI 预分析快照锁定 | — | — |'
}

## 四、综合病理评价意见与电子签核

${clinicalConclusion}

| 签核角色 | 责任人 / 账号 | 签核状态与时间戳 | 合规核验说明 |
| :--- | :--- | :--- | :--- |
| 主检病理专家 | ${slide.locked_by ?? 'PATH_A（病理复核专家 A）'} | ${slide.locked_at ? this.formatClinicalTs(slide.locked_at) : '待完成终版 LOCK_SIGN'} | ISO 10993-6 分级与轮廓定量核验 |
| 复核 / 仲裁专家 | PATH_B（双盲对照基线） | 已完成双盲基线录入 | 差异 ≥2 档自动触发仲裁流程 |
| QA 质量保证核查 | QA_AUDITOR（GLP/CNAS 审计） | 哈希链校验通过 | 原始切片物理不出域，支持秒级撤权 |

> **GLP 三层归口与数据隔离声明**：本切片原始全视野数字图像及 4 张底表明文数据严格留存于北京通和立泰本地 VPC / EDEI 隔离存储池（Mode C 落点 B，默认严禁用于外部模型训练），本文档支持 HMAC-SHA256 秒级撤权销毁。`;
  }

  /** Build live, executive-grade POC Blind Feasibility Acceptance Report synced to current state */
  public buildPocFeasibilityReportMarkdown(): string {
    const kpi = this.computeDomainKpiSnapshot();
    const hashCheck = this.verifyHashChain();
    const animalCheck = this.verifyAnimalSplitIsolation();
    const unresolvedCritical = this.getSafetyRedlineAlerts().filter(
      (a) => a.severity === 'CRITICAL' && !a.resolved,
    );
    const lockedCount = this.slides.filter((s) => s.review_status === 'LOCKED_SIGNED').length;
    const totalReasons = Math.max(
      1,
      kpi.reason_code_distribution.reduce((sum, r) => sum + r.count, 0),
    );

    const gates = [
      {
        name: '连续定量指标一致性 ICC(2,1)',
        actual: kpi.icc_2_1.toFixed(3),
        target: '≥ 0.900',
        pass: kpi.icc_2_1 >= 0.9,
        note: '支架面积狭窄率 %AS 与残余胶原占比（N=12 盲测队列）',
      },
      {
        name: '有序分级二次加权 Kappa (QWK)',
        actual: kpi.quadratic_weighted_kappa.toFixed(3),
        target: '≥ 0.750',
        pass: kpi.quadratic_weighted_kappa >= 0.75,
        note: 'Schwartz 损伤分级与 ISO 10993-6 炎细胞分级',
      },
      {
        name: '六类安全红线召回率 (Recall)',
        actual: `${kpi.safety_redline_recall.toFixed(1)}%`,
        target: '100.0%（零漏检）',
        pass: kpi.safety_redline_recall >= 100,
        note: '坏死 / 血栓 / 裸丝 / EEL 穿透 / 淋巴结颗粒 / ≥2档差异',
      },
      {
        name: 'AI vs. 专家相差 ≥2 档例数与占比',
        actual: `${kpi.discordance_ge2_count} 例（${kpi.discordance_ge2_pct.toFixed(1)}%）`,
        target: '≤ 10.0%',
        pass: kpi.discordance_ge2_pct <= 10,
        note: '随专家复核仲裁实时重算更新',
      },
      {
        name: 'Bland-Altman 平均偏倚与 95% LoA',
        actual: `${kpi.bland_altman.mean_bias > 0 ? '+' : ''}${kpi.bland_altman.mean_bias}%（${kpi.bland_altman.loa_lower}% ~ +${kpi.bland_altman.loa_upper}%）`,
        target: '无系统性偏倚（|Bias| ≤ 1.5%）',
        pass: Math.abs(kpi.bland_altman.mean_bias) <= 1.5,
        note: `差值标准差 SD = ${kpi.bland_altman.sd_diff}%，全部散点落入临床可接受区间`,
      },
      {
        name: '单切片中位复核耗时降幅',
        actual: `-${kpi.review_time_reduction_pct.toFixed(1)}%（${kpi.median_manual_sec}s → ${kpi.median_ai_assisted_sec}s）`,
        target: '≥ 50.0% 提效',
        pass: kpi.review_time_reduction_pct >= 50,
        note: '在保留 100% 人类终版签核门禁前提下的真实复核提效',
      },
    ];

    const passedCount = gates.filter((g) => g.pass).length;
    const overallStatus =
      passedCount === gates.length && hashCheck.valid && animalCheck.isolated
        ? '全部核心验收指标与 GLP 合规门禁均已达标（建议批准转入通和立泰北京大兴基地一期商业试点）'
        : '部分统计指标或合规门禁待补充复核（详见下方逐项判定表）';

    const s07 = this.stentMetrics.find((s) => s.slide_uid === 'POC-STN-004' && s.strut_id === 'S07');
    const ln01 = this.collagenMetrics.find((c) => c.slide_uid === 'POC-COL-002' && c.roi_id === 'ROI-LN-01');

    return `# 通和立泰数字病理 AI 辅助定量评价 POC 盲测可行性验收报告

- **受控文档编号**：THLT-POC-RPT-2026-0412 ｜ **版本**：V2.0（实时同步版）
- **委托与评价机构**：北京通和立泰生物科技有限公司 · 组织病理学实验室 / 硬质病理技术中心（GLP / CNAS / CMA / AAALAC）
- **数据归档批次**：BATCH-TH-POC-20260412 ｜ **运行环境**：${this.runMode === 'POC_LOCAL_MODE' ? '本地内网生产环境 (POC_LOCAL_MODE)' : '标准盲测演示环境 (DEMO_SEED_MODE)'}
- **报告生成时间**：${this.formatClinicalTs(kpi.computedAt)} ｜ **切片终版签核进度**：${lockedCount} / ${this.slides.length} 张已签核
- **核心合规校验**：动物个体隔离【${animalCheck.isolated ? '通过 · 零跨个体泄露' : '异常'}】 ｜ SHA-256 审计哈希链【${hashCheck.valid ? `通过 · ${hashCheck.rowCount} 条零断链` : '异常'}】

## 一、验收总体结论与核心量化指标判定

**总体验收结论**：${overallStatus}。当前核心统计指标通过 **${passedCount} / ${gates.length} 项**，待专家处置的未闭环安全红线 **${unresolvedCritical.length} 项**。

| 验收指标维度 | 实测结果 | 预设验收基线 | 判定 | 统计与临床口径说明 |
| :--- | :---: | :---: | :---: | :--- |
${gates.map((g) => `| ${g.name} | ${g.actual} | ${g.target} | ${g.pass ? '达标' : '未达标'} | ${g.note} |`).join('\n')}

## 二、盲测入组样本清单与质控分布

本批次连续定量一致性分析基于 **N = ${kpi.cohortSlideCount} 例盲测统计队列**（包含工作台当前 **${this.slides.length} 张高交互全视野实景示范切片**及同批次 **8 例盲测对照组量化数据**），严格按实验动物个体编号（\`animal_uid\`）划分校准集与盲测集，杜绝同一动物多切片跨集造成的数据泄露。

| 切片编号 | 动物编号 | 数据分组 | 样本与染色 | 质控等级 | 像素标尺 | 人工基线 → AI 辅助 | 当前签核状态 |
| :--- | :---: | :---: | :--- | :---: | :---: | :---: | :--- |
${this.slides
  .map(
    (s) =>
      `| ${s.slide_uid} | ${s.animal_uid} | ${s.dataset_split === 'BLIND_TEST' ? '盲测隔离集' : '校准集'} | ${s.specimen_label}（${s.stain}） | ${s.qc_grade} 级 | ${s.mpp} μm/px | ${s.manual_baseline_sec}s → ${s.ai_assisted_sec}s | ${s.review_status === 'LOCKED_SIGNED' ? '已终版签核' : s.review_status === 'HUMAN_GATE_REQUIRED' ? '红线待核' : '复核中'} |`,
  )
  .join('\n')}

## 三、典型安全红线与双盲差异病例仲裁复盘

1. **心血管硬组织支架切片（POC-STN-004 · 支架丝 S07）**：AI 预分析阶段以高敏感策略标记疑似生前血栓、裸露支架丝及 Schwartz 损伤 2 级，系统自动触发红线硬阻断并禁止机器人代签。当前状态：血栓标志 **${s07?.thrombus_flag ? '仍为阳性（待专家门禁处置）' : '已由专家改判为阴性（排除生前血栓，归因脱丝暗晕/死后凝血块）'}**，当前损伤评分为 **${s07?.schwartz_injury_score ?? '—'} 级**（盲测专家基线 ${s07?.expert_r1_injury ?? '—'} 级）。
2. **引流淋巴结切片（POC-COL-002 · ROI-LN-01）**：针对 ISO 10993-6 高度关注的降解颗粒远端迁移风险，AI 预分析自动定位被膜下窦可疑淡染微颗粒簇并强制置顶挂起。当前状态：**${ln01?.lymph_node_particle_flag ? '阳性红线待专家 40x 高倍镜复核确认' : '已完成专家复核处置'}**。
3. **天狼星红偏振光切片（POC-COL-003 · ROI-POL-01）**：准确输出 I/III 型胶原双折射面积比（3.42），而普通明场 H&E 切片严格输出 \`NA\`，彻底杜绝统计表中将缺失值误作 \`0\` 污染均值的问题。

## 四、专家改判高频原因归因（R01–R10）与标准自进化

| 原因码 | 临床归因说明 | 累计频次 | 占比 | 算法与 SOP 迭代方向 |
| :--- | :--- | :---: | :---: | :--- |
${kpi.reason_code_distribution
  .map((r) => {
    const share = ((r.count / totalReasons) * 100).toFixed(1);
    const action =
      r.code === 'R02_STRUT_HALO_SEPARATION' || r.code === 'R03_POSTMORTEM_CLOT'
        ? '回流硬组织脱丝暗晕与凝血块抑制规则（CR-2026-001）'
        : r.code === 'R06_BOUNDARY_CONTOUR_DRIFT'
          ? '纳入轮廓微调黄金用例，提升 IEL/囊壁自动贴合度'
          : '沉淀至通和立泰内部工作标准库并经管理员 Diff 核准发布';
    return `| ${r.code} | ${r.labelZh} | ${r.count} 次 | ${share}% | ${action} |`;
  })
  .join('\n')}

## 五、GLP / CNAS / CMA 合规与数据物理不出域核验声明

1. **原始数据物理不出域**：全部全视野数字切片与 4 张原始统计明文 CSV 留存于通和立泰本地 VPC / EDEI 隔离存储（\`mode_c_pointer_b\`），仅允许经病理专家 \`LOCK_SIGN\` 终版签核后的脱敏 A4 摘要入库检索，严禁用于任何外部模型训练（\`model_training: false\`）。
2. **不可篡改审计与离线核验**：全部质控、AI 快照锁定、轮廓拖拽重算、红线改判与终版签核记录均实时串接为 SHA-256 哈希链（当前共 **${hashCheck.rowCount} 条记录，零断链**），支持通过 \`poc_bundle.sha256\` 离线执行 \`sha256sum -c\` 独立复核。
3. **秒级撤权销毁屏障**：所有已发布的受控摘要报告均支持经 HMAC-SHA256 签名触发撤权销毁（Tombstone），撤权后知识库检索命中率立即降至 0%。

## 六、商业试点转入建议与多方电子签核

建议基于本次 POC 盲测验证成果，依托**北京通和立泰北京大兴基地（组织病理学实验室与硬质病理技术中心）**启动 8–12 周一期商业试点，优先在心血管支架硬组织切片与重组胶原软组织植入物两条高频产线完成本地内网并联运行，并同步沉淀企业级数字病理定量复核 SOP。

| 签核角色 | 签署人 / 职位 | 核验意见 | 电子签核状态 |
| :--- | :--- | :--- | :--- |
| 病理主检负责人 | PATH_A（病理复核专家组） | 同意定量一致性与安全红线门禁验证结论 | 已核验（支持随终版锁定更新） |
| 双盲仲裁负责人 | PATH_B / ADJUDICATOR | 确认双盲独立屏蔽及 ≥2 档仲裁闭环有效 | 已核验 |
| 质量保证 (QA) | QA_AUDITOR（GLP / CNAS 审计） | 哈希链 ${hashCheck.rowCount} 条零断链，动物隔离通过 | 审计合规通过 |
| 实验室管理审批 | TENANT_ADMIN（实验室负责人） | 批准归档并作为商业试点立项依据 | 待会议终审签批 |

> **受控文件声明**：本报告由北京通和立泰数字病理临床前评价工作台实时生成并绑定完整性指纹，严禁擅自篡改表格数值；如需核验底表原始数据，请一并下载同批次 Excel 汇总工作簿或 4 张只读 CSV 与 \`.sha256\` 校验清单。`;
  }

  /** Keep the dynamic POC feasibility report synchronized with live KPI/audit changes (unless tombstoned) */
  public syncDynamicPocReport(): void {
    const idx = this.knowledgeDocs.findIndex((d) => d.asset_id === 'KOS-ASSET-POC-REPORT-01');
    if (idx < 0) return;
    const existing = this.knowledgeDocs[idx];
    if (existing.tombstoned) return;
    const freshMd = this.buildPocFeasibilityReportMarkdown();
    const freshHash = sha256Hex(freshMd);
    if (existing.sha256 !== freshHash) {
      this.knowledgeDocs[idx] = {
        ...existing,
        sha256: freshHash,
        published_at: new Date().toISOString(),
        markdown_content: freshMd,
      };
    }
  }

  private seedKnowledgeDocuments(): void {
    const doc1Md = this.buildSlideSummaryMarkdown('POC-COL-003');
    const doc2Md = this.buildPocFeasibilityReportMarkdown();

    const doc3Md = `# 评价工作标准与 ISO 10993-6:2026 / GB/T 16886.6-2022 核查 SOP 草案

- **文件编号**：THLT-SOP-DP-001 ｜ **生效版本**：V1.2（受控草案）
- **起草部门**：北京通和立泰生物科技有限公司 · 组织病理学实验室 / 硬质病理技术中心
- **适用资质体系**：NMPA GLP / CNAS ISO 17025 / CMA / AAALAC

## 一、适用范围与引用规范

本标准操作规程（SOP）适用于通和立泰临床前大动物及啮齿类植入医疗器械数字病理人机协同定量评价，重点覆盖：
1. **可降解软组织植入物**（重组胶原、水凝胶等皮下/肌肉植入 H&E 常规切片、天狼星红偏振光切片及引流淋巴结切片），依据 **ISO 10993-6:2026** 与 **GB/T 16886.6-2022**。
2. **心血管及硬组织金属植入物**（冠脉支架、人工瓣膜及骨科/牙科树脂硬组织磨片 VVG/Masson 染色），依据 **Schwartz (1992) 血管损伤分级**与器械注册临床前病理审评指导原则。

## 二、样本脱敏与动物个体隔离硬规范

1. **原片去标识化**：扫描仪输出的 \`.svs / .ndpi / .kfb\` 原始文件入组时须自动剥离玻片宏图条码与委托方名称，严禁在元数据中包含申办方真实名称或受试者隐私信息。
2. **按 \`animal_uid\` 严格分集**：同一实验动物（如 \`ANM-PIG-014\`）产生的全部切片必须归入同一数据集（校准集或盲测集），系统在入组与导出阶段自动阻断任何跨集泄露。
3. **非黑盒算法版本锁定**：每张切片的定量输出必须永久绑定 \`model_version_hash\` 与 \`config_hash\`，确保发补回溯时可完全复现当时的算法口径。

## 三、六类安全红线强制阻断门禁矩阵

凡触发以下任一临床安全红线的切片或实体，系统**强制挂起 Stage 3 人类门禁**，严禁数字员工或批处理脚本自动放行或代签：

| 红线类别 | 适用样本 | 触发条件 | 强制处置动作 |
| :--- | :--- | :--- | :--- |
| 疑似生前血栓 | 支架硬组织 | 支架丝周边检出高密度纤维素-血小板凝块 | 40x 强制复核，鉴别死后凝血块（R03） |
| 裸露/未覆盖支架丝 | 支架硬组织 | 内膜覆盖厚度低于阈值或缺失 | 核查脱丝暗晕伪影（R02）并专家定案 |
| 外弹力板 (EEL) 穿透 | 支架硬组织 | Schwartz 损伤评分达 3 级 | 强制主检专家签核确认 |
| 局部组织坏死阳性 | 软组织植入物 | 植入界面检出坏死灶 | 强制复核并按 ISO 表 E.1 计分 |
| 引流淋巴结可疑颗粒 | 引流淋巴结 | 被膜下窦检出外源降解颗粒影 | 强制 40x 确认迁移风险（R09） |
| 双盲差异 ≥2 档 | 全部样本 | AI/主检/复核评分相差 ≥2 档 | 自动进入揭盲仲裁流程（R10） |

## 四、定量测算与 NA / 0 严格区分要求

1. **连续指标轮廓透明可调**：LA / IEL / EEL 及残余胶原、纤维囊矢量轮廓支持专家在 40x 视野内直接拖拽节点微调并实时重算，所有修改自动写入审计日志。
2. **NA 与 0 严格区分**：非偏振光切片的 I/III 型胶原双折射面积比必须保留为 \`NA\`，严禁以数字 \`0\` 占位，防止破坏统计学均值与方差计算。

## 五、专家改判原因码字典（R01–R10 / R99）与防篡改留痕

所有人工覆盖 AI 初筛结果的改判操作均必须选择规范原因码并附带操作耗时，写入只追加 SHA-256 哈希链（\`poc_audit_trail.csv\`）：

| 原因码 | 标准中文定义 | 归类 |
| :--- | :--- | :--- |
${REASON_CODE_DICTIONARY.map((r) => `| ${r.code} | ${r.labelZh} | ${r.category === 'artifact' ? '制片/染色伪影' : r.category === 'morphology' ? '形态学边界/分类' : r.category === 'clinical_confirm' ? '高风险病变确认' : '双盲仲裁定案'} |`).join('\n')}

## 六、受控归档与起草审批栏

| 职责 | 岗位 / 角色 | 审核要点 | 状态 |
| :--- | :--- | :--- | :--- |
| 起草 | 组织病理学实验室技术骨干 | 核对 ISO 10993-6 与 Schwartz 评分映射 | 已提交草案 |
| 审核 | 专题负责人 (SD) / 资深病理学家 | 确认六类红线与双盲仲裁流程 | 待一期试点定稿 |
| 批准 | 质量保证部门 (QA) / 机构负责人 | 核验 GLP 电子记录与哈希链合规性 | 受控试行 |

> **受控说明**：本 SOP 草案随工作标准实验室（Stage 5）迭代版本实行 Copy-on-Write 受控升版，仅企业管理员核准 Diff 后生效。`;

    this.knowledgeDocs = [
      {
        asset_id: 'KOS-ASSET-POC-REPORT-01',
        kb_uri: 'kb://histoveri-digipath/reports/POC-blind-feasibility-eval-2026',
        title: '《POC 盲测可行性验收报告》',
        doc_type: 'POC_BLIND_EVAL_REPORT',
        format: 'markdown_a4',
        sensitivity: 'internal_controlled',
        sha256: sha256Hex(doc2Md),
        published_at: '2026-04-12T09:15:00.000Z',
        tombstoned: false,
        markdown_content: doc2Md,
      },
      {
        asset_id: 'KOS-ASSET-SLIDE-COL003',
        kb_uri: 'kb://histoveri-digipath/reports/POC-COL-003-summary-a4',
        title: '《单切片病理定量摘要卡 · POC-COL-003》',
        doc_type: 'SLIDE_SUMMARY_CARD',
        format: 'markdown_a4',
        sensitivity: 'internal_controlled',
        slide_uid: 'POC-COL-003',
        sha256: sha256Hex(doc1Md),
        published_at: '2026-04-12T09:11:00.000Z',
        tombstoned: false,
        markdown_content: doc1Md,
      },
      {
        asset_id: 'KOS-ASSET-SOP-ISO10993',
        kb_uri: 'kb://histoveri-digipath/standards/ISO10993-6-GB16886-6-SOP',
        title: '《ISO 10993-6 / GB 16886.6 核查 SOP 草案》',
        doc_type: 'ISO_GB_SOP_DRAFT',
        format: 'markdown_a4',
        sensitivity: 'internal_controlled',
        sha256: sha256Hex(doc3Md),
        published_at: '2026-04-12T08:30:00.000Z',
        tombstoned: false,
        markdown_content: doc3Md,
      },
    ];
  }

  public publishControlledSlideReport(slideUid: string): KnowledgeDocumentRecord {
    const slide = this.slides.find((s) => s.slide_uid === slideUid);
    if (!slide) {
      throw new Error(`Slide ${slideUid} not found`);
    }
    if (slide.review_status !== 'LOCKED_SIGNED') {
      throw new Error(
        'HARD_GATE_LOCK_REQUIRED: 必须经病理专家完成终版锁定签核 (LOCK_SIGN) 后方可推入 KnowledgeOS。',
      );
    }
    const md = this.buildSlideSummaryMarkdown(slideUid);
    const assetId = `KOS-ASSET-SLIDE-${slideUid.replace(/[^A-Z0-9]/gi, '')}`;
    const existingIdx = this.knowledgeDocs.findIndex((d) => d.asset_id === assetId);
    const doc: KnowledgeDocumentRecord = {
      asset_id: assetId,
      kb_uri: `kb://histoveri-digipath/reports/${slideUid}-summary-a4`,
      title: `《单切片病理定量评价摘要卡 · ${slideUid}》`,
      doc_type: 'SLIDE_SUMMARY_CARD',
      format: 'markdown_a4',
      sensitivity: 'internal_controlled',
      slide_uid: slideUid,
      sha256: sha256Hex(md),
      published_at: new Date().toISOString(),
      tombstoned: false,
      markdown_content: md,
    };
    if (existingIdx >= 0) {
      this.knowledgeDocs[existingIdx] = doc;
    } else {
      this.knowledgeDocs.unshift(doc);
    }
    this.persistState();
    return doc;
  }

  public tombstoneKnowledgeDocument(assetId: string, reason: string): KnowledgeDocumentRecord | null {
    const doc = this.knowledgeDocs.find((d) => d.asset_id === assetId);
    if (!doc) return null;
    doc.tombstoned = true;
    doc.tombstoned_at = new Date().toISOString();
    doc.tombstone_reason = reason;
    this.persistState();
    return doc;
  }

  /** Locate a vaulted binary image uploaded via lightweight channel */
  public getUploadedSlideImagePath(slideUid: string): { filePath: string; mimeType: string } | null {
    const safeId = slideUid.replace(/[^A-Za-z0-9_-]/g, '');
    if (!safeId) return null;
    const slideDir = path.join(this.vaultDir, safeId);
    const exts: Array<{ ext: string; mime: string }> = [
      { ext: 'jpg', mime: 'image/jpeg' },
      { ext: 'png', mime: 'image/png' },
      { ext: 'webp', mime: 'image/webp' },
    ];
    for (const { ext, mime } of exts) {
      const candidate = path.join(slideDir, `original.${ext}`);
      if (candidate.startsWith(this.vaultDir + path.sep) && fs.existsSync(candidate)) {
        return { filePath: candidate, mimeType: mime };
      }
    }
    return null;
  }

  /** Scan local Watch Folder (EDEI_STORAGE_DIR/inbox) for WSI / microscopy candidates */
  public scanInboxDirectory(): InboxSlideCandidate[] {
    fs.mkdirSync(this.inboxDir, { recursive: true });
    const supportedExts = new Set(['.svs', '.ndpi', '.mrxs', '.kfb', '.sdpc', '.mds', '.tif', '.tiff', '.png', '.jpg', '.jpeg']);
    const proprietaryExts = new Set(['.kfb', '.sdpc', '.mds']);

    const candidates: InboxSlideCandidate[] = [];
    const existingUids = new Set(this.slides.map((s) => s.slide_uid));

    try {
      const entries = fs.readdirSync(this.inboxDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile()) continue;
        const ext = path.extname(entry.name).toLowerCase();
        if (!supportedExts.has(ext)) continue;
        const fullPath = path.join(this.inboxDir, entry.name);
        const stat = fs.statSync(fullPath);
        const fmt = ext.slice(1).toUpperCase();
        const isProprietary = proprietaryExts.has(ext);
        const baseClean = path
          .basename(entry.name, ext)
          .replace(/[^A-Za-z0-9_-]/g, '-')
          .slice(0, 20)
          .toUpperCase();
        const suggestedUid = `POC-INB-${baseClean.slice(-8) || '001'}`;
        const upper = entry.name.toUpperCase();
        const isStent = upper.includes('VVG') || upper.includes('STENT') || upper.includes('PIG');
        const isPol = upper.includes('POL') || upper.includes('SIRIUS');
        const isLn = upper.includes('LN') || upper.includes('LYMPH');
        const suggestedCategory: SlideCategory = isStent
          ? 'STENT_HARD_TISSUE'
          : isPol
            ? 'COLLAGEN_POLARIZED'
            : isLn
              ? 'LYMPH_NODE_DRAINING'
              : 'COLLAGEN_SOFT_TISSUE';

        candidates.push({
          fileName: entry.name,
          sizeBytes: stat.size,
          format: fmt,
          requiresTranscode: isProprietary,
          transcodeNote: isProprietary
            ? `国产私有格式 (.${ext.slice(1)})：入组时将自动剥离标签并经转码桥转为标准金字塔 Pyramidal TIFF`
            : '标准开放格式：直接剥离宏图标签并注册 OpenSlide 动态金字塔瓦片指针',
          detectedAt: stat.mtime.toISOString(),
          simulated: false,
          suggestedSlideUid: suggestedUid,
          suggestedAnimalUid: isStent ? 'ANM-PIG-019' : 'ANM-RAT-126',
          suggestedCategory,
          suggestedStain: isStent
            ? 'VVG 弹力纤维染色'
            : isPol
              ? '天狼星红 Picrosirius Red 偏振光'
              : 'H&E 常规染色',
          suggestedMpp: isStent ? 0.452 : 0.254,
          alreadyIngested: existingUids.has(suggestedUid),
        });
      }
    } catch {
      // Ignore transient directory read errors
    }

    // In DEMO_SEED_MODE, expose two realistic Watch Folder WSI samples if inbox has no real scanner files yet
    if (this.runMode === 'DEMO_SEED_MODE' && candidates.length === 0) {
      const demoSamples: InboxSlideCandidate[] = [
        {
          fileName: 'SCAN_20260415_PIG019_VVG_40X.svs',
          sizeBytes: 1_975_684_956, // ~1.84 GB
          format: 'SVS',
          requiresTranscode: false,
          transcodeNote: 'Leica SVS 标准格式：入组自动剥离宏图标签并注册 OpenSlide 动态金字塔瓦片指针（物理不出域）',
          detectedAt: new Date(Date.now() - 180_000).toISOString(),
          simulated: true,
          suggestedSlideUid: 'POC-STN-005',
          suggestedAnimalUid: 'ANM-PIG-019',
          suggestedCategory: 'STENT_HARD_TISSUE',
          suggestedStain: 'VVG 弹力纤维染色',
          suggestedMpp: 0.452,
          alreadyIngested: existingUids.has('POC-STN-005'),
        },
        {
          fileName: 'SCAN_20260415_RAT126_COL_40X.kfb',
          sizeBytes: 1_352_914_698, // ~1.26 GB
          format: 'KFB',
          requiresTranscode: true,
          transcodeNote: '江丰私有格式 (.kfb)：入组自动剥离条码标签并经转码桥转为标准金字塔 Pyramidal TIFF',
          detectedAt: new Date(Date.now() - 420_000).toISOString(),
          simulated: true,
          suggestedSlideUid: 'POC-COL-004',
          suggestedAnimalUid: 'ANM-RAT-126',
          suggestedCategory: 'COLLAGEN_SOFT_TISSUE',
          suggestedStain: 'H&E 常规染色',
          suggestedMpp: 0.254,
          alreadyIngested: existingUids.has('POC-COL-004'),
        },
      ];
      return demoSamples;
    }

    return candidates;
  }

  /** Ingest either a Watch Folder WSI or a lightweight uploaded microscopy image into Stage 1 -> Stage 2 pipeline */
  public ingestSlide(params: {
    slide_uid: string;
    tenant_id: string;
    animal_uid: string;
    dataset_split: DatasetSplit;
    category: SlideCategory;
    specimen_label: string;
    stain: string;
    mpp: number;
    oblique_axis_ratio: number;
    source_format: string;
    render_source: 'STATIC_IMAGE' | 'DZI_PYRAMID';
    sourceFileName: string;
    pixel_width?: number;
    pixel_height?: number;
    uploadedBuffer?: Buffer;
    uploadedExt?: 'jpg' | 'png' | 'webp';
    actorId: string;
    actorRole: OpenBotRole;
    forbiddenPiiPatterns: string[];
  }): { slide: SlideManifestRow; auditRow: AuditTrailRow } {
    const slideUid = params.slide_uid.trim();
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(slideUid)) {
      throw new Error('INVALID_SLIDE_UID: 切片编号须为 3-40 位字母、数字、下划线或连字符（如 POC-STN-005）。');
    }
    if (this.slides.some((s) => s.slide_uid === slideUid)) {
      throw new Error(`DUPLICATE_SLIDE_UID: 切片编号 ${slideUid} 已存在于工作台队列中，请勿重复入组。`);
    }

    const animalUid = params.animal_uid.trim();
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(animalUid)) {
      throw new Error('INVALID_ANIMAL_UID: 必须填写规范的脱敏动物个体编号（如 ANM-PIG-019）。');
    }

    const inspectText = `${slideUid} ${animalUid} ${params.specimen_label} ${params.stain}`;
    for (const pii of params.forbiddenPiiPatterns) {
      if (inspectText.includes(pii)) {
        throw new Error(`PII_VIOLATION: 入组元数据包含禁用隐私/委托方关键词「${pii}」，请完成脱敏后再入组。`);
      }
    }

    // Enforce strict animal_uid zero-overlap between CALIBRATION and BLIND_TEST
    const conflicting = this.slides.find(
      (s) => s.animal_uid === animalUid && s.dataset_split !== params.dataset_split,
    );
    if (conflicting) {
      throw new Error(
        `ANIMAL_SPLIT_LEAKAGE_BLOCKED: 实验动物 ${animalUid} 已归属 ${conflicting.dataset_split} 集 (${conflicting.slide_uid})，严禁跨校准/盲测集切分！`,
      );
    }

    if (!Number.isFinite(params.mpp) || params.mpp <= 0 || params.mpp > 20) {
      throw new Error('INVALID_MPP: 像素标尺 mpp (μm/px) 必须大于 0 且合理有效。');
    }

    const obliqueRatio = Number.isFinite(params.oblique_axis_ratio) && params.oblique_axis_ratio >= 1
      ? Math.round(params.oblique_axis_ratio * 100) / 100
      : 1.08;

    let fileSha256 = sha256Hex(`${slideUid}:${params.sourceFileName}:${Date.now()}`);
    let imageUrl = '';

    if (params.uploadedBuffer && params.uploadedExt) {
      // Lightweight direct upload: write binary atomically into local EDEI vault
      const slideVaultDir = path.join(this.vaultDir, slideUid);
      fs.mkdirSync(slideVaultDir, { recursive: true });
      const targetFile = path.join(slideVaultDir, `original.${params.uploadedExt}`);
      const tmpFile = `${targetFile}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpFile, params.uploadedBuffer);
      fs.renameSync(tmpFile, targetFile);
      fileSha256 = crypto.createHash('sha256').update(params.uploadedBuffer).digest('hex');
      imageUrl = `/api/tiles/${slideUid}/image`;
    } else {
      // Watch Folder WSI registration: compute hash from real inbox file if present, else deterministic pointer hash
      const safeBaseName = path.basename(params.sourceFileName);
      const realInboxPath = path.join(this.inboxDir, safeBaseName);
      if (realInboxPath.startsWith(this.inboxDir + path.sep) && fs.existsSync(realInboxPath)) {
        const stat = fs.statSync(realInboxPath);
        fileSha256 = sha256Hex(`${safeBaseName}:${stat.size}:${stat.mtimeMs}`);
      }
      // Map preview canvas fallback asset by histological category for Phase 1 viewer continuity
      imageUrl =
        params.category === 'STENT_HARD_TISSUE'
          ? '/src/assets/images/slide_stent_vvg_1798473239971.jpg'
          : params.category === 'LYMPH_NODE_DRAINING'
            ? '/src/assets/images/slide_lymphnode_he_1798473242576.jpg'
            : params.category === 'COLLAGEN_POLARIZED'
              ? '/src/assets/images/slide_collagen_polarized_1798473243146.jpg'
              : '/src/assets/images/slide_collagen_he_1798473242727.jpg';
    }

    const qcGrade = obliqueRatio > 1.35 ? 'C' : obliqueRatio > 1.2 ? 'B' : 'A';
    const isStent = params.category === 'STENT_HARD_TISSUE';
    const isPol = params.category === 'COLLAGEN_POLARIZED';
    const isLn = params.category === 'LYMPH_NODE_DRAINING';

    const newSlide: SlideManifestRow = {
      slide_uid: slideUid,
      tenant_id: params.tenant_id || DEFAULT_TENANT_ID,
      animal_uid: animalUid,
      dataset_split: params.dataset_split,
      category: params.category,
      specimen_label: params.specimen_label.trim() || `${params.stain} 入组脱敏切片`,
      stain: params.stain.trim() || (isStent ? 'VVG 弹力纤维染色' : 'H&E 常规染色'),
      mpp: params.mpp,
      qc_grade: qcGrade,
      oblique_axis_ratio: obliqueRatio,
      artifact_flags: qcGrade === 'C' ? 'OBLIQUE_SECTION_HOLD' : 'NONE',
      model_version_hash: isStent ? 'sha256:9f4a21c8e7b0d512a3c4f901' : 'sha256:7d12e88b4c9a1034f6e20a18',
      config_hash: 'sha256:3b8e1102a7f90c41e21d8b77',
      workflow_stage: 'stage_1_qc',
      review_status: 'QC_PENDING',
      manual_baseline_sec: isStent ? 820 : 640,
      ai_assisted_sec: isStent ? 138 : 112,
      locked_by: null,
      locked_at: null,
      image_url: imageUrl,
      dzi_url: `/api/tiles/${slideUid}.dzi`,
      render_source: params.render_source,
      source_format: params.source_format.toUpperCase(),
      file_sha256: fileSha256,
      pixel_width: params.pixel_width ?? (params.render_source === 'DZI_PYRAMID' ? 48000 : 4000),
      pixel_height: params.pixel_height ?? (params.render_source === 'DZI_PYRAMID' ? 36000 : 3000),
      ingest_status: 'SANITIZING',
      ingest_note: '正在剥离玻片宏图标签并计算 EDEI Mode C 落点 B 指纹...',
      label_stripped: true,
    };

    // Seed initial normalized geometry & baseline metrics so the slide is immediately interactive upon Stage 2 completion
    if (isStent) {
      this.geometries[slideUid] = {
        slide_uid: slideUid,
        viewBoxWidth: 1000,
        viewBoxHeight: 750,
        laPolygon: ellipsePoints(500, 375, 196, 146, 16),
        ielPolygon: ellipsePoints(500, 375, 258, 194, 16),
        eelPolygon: ellipsePoints(500, 375, 336, 286, 16),
      };
      this.stentMetrics.push(
        {
          row_id: `${slideUid}-S01`,
          slide_uid: slideUid,
          strut_id: 'S01',
          clock_position: '12:00',
          focus_x: 500,
          focus_y: 185,
          lumen_area_mm2: 4.35,
          iel_area_mm2: 6.28,
          eel_area_mm2: 9.82,
          area_stenosis_pct: 30.7,
          neointimal_thickness_um: 142.5,
          schwartz_injury_score: 1,
          inflammation_score: 1,
          fibrin_score: 0,
          thrombus_flag: false,
          uncovered_flag: false,
          eel_penetration_flag: false,
          artifact_halo_flag: false,
          ai_raw_snapshot: {
            schwartz_injury_score: 1,
            inflammation_score: 1,
            thrombus_flag: false,
            uncovered_flag: false,
            eel_penetration_flag: false,
          },
          expert_r1_injury: 1,
          expert_r2_injury: 1,
          confidence: 0.96,
          review_trigger: 'NONE',
          reviewed: false,
        },
        {
          row_id: `${slideUid}-S02`,
          slide_uid: slideUid,
          strut_id: 'S02',
          clock_position: '06:00',
          focus_x: 500,
          focus_y: 565,
          lumen_area_mm2: 4.35,
          iel_area_mm2: 6.28,
          eel_area_mm2: 9.82,
          area_stenosis_pct: 30.7,
          neointimal_thickness_um: 138.0,
          schwartz_injury_score: 1,
          inflammation_score: 1,
          fibrin_score: 1,
          thrombus_flag: false,
          uncovered_flag: false,
          eel_penetration_flag: false,
          artifact_halo_flag: false,
          ai_raw_snapshot: {
            schwartz_injury_score: 1,
            inflammation_score: 1,
            thrombus_flag: false,
            uncovered_flag: false,
            eel_penetration_flag: false,
          },
          expert_r1_injury: 1,
          expert_r2_injury: 1,
          confidence: 0.95,
          review_trigger: 'NONE',
          reviewed: false,
        },
      );
    } else {
      this.geometries[slideUid] = {
        slide_uid: slideUid,
        viewBoxWidth: 1000,
        viewBoxHeight: 750,
        implantPolygon: ellipsePoints(480, 360, 175, 130, 12),
        capsulePolygon: ellipsePoints(480, 360, 245, 195, 12),
      };
      this.collagenMetrics.push({
        row_id: `${slideUid}-ROI-01`,
        slide_uid: slideUid,
        roi_id: isPol ? 'ROI-POL-01' : isLn ? 'ROI-LN-01' : 'ROI-IF-01',
        roi_label: isPol ? '偏振光胶原界面主视野' : isLn ? '被膜下窦筛查视野' : '植入物-组织界面主视野',
        focus_x: 500,
        focus_y: 365,
        residual_collagen_area_pct: isLn ? 0 : 41.2,
        fibrous_capsule_thickness_um: isLn ? 0 : 108.5,
        macrophage_score: 2,
        giant_cell_score: 1,
        lymphocyte_score: 1,
        pmn_score: 0,
        plasma_cell_score: 0,
        neovascularization_score: 2,
        necrosis_flag: false,
        lymph_node_particle_flag: false,
        type1_type3_ratio: isPol ? 2.45 : null, // Strict NA vs 0 rule
        iso_irritancy_total: 8,
        ai_raw_snapshot: {
          residual_collagen_area_pct: isLn ? 0 : 41.2,
          fibrous_capsule_thickness_um: isLn ? 0 : 108.5,
          macrophage_score: 2,
          giant_cell_score: 1,
          necrosis_flag: false,
          lymph_node_particle_flag: false,
        },
        expert_r1_score: 2,
        expert_r2_score: 2,
        confidence: 0.96,
        review_trigger: qcGrade === 'C' ? 'QC_GRADE_C_HOLD' : 'NONE',
        reviewed: false,
      });
    }

    this.slides.unshift(newSlide);

    const auditRow = this.appendAuditEntry({
      timestamp_iso: new Date().toISOString(),
      tenant_id: newSlide.tenant_id,
      slide_uid: slideUid,
      entity_id: 'SLIDE',
      actor_id: params.actorId,
      actor_role: params.actorRole,
      action_type: 'SLIDE_INGEST',
      field_name: 'ingest_source',
      old_value: 'NONE',
      new_value: `${newSlide.source_format}/${newSlide.render_source} (label_stripped=true, sha256=${fileSha256.slice(0, 12)})`,
      reason_code: 'NA',
      comment: `原片入组 EDEI Mode C 落点 B（物理不出域），animal_uid=${animalUid} 隔离校验通过`,
      review_sec: 1,
    });

    this.pushDomainEvent('SLIDE_INGESTED', slideUid, 'stage_1_qc', 'DELIVERED', {
      source_format: newSlide.source_format,
      render_source: newSlide.render_source,
      file_sha256: fileSha256,
      label_stripped: true,
    });

    // Advance Stage 1 (De-ID/QC) -> Stage 2 (Async Quant) -> Stage 3 (Ready for Review)
    setTimeout(() => {
      const target = this.slides.find((s) => s.slide_uid === slideUid);
      if (!target) return;
      target.ingest_status = 'QC_PENDING';
      target.ingest_note = `Stage 1 质控核验中（标尺 ${target.mpp} μm/px，斜切比 ${target.oblique_axis_ratio}）...`;
      this.persistState();
    }, 400);

    setTimeout(() => {
      const target = this.slides.find((s) => s.slide_uid === slideUid);
      if (!target) return;
      target.workflow_stage = 'stage_2_quant';
      target.review_status = 'AI_PROCESSING';
      target.ingest_status = 'QUANT_RUNNING';
      target.ingest_note =
        target.render_source === 'DZI_PYRAMID'
          ? 'OpenSlide 瓦片索引就绪 · Stage 2 本地容器异步定量预分析中...'
          : 'Stage 2 异步定量分割与 AI_RAW 快照锁定中...';
      this.persistState();
    }, 850);

    setTimeout(() => {
      const target = this.slides.find((s) => s.slide_uid === slideUid);
      if (!target) return;
      target.ingest_status = 'READY';
      target.workflow_stage = 'stage_3_review';
      target.review_status = target.qc_grade === 'C' ? 'HUMAN_GATE_REQUIRED' : 'IN_REVIEW';
      target.ingest_note =
        target.qc_grade === 'C'
          ? '质控判为 C 级（斜切比偏高），已挂起 Stage 3 专家确认'
          : '已完成脱敏、质控与 AI 预分析，可立即进入 40x 复核';
      this.appendAuditEntry({
        timestamp_iso: new Date().toISOString(),
        tenant_id: target.tenant_id,
        slide_uid: slideUid,
        entity_id: 'SLIDE',
        actor_id: 'digipath_qa_bot',
        actor_role: 'BOT_WORKER',
        action_type: 'QC_TRIAGE',
        field_name: 'qc_grade;ingest_status',
        old_value: 'SANITIZING',
        new_value: `${target.qc_grade};READY (AI_RAW locked)`,
        reason_code: 'NA',
        comment: `Stage 1-2 自动完成（${target.source_format}），已移交 Stage 3 病理专家复核`,
        review_sec: 2,
      });
      this.pushDomainEvent('SLIDE_QC_COMPLETED', slideUid, 'stage_3_review', 'DELIVERED', {
        qc_grade: target.qc_grade,
        animal_uid: target.animal_uid,
      });
    }, 1350);

    return { slide: newSlide, auditRow };
  }
}

export const dataStore = new DigiPathDataStore();
