import { REASON_CODE_DICTIONARY, type AuditTrailRow, type OpenBotRole } from '../shared/types';

/**
 * Clinical semantic presentation helpers.
 * Keeps 100% of backend APIs, MCP schemas, CSV exports, and SHA-256 hash chains intact,
 * while presenting natural clinical Chinese labels to pathologists, technicians, and QA reviewers.
 */

const ROLE_LABELS: Record<string, string> = {
  PATHOLOGIST_R1: '主检病理专家',
  PATHOLOGIST_R2: '复核病理专家',
  ADJUDICATOR: '仲裁病理专家',
  QA_AUDITOR: 'QA 质控审计员',
  TENANT_ADMIN: '实验室管理员',
  EXTERNAL_SPONSOR: '申办方只读访客',
  BOT_WORKER: '智能助手',
};

const ACTOR_LABELS: Record<string, string> = {
  PATH_A: '病理专家 A',
  PATH_B: '病理专家 B',
  PATH_ADJ: '仲裁专家',
  digipath_qa_bot: '智能质控助手',
  pathologist_copilot: 'AI 复核助手',
  cro_compliance_reporter: '合规报告助手',
  QA_01: 'QA 审计员',
  TENANT_ADMIN: '实验室管理员',
};

const FIELD_LABELS: Record<string, string> = {
  review_status: '复核状态',
  qc_grade: '质控评级',
  thrombus_flag: '血栓判定',
  uncovered_flag: '裸丝未覆盖',
  eel_penetration_flag: '外弹力板穿透',
  schwartz_injury_score: 'Schwartz 损伤',
  inflammation_score: '支架周围炎症',
  neointimal_thickness_um: '内膜覆盖厚度',
  necrosis_flag: '局部坏死',
  lymph_node_particle_flag: '淋巴结可疑颗粒',
  macrophage_score: '巨噬细胞评分',
  giant_cell_score: '多核巨细胞评分',
  slide_ingest: '原片入组',
  contour_recalc: '轮廓重算',
  laPolygon: '管腔内轮廓 (LA)',
  ielPolygon: '内弹力板轮廓 (IEL)',
  eelPolygon: '外弹力板轮廓 (EEL)',
  implantPolygon: '残余胶原边界',
  capsulePolygon: '纤维囊边界',
  kb_tombstone: '报告撤权',
  dlq_replay: '异常事件重放',
};

const VALUE_LABELS: Record<string, string> = {
  PENDING: '待判定',
  IN_REVIEW: '复核中',
  LOCKED_SIGNED: '已终版签核',
  LOCK_SIGN: '终版锁定签核',
  NA: '无',
  'true': '阳性',
  'false': '阴性',
  TRUE: '阳性',
  FALSE: '阴性',
  NONE: '无',
};

const ACTION_TYPE_LABELS: Record<AuditTrailRow['action_type'], string> = {
  QC_TRIAGE: '质控入组',
  AI_SNAPSHOT_LOCK: 'AI 预分析快照',
  SLIDE_INGEST: '原片入组',
  CONFIRM: '专家确认',
  ADJUDICATE_OVERRIDE: '专家改判',
  CONTOUR_RECALC: '轮廓微调重算',
  LOCK_SIGN: '终版签核锁定',
  FEEDBACK_RELAY: '纠偏样本回流',
  DLQ_REPLAY: '异常事件重放',
};

const STAIN_LABELS: Record<string, string> = {
  VVG_HardTissue: 'VVG 硬组织染色',
  HE: 'H&E 常规染色',
  Masson: 'Masson 三色染色',
  PicrosiriusRed_Polarized: '天狼星红偏振光染色',
};

const REASON_SHORT_MAP: Record<string, string> = {
  NA: '—',
  R01_ARTIFACT_FALSE_POS: 'R01 切片伪影误判',
  R02_STRUT_HALO_SEPARATION: 'R02 脱丝收缩暗晕',
  R03_POSTMORTEM_CLOT: 'R03 死后凝血块',
  R04_TANGENTIAL_OBLIQUE_CUT: 'R04 组织斜切变形',
  R05_STAIN_VARIANCE_POLARIZED: 'R05 染色/偏振偏差',
  R06_BOUNDARY_CONTOUR_DRIFT: 'R06 轮廓边界微调',
  R07_CELL_CLASS_MISASSIGN: 'R07 炎细胞归类修正',
  R08_DEGRADATION_INTERFACE_AMBIGUITY: 'R08 降解界面界定',
  R09_FOREIGN_PARTICLE_CONFIRMED: 'R09 确认外源微颗粒',
  R10_ADJUDICATION_CONSENSUS: 'R10 仲裁共识定级',
  R99_OTHER_SPECIFIED: 'R99 其他临床说明',
};

