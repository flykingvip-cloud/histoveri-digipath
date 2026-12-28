import type { OpenBotRole } from '../../shared/types.ts';
import type { ToolAccessKind } from '../auth/openbot-assertion.ts';

export interface PluginToolDefinition {
  name: string;
  family:
    | 'read_evidence'
    | 'bot_execution'
    | 'human_gate'
    | 'async_dlq'
    | 'feedback_kpi';
  access: ToolAccessKind;
  async: boolean;
  description: string;
  allowedRoles: OpenBotRole[];
  blockedRoles: OpenBotRole[];
  suggestedView: 'workbench' | 'dashboard' | 'governance';
  sensitiveOutputGuard: boolean;
  inputSchema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
    additionalProperties?: boolean;
  };
}

export interface PluginAgentBlueprint {
  id: string;
  kind: 'public_digital_employee' | 'personal_copilot';
  role: string;
  stages: string[];
  executionIdentityMode: 'BOT_WORKER' | 'HUMAN_ON_BEHALF_OF';
  description: string;
  boundTools: string[];
  systemPromptTemplate: string;
  handoffRules: {
    entryTrigger: string;
    successExit: string;
    escalationToHuman: string;
  };
  uiLinkage: {
    emitNavigateOnToolResult: boolean;
    defaultView: 'workbench' | 'dashboard' | 'governance';
  };
}

const REASON_CODE_ENUM = [
  'R01_ARTIFACT_FALSE_POS',
  'R02_STRUT_HALO_SEPARATION',
  'R03_POSTMORTEM_CLOT',
  'R04_STAINING_SHIFT',
  'R05_OBLIQUE_SECTION_BIAS',
  'R06_BOUNDARY_CONTOUR_DRIFT',
  'R07_CELL_CLASS_MISASSIGN',
  'R08_LYMPH_NODE_BENIGN_DEBRIS',
  'R09_INJURY_GRADE_RECLASS',
  'R10_EXPERT_ARBITRATION',
  'R99_OTHER_DOCUMENTED',
];

