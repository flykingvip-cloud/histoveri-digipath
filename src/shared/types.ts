export type PluginRunMode = 'DEMO_SEED_MODE' | 'POC_LOCAL_MODE';

export type OpenBotRole =
  | 'PATHOLOGIST_R1'
  | 'PATHOLOGIST_R2'
  | 'ADJUDICATOR'
  | 'QA_AUDITOR'
  | 'EXTERNAL_SPONSOR'
  | 'BOT_WORKER'
  | 'TENANT_ADMIN';

export interface OpenBotAssertion {
  tenantId: string;
  principalId: string;
  displayName: string;
  roles: OpenBotRole[];
  appAccessEnabled: boolean;
  iat: number;
  exp: number;
}

export type WorkflowStageId =
  | 'stage_1_qc'
  | 'stage_2_quant'
  | 'stage_3_review'
  | 'stage_4_report'
  | 'stage_5_feedback';

export type QcGrade = 'A' | 'B' | 'C';
export type DatasetSplit = 'CALIBRATION' | 'BLIND_TEST';
export type SlideCategory = 'STENT_HARD_TISSUE' | 'COLLAGEN_SOFT_TISSUE' | 'LYMPH_NODE_DRAINING' | 'COLLAGEN_POLARIZED';
export type ReviewStatus =
  | 'QC_PENDING'
  | 'AI_PROCESSING'
  | 'HUMAN_GATE_REQUIRED'
  | 'IN_REVIEW'
  | 'LOCKED_SIGNED';

export type ReasonCode =
  | 'R01_ARTIFACT_FALSE_POS'
  | 'R02_STRUT_HALO_SEPARATION'
  | 'R03_POSTMORTEM_CLOT'
  | 'R04_STAINING_SHIFT'
  | 'R05_OBLIQUE_SECTION_BIAS'
  | 'R06_BOUNDARY_CONTOUR_DRIFT'
  | 'R07_CELL_CLASS_MISASSIGN'
  | 'R08_NECROSIS_CONFIRMED'
  | 'R09_FOREIGN_PARTICLE_CONFIRMED'
  | 'R10_INTER_RATER_ADJUDICATION'
  | 'R99_OTHER_SPECIFIED';

export interface ReasonCodeMeta {
  code: ReasonCode;
  labelZh: string;
  category: 'artifact' | 'morphology' | 'clinical_confirm' | 'adjudication';
}

export const REASON_CODE_DICTIONARY: ReasonCodeMeta[] = [
  { code: 'R01_ARTIFACT_FALSE_POS', labelZh: 'R01 · 制片伪影致假阳性误检', category: 'artifact' },
  { code: 'R02_STRUT_HALO_SEPARATION', labelZh: 'R02 · 支架脱丝暗晕/树脂分离伪影', category: 'artifact' },
  { code: 'R03_POSTMORTEM_CLOT', labelZh: 'R03 · 死后凝血块（非生前机化血栓）', category: 'morphology' },
  { code: 'R04_STAINING_SHIFT', labelZh: 'R04 · 染色批次色偏导致分割误差', category: 'artifact' },
  { code: 'R05_OBLIQUE_SECTION_BIAS', labelZh: 'R05 · 斜切截面畸变修正', category: 'artifact' },
  { code: 'R06_BOUNDARY_CONTOUR_DRIFT', labelZh: 'R06 · 轮廓边界微调（LA/IEL/EEL/囊壁）', category: 'morphology' },
  { code: 'R07_CELL_CLASS_MISASSIGN', labelZh: 'R07 · 炎性细胞亚型重分类', category: 'morphology' },
  { code: 'R08_NECROSIS_CONFIRMED', labelZh: 'R08 · 专家确认坏死/高风险病变阳性', category: 'clinical_confirm' },
  { code: 'R09_FOREIGN_PARTICLE_CONFIRMED', labelZh: 'R09 · 确认外源植入物降解颗粒迁移', category: 'clinical_confirm' },
  { code: 'R10_INTER_RATER_ADJUDICATION', labelZh: 'R10 · 双盲 ≥2 档差异仲裁定案', category: 'adjudication' },
  { code: 'R99_OTHER_SPECIFIED', labelZh: 'R99 · 其他原因（需在备注栏说明）', category: 'adjudication' },
];

export interface Point2D {
  x: number;
  y: number;
}

export interface SafetyRedlineAlert {
  id: string;
  slide_uid: string;
  entity_id: string;
  flag_type:
    | 'THROMBUS'
    | 'UNCOVERED_STRUT'
    | 'EEL_PENETRATION'
    | 'NECROSIS'
    | 'LYMPH_NODE_PARTICLES'
    | 'DISCORDANCE_GE_2';
  severity: 'CRITICAL' | 'WARNING';
  title: string;
  detail: string;
  resolved: boolean;
  resolution_note?: string;
  focus_x: number;
  focus_y: number;
  focus_zoom: number;
}