export function formatRoleZh(role: OpenBotRole | string): string {
  return ROLE_LABELS[role] ?? role;
}

export function formatActorZh(actorId: string, actorRole?: string): { primary: string; roleZh: string } {
  const mappedActor = ACTOR_LABELS[actorId] ?? actorId;
  const roleZh = actorRole ? formatRoleZh(actorRole) : '';
  return { primary: mappedActor, roleZh };
}

export function formatStainZh(stain: string): string {
  return STAIN_LABELS[stain] ?? stain;
}

export function formatEntityZh(entityId: string): string {
  if (entityId === 'SLIDE' || entityId === 'SLIDE_LOCK') return '整张切片';
  if (/^S\d{2}$/.test(entityId)) return `支架丝 ${entityId}`;
  if (entityId.startsWith('ROI-POL')) return `偏振光视野 ${entityId.replace('ROI-POL-', '')}`;
  if (entityId.startsWith('ROI-LN')) return `淋巴结视野 ${entityId.replace('ROI-LN-', '')}`;
  if (entityId.startsWith('ROI-')) return `评价视野 ${entityId.replace('ROI-', '')}`;
  return entityId;
}

export function formatReasonShortZh(code: string): string {
  if (REASON_SHORT_MAP[code]) return REASON_SHORT_MAP[code];
  const hit = REASON_CODE_DICTIONARY.find((r) => r.code === code);
  if (hit) return hit.labelZh;
  return code;
}

export function formatContourZh(
  contourKey: 'laPolygon' | 'ielPolygon' | 'eelPolygon' | 'implantPolygon' | 'capsulePolygon',
): string {
  return FIELD_LABELS[contourKey] ?? contourKey;
}

/**
 * Formats ISO-8601 UTC timestamp to compact local clinical time `MM-DD HH:mm:ss`
 * (or full `YYYY-MM-DD HH:mm:ss` when `full = true`), keeping original UTC ISO for hover inspection.
 */
export function formatLocalClinicalTime(isoString: string, full = false): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString.replace('T', ' ').slice(0, 19);
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return full ? `${y}-${m}-${d} ${hh}:${mm}:${ss}` : `${m}-${d} ${hh}:${mm}:${ss}`;
}

