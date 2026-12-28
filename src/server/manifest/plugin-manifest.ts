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
  suggestedView: string;
  sensitiveOutputGuard: boolean;
}

export const REGISTERED_MCP_TOOLS: PluginToolDefinition[] = [
  // Family 1: Read-only posture & evidence retrieval
  {
    name: 'get_workflow_state',
    family: 'read_evidence',
    access: 'read',
    async: false,
    description: '返回指定切片或批次当前所处阶段（机器人节点/人类门禁）、产物清单与 SLA 状态，含 auditEventId 溯源标识。',
    allowedRoles: ['PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR', 'QA_AUDITOR', 'BOT_WORKER', 'TENANT_ADMIN', 'EXTERNAL_SPONSOR'],
    blockedRoles: [],
    suggestedView: 'dashboard',
    sensitiveOutputGuard: false,
  },
  {
    name: 'get_entity_evidence',
    family: 'read_evidence',
    access: 'read',
    async: false,
    description: '检索单切片、单丝（如 S07）或高倍视野（ROI-IF-01）指标、原因码、叠加图引用及审计轨迹。返回强制附带 restricted/no_memorize。',
    allowedRoles: ['PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR', 'QA_AUDITOR', 'BOT_WORKER', 'TENANT_ADMIN'],
    blockedRoles: ['EXTERNAL_SPONSOR'],
    suggestedView: 'review_workspace',
    sensitiveOutputGuard: true,
  },
  {
    name: 'compare_candidates',
    family: 'read_evidence',
    access: 'read',
    async: false,
    description: '输出 AI 快照 vs. 专家 A vs. 专家 B 横向比对、相差 >=2 档清单与归因统计；盲测独立期自动屏蔽对方评分。',
    allowedRoles: ['PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR', 'QA_AUDITOR', 'TENANT_ADMIN'],
    blockedRoles: ['EXTERNAL_SPONSOR'],
    suggestedView: 'acceptance_dashboard',
    sensitiveOutputGuard: true,
  },
  // Family 2: Bot node claim & deliverable submission
  {
    name: 'claim_workflow_stage_task',
    family: 'bot_execution',
    access: 'write',
    async: false,
    description: '数字员工认领 Stage 1/2/4 待办工单并加租户级幂等锁。',
    allowedRoles: ['BOT_WORKER', 'TENANT_ADMIN'],
    blockedRoles: ['QA_AUDITOR', 'EXTERNAL_SPONSOR'],
    suggestedView: 'dashboard',
    sensitiveOutputGuard: false,
  },
  {
    name: 'submit_stage_deliverable',
    family: 'bot_execution',
    access: 'write',
    async: false,
    description: '提交阶段输出物并执行工作标准 JSON Schema 强校验（NA/0 区分、model_version_hash、config_hash、review_trigger），不达标打回重写。',
    allowedRoles: ['BOT_WORKER', 'TENANT_ADMIN', 'PATHOLOGIST_R1', 'ADJUDICATOR'],
    blockedRoles: ['QA_AUDITOR', 'EXTERNAL_SPONSOR'],
    suggestedView: 'review_workspace',
    sensitiveOutputGuard: true,
  },
  {
    name: 'run_slice_qc_triage',
    family: 'bot_execution',
    access: 'write',
    async: false,
    description: '执行切片元数据校验、animal_uid 个体跨集隔离检查与 A/B/C 质控分级，写入 poc_slide_manifest.csv。',
    allowedRoles: ['BOT_WORKER', 'PATHOLOGIST_R1', 'ADJUDICATOR', 'TENANT_ADMIN'],
    blockedRoles: ['QA_AUDITOR', 'EXTERNAL_SPONSOR'],
    suggestedView: 'review_workspace',
    sensitiveOutputGuard: true,
  },
  // Family 3: Human gate & change proposals
  {
    name: 'submit_domain_proposal',
    family: 'human_gate',
    access: 'write',
    async: false,
    description: '提交工作标准/评分阈值变更提案或 C 级切片处置建议，挂起等待 OpenBot 企业端管理员 Diff 核准。',
    allowedRoles: ['PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR', 'BOT_WORKER', 'TENANT_ADMIN'],
    blockedRoles: ['QA_AUDITOR', 'EXTERNAL_SPONSOR'],
    suggestedView: 'governance_lab',
    sensitiveOutputGuard: false,
  },
  {
    name: 'request_human_gate_decision',
    family: 'human_gate',
    access: 'write',
    async: false,
    description: '针对坏死、血栓、裸丝、EEL 穿透、淋巴结可疑颗粒或 >=2 档差异生成人类门禁决策卡，并经 MCP Hub 发送无敏提醒。',
    allowedRoles: ['BOT_WORKER', 'PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR', 'TENANT_ADMIN'],
    blockedRoles: ['QA_AUDITOR', 'EXTERNAL_SPONSOR'],
    suggestedView: 'review_workspace',
    sensitiveOutputGuard: true,
  },
  {
    name: 'submit_human_gate_decision',
    family: 'human_gate',
    access: 'write_gate',
    async: false,
    description: '病理专家执行确认、轮廓微调重算、红线改判或终版 LOCK_SIGN；修改强校验 reason_code（R01-R10/R99）并实时追加哈希链审计。',
    allowedRoles: ['PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR'],
    blockedRoles: ['QA_AUDITOR', 'EXTERNAL_SPONSOR', 'BOT_WORKER'],
    suggestedView: 'review_workspace',
    sensitiveOutputGuard: true,
  },
  // Family 4: Async jobs & Dead-letter replay
  {
    name: 'submit_async_job',
    family: 'async_dlq',
    access: 'write',
    async: true,
    description: '承接 >5s 的异步切片定量推理（run_pathology_quant）、批量重算、ICC/Kappa 核算与 .sha256 归档打包，立即返回 jobId。',
    allowedRoles: ['BOT_WORKER', 'PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR', 'TENANT_ADMIN'],
    blockedRoles: ['QA_AUDITOR', 'EXTERNAL_SPONSOR'],
    suggestedView: 'dashboard',
    sensitiveOutputGuard: false,
  },
  {
    name: 'get_async_job_status',
    family: 'async_dlq',
    access: 'read',
    async: false,
    description: '轮询异步作业进度（QUEUED/RUNNING/SUCCEEDED/FAILED）、阶段日志与输出引用；跨租户查询返回 403。',
    allowedRoles: ['BOT_WORKER', 'PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR', 'QA_AUDITOR', 'TENANT_ADMIN'],
    blockedRoles: ['EXTERNAL_SPONSOR'],
    suggestedView: 'dashboard',
    sensitiveOutputGuard: false,
  },
  {
    name: 'poll_domain_events',
    family: 'async_dlq',
    access: 'read',
    async: false,
    description: '按游标拉取领域状态事件，驱动长线 5 阶段工作流节点接力。',
    allowedRoles: ['BOT_WORKER', 'PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR', 'QA_AUDITOR', 'TENANT_ADMIN'],
    blockedRoles: ['EXTERNAL_SPONSOR'],
    suggestedView: 'governance_lab',
    sensitiveOutputGuard: false,
  },
  {
    name: 'replay_failed_events',
    family: 'async_dlq',
    access: 'write',
    async: false,
    description: '对超时或推理容器异常导致的死信事件执行一键重放，并写入审计轨迹。',
    allowedRoles: ['BOT_WORKER', 'ADJUDICATOR', 'TENANT_ADMIN'],
    blockedRoles: ['QA_AUDITOR', 'EXTERNAL_SPONSOR'],
    suggestedView: 'governance_lab',
    sensitiveOutputGuard: false,
  },
  // Family 5: Feedback relay & domain KPI
  {
    name: 'relay_human_assistant_feedback',
    family: 'feedback_kpi',
    access: 'write',
    async: false,
    description: '提取去标识化专家改判记录（原值/新值/reason_code）回流至插件后台工作标准实验室，触发黄金用例回归评测。',
    allowedRoles: ['PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR', 'TENANT_ADMIN'],
    blockedRoles: ['QA_AUDITOR', 'EXTERNAL_SPONSOR', 'BOT_WORKER'],
    suggestedView: 'governance_lab',
    sensitiveOutputGuard: true,
  },
  {
    name: 'get_domain_kpi_snapshot',
    family: 'feedback_kpi',
    access: 'read',
    async: false,
    description: '输出领域 KPI 快照（ICC、二次加权 Kappa、安全红线 Recall、中位复核耗时降幅、>=2 档占比），对接 business-outcome-verifier.ts。',
    allowedRoles: ['PATHOLOGIST_R1', 'PATHOLOGIST_R2', 'ADJUDICATOR', 'QA_AUDITOR', 'BOT_WORKER', 'TENANT_ADMIN'],
    blockedRoles: ['EXTERNAL_SPONSOR'],
    suggestedView: 'acceptance_dashboard',
    sensitiveOutputGuard: false,
  },
];

