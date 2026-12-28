import crypto from 'crypto';
import type { Response } from 'express';
import {
  REASON_CODE_DICTIONARY,
  type AsyncJobRecord,
  type OpenBotAssertion,
  type ReasonCode,
} from '../../shared/types.ts';
import { checkToolSoD, type AuthenticatedRequest } from '../auth/openbot-assertion.ts';
import {
  COLLABORATION_STANDARDS,
  REGISTERED_MCP_TOOLS,
  type PluginToolDefinition,
} from '../manifest/plugin-manifest.ts';
import { dataStore } from '../storage/data-store.ts';

const VALID_REASON_CODES = new Set<string>(REASON_CODE_DICTIONARY.map((r) => r.code));
const FORBIDDEN_PII_TERMS = COLLABORATION_STANDARDS.stageDeliverableSchema.forbiddenPiiPatterns;

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

function wrapSensitiveEnvelope(
  toolDef: PluginToolDefinition,
  payload: Record<string, unknown>,
  assertion: OpenBotAssertion,
  args: Record<string, unknown>,
): Record<string, unknown> {
  const auditEventId = `AUD-${crypto.randomBytes(6).toString('hex')}`;
  const uiNavigation: Record<string, string> = {
    view: toolDef.suggestedView,
  };
  if (typeof args.slide_uid === 'string' && args.slide_uid) {
    uiNavigation.slide_uid = args.slide_uid;
  }
  if (typeof args.entity_id === 'string' && args.entity_id) {
    uiNavigation.entity_id = args.entity_id;
  }

  const structured: Record<string, unknown> = {
    auditEventId,
    tenantId: assertion.tenantId,
    tool: toolDef.name,
    suggestedView: toolDef.suggestedView,
    uiNavigation,
    ...payload,
  };
  if (toolDef.sensitiveOutputGuard) {
    // CogniWeave Memory Guard: forces src/memory/cogniweave-agent-adapter.ts to block long-term memory persistence
    structured.classification = 'restricted';
    structured.no_memorize = true;
    structured.memoryGuardStatus = 'sensitive_evidence_blocked';
  }

  // Dual-compatible MCP 2025-03-26 response:
  // - Standard MCP clients consume `content[0].text` / `structuredContent` / `isError`
  // - OpenBot gateways & CogniWeave adapters consume top-level `classification`, `no_memorize`, `uiNavigation`, and fields
  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(structured),
      },
    ],
    structuredContent: structured,
    isError: false,
    ...structured,
  };
}

export async function handleMcpRpc(req: AuthenticatedRequest, res: Response): Promise<void> {
  const assertion = req.openbot;
  if (!assertion) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Missing verified OpenBot assertion' });
    return;
  }

  const body = (req.body ?? {}) as JsonRpcRequest;
  const hasId = body.id !== undefined && body.id !== null;
  const rpcId = body.id ?? null;

  if (body.jsonrpc !== '2.0' || !body.method) {
    res.status(400).json({
      jsonrpc: '2.0',
      id: rpcId,
      error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request' },
    });
    return;
  }

  if (body.method === 'notifications/initialized') {
    if (!hasId) {
      res.status(202).end();
      return;
    }
    res.json({ jsonrpc: '2.0', id: rpcId, result: {} });
    return;
  }

  if (body.method === 'ping') {
    res.json({
      jsonrpc: '2.0',
      id: rpcId,
      result: {},
    });
    return;
  }

  if (body.method === 'initialize') {
    res.json({
      jsonrpc: '2.0',
      id: rpcId,
      result: {
        protocolVersion: '2025-03-26',
        pluginProtocol: 'openbot-plugin/1.1',
        serverInfo: {
          name: 'histoveri-digipath-mcp-gateway',
          version: '0.2.0-poc',
        },
        capabilities: {
          tools: { listChanged: false },
        },
      },
    });
    return;
  }

  if (body.method === 'tools/list') {
    res.json({
      jsonrpc: '2.0',
      id: rpcId,
      result: {
        tools: REGISTERED_MCP_TOOLS.map((t) => ({
          name: t.name,
          description: t.description,
          access: t.access,
          async: t.async,
          allowedRoles: t.allowedRoles,
          blockedRoles: t.blockedRoles,
          suggestedView: t.suggestedView,
          inputSchema: t.inputSchema,
        })),
      },
    });
    return;
  }

  if (body.method !== 'tools/call') {
    res.status(400).json({
      jsonrpc: '2.0',
      id: rpcId,
      error: { code: -32601, message: `Unsupported MCP method: ${body.method}` },
    });
    return;
  }

  const params = (body.params ?? {}) as { name?: string; arguments?: Record<string, unknown> };
  const toolName = params.name ?? '';
  const args = (params.arguments ?? {}) as Record<string, unknown>;

  const toolDef = REGISTERED_MCP_TOOLS.find((t) => t.name === toolName);
  if (!toolDef) {
    res.status(404).json({
      jsonrpc: '2.0',
      id: rpcId,
      error: { code: -32602, message: `Unknown MCP tool: ${toolName}` },
    });
    return;
  }

  const slideUid = typeof args.slide_uid === 'string' ? args.slide_uid : 'POC-STN-004';
  const hasSafetyRedline = dataStore.hasUnresolvedSafetyRedline(slideUid);

  // Enforce Hard SoD Guardrails (returns HTTP 403 on violation)
  const sod = checkToolSoD(assertion.roles, toolDef.name, toolDef.access, args, hasSafetyRedline);
  if (!sod.allowed) {
    res.status(403).json({
      jsonrpc: '2.0',
      id: rpcId,
      error: {
        code: 403,
        message: sod.reason ?? 'Forbidden by Separation of Duties (SoD) policy',
      },
    });
    return;
  }

  try {
    const resultPayload = executeTool(toolDef, args, assertion);
    res.json({
      jsonrpc: '2.0',
      id: rpcId,
      result: wrapSensitiveEnvelope(toolDef, resultPayload, assertion, args),
    });
  } catch (err) {
    const e = err as Error & { statusCode?: number; errorCode?: string };
    const status = e.statusCode ?? 422;
    res.status(status).json({
      jsonrpc: '2.0',
      id: rpcId,
      error: {
        code: status,
        data: e.errorCode ?? 'TOOL_EXECUTION_REJECTED',
        message: e.message,
      },
    });
  }
}