export type SlideRenderSource = 'STATIC_IMAGE' | 'DZI_PYRAMID';
export type SlideIngestStatus = 'SANITIZING' | 'QC_PENDING' | 'QUANT_RUNNING' | 'READY' | 'FAILED';

/** Table 1: poc_slide_manifest.csv */
export interface SlideManifestRow {
  slide_uid: string;
  tenant_id: string;
  animal_uid: string;
  dataset_split: DatasetSplit;
  category: SlideCategory;
  specimen_label: string;
  stain: string;
  mpp: number; // microns per pixel
  qc_grade: QcGrade;
  oblique_axis_ratio: number;
  artifact_flags: string;
  model_version_hash: string;
  config_hash: string;
  workflow_stage: WorkflowStageId;
  review_status: ReviewStatus;
  manual_baseline_sec: number;
  ai_assisted_sec: number;
  locked_by: string | null;
  locked_at: string | null;
  image_url: string;
  dzi_url: string;
  render_source?: SlideRenderSource;
  source_format?: string;
  file_sha256?: string;
  pixel_width?: number;
  pixel_height?: number;
  ingest_status?: SlideIngestStatus;
  ingest_note?: string;
  label_stripped?: boolean;
}

export interface InboxSlideCandidate {
  fileName: string;
  sizeBytes: number;
  format: string;
  requiresTranscode: boolean;
  transcodeNote: string;
  detectedAt: string;
  simulated: boolean;
  suggestedSlideUid: string;
  suggestedAnimalUid: string;
  suggestedCategory: SlideCategory;
  suggestedStain: string;
  suggestedMpp: number;
  alreadyIngested: boolean;
}

/** Table 2: poc_collagen_metrics.csv */
export interface CollagenMetricRow {
  row_id: string;
  slide_uid: string;
  roi_id: string;
  roi_label: string;
  focus_x: number;
  focus_y: number;
  residual_collagen_area_pct: number;
  fibrous_capsule_thickness_um: number;
  macrophage_score: number; // 0-4 ISO 10993-6
  giant_cell_score: number; // 0-4
  lymphocyte_score: number; // 0-4
  pmn_score: number; // 0-4
  plasma_cell_score: number; // 0-4
  neovascularization_score: number; // 0-4
  necrosis_flag: boolean;
  lymph_node_particle_flag: boolean;
  type1_type3_ratio: number | null; // NA -> null, distinct from 0
  iso_irritancy_total: number;
  ai_raw_snapshot: {
    residual_collagen_area_pct: number;
    fibrous_capsule_thickness_um: number;
    macrophage_score: number;
    giant_cell_score: number;
    necrosis_flag: boolean;
    lymph_node_particle_flag: boolean;
  };
  expert_r1_score: number;
  expert_r2_score: number;
  confidence: number;
  review_trigger: string;
  reviewed: boolean;
}

/** Table 3: poc_stent_metrics.csv */
export interface StentMetricRow {
  row_id: string;
  slide_uid: string;
  strut_id: string; // S01..S10
  clock_position: string;
  focus_x: number;
  focus_y: number;
  lumen_area_mm2: number;
  iel_area_mm2: number;
  eel_area_mm2: number;
  area_stenosis_pct: number;
  neointimal_thickness_um: number;
  schwartz_injury_score: number; // 0-3
  inflammation_score: number; // 0-3
  fibrin_score: number; // 0-3
  thrombus_flag: boolean;
  uncovered_flag: boolean;
  eel_penetration_flag: boolean;
  artifact_halo_flag: boolean;
  ai_raw_snapshot: {
    schwartz_injury_score: number;
    inflammation_score: number;
    thrombus_flag: boolean;
    uncovered_flag: boolean;
    eel_penetration_flag: boolean;
  };
  expert_r1_injury: number;
  expert_r2_injury: number;
  confidence: number;
  review_trigger: string;
  reviewed: boolean;
}

/** Table 4: poc_audit_trail.csv (Append-Only Hash Chain) */
export interface AuditTrailRow {
  audit_seq_id: string;
  timestamp_iso: string;
  tenant_id: string;
  slide_uid: string;
  entity_id: string;
  actor_id: string;
  actor_role: OpenBotRole;
  action_type:
    | 'SLIDE_INGEST'
    | 'QC_TRIAGE'
    | 'AI_SNAPSHOT_LOCK'
    | 'CONFIRM'
    | 'ADJUDICATE_OVERRIDE'
    | 'CONTOUR_RECALC'
    | 'LOCK_SIGN'
    | 'DLQ_REPLAY'
    | 'FEEDBACK_RELAY';
  field_name: string;
  old_value: string;
  new_value: string;
  reason_code: ReasonCode | 'NA';
  comment: string;
  review_sec: number;
  prev_row_hash: string;
  row_hash: string;
}