export function buildPluginManifest() {
  return {
    protocolVersion: 'openbot-plugin/1.1',
    pluginId: 'tonghe-digipath-cro',
    version: '0.1.0-poc',
    displayName: '数字病理临床前定量评价工作台',
    vendor: '北京通和立泰生物科技有限公司 · 行业标准插件首版',
    embedEntryPath: '/?embed=1',
    mcpEndpoint: '/api/mcp/rpc',
    runMode: process.env.PLUGIN_RUN_MODE === 'POC_LOCAL_MODE' ? 'POC_LOCAL_MODE' : 'DEMO_SEED_MODE',
    complianceBaselines: [
      'openbot-plugin/1.1',
      'openbot-data-pool-ingest/1.0',
      'v21-reuse-v1',
      'enterprise-admin-center-contract/v1',
      'GB/T 16886.6-2022',
      'ISO 10993-6:2026',
    ],
    agents: [
      {
        id: 'digipath_qa_bot',
        kind: 'public_digital_employee',
        role: '病理定量初筛员',
        stages: ['stage_1_qc', 'stage_2_quant'],
        description: '负责脱敏切片入组质控（A/B/C 分级与动物隔离校验）、异步定量推理、AI_RAW 只读快照锁定与安全红线置顶。',
      },
      {
        id: 'cro_compliance_reporter',
        kind: 'public_digital_employee',
        role: '注册合规报告编撰员',
        stages: ['stage_4_report'],
        description: '在人类 LOCK_SIGN 后汇总单切片摘要卡、ICC/Kappa/Bland-Altman 统计与 .sha256 清单，受控归口至 KnowledgeOS 与 EDEI。',
      },
      {
        id: 'pathologist_copilot',
        kind: 'personal_copilot',
        role: '病理专家复核副驾',
        stages: ['stage_3_review'],
        description: '辅助病理专家快速定位红线单丝（如 S07）与热点视野（ROI-IF-01），提示伪影避坑口径并记录强制原因码与复核耗时。',
      },
    ],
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
  if (!Array.isArray(manifest.tools) || manifest.tools.length < 14) {
    errors.push('manifest.tools must dynamically expose all 5 MCP tool families');
  }
  const gateTool = manifest.tools.find((t) => t.name === 'submit_human_gate_decision');
  if (!gateTool || !gateTool.blockedRoles.includes('QA_AUDITOR') || !gateTool.blockedRoles.includes('BOT_WORKER')) {
    errors.push('submit_human_gate_decision must block QA_AUDITOR and BOT_WORKER');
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