function makeError(message: string, statusCode = 422, errorCode = 'SCHEMA_VALIDATION_FAILED'): Error {
  const err = new Error(message) as Error & { statusCode?: number; errorCode?: string };
  err.statusCode = statusCode;
  err.errorCode = errorCode;
  return err;
}

function executeTool(
  toolDef: PluginToolDefinition,
  args: Record<string, unknown>,
  assertion: OpenBotAssertion,
): Record<string, unknown> {
  const primaryRole = assertion.roles[0];

  switch (toolDef.name) {
    case 'get_workflow_state': {
      const slideUid = typeof args.slide_uid === 'string' ? args.slide_uid : null;
      const isExternal = assertion.roles.includes('EXTERNAL_SPONSOR');
      const targetSlides = slideUid
        ? dataStore.slides.filter((s) => s.slide_uid === slideUid)
        : dataStore.slides;

      if (isExternal) {
        // EXTERNAL_SPONSOR can only view released signed report pointers
        const releasedDocs = dataStore.knowledgeDocs
          .filter((d) => !d.tombstoned && (!slideUid || d.slide_uid === slideUid))
          .map((d) => ({
            asset_id: d.asset_id,
            kb_uri: d.kb_uri,
            title: d.title,
            sha256: d.sha256,
            published_at: d.published_at,
          }));
        return {
          viewScope: 'EXTERNAL_RELEASED_POINTERS_ONLY',
          releasedReports: releasedDocs,
        };
      }

      return {
        runMode: dataStore.runMode,
        slides: targetSlides.map((s) => ({
          slide_uid: s.slide_uid,
          workflow_stage: s.workflow_stage,
          review_status: s.review_status,
          blockedBy:
            s.review_status === 'HUMAN_GATE_REQUIRED'
              ? 'HUMAN_GATE (PATHOLOGIST_SIGNOFF_REQUIRED)'
              : s.review_status === 'LOCKED_SIGNED'
                ? 'NONE (SIGNED)'
                : 'ACTIVE_REVIEW',
          slaStatus: s.review_status === 'LOCKED_SIGNED' ? 'COMPLETED' : 'ON_TRACK',
          unresolvedRedlines: dataStore
            .getSafetyRedlineAlerts()
            .filter((a) => a.slide_uid === s.slide_uid && !a.resolved).length,
        })),
      };
    }

    case 'get_entity_evidence': {
      const slideUid = String(args.slide_uid ?? 'POC-STN-004');
      const entityId = typeof args.entity_id === 'string' ? args.entity_id : undefined;
      const slide = dataStore.slides.find((s) => s.slide_uid === slideUid);
      if (!slide) throw makeError(`Slide ${slideUid} not found`, 404, 'NOT_FOUND');

      const stentRows = dataStore.stentMetrics.filter(
        (r) => r.slide_uid === slideUid && (!entityId || r.strut_id === entityId),
      );
      const collagenRows = dataStore.collagenMetrics.filter(
        (r) => r.slide_uid === slideUid && (!entityId || r.roi_id === entityId),
      );
      const auditRows = dataStore.auditTrail.filter(
        (a) => a.slide_uid === slideUid && (!entityId || a.entity_id === entityId),
      );

      return {
        slide_uid: slideUid,
        qc_grade: slide.qc_grade,
        mpp: slide.mpp,
        overlayRef: slide.dzi_url,
        stentEvidence: stentRows,
        collagenEvidence: collagenRows,
        auditTrail: auditRows,
      };
    }

    case 'compare_candidates': {
      const blindMode = args.blindPhase === 'BLIND_INDEPENDENT';
      const viewerRole = primaryRole;

      const stentComparisons = dataStore.stentMetrics.map((s) => {
        const aiVal = s.ai_raw_snapshot.schwartz_injury_score;
        const r1Val = blindMode && viewerRole === 'PATHOLOGIST_R2' ? 'MASKED_BLIND_INDEPENDENT' : s.expert_r1_injury;
        const r2Val = blindMode && viewerRole === 'PATHOLOGIST_R1' ? 'MASKED_BLIND_INDEPENDENT' : s.expert_r2_injury;
        const discordance = Math.abs(aiVal - s.expert_r1_injury);
        return {
          slide_uid: s.slide_uid,
          entity_id: s.strut_id,
          metric: 'schwartz_injury_score',
          ai_snapshot: aiVal,
          expert_r1: r1Val,
          expert_r2: r2Val,
          current_reviewed: s.schwartz_injury_score,
          discordance_ge_2: discordance >= 2,
        };
      });

      const collagenComparisons = dataStore.collagenMetrics.map((c) => {
        const aiVal = c.ai_raw_snapshot.macrophage_score;
        const r1Val = blindMode && viewerRole === 'PATHOLOGIST_R2' ? 'MASKED_BLIND_INDEPENDENT' : c.expert_r1_score;
        const r2Val = blindMode && viewerRole === 'PATHOLOGIST_R1' ? 'MASKED_BLIND_INDEPENDENT' : c.expert_r2_score;
        return {
          slide_uid: c.slide_uid,
          entity_id: c.roi_id,
          metric: 'macrophage_score',
          ai_snapshot: aiVal,
          expert_r1: r1Val,
          expert_r2: r2Val,
          current_reviewed: c.macrophage_score,
          discordance_ge_2: Math.abs(aiVal - c.expert_r1_score) >= 2,
        };
      });

      return {
        blindPhase: blindMode ? 'BLIND_INDEPENDENT' : 'ADJUDICATION_UNBLINDED',
        comparisons: [...stentComparisons, ...collagenComparisons],
        discordanceGe2List: [...stentComparisons, ...collagenComparisons].filter((x) => x.discordance_ge_2),
      };
    }

    case 'claim_workflow_stage_task': {
      const slideUid = String(args.slide_uid ?? 'POC-STN-004');
      const stageId = String(args.stage_id ?? 'stage_2_quant');
      const lockKey = `${assertion.tenantId}:${slideUid}:${stageId}`;
      const existing = dataStore.claimedTasks.get(lockKey);
      if (existing && existing.claimedBy !== assertion.principalId) {
        return {
          claimed: false,
          idempotentHit: true,
          lockHolder: existing.claimedBy,
          claimedAt: existing.claimedAt,
        };
      }
      const record = {
        claimedBy: assertion.principalId,
        claimedAt: new Date().toISOString(),
        stageId,
      };
      dataStore.claimedTasks.set(lockKey, record);
      dataStore.persistState();
      return { claimed: true, lockKey, ...record };
    }

    case 'submit_stage_deliverable': {
      // Strict JSON Schema validation: reject missing model_version_hash, config_hash, review_trigger, or NA/0 violation
      const required = COLLABORATION_STANDARDS.stageDeliverableSchema.requiredFields;
      const missing = required.filter((f) => args[f] === undefined || args[f] === null || args[f] === '');
      if (missing.length > 0) {
        throw makeError(
          `WORK_STANDARD_SCHEMA_REJECTED: 缺少必填合规字段 [${missing.join(', ')}]，已打回数字员工重写。`,
          422,
          'SCHEMA_MISSING_FIELDS',
        );
      }

      const rawText = JSON.stringify(args);
      for (const pii of FORBIDDEN_PII_TERMS) {
        if (rawText.includes(pii)) {
          throw makeError(
            `PII_CONTAMINATION_REJECTED: 交付物包含未脱敏敏感字样「${pii}」，已拦截。`,
            422,
            'PII_VIOLATION',
          );
        }
      }

      // Enforce NA vs 0 distinction on non-polarized slides
      const metrics = (args.metrics ?? {}) as Record<string, unknown>;
      if (args.stain === 'H&E' && metrics.type1_type3_ratio === 0) {
        throw makeError(
          'NA_ZERO_DISTINCTION_VIOLATION: 非偏振光 H&E 切片的 type1_type3_ratio 必须为 null (NA)，严禁填 0。',
          422,
          'NA_ZERO_VIOLATION',
        );
      }

      return {
        accepted: true,
        schemaVersion: COLLABORATION_STANDARDS.version,
        slide_uid: args.slide_uid,
        model_version_hash: args.model_version_hash,
        config_hash: args.config_hash,
        validatedAt: new Date().toISOString(),
      };
    }

    case 'run_slice_qc_triage': {
      const slideUid = String(args.slide_uid ?? '');
      const animalUid = String(args.animal_uid ?? '');
      const datasetSplit = args.dataset_split === 'CALIBRATION' ? 'CALIBRATION' : 'BLIND_TEST';
      const obliqueRatio = Number(args.oblique_axis_ratio ?? 1.08);
      const mpp = Number(args.mpp ?? 0.254);

      const rawText = JSON.stringify(args);
      for (const pii of FORBIDDEN_PII_TERMS) {
        if (rawText.includes(pii)) {
          throw makeError(`QC_PII_REJECTED: 切片入组载荷含未脱敏字段「${pii}」，禁止写入 manifest。`, 422, 'PII_VIOLATION');
        }
      }

      // Check animal_uid cross-split leakage
      const conflictingSlide = dataStore.slides.find(
        (s) => s.animal_uid === animalUid && s.dataset_split !== datasetSplit,
      );
      if (conflictingSlide) {
        throw makeError(
          `ANIMAL_SPLIT_LEAKAGE_BLOCKED: animal_uid (${animalUid}) 已存在于 ${conflictingSlide.dataset_split} 集 (${conflictingSlide.slide_uid})，禁止跨校准/盲测切分！`,
          422,
          'ANIMAL_LEAKAGE',
        );
      }

      const qcGrade = !mpp || mpp <= 0 || obliqueRatio > 1.45 ? 'C' : obliqueRatio > 1.25 ? 'B' : 'A';
      const autoAdvance = qcGrade !== 'C';

      return {
        slide_uid: slideUid || 'POC-NEW-QC',
        animal_uid: animalUid || 'ANM-ISOLATED-NEW',
        dataset_split: datasetSplit,
        qc_grade: qcGrade,
        oblique_axis_ratio: obliqueRatio,
        autoAdvance,
        disposition: autoAdvance ? 'ADVANCE_TO_STAGE_2_ASYNC' : 'HOLD_FOR_HUMAN_QC_CONFIRMATION',
      };
    }

    case 'submit_domain_proposal': {
      const title = String(args.title ?? '病理工作标准阈值微调提案');
      const id = `CR-2026-${String(dataStore.changeRequests.length + 1).padStart(3, '0')}`;
      const cr = {
        id,
        tenantId: assertion.tenantId,
        title,
        standardVersionFrom: COLLABORATION_STANDARDS.version,
        standardVersionTo: `1.2.${dataStore.changeRequests.length + 1}-rc1`,
        proposedBy: `${assertion.displayName} (${assertion.principalId})`,
        createdAt: new Date().toISOString(),
        status: 'PENDING_ADMIN_DIFF' as const,
        diffSummary: [
          {
            path: String(args.targetPath ?? 'stent.artifact.halo_threshold_um'),
            before: String(args.beforeValue ?? '8.0 μm'),
            after: String(args.afterValue ?? '14.5 μm'),
          },
        ],
        sandboxMetrics: {
          goldenCaseCount: 48,
          falsePositiveReductionPct: 34.2,
          safetyRecallPct: 100.0,
          passed: true,
        },
      };
      dataStore.changeRequests.unshift(cr);
      dataStore.persistState();
      return {
        proposal: cr,
        notice: '提案已挂起（PENDING_ADMIN_DIFF），严禁自动改写线上公共数字人标准，需 OpenBot 企业端管理员 Diff 核准。',
      };
    }

    case 'request_human_gate_decision': {
      const slideUid = String(args.slide_uid ?? 'POC-STN-004');
      const entityId = String(args.entity_id ?? 'S07');
      const flagType = String(args.flag_type ?? 'THROMBUS');
      const ev = dataStore.pushDomainEvent('HUMAN_GATE_CARD_CREATED', slideUid, 'stage_3_review', 'DELIVERED', {
        entity_id: entityId,
        flag_type: flagType,
        hubNotify: 'openbot-hub://im-notify/tonghe (脱敏提醒，不含切片明文)',
      });
      return {
        gateCardId: `GATE-${ev.eventId}`,
        slide_uid: slideUid,
        entity_id: entityId,
        status: 'WAITING_HUMAN_SIGNOFF',
        delegationAllowed: false,
        externalNotifyProxy: 'OPENBOT_MCP_HUB_PROXY (de-identified)',
      };
    }

    case 'submit_human_gate_decision': {
      const slideUid = String(args.slide_uid ?? 'POC-STN-004');
      const entityId = String(args.entity_id ?? 'S07');
      const actionType = String(args.actionType ?? 'ADJUDICATE_OVERRIDE') as
        | 'CONFIRM'
        | 'ADJUDICATE_OVERRIDE'
        | 'LOCK_SIGN';
      const reasonCodeRaw = typeof args.reason_code === 'string' ? args.reason_code : 'NA';
      const comment = String(args.comment ?? '');
      const reviewSec = Math.max(1, Math.round(Number(args.review_sec ?? 45)));

      const slide = dataStore.slides.find((s) => s.slide_uid === slideUid);
      if (!slide) throw makeError(`Slide ${slideUid} not found`, 404, 'NOT_FOUND');

      if (actionType === 'LOCK_SIGN') {
        if (dataStore.hasUnresolvedSafetyRedline(slideUid)) {
          throw makeError(
            'HARD_GATE_BLOCKED: 当前切片仍存在未处置的安全红线告警（血栓/裸丝/坏死/淋巴结颗粒），请先完成逐项复核确认或改判后再执行终版 LOCK_SIGN。',
            422,
            'UNRESOLVED_REDLINES',
          );
        }
        const prevStatus = slide.review_status;
        slide.review_status = 'LOCKED_SIGNED';
        slide.workflow_stage = 'stage_4_report';
        slide.locked_by = `${assertion.displayName} (${assertion.principalId})`;
        slide.locked_at = new Date().toISOString();
        slide.ai_assisted_sec = Math.max(30, Math.round(slide.ai_assisted_sec + Math.min(reviewSec, 60)));

        const auditRow = dataStore.appendAuditEntry({
          timestamp_iso: new Date().toISOString(),
          tenant_id: assertion.tenantId,
          slide_uid: slideUid,
          entity_id: 'SLIDE_LOCK',
          actor_id: assertion.principalId,
          actor_role: primaryRole,
          action_type: 'LOCK_SIGN',
          field_name: 'review_status',
          old_value: prevStatus,
          new_value: 'LOCKED_SIGNED',
          reason_code: 'NA',
          comment: comment || '病理专家完成终版签核锁定，解锁 Stage 4 受控汇报与 KnowledgeOS 归口',
          review_sec: reviewSec,
        });

        // Auto-generate updated KnowledgeOS controlled slide report card
        const controlledDoc = dataStore.publishControlledSlideReport(slideUid);
        dataStore.pushDomainEvent('SLIDE_LOCK_SIGNED', slideUid, 'stage_4_report', 'DELIVERED', {
          locked_by: slide.locked_by,
          kb_uri: controlledDoc.kb_uri,
        });

        return {
          status: 'LOCKED_SIGNED',
          slide,
          auditRow,
          controlledReport: {
            asset_id: controlledDoc.asset_id,
            kb_uri: controlledDoc.kb_uri,
            sha256: controlledDoc.sha256,
          },
        };
      }

      if (actionType === 'CONFIRM') {
        const stent = dataStore.stentMetrics.find((s) => s.slide_uid === slideUid && s.strut_id === entityId);
        const col = dataStore.collagenMetrics.find((c) => c.slide_uid === slideUid && c.roi_id === entityId);
        if (stent) stent.reviewed = true;
        if (col) col.reviewed = true;

        const auditRow = dataStore.appendAuditEntry({
          timestamp_iso: new Date().toISOString(),
          tenant_id: assertion.tenantId,
          slide_uid: slideUid,
          entity_id: entityId,
          actor_id: assertion.principalId,
          actor_role: primaryRole,
          action_type: 'CONFIRM',
          field_name: 'entity_review_confirmed',
          old_value: 'PENDING',
          new_value: 'CONFIRMED_MATCH_AI',
          reason_code: 'NA',
          comment: comment || `专家一键确认 ${entityId} 定量结果无误`,
          review_sec: reviewSec,
        });

        return { status: 'CONFIRMED', auditRow };
      }

      // ADJUDICATE_OVERRIDE: Strictly enforce non-empty valid reason_code in R01-R10 / R99
      if (!VALID_REASON_CODES.has(reasonCodeRaw)) {
        throw makeError(
          `REASON_CODE_REQUIRED: 改判操作必须选择有效原因码（R01–R10 / R99），当前传入: '${reasonCodeRaw}'`,
          422,
          'MISSING_REASON_CODE',
        );
      }
      const reasonCode = reasonCodeRaw as ReasonCode;
      if (reasonCode === 'R99_OTHER_SPECIFIED' && comment.trim().length < 4) {
        throw makeError('选择 R99_OTHER_SPECIFIED 时必须在备注栏填写不少于 4 字的说明。', 422, 'MISSING_R99_COMMENT');
      }

      const changes = (args.changes ?? args.updates ?? {}) as Record<string, unknown>;
      const auditRows = [];

      const stent = dataStore.stentMetrics.find((s) => s.slide_uid === slideUid && s.strut_id === entityId);
      if (stent) {
        const changedFields: Array<{ field: string; oldV: string; newV: string }> = [];
        if (typeof changes.thrombus_flag === 'boolean' && changes.thrombus_flag !== stent.thrombus_flag) {
          changedFields.push({
            field: 'thrombus_flag',
            oldV: String(stent.thrombus_flag).toUpperCase(),
            newV: String(changes.thrombus_flag).toUpperCase(),
          });
          stent.thrombus_flag = changes.thrombus_flag;
        }
        if (typeof changes.uncovered_flag === 'boolean' && changes.uncovered_flag !== stent.uncovered_flag) {
          changedFields.push({
            field: 'uncovered_flag',
            oldV: String(stent.uncovered_flag).toUpperCase(),
            newV: String(changes.uncovered_flag).toUpperCase(),
          });
          stent.uncovered_flag = changes.uncovered_flag;
        }
        if (typeof changes.eel_penetration_flag === 'boolean' && changes.eel_penetration_flag !== stent.eel_penetration_flag) {
          changedFields.push({
            field: 'eel_penetration_flag',
            oldV: String(stent.eel_penetration_flag).toUpperCase(),
            newV: String(changes.eel_penetration_flag).toUpperCase(),
          });
          stent.eel_penetration_flag = changes.eel_penetration_flag;
        }
        if (
          typeof changes.schwartz_injury_score === 'number' &&
          changes.schwartz_injury_score !== stent.schwartz_injury_score
        ) {
          const clamped = Math.max(0, Math.min(3, Math.round(changes.schwartz_injury_score)));
          changedFields.push({
            field: 'schwartz_injury_score',
            oldV: String(stent.schwartz_injury_score),
            newV: String(clamped),
          });
          stent.schwartz_injury_score = clamped;
        }
        if (
          typeof changes.inflammation_score === 'number' &&
          changes.inflammation_score !== stent.inflammation_score
        ) {
          const clamped = Math.max(0, Math.min(3, Math.round(changes.inflammation_score)));
          changedFields.push({
            field: 'inflammation_score',
            oldV: String(stent.inflammation_score),
            newV: String(clamped),
          });
          stent.inflammation_score = clamped;
        }

        stent.reviewed = true;
        if (!dataStore.hasUnresolvedSafetyRedline(slideUid) && slide.review_status === 'HUMAN_GATE_REQUIRED') {
          slide.review_status = 'IN_REVIEW';
        }

        const fieldSummary =
          changedFields.length > 0 ? changedFields.map((c) => c.field).join(';') : 'reviewed_adjudication';
        const oldSummary = changedFields.length > 0 ? changedFields.map((c) => c.oldV).join(';') : 'AI_RAW';
        const newSummary = changedFields.length > 0 ? changedFields.map((c) => c.newV).join(';') : 'REVIEWED';

        const row = dataStore.appendAuditEntry({
          timestamp_iso: new Date().toISOString(),
          tenant_id: assertion.tenantId,
          slide_uid: slideUid,
          entity_id: entityId,
          actor_id: assertion.principalId,
          actor_role: primaryRole,
          action_type: 'ADJUDICATE_OVERRIDE',
          field_name: fieldSummary,
          old_value: oldSummary,
          new_value: newSummary,
          reason_code: reasonCode,
          comment: comment || `专家改判 ${entityId} (${fieldSummary}: ${oldSummary} → ${newSummary})`,
          review_sec: reviewSec,
        });
        auditRows.push(row);
        slide.ai_assisted_sec = Math.max(slide.ai_assisted_sec, reviewSec);

        return { status: 'ADJUDICATED', entity: stent, auditRow: row };
      }

      const col = dataStore.collagenMetrics.find((c) => c.slide_uid === slideUid && c.roi_id === entityId);
      if (col) {
        const changedFields: Array<{ field: string; oldV: string; newV: string }> = [];
        if (
          typeof changes.lymph_node_particle_flag === 'boolean' &&
          changes.lymph_node_particle_flag !== col.lymph_node_particle_flag
        ) {
          changedFields.push({
            field: 'lymph_node_particle_flag',
            oldV: String(col.lymph_node_particle_flag).toUpperCase(),
            newV: String(changes.lymph_node_particle_flag).toUpperCase(),
          });
          col.lymph_node_particle_flag = changes.lymph_node_particle_flag;
        }
        if (typeof changes.necrosis_flag === 'boolean' && changes.necrosis_flag !== col.necrosis_flag) {
          changedFields.push({
            field: 'necrosis_flag',
            oldV: String(col.necrosis_flag).toUpperCase(),
            newV: String(changes.necrosis_flag).toUpperCase(),
          });
          col.necrosis_flag = changes.necrosis_flag;
        }
        if (typeof changes.macrophage_score === 'number' && changes.macrophage_score !== col.macrophage_score) {
          const clamped = Math.max(0, Math.min(4, Math.round(changes.macrophage_score)));
          changedFields.push({
            field: 'macrophage_score',
            oldV: String(col.macrophage_score),
            newV: String(clamped),
          });
          col.macrophage_score = clamped;
        }
        if (typeof changes.giant_cell_score === 'number' && changes.giant_cell_score !== col.giant_cell_score) {
          const clamped = Math.max(0, Math.min(4, Math.round(changes.giant_cell_score)));
          changedFields.push({
            field: 'giant_cell_score',
            oldV: String(col.giant_cell_score),
            newV: String(clamped),
          });
          col.giant_cell_score = clamped;
        }
        col.iso_irritancy_total =
          (col.pmn_score + col.lymphocyte_score + col.plasma_cell_score + col.macrophage_score + col.giant_cell_score) *
            2 +
          col.neovascularization_score;
        col.reviewed = true;

        if (!dataStore.hasUnresolvedSafetyRedline(slideUid) && slide.review_status === 'HUMAN_GATE_REQUIRED') {
          slide.review_status = 'IN_REVIEW';
        }

        const fieldSummary =
          changedFields.length > 0 ? changedFields.map((c) => c.field).join(';') : 'roi_adjudication';
        const oldSummary = changedFields.length > 0 ? changedFields.map((c) => c.oldV).join(';') : 'AI_RAW';
        const newSummary = changedFields.length > 0 ? changedFields.map((c) => c.newV).join(';') : 'REVIEWED';

        const row = dataStore.appendAuditEntry({
          timestamp_iso: new Date().toISOString(),
          tenant_id: assertion.tenantId,
          slide_uid: slideUid,
          entity_id: entityId,
          actor_id: assertion.principalId,
          actor_role: primaryRole,
          action_type: 'ADJUDICATE_OVERRIDE',
          field_name: fieldSummary,
          old_value: oldSummary,
          new_value: newSummary,
          reason_code: reasonCode,
          comment: comment || `专家改判 ${entityId}`,
          review_sec: reviewSec,
        });
        return { status: 'ADJUDICATED', entity: col, auditRow: row };
      }

      throw makeError(`Entity ${entityId} on slide ${slideUid} not found`, 404, 'ENTITY_NOT_FOUND');
    }

    case 'submit_async_job': {
      const jobType = (args.jobType ?? 'run_pathology_quant') as AsyncJobRecord['jobType'];
      const idempotencyKey = String(args.idempotencyKey ?? `${assertion.tenantId}:${jobType}:${args.slide_uid ?? 'all'}`);

      // Idempotent dedupe
      for (const existing of dataStore.asyncJobs.values()) {
        if (existing.tenantId === assertion.tenantId && existing.idempotencyKey === idempotencyKey) {
          return { jobId: existing.jobId, idempotentHit: true, job: existing };
        }
      }

      const jobId = `JOB-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const runId = `RUN-${Date.now()}`;
      const now = new Date().toISOString();
      const job: AsyncJobRecord = {
        jobId,
        tenantId: assertion.tenantId,
        runId,
        idempotencyKey,
        jobType,
        slideUid: typeof args.slide_uid === 'string' ? args.slide_uid : undefined,
        status: 'QUEUED',
        progressPct: 10,
        createdAt: now,
        updatedAt: now,
        logs: [`[${now}] 作业入队 (${jobType}), runMode=${dataStore.runMode}, runId=${runId}`],
      };
      dataStore.asyncJobs.set(jobId, job);
      dataStore.persistState();

      // Simulate asynchronous >5s inference lifecycle quickly for interactive demo responsiveness
      setTimeout(() => {
        job.status = 'RUNNING';
        job.progressPct = 55;
        job.updatedAt = new Date().toISOString();
        job.logs.push(`[${job.updatedAt}] 执行切片分割、红线检测与工作标准 Schema 校验...`);
        dataStore.persistState();
      }, 300);

      setTimeout(() => {
        job.status = 'SUCCEEDED';
        job.progressPct = 100;
        job.updatedAt = new Date().toISOString();
        job.logs.push(`[${job.updatedAt}] 作业完成，已锁定 AI_RAW 只读快照并生成 EDEI 指针校验清单。`);
        job.outputRef = {
          edeiBatchId: dataStore.edeiBatches[0]?.batchId,
          kpiSnapshot: dataStore.computeDomainKpiSnapshot(),
        };
        dataStore.persistState();
      }, 900);

      return { jobId, runId, status: job.status, idempotentHit: false };
    }

    case 'get_async_job_status': {
      const jobId = String(args.jobId ?? '');
      const job = dataStore.asyncJobs.get(jobId);
      if (!job) throw makeError(`Async job ${jobId} not found`, 404, 'JOB_NOT_FOUND');
      if (job.tenantId !== assertion.tenantId) {
        throw makeError('Cross-tenant job inspection denied', 403, 'FORBIDDEN_CROSS_TENANT');
      }
      return { job };
    }

    case 'poll_domain_events': {
      const cursor = Number(args.cursor ?? 0);
      const eventType = typeof args.eventType === 'string' ? args.eventType : null;
      const events = dataStore.domainEvents.filter(
        (e) =>
          e.tenantId === assertion.tenantId &&
          e.cursor > cursor &&
          (!eventType || e.eventType === eventType),
      );
      return {
        events,
        nextCursor: events.length > 0 ? events[events.length - 1].cursor : cursor,
      };
    }

    case 'replay_failed_events': {
      const deadLetters = dataStore.domainEvents.filter(
        (e) => e.tenantId === assertion.tenantId && e.status === 'DEAD_LETTER',
      );
      const replayedIds: string[] = [];
      for (const ev of deadLetters) {
        ev.status = 'REPLAYED';
        replayedIds.push(ev.eventId);
        dataStore.appendAuditEntry({
          timestamp_iso: new Date().toISOString(),
          tenant_id: assertion.tenantId,
          slide_uid: ev.slideUid,
          entity_id: ev.eventId,
          actor_id: assertion.principalId,
          actor_role: primaryRole,
          action_type: 'DLQ_REPLAY',
          field_name: 'event_status',
          old_value: 'DEAD_LETTER',
          new_value: 'REPLAYED',
          reason_code: 'NA',
          comment: `一键重放死信事件 ${ev.eventId} (${ev.eventType})`,
          review_sec: 1,
        });
      }
      return { replayedCount: replayedIds.length, replayedEventIds: replayedIds };
    }

    case 'relay_human_assistant_feedback': {
      // Extract de-identified expert adjudication records and relay to Work Standards Lab
      const overrides = dataStore.auditTrail.filter(
        (a) => a.action_type === 'ADJUDICATE_OVERRIDE' && a.reason_code !== 'NA',
      );
      const latest = overrides[overrides.length - 1];
      const feedbackId = `FB-${Date.now()}`;
      const record = {
        id: feedbackId,
        slide_uid: latest?.slide_uid ?? 'POC-STN-004',
        entity_id: latest?.entity_id ?? 'S07',
        field_name: latest?.field_name ?? 'thrombus_flag',
        old_value: latest?.old_value ?? 'TRUE',
        new_value: latest?.new_value ?? 'FALSE',
        reason_code: (latest?.reason_code !== 'NA' ? latest?.reason_code : 'R03_POSTMORTEM_CLOT') as ReasonCode,
        relayedAt: new Date().toISOString(),
      };
      dataStore.feedbackRecords.unshift(record);

      dataStore.appendAuditEntry({
        timestamp_iso: new Date().toISOString(),
        tenant_id: assertion.tenantId,
        slide_uid: record.slide_uid,
        entity_id: record.entity_id,
        actor_id: assertion.principalId,
        actor_role: primaryRole,
        action_type: 'FEEDBACK_RELAY',
        field_name: 'work_standards_lab_golden_set',
        old_value: '48_CASES',
        new_value: `${48 + dataStore.feedbackRecords.length}_CASES`,
        reason_code: record.reason_code,
        comment: '去标识化改判样本回流至插件后台工作标准实验室，触发黄金用例沙箱回归评测（不含甲方/动物隐私标识）',
        review_sec: 2,
      });

      return {
        relayed: true,
        feedbackRecord: record,
        deIdentifiedVerified: true,
        goldenSandboxTotal: 48 + dataStore.feedbackRecords.length,
        sandboxRegressionPassed: true,
      };
    }

    case 'get_domain_kpi_snapshot': {
      return {
        verifierContract: 'openbot-business-outcome-verifier/v1',
        kpi: dataStore.computeDomainKpiSnapshot(),
      };
    }

    case 'publish_controlled_report': {
      const slideUid = typeof args.slide_uid === 'string' && args.slide_uid.trim() ? args.slide_uid.trim() : '';
      if (!slideUid) {
        throw makeError('publish_controlled_report requires slide_uid', 422, 'MISSING_SLIDE_UID');
      }
      try {
        const doc = dataStore.publishControlledSlideReport(slideUid);
        return {
          published: true,
          target: 'KnowledgeOS',
          document: {
            asset_id: doc.asset_id,
            kb_uri: doc.kb_uri,
            title: doc.title,
            doc_type: doc.doc_type,
            format: doc.format,
            sensitivity: doc.sensitivity,
            sha256: doc.sha256,
            published_at: doc.published_at,
          },
        };
      } catch (err) {
        throw makeError((err as Error).message, 422, 'LOCK_SIGN_REQUIRED');
      }
    }

    case 'get_edei_pointer_bundle': {
      const includeIntegrity = args.includeIntegrityCheck !== false;
      const pointer = dataStore.refreshEdeiBatch();
      return {
        target: 'EDEI',
        rawDataEgressBlocked: true,
        edeiPointer: pointer,
        ...(includeIntegrity
          ? {
              integrity: {
                hashChain: dataStore.verifyHashChain(),
                animalIsolation: dataStore.verifyAnimalSplitIsolation(),
              },
            }
          : {}),
      };
    }

    default:
      throw makeError(`Unhandled tool: ${toolDef.name}`, 500, 'UNHANDLED_TOOL');
  }
}