export interface SlideGeometry {
  slide_uid: string;
  viewBoxWidth: number;
  viewBoxHeight: number;
  laPolygon?: Point2D[];
  ielPolygon?: Point2D[];
  eelPolygon?: Point2D[];
  implantPolygon?: Point2D[];
  capsulePolygon?: Point2D[];
  cellHotspots?: Array<{
    id: string;
    x: number;
    y: number;
    cellType: 'macrophage' | 'giant_cell' | 'lymphocyte' | 'pmn' | 'fibroblast';
    label: string;
  }>;
  artifactRegions?: Array<{
    id: string;
    x: number;
    y: number;
    rx: number;
    ry: number;
    label: string;
  }>;
  particleRegions?: Array<{
    id: string;
    x: number;
    y: number;
    r: number;
    label: string;
  }>;
}

export interface AsyncJobRecord {
  jobId: string;
  tenantId: string;
  runId: string;
  idempotencyKey: string;
  jobType: 'run_pathology_quant' | 'batch_recalc' | 'icc_kappa_stats' | 'export_sha256_bundle';
  slideUid?: string;
  status: 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';
  progressPct: number;
  createdAt: string;
  updatedAt: string;
  logs: string[];
  outputRef?: Record<string, unknown>;
}

export interface DomainEventRecord {
  eventId: string;
  cursor: number;
  tenantId: string;
  eventType: string;
  slideUid: string;
  stageId: WorkflowStageId;
  status: 'DELIVERED' | 'DEAD_LETTER' | 'REPLAYED';
  createdAt: string;
  payload: Record<string, unknown>;
}

export interface ChangeRequestRecord {
  id: string;
  tenantId: string;
  title: string;
  standardVersionFrom: string;
  standardVersionTo: string;
  proposedBy: string;
  createdAt: string;
  status: 'PENDING_ADMIN_DIFF' | 'APPROVED_COW' | 'REJECTED';
  diffSummary: Array<{
    path: string;
    before: string;
    after: string;
  }>;
  sandboxMetrics: {
    goldenCaseCount: number;
    falsePositiveReductionPct: number;
    safetyRecallPct: number;
    passed: boolean;
  };
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
}

export interface KnowledgeDocumentRecord {
  asset_id: string;
  kb_uri: string;
  title: string;
  doc_type: 'SLIDE_SUMMARY_CARD' | 'POC_BLIND_EVAL_REPORT' | 'ISO_GB_SOP_DRAFT';
  format: 'markdown_a4';
  sensitivity: 'internal_controlled';
  slide_uid?: string;
  sha256: string;
  published_at: string;
  tombstoned: boolean;
  tombstoned_at?: string;
  tombstone_reason?: string;
  markdown_content: string;
}

export interface EdeiBatchPointer {
  batchId: string;
  tenantId: string;
  ingestProtocol: 'openbot-data-pool-ingest/1.0';
  storageMode: 'mode_c_pointer_b';
  sensitivity: 'restricted';
  trustTier: 'CALIBRATION_DRAFT' | 'BLIND_LOCKED' | 'EXPERT_SIGNED';
  usage_purposes: ['agent_rag'];
  model_training: false;
  vpcPointerUri: string;
  tables: string[];
  sha256Manifest: Record<string, string>;
  createdAt: string;
}

export interface DomainKpiSnapshot {
  computedAt: string;
  runMode: PluginRunMode;
  cohortSlideCount: number;
  animalIsolationVerified: boolean;
  icc_2_1: number;
  quadratic_weighted_kappa: number;
  safety_redline_recall: number;
  discordance_ge2_count: number;
  discordance_ge2_pct: number;
  median_manual_sec: number;
  median_ai_assisted_sec: number;
  review_time_reduction_pct: number;
  bland_altman: {
    mean_bias: number;
    sd_diff: number;
    loa_upper: number;
    loa_lower: number;
    points: Array<{
      id: string;
      label: string;
      mean: number;
      diff: number;
      category: 'stent' | 'collagen';
    }>;
  };
  reason_code_distribution: Array<{
    code: ReasonCode;
    labelZh: string;
    count: number;
  }>;
}

export interface GateCheckResult {
  gateId: string;
  gateName: string;
  passed: boolean;
  checks: Array<{
    name: string;
    passed: boolean;
    detail: string;
  }>;
}