function translateSingleFieldValue(field: string, rawVal: string): string {
  const v = rawVal.replace(/\s*\(AI_RAW\s+locked\)\s*/gi, '').trim();
  if (field === 'thrombus_flag') return v === 'true' || v === 'TRUE' ? '阳性' : v === 'false' || v === 'FALSE' ? '阴性' : v;
  if (field === 'uncovered_flag') return v === 'true' || v === 'TRUE' ? '未覆盖' : v === 'false' || v === 'FALSE' ? '已覆盖' : v;
  if (field === 'eel_penetration_flag') return v === 'true' || v === 'TRUE' ? '穿透阳性' : v === 'false' || v === 'FALSE' ? '无穿透' : v;
  if (field === 'necrosis_flag') return v === 'true' || v === 'TRUE' ? '阳性' : v === 'false' || v === 'FALSE' ? '无坏死' : v;
  if (field === 'lymph_node_particle_flag') return v === 'true' || v === 'TRUE' ? '发现颗粒' : v === 'false' || v === 'FALSE' ? '无颗粒' : v;
  if (field === 'schwartz_injury_score' || field === 'inflammation_score' || field === 'macrophage_score' || field === 'giant_cell_score') {
    return /^\d+(\.\d+)?$/.test(v) ? `${v} 级` : v;
  }
  if (field === 'qc_grade') {
    const match = v.match(/^([ABC])\s*\(mpp=([\d.]+),\s*oblique=([\d.]+)/i);
    if (match) {
      return `${match[1]} 级（标尺 ${match[2]} · 斜切 ${match[3]}）`;
    }
    if (/^[ABC]$/.test(v)) return `${v} 级`;
  }
  return VALUE_LABELS[v] ?? v;
}

/**
 * Turns a raw AuditTrailRow (which may contain semicolon-delimited multi-field diffs)
 * into a concise, human-readable clinical summary without code identifiers.
 */
export function formatAuditChangeSummary(row: AuditTrailRow): {
  actionLabel: string;
  summaryText: string;
  rawDetail: string;
} {
  const actionLabel = ACTION_TYPE_LABELS[row.action_type] ?? row.action_type;
  const rawDetail = `${row.field_name}: ${row.old_value} → ${row.new_value}${row.comment ? `\n备注：${row.comment}` : ''}`;

  const fields = row.field_name.split(';').map((f) => f.trim()).filter(Boolean);
  const oldVals = row.old_value.split(';').map((v) => v.trim());
  const newVals = row.new_value.split(';').map((v) => v.trim());

  if (fields.length > 1) {
    const parts = fields.map((field, idx) => {
      const fLabel = FIELD_LABELS[field] ?? field;
      const nv = newVals[idx] ?? '';
      const ov = oldVals[idx] ?? '';
      const nZh = translateSingleFieldValue(field, nv);
      if (!ov || ov === 'NA' || ov === 'PENDING') {
        return `${fLabel} ${nZh}`;
      }
      const oZh = translateSingleFieldValue(field, ov);
      return oZh === nZh ? `${fLabel} ${nZh}` : `${fLabel} ${oZh}→${nZh}`;
    });
    return {
      actionLabel,
      summaryText: parts.join('、'),
      rawDetail,
    };
  }

  const singleField = fields[0] ?? row.field_name;
  const fieldZh = FIELD_LABELS[singleField] ?? singleField;
  const oldZh = translateSingleFieldValue(singleField, row.old_value);
  const newZh = translateSingleFieldValue(singleField, row.new_value);

  if (!row.old_value || row.old_value === 'NA' || row.old_value === 'NONE') {
    return {
      actionLabel,
      summaryText: `${fieldZh}：${newZh}`,
      rawDetail,
    };
  }

  return {
    actionLabel,
    summaryText: `${fieldZh}：${oldZh} → ${newZh}`,
    rawDetail,
  };
}

export function formatCompareMetricZh(metric: string): string {
  const map: Record<string, string> = {
    schwartz_injury_score: 'Schwartz 损伤评分 (0–3)',
    inflammation_score: '支架周围炎症评分 (0–3)',
    area_stenosis_pct: '面积狭窄率 (%AS)',
    iso_irritancy_total: 'ISO 10993-6 刺激反应总分',
    residual_collagen_area_pct: '残余胶原面积占比 (%)',
    macrophage_score: '巨噬细胞评分 (0–4)',
  };
  return map[metric] ?? metric;
}

export function formatGovernanceStatusZh(status: string): { zh: string; code: string } {
  const map: Record<string, string> = {
    PENDING_ADMIN_DIFF: '待管理员核准',
    APPROVED_COW: '已按租户副本发布',
    REJECTED: '已退回修改',
    DELIVERED: '已送达',
    DEAD_LETTER: '异常待重放',
    REPLAYED: '已重放成功',
    QUEUED: '排队中',
    RUNNING: '执行中',
    SUCCEEDED: '已完成',
    FAILED: '执行失败',
    HUMAN_ON_BEHALF_OF: '代人执行',
    SERVICE_BOT: '后台助手',
    read: '只读查询',
    write: '业务写入',
    write_gate: '专家门禁写操作',
  };
  return { zh: map[status] ?? status, code: status };
}

export function formatEventTypeZh(eventType: string): string {
  const map: Record<string, string> = {
    'slide.ingested': '原片完成入组登记',
    'slide.qc_triaged': '完成质控分级',
    'slide.quant_completed': '完成 AI 预分析定量',
    'slide.redline_triggered': '触发安全红线告警',
    'slide.adjudicated': '专家完成改判留痕',
    'slide.locked_signed': '完成终版锁定签核',
    'report.published': '受控 A4 报告已发布',
    'report.tombstoned': '受控报告已撤权销毁',
  };
  return map[eventType] ?? eventType;
}

export function formatJobTypeZh(jobType: string): string {
  const map: Record<string, string> = {
    run_pathology_quant: '病理切片定量分割分析',
    build_dzi_pyramid: '高精度瓦片金字塔构建',
    generate_controlled_report: '受控 A4 摘要报告生成',
  };
  return map[jobType] ?? jobType;
}