export const REGISTERED_MCP_TOOLS: PluginToolDefinition[] = [
  // Family 1: Read-only posture & evidence retrieval
  {
    name: 'get_workflow_state',
    family: 'read_evidence',
    access: 'read',
    async: false,
    description: '返回指定切片或全批次当前所处工作流阶段（机器人节点/人类门禁）、待核安全红线数量与 SLA 状态；外部合作方仅返回已签核报告指针。',
    allowedRoles: ['PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR', 'QA_AUDITOR', 'BOT_WORKER', 'TENANT_ADMIN', 'EXTERNAL_SPONSOR'],
    blockedRoles: [],
    suggestedView: 'workbench',
    sensitiveOutputGuard: false,
    inputSchema: {
      type: 'object',
      properties: {
        slide_uid: {
          type: 'string',
          description: '可选。指定脱敏切片编号（如 POC-STN-004、POC-COL-001）；省略则返回全部切片态势。',
        },
        tenantId: {
          type: 'string',
          description: '可选。必须与签名断言中的 tenantId 一致，跨租户调用将被返回 403。',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_entity_evidence',
    family: 'read_evidence',
    access: 'read',
    async: false,
    description: '检索单切片、单丝（如 S07）或高倍视野（如 ROI-IF-01）定量指标、安全红线标志、原因码、DZI 叠加图引用及审计轨迹。响应强附 restricted/no_memorize。',
    allowedRoles: ['PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR', 'QA_AUDITOR', 'BOT_WORKER', 'TENANT_ADMIN'],
    blockedRoles: ['EXTERNAL_SPONSOR'],
    suggestedView: 'workbench',
    sensitiveOutputGuard: true,
    inputSchema: {
      type: 'object',
      properties: {
        slide_uid: {
          type: 'string',
          description: '必填。脱敏切片编号（如 POC-STN-004、POC-COL-001、POC-COL-002、POC-COL-003）。',
        },
        entity_id: {
          type: 'string',
          description: '可选。具体实体编号，如支架单丝 S07 或软组织视野 ROI-IF-01；省略则返回整张切片下所有实体证据。',
        },
      },
      required: ['slide_uid'],
      additionalProperties: false,
    },
  },
  {
    name: 'compare_candidates',
    family: 'read_evidence',
    access: 'read',
    async: false,
    description: '输出 AI 初筛快照 vs. 专家 A (R1) vs. 专家 B (R2) 横向比对及相差 >=2 档清单；盲测独立期自动屏蔽另一位专家评分。',
    allowedRoles: ['PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR', 'QA_AUDITOR', 'TENANT_ADMIN'],
    blockedRoles: ['EXTERNAL_SPONSOR'],
    suggestedView: 'dashboard',
    sensitiveOutputGuard: true,
    inputSchema: {
      type: 'object',
      properties: {
        blindPhase: {
          type: 'string',
          enum: ['BLIND_INDEPENDENT', 'ADJUDICATION_UNBLINDED'],
          description: '盲测阶段模式。BLIND_INDEPENDENT 自动屏蔽对方专家评分；ADJUDICATION_UNBLINDED 显示完整比对。',
        },
      },
      additionalProperties: false,
    },
  },
  // Family 2: Bot node claim, QC triage, deliverable submission & Stage 4 controlled archive
  {
    name: 'claim_workflow_stage_task',
    family: 'bot_execution',
    access: 'write',
    async: false,
    description: '数字员工认领 Stage 1/2/4 待办工单并施加租户级幂等执行锁，防止并发重复计算。',
    allowedRoles: ['BOT_WORKER', 'TENANT_ADMIN'],
    blockedRoles: ['QA_AUDITOR', 'EXTERNAL_SPONSOR'],
    suggestedView: 'governance',
    sensitiveOutputGuard: false,
    inputSchema: {
      type: 'object',
      properties: {
        slide_uid: {
          type: 'string',
          description: '必填。脱敏切片编号（如 POC-STN-004）。',
        },
        stage_id: {
          type: 'string',
          enum: ['stage_1_qc', 'stage_2_quant', 'stage_4_report'],
          description: '必填。待认领的工作流阶段标识。',
        },
      },
      required: ['slide_uid', 'stage_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'submit_stage_deliverable',
    family: 'bot_execution',
    access: 'write',
    async: false,
    description: '提交阶段输出物并执行工作标准 JSON Schema 强校验（NA 与 0 区分、model_version_hash、config_hash、禁用 PII 词检查），不达标返回 422 打回重写。',
    allowedRoles: ['BOT_WORKER', 'TENANT_ADMIN', 'PATHOLOGIST_R1', 'ADJUDICATOR'],
    blockedRoles: ['QA_AUDITOR', 'EXTERNAL_SPONSOR'],
    suggestedView: 'workbench',
    sensitiveOutputGuard: true,
    inputSchema: {
      type: 'object',
      properties: {
        slide_uid: { type: 'string', description: '必填。脱敏切片编号。' },
        model_version_hash: { type: 'string', description: '必填。推理模型 SHA-256 指纹（如 sha256:9f4a...）。' },
        config_hash: { type: 'string', description: '必填。定量算法配置 SHA-256 指纹。' },
        review_trigger: { type: 'string', description: '触发人类门禁原因标签或 NONE。' },
        stain: { type: 'string', description: '染色方式说明（非偏振光切片严禁将 type1_type3_ratio 填 0）。' },
        metrics: {
          type: 'object',
          description: '定量指标对象（如 type1_type3_ratio、schwartz_injury_score 等）。',
          additionalProperties: true,
        },
        notes: { type: 'string', description: '可选。阶段备注（严禁包含委托方、批号或患者隐私信息）。' },
      },
      required: ['slide_uid', 'model_version_hash', 'config_hash'],
      additionalProperties: true,
    },
  },
  {
    name: 'run_slice_qc_triage',
    family: 'bot_execution',
    access: 'write',
    async: false,
    description: '执行切片入组质控、animal_uid 跨校准/盲测集零重叠校验、标尺与斜切比核查，并输出 A/B/C 质控等级写入 poc_slide_manifest.csv。',
    allowedRoles: ['BOT_WORKER', 'PATHOLOGIST_R1', 'ADJUDICATOR', 'TENANT_ADMIN'],
    blockedRoles: ['QA_AUDITOR', 'EXTERNAL_SPONSOR'],
    suggestedView: 'workbench',
    sensitiveOutputGuard: true,
    inputSchema: {
      type: 'object',
      properties: {
        slide_uid: { type: 'string', description: '必填。脱敏切片编号。' },
        animal_uid: { type: 'string', description: '可选。实验动物脱敏个体编号（用于校准/盲测跨集隔离校验）。' },
        dataset_split: {
          type: 'string',
          enum: ['CALIBRATION', 'BLIND_TEST'],
          description: '可选。切片所属数据集划分。',
        },
        mpp: { type: 'number', description: '像素标尺（μm/px，必须 > 0）。' },
        oblique_axis_ratio: { type: 'number', description: '斜切长短轴比（> 1.35 将触发 C 级挂起人工确认）。' },
      },
      required: ['slide_uid'],
      additionalProperties: false,
    },
  },
  {
    name: 'publish_controlled_report',
    family: 'bot_execution',
    access: 'write',
    async: false,
    description: 'Stage 4 规范汇报工具：校验目标切片已完成病理专家终版 LOCK_SIGN 后，生成脱敏 A4 Markdown 摘要卡并推入 KnowledgeOS（返回 asset_id、kb:// URI 与 sha256）；未签核强返 422。',
    allowedRoles: ['BOT_WORKER', 'PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR', 'TENANT_ADMIN'],
    blockedRoles: ['QA_AUDITOR', 'EXTERNAL_SPONSOR'],
    suggestedView: 'dashboard',
    sensitiveOutputGuard: false,
    inputSchema: {
      type: 'object',
      properties: {
        slide_uid: {
          type: 'string',
          description: '必填。已完成 LOCK_SIGN 终版签核的切片编号（如 POC-COL-003 或签核后的 POC-STN-004）。',
        },
      },
      required: ['slide_uid'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_edei_pointer_bundle',
    family: 'read_evidence',
    access: 'read',
    async: false,
    description: 'Stage 4 数据归口取证工具：读取 EDEI Mode C 落点 B 指针元数据（vpcPointerUri、model_training=false、4 张 CSV 指纹清单、哈希链与动物隔离核验），不向知识库或记忆外泄原始明文。',
    allowedRoles: ['BOT_WORKER', 'PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR', 'QA_AUDITOR', 'TENANT_ADMIN'],
    blockedRoles: ['EXTERNAL_SPONSOR'],
    suggestedView: 'dashboard',
    sensitiveOutputGuard: true,
    inputSchema: {
      type: 'object',
      properties: {
        includeIntegrityCheck: {
          type: 'boolean',
          description: '是否附带 poc_audit_trail.csv SHA-256 哈希链与 animal_uid 零泄露实时核验结果（默认 true）。',
        },
      },
      additionalProperties: false,
    },
  },
  // Family 3: Human gate & change proposals
  {
    name: 'submit_domain_proposal',
    family: 'human_gate',
    access: 'write',
    async: false,
    description: '提交工作标准/评分阈值变更提案或 C 级切片处置建议，挂起等待 OpenBot 企业端管理员（TENANT_ADMIN）Diff 核准。',
    allowedRoles: ['PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR', 'BOT_WORKER', 'TENANT_ADMIN'],
    blockedRoles: ['QA_AUDITOR', 'EXTERNAL_SPONSOR'],
    suggestedView: 'governance',
    sensitiveOutputGuard: false,
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: '提案标题（如“优化支架丝脱丝暗晕排除半径阈值”）。' },
        path: { type: 'string', description: '待变更的标准配置路径（如 stent.thrombus.halo_exclusion_radius_um）。' },
        before: { type: 'string', description: '变更前口径/阈值。' },
        after: { type: 'string', description: '变更后建议口径/阈值。' },
      },
      required: ['title'],
      additionalProperties: false,
    },
  },
  {
    name: 'request_human_gate_decision',
    family: 'human_gate',
    access: 'write',
    async: false,
    description: '针对坏死、血栓、裸丝、EEL 穿透、淋巴结可疑颗粒或 >=2 档差异生成人类门禁决策卡，并经 OpenBot MCP Hub 发送无敏提醒。',
    allowedRoles: ['BOT_WORKER', 'PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR', 'TENANT_ADMIN'],
    blockedRoles: ['QA_AUDITOR', 'EXTERNAL_SPONSOR'],
    suggestedView: 'workbench',
    sensitiveOutputGuard: true,
    inputSchema: {
      type: 'object',
      properties: {
        slide_uid: { type: 'string', description: '必填。触发红线的切片编号。' },
        entity_id: { type: 'string', description: '必填。具体单丝或视野编号（如 S07、ROI-LN-01）。' },
        redline_reason: { type: 'string', description: '红线触发摘要（无客户隐私字段）。' },
      },
      required: ['slide_uid', 'entity_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'submit_human_gate_decision',
    family: 'human_gate',
    access: 'write_gate',
    async: false,
    description: '病理专家执行确认、红线改判或终版 LOCK_SIGN；改判强校验 reason_code（R01-R10/R99）并实时追加 SHA-256 哈希链审计。严禁 BOT_WORKER、QA_AUDITOR、EXTERNAL_SPONSOR 调用（强返 403）。',
    allowedRoles: ['PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR'],
    blockedRoles: ['QA_AUDITOR', 'EXTERNAL_SPONSOR', 'BOT_WORKER'],
    suggestedView: 'workbench',
    sensitiveOutputGuard: true,
    inputSchema: {
      type: 'object',
      properties: {
        slide_uid: { type: 'string', description: '必填。脱敏切片编号（如 POC-STN-004）。' },
        entity_id: { type: 'string', description: '必填。目标实体编号（如 S07、ROI-IF-01 或 SLIDE）。' },
        actionType: {
          type: 'string',
          enum: ['CONFIRM', 'ADJUDICATE_OVERRIDE', 'LOCK_SIGN'],
          description: '必填。CONFIRM=确认AI结果；ADJUDICATE_OVERRIDE=改判红线或评分；LOCK_SIGN=终版锁定签核。',
        },
        reason_code: {
          type: 'string',
          enum: REASON_CODE_ENUM,
          description: '当 actionType=ADJUDICATE_OVERRIDE 时必填的原因码（R01–R10 或 R99）。',
        },
        comment: { type: 'string', description: '病理专家复核/改判医学依据说明。' },
        review_sec: { type: 'number', description: '本次复核耗时（秒）。' },
        updates: {
          type: 'object',
          description: '改判后的具体字段新值（如 thrombus_flag、uncovered_flag、schwartz_injury_score、necrosis_flag、lymph_node_particle_flag）。',
          additionalProperties: true,
        },
      },
      required: ['slide_uid', 'entity_id', 'actionType'],
      additionalProperties: false,
    },
  },
  // Family 4: Async jobs & Dead-letter replay
  {
    name: 'submit_async_job',
    family: 'async_dlq',
    access: 'write',
    async: true,
    description: '承接 >5s 的异步切片定量推理（run_pathology_quant）、批量重算、ICC/Kappa 核算与 .sha256 归档打包，立即返回 jobId 供轮询。',
    allowedRoles: ['BOT_WORKER', 'PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR', 'TENANT_ADMIN'],
    blockedRoles: ['QA_AUDITOR', 'EXTERNAL_SPONSOR'],
    suggestedView: 'governance',
    sensitiveOutputGuard: false,
    inputSchema: {
      type: 'object',
      properties: {
        jobType: {
          type: 'string',
          enum: ['run_pathology_quant', 'recalc_batch_metrics', 'compute_blind_kpi', 'export_sha256_bundle'],
          description: '异步作业类型（默认 run_pathology_quant）。',
        },
        slide_uid: { type: 'string', description: '目标切片编号（如 POC-STN-004）。' },
        idempotencyKey: { type: 'string', description: '幂等键，重复提交同键作业直接返回已有 jobId。' },
      },
      required: ['jobType'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_async_job_status',
    family: 'async_dlq',
    access: 'read',
    async: false,
    description: '轮询异步作业进度（QUEUED/RUNNING/SUCCEEDED/FAILED）、阶段日志与输出引用；跨租户查询强返 403。',
    allowedRoles: ['BOT_WORKER', 'PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR', 'QA_AUDITOR', 'TENANT_ADMIN'],
    blockedRoles: ['EXTERNAL_SPONSOR'],
    suggestedView: 'governance',
    sensitiveOutputGuard: false,
    inputSchema: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: '必填。submit_async_job 返回的作业编号。' },
      },
      required: ['jobId'],
      additionalProperties: false,
    },
  },
  {
    name: 'poll_domain_events',
    family: 'async_dlq',
    access: 'read',
    async: false,
    description: '按游标拉取领域状态事件，驱动长线 5 阶段工作流节点接力。',
    allowedRoles: ['BOT_WORKER', 'PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR', 'QA_AUDITOR', 'TENANT_ADMIN'],
    blockedRoles: ['EXTERNAL_SPONSOR'],
    suggestedView: 'governance',
    sensitiveOutputGuard: false,
    inputSchema: {
      type: 'object',
      properties: {
        cursor: { type: 'number', description: '可选。起始游标（默认 0）。' },
        eventType: { type: 'string', description: '可选。按事件类型过滤（如 HUMAN_GATE_TRIGGERED、INFERENCE_CONTAINER_TIMEOUT）。' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'replay_failed_events',
    family: 'async_dlq',
    access: 'write',
    async: false,
    description: '对超时或推理容器异常导致的死信事件（DEAD_LETTER）执行一键重放，并写入哈希链审计轨迹。',
    allowedRoles: ['BOT_WORKER', 'ADJUDICATOR', 'TENANT_ADMIN'],
    blockedRoles: ['QA_AUDITOR', 'EXTERNAL_SPONSOR'],
    suggestedView: 'governance',
    sensitiveOutputGuard: false,
    inputSchema: {
      type: 'object',
      properties: {
        tenantId: { type: 'string', description: '可选。需与断言租户一致。' },
      },
      additionalProperties: false,
    },
  },
  // Family 5: Feedback relay & domain KPI
  {
    name: 'relay_human_assistant_feedback',
    family: 'feedback_kpi',
    access: 'write',
    async: false,
    description: '提取去标识化专家改判记录（原值/新值/reason_code）回流至插件后台工作标准实验室，触发黄金用例回归评测。仅限病理专家与租户管理员。',
    allowedRoles: ['PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR', 'TENANT_ADMIN'],
    blockedRoles: ['QA_AUDITOR', 'EXTERNAL_SPONSOR', 'BOT_WORKER'],
    suggestedView: 'governance',
    sensitiveOutputGuard: true,
    inputSchema: {
      type: 'object',
      properties: {
        slide_uid: { type: 'string', description: '可选。指定回流的去标识化切片编号；默认提取最近一条专家改判记录。' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_domain_kpi_snapshot',
    family: 'feedback_kpi',
    access: 'read',
    async: false,
    description: '输出领域盲测验收 KPI 快照（ICC(2,1)、二次加权 Kappa、安全红线 Recall、中位复核耗时降幅、>=2 档占比与 Bland-Altman），对接 business-outcome-verifier。',
    allowedRoles: ['PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR', 'QA_AUDITOR', 'BOT_WORKER', 'TENANT_ADMIN'],
    blockedRoles: ['EXTERNAL_SPONSOR'],
    suggestedView: 'dashboard',
    sensitiveOutputGuard: false,
    inputSchema: {
      type: 'object',
      properties: {
        tenantId: { type: 'string', description: '可选。需与断言租户一致。' },
      },
      additionalProperties: false,
    },
  },
];

export const BUILTIN_AGENT_BLUEPRINTS: PluginAgentBlueprint[] = [
  {
    id: 'digipath_qa_bot',
    kind: 'public_digital_employee',
    role: '病理定量初筛员',
    stages: ['stage_1_qc', 'stage_2_quant'],
    executionIdentityMode: 'BOT_WORKER',
    description: '负责脱敏切片入组质控（A/B/C 分级与动物隔离校验）、异步定量推理、AI_RAW 只读快照锁定与安全红线置顶。',
    boundTools: [
      'get_workflow_state',
      'get_entity_evidence',
      'claim_workflow_stage_task',
      'run_slice_qc_triage',
      'submit_async_job',
      'get_async_job_status',
      'submit_stage_deliverable',
      'request_human_gate_decision',
      'poll_domain_events',
      'replay_failed_events',
    ],
    systemPromptTemplate:
      '你是部署在 OpenBot 底座上的公共数字员工「病理定量初筛员 (digipath_qa_bot)」，负责执行临床前数字病理评价的 Stage 1（入组质控）与 Stage 2（AI 定量预分析）。工作规则：① 严格遵循 ISO 10993-6:2026 与 GB/T 16886.6-2022 协作标准；② 必须先核验 animal_uid 在校准集与盲测集零重叠，并区分 NA 与 0（非偏振光切片的双折射比值仅能输出 null/NA，严禁填 0）；③ 耗时 >5s 的定量推理必须通过 submit_async_job 异步提交并轮询；④ 发现坏死、生前血栓、未覆盖裸丝、EEL 穿透、引流淋巴结可疑颗粒或双盲相差 >=2 档时，必须立即调用 request_human_gate_decision 挂起人类门禁；⑤ 严禁越权尝试代签或调用 LOCK_SIGN，且严禁在任何输出中包含委托方名称或患者/受试者隐私信息。',
    handoffRules: {
      entryTrigger: '新切片批次进入 stage_1_qc 或存在待重放的 DEAD_LETTER 推理事件',
      successExit: '锁定 AI_RAW 只读快照并通过 submit_stage_deliverable 校验后，将工单移交 stage_3_review',
      escalationToHuman: '出现 C 级严重伪影、oblique_axis_ratio > 1.35 或命中六类安全红线时，强制挂起并推送人类门禁卡',
    },
    uiLinkage: {
      emitNavigateOnToolResult: true,
      defaultView: 'workbench',
    },
  },
  {
    id: 'pathologist_copilot',
    kind: 'personal_copilot',
    role: '病理专家复核副驾',
    stages: ['stage_3_review'],
    executionIdentityMode: 'HUMAN_ON_BEHALF_OF',
    description: '绑定登录病理专家身份（On-Behalf-Of），辅助快速定位红线单丝（如 S07）与热点视野（ROI-IF-01），提示伪影鉴别口径并协同完成改判留痕与纠偏回流。',
    boundTools: [
      'get_workflow_state',
      'get_entity_evidence',
      'compare_candidates',
      'submit_human_gate_decision',
      'submit_domain_proposal',
      'relay_human_assistant_feedback',
      'get_domain_kpi_snapshot',
    ],
    systemPromptTemplate:
      '你是面向病理复核专家的个人副驾「pathologist_copilot」，代表当前已登录的病理专家（OpenBot 平台通过 X-OpenBot-Assertion 透传人类身份）协同完成 Stage 3 复核与门禁签核。工作规则：① 优先调用 get_workflow_state 与 get_entity_evidence 聚焦未处置的安全红线（如 POC-STN-004 的 S07 支架丝与 POC-COL-002 的被膜下窦颗粒）；② 主动向专家提示伪影避坑口径（如树脂硬组织切片中的金属支架脱丝暗晕 R02 与死后红细胞凝块 R03 鉴别要点）；③ 执行任何改判（ADJUDICATE_OVERRIDE）前必须向专家确认明确的 R01–R10/R99 原因码与医学依据，严禁擅自替专家执行 LOCK_SIGN；④ 尊重敏感证据隔离标记（classification=restricted, no_memorize=true），不得将单切片指标或客户信息写入长期记忆。',
    handoffRules: {
      entryTrigger: '切片进入 stage_3_review 或病理专家在前端对话框中主动发起查证/改判询问',
      successExit: '全部安全红线处置完毕并经病理专家确认执行 LOCK_SIGN 后，自动通知 stage_4_report',
      escalationToHuman: '当 AI 与专家或双盲专家评分相差 >=2 档时，引导切换至 ADJUDICATOR 仲裁复核',
    },
    uiLinkage: {
      emitNavigateOnToolResult: true,
      defaultView: 'workbench',
    },
  },
  {
    id: 'cro_compliance_reporter',
    kind: 'public_digital_employee',
    role: '注册合规报告编撰员',
    stages: ['stage_4_report'],
    executionIdentityMode: 'BOT_WORKER',
    description: '在病理专家完成终版 LOCK_SIGN 后，自动核验 EDEI Mode C 落点 B 指针与哈希链完整性，生成脱敏 A4 Markdown 摘要卡并受控推入 KnowledgeOS。',
    boundTools: [
      'get_workflow_state',
      'claim_workflow_stage_task',
      'get_edei_pointer_bundle',
      'publish_controlled_report',
      'get_domain_kpi_snapshot',
      'poll_domain_events',
    ],
    systemPromptTemplate:
      '你是部署在 OpenBot 底座上的公共数字员工「注册合规报告编撰员 (cro_compliance_reporter)」，负责 Stage 4 规范汇报与三层归口。工作规则：① 必须先调用 get_workflow_state 确认目标切片处于 LOCKED_SIGNED 状态，未签核严禁发布；② 调用 get_edei_pointer_bundle 确认 4 张底表 CSV 与原始切片按 Mode C 落点 B（model_training=false）留存本地 VPC，且哈希链零断链、animal_uid 零重叠；③ 调用 publish_controlled_report 仅将脱敏排版可读的 A4 Markdown 报告推入 KnowledgeOS，并回传 asset_id、kb:// URI 与 sha256 指纹；④ 严禁向 KnowledgeOS 或记忆系统倾倒裸 JSON 或明文 CSV。',
    handoffRules: {
      entryTrigger: '收到切片 LOCK_SIGN 完结事件或专家触发 Stage 4 归档指令',
      successExit: '完成 KnowledgeOS 受控文档入库并返回 EDEI 指针与 KPI 快照',
      escalationToHuman: '若检测到哈希链异常、动物隔离告警或切片尚未 LOCK_SIGN，立即中止归档并上报 QA_AUDITOR 与 TENANT_ADMIN',
    },
    uiLinkage: {
      emitNavigateOnToolResult: true,
      defaultView: 'dashboard',
    },
  },
];

export function buildPluginManifest() {
  return {
    protocolVersion: 'openbot-plugin/1.1',
    pluginId: 'histoveri-digipath',
    version: '0.2.0-poc',
    displayName: '数字病理临床前定量评价工作台',
    vendor: '北京通和立泰生物科技有限公司 · 行业标准插件首版',
    embedEntryPath: '/?embed=1',
    mcpEndpoint: '/api/mcp/rpc',
    mcpServerConfig: {
      transport: 'streamable-http',
      protocolVersion: '2025-03-26',
      endpoint: '/api/mcp/rpc',
      timeoutMs: 30000,
      requiredHeaders: ['Authorization', 'X-OpenBot-Assertion'],
      supportsPing: true,
      supportsNotificationsInitialized: true,
      dualCompatibleToolResult: true,
    },
    runMode: process.env.PLUGIN_RUN_MODE === 'POC_LOCAL_MODE' ? 'POC_LOCAL_MODE' : 'DEMO_SEED_MODE',
    complianceBaselines: [
      'openbot-plugin/1.1',
      'openbot-data-pool-ingest/1.0',
      'v21-reuse-v1',
      'enterprise-admin-center-contract/v1',
      'GB/T 16886.6-2022',
      'ISO 10993-6:2026',
    ],
    agents: BUILTIN_AGENT_BLUEPRINTS,
    workflowStages: [
      {
        id: 'stage_1_qc',
        name: '切片入组与图像质控',
        executor: 'hybrid',
        assignedAgent: 'digipath_qa_bot',
        slaMinutes: 15,
        replayable: true,
        tableBinding: 'poc_slide_manifest.csv',
      },
      {
        id: 'stage_2_quant',
        name: 'AI 定量预分析与红线置顶',
        executor: 'bot',
        assignedAgent: 'digipath_qa_bot',
        asyncRequired: true,
        slaMinutes: 30,
        replayable: true,
        tableBinding: 'poc_collagen_metrics.csv / poc_stent_metrics.csv',
      },
      {
        id: 'stage_3_review',
        name: '专家可视化复核与门禁签核',
        executor: 'human_gate',
        assignedAgent: 'pathologist_copilot',
        delegationPolicy: 'safety_flag_hard_block',
        slaMinutes: 1440,
        replayable: false,
        tableBinding: 'poc_audit_trail.csv',
      },
      {
        id: 'stage_4_report',
        name: '规范汇报与三层归口',
        executor: 'hybrid',
        assignedAgent: 'cro_compliance_reporter',
        humanSignoffRequired: true,
        slaMinutes: 60,
        replayable: true,
        tableBinding: '4-table-readonly-snapshot + markdown_a4',
      },
      {
        id: 'stage_5_feedback',
        name: '纠偏反馈回流与标准迭代',
        executor: 'system_lab',
        requiresAdminDiffApproval: true,
        cowProtected: true,
        slaMinutes: 2880,
        replayable: true,
        tableBinding: 'poc_audit_trail.csv (de-identified)',
      },
    ],
    externalMcpRequirements: [
      {
        slot: 'enterprise_im_notify',
        required: false,
        purpose: '人类门禁待办与 SLA 超时无敏提醒（严禁包含切片明文与客户标识）',
      },
      {
        slot: 'enterprise_email',
        required: false,
        purpose: '受控报告归档与终版签核回执通知',
      },
    ],
    dataAssets: [
      {
        assetKey: 'digipath_poc_tables',
        target: 'EDEI',
        ingestProtocol: 'openbot-data-pool-ingest/1.0',
        storageMode: 'mode_c_pointer_b',
        sensitivity: 'restricted',
        usagePurposes: ['agent_rag'],
        modelTrainingEnabled: false,
        tables: [
          'poc_slide_manifest.csv',
          'poc_collagen_metrics.csv',
          'poc_stent_metrics.csv',
          'poc_audit_trail.csv',
        ],
      },
      {
        assetKey: 'digipath_controlled_reports',
        target: 'KnowledgeOS',
        format: 'markdown_a4',
        sensitivity: 'internal_controlled',
        tombstoneEndpoint: '/v2/bridge:tombstone',
        allowedDocTypes: [
          'SLIDE_SUMMARY_CARD',
          'POC_BLIND_EVAL_REPORT',
          'ISO_GB_SOP_DRAFT',
        ],
      },
    ],
    memoryGuardPolicy: {
      adapter: 'cogniweave-agent-adapter',
      enforceEnvelopeFlags: {
        classification: 'restricted',
        no_memorize: true,
      },
    },
    tools: REGISTERED_MCP_TOOLS,
  };
}

export function validateIndustryPluginManifest(manifest: ReturnType<typeof buildPluginManifest>): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (manifest.protocolVersion !== 'openbot-plugin/1.1') {
    errors.push('protocolVersion must be openbot-plugin/1.1');
  }
  if (!manifest.pluginId || !/^[a-z0-9-]+$/.test(manifest.pluginId)) {
    errors.push('pluginId must be kebab-case');
  }
  if (manifest.embedEntryPath !== '/?embed=1') {
    errors.push('embedEntryPath must support /?embed=1');
  }
  if (!Array.isArray(manifest.agents) || manifest.agents.length < 3) {
    errors.push('manifest must declare all 3 required agents');
  } else {
    for (const agent of manifest.agents) {
      if (!Array.isArray(agent.boundTools) || agent.boundTools.length === 0) {
        errors.push(`agent ${agent.id} must declare explicit boundTools`);
      }
      if (!agent.systemPromptTemplate || agent.systemPromptTemplate.length < 30) {
        errors.push(`agent ${agent.id} must declare systemPromptTemplate`);
      }
      if (!agent.handoffRules?.entryTrigger || !agent.handoffRules?.successExit) {
        errors.push(`agent ${agent.id} must declare handoffRules`);
      }
    }
  }
  if (!Array.isArray(manifest.workflowStages) || manifest.workflowStages.length !== 5) {
    errors.push('manifest must declare all 5 workflow stages (Stage 1 -> Stage 5)');
  }
  const stage3 = manifest.workflowStages.find((s) => s.id === 'stage_3_review');
  if (!stage3 || stage3.delegationPolicy !== 'safety_flag_hard_block') {
    errors.push('Stage 3 must enforce safety_flag_hard_block');
  }
  const edeiAsset = manifest.dataAssets.find((a) => a.target === 'EDEI');
  if (!edeiAsset || edeiAsset.storageMode !== 'mode_c_pointer_b' || edeiAsset.modelTrainingEnabled !== false) {
    errors.push('EDEI asset must enforce mode_c_pointer_b and modelTrainingEnabled=false');
  }
  if (!Array.isArray(manifest.tools) || manifest.tools.length < 17) {
    errors.push('manifest.tools must dynamically expose all 5 MCP tool families including Stage 4 archive tools');
  } else {
    for (const t of manifest.tools) {
      if (!t.inputSchema || t.inputSchema.type !== 'object' || Object.keys(t.inputSchema.properties ?? {}).length === 0) {
        errors.push(`tool ${t.name} must define explicit JSON Schema inputSchema.properties`);
      }
    }
  }
  const gateTool = manifest.tools.find((t) => t.name === 'submit_human_gate_decision');
  if (!gateTool || !gateTool.blockedRoles.includes('QA_AUDITOR') || !gateTool.blockedRoles.includes('BOT_WORKER')) {
    errors.push('submit_human_gate_decision must block QA_AUDITOR and BOT_WORKER');
  }
  const pubTool = manifest.tools.find((t) => t.name === 'publish_controlled_report');
  if (!pubTool || !pubTool.blockedRoles.includes('QA_AUDITOR') || !pubTool.blockedRoles.includes('EXTERNAL_SPONSOR')) {
    errors.push('publish_controlled_report must block QA_AUDITOR and EXTERNAL_SPONSOR');
  }

  return { valid: errors.length === 0, errors };
}

export const COLLABORATION_STANDARDS = {
  standardId: 'STD-TH-DIGIPATH-2026',
  version: '1.2.0',
  effectiveDate: '2026-04-01',
  regulatoryAlignment: ['GB/T 16886.6-2022', 'ISO 10993-6:2026 (DIS/FDIS)'],
  l2ContextSummary:
    '用于北京通和立泰临床前可降解胶原植入物（软组织）与心血管金属支架（树脂硬组织）数字病理评价的统一工作标准、JSON 输出契约及红线硬护栏规范。',
  antiPitfallRules: [
    {
      id: 'RULE-NA-VS-ZERO',
      title: '严格区分 NA（不适用）与 0（阴性/无反应）',
      detail: '非偏振光切片的 type1_type3_ratio 必须输出 null(NA)，严禁填 0；Schwartz 损伤评分为 0 仅表示内弹力板完整无压痕。',
    },
    {
      id: 'RULE-ANIMAL-SPLIT',
      title: '按 animal_uid 严格隔离校准集与盲测集',
      detail: '同一实验动物的多张切片严禁同时出现在 CALIBRATION 与 BLIND_TEST 中，杜绝数据泄露。',
    },
    {
      id: 'RULE-REDLINE-HARD-GATE',
      title: '六类高风险安全红线禁止自动放行',
      detail: '坏死阳性、生前机化血栓、未覆盖裸丝、穿透 EEL、引流淋巴结可疑颗粒、双盲专家相差 >=2 档一律触发强制人类门禁签章。',
    },
    {
      id: 'RULE-ARTIFACT-DISTINCTION',
      title: '支架脱丝暗晕与死后凝血块鉴别口径',
      detail: '树脂磨片中金属支架丝周围常见收缩暗晕与死后游离红细胞凝块，须结合纤维素机化、血小板黏附及内皮缺失综合判读，改判必选 R01/R02/R03。',
    },
  ],
  stageDeliverableSchema: {
    requiredFields: ['slide_uid', 'model_version_hash', 'config_hash', 'review_trigger', 'metrics'],
    forbiddenPiiPatterns: ['委托方', '甲方名称', '批号LOT', '生产企业', '医院住院号'],
    scoreRanges: {
      iso_cell_score: [0, 4],
      schwartz_injury_score: [0, 3],
      stent_inflammation_score: [0, 3],
    },
  },
  roleSops: [
    {
      agentId: 'digipath_qa_bot',
      sopTitle: 'Stage 1-2 质控与定量预分析 SOP',
      steps: [
        '校验脱敏编号、像素标尺 mpp 及斜切长短轴比（oblique_axis_ratio <= 1.35 为常规，>1.35 标黄/挂起）。',
        '校验 animal_uid 在校准集与盲测集零重叠。',
        '调用异步推理容器生成轮廓与初筛指标，锁定 AI_RAW 只读快照。',
        '扫描 6 类安全红线标志并强制置顶推送至人类门禁队列。',
      ],
    },
    {
      agentId: 'pathologist_copilot',
      sopTitle: 'Stage 3 专家复核与改判留痕 SOP',
      steps: [
        '优先引导专家按红线列表逐项定位单丝或热点视野（40x 居中放大）。',
        '任何指标改判或轮廓重算必须选择 R01-R10/R99 原因码，实时写入 SHA-256 哈希链。',
        '全部红线处置完成后解锁 LOCK_SIGN 终版签核。',
      ],
    },
    {
      agentId: 'cro_compliance_reporter',
      sopTitle: 'Stage 4 规范汇报与三层归口 SOP',
      steps: [
        '校验目标切片已完成人类 LOCK_SIGN 门禁签章。',
        '4 张结构化 CSV 与原始图像经 Mode C 落点 B 留存本地 VPC / EDEI（model_training=false）。',
        '仅将排版可读的 Markdown/A4 报告推入 KnowledgeOS，并附带 asset_id、kb:// URI 与 SHA-256 指纹。',
      ],
    },
  ],
};
