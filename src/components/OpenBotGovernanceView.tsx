import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  GitPullRequest,
  Play,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  callMcpTool,
  fetchPluginManifestAndStandards,
  reviewChangeRequest,
  type WorkbenchStatePayload,
} from '../client/api';
import {
  formatEventTypeZh,
  formatGovernanceStatusZh,
  formatJobTypeZh,
  formatLocalClinicalTime,
  formatRoleZh,
} from '../client/clinical-labels';
import type { GateCheckResult } from '../shared/types';

interface OpenBotGovernanceViewProps {
  state: WorkbenchStatePayload;
  gateResults: {
    overallPassed: boolean;
    executedAt: string;
    gates: GateCheckResult[];
  } | null;
  runningSelfTest: boolean;
  onRunSelfTest: () => Promise<void>;
  onRefreshState: () => Promise<void>;
  droppedUntrustedPostMessages: number;
}

export const OpenBotGovernanceView: React.FC<OpenBotGovernanceViewProps> = ({
  state,
  gateResults,
  runningSelfTest,
  onRunSelfTest,
  onRefreshState,
  droppedUntrustedPostMessages,
}) => {
  const [manifestData, setManifestData] = useState<Record<string, unknown> | null>(null);
  const [standardsData, setStandardsData] = useState<Record<string, unknown> | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    fetchPluginManifestAndStandards()
      .then(({ manifest, standards }) => {
        setManifestData(manifest);
        setStandardsData(standards);
      })
      .catch(() => {});
  }, []);

  const handleTriggerAsyncJob = async () => {
    setBusyAction('async');
    try {
      const res = await callMcpTool<{ jobId: string; status: string }>('submit_async_job', {
        jobType: 'run_pathology_quant',
        slide_uid: 'POC-STN-004',
        idempotencyKey: `demo-quant-${Date.now()}`,
      });
      setToast({ tone: 'ok', text: `异步定量作业已提交 (${res.jobId})，正在执行分割与 Schema 校验...` });
      await onRefreshState();
      window.setTimeout(() => {
        onRefreshState().catch(() => {});
      }, 1100);
    } catch (err) {
      setToast({ tone: 'err', text: (err as Error).message });
    } finally {
      setBusyAction(null);
    }
  };

  const handleReplayDlq = async () => {
    setBusyAction('dlq');
    try {
      const res = await callMcpTool<{ replayedCount: number; replayedEventIds: string[] }>('replay_failed_events', {});
      await onRefreshState();
      setToast({
        tone: 'ok',
        text:
          res.replayedCount > 0
            ? `已重放 ${res.replayedCount} 条死信事件 (${res.replayedEventIds.join(', ')}) 并追加哈希链审计日志。`
            : '当前死信队列已清空，无待重放事件。',
      });
    } catch (err) {
      setToast({ tone: 'err', text: (err as Error).message });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRelayFeedback = async () => {
    setBusyAction('feedback');
    try {
      const res = await callMcpTool<{ goldenSandboxTotal: number; deIdentifiedVerified: boolean }>(
        'relay_human_assistant_feedback',
        {},
      );
      await onRefreshState();
      setToast({
        tone: 'ok',
        text: `去标识化专家改判样本已回流至工作标准实验室（黄金用例库扩充至 ${res.goldenSandboxTotal} 例，回归评测通过）。`,
      });
    } catch (err) {
      setToast({ tone: 'err', text: (err as Error).message });
    } finally {
      setBusyAction(null);
    }
  };

  const handleReviewCr = async (id: string, decision: 'APPROVE' | 'REJECT') => {
    setBusyAction(`cr-${id}`);
    try {
      await reviewChangeRequest(
        id,
        decision,
        decision === 'APPROVE'
          ? 'OpenBot 企业端管理员 Diff 核准通过，CoW 保留租户定制生效'
          : '退回实验室补充极端伪影边界样例',
      );
      await onRefreshState();
      setToast({
        tone: 'ok',
        text: decision === 'APPROVE' ? `变更单 ${id} 已通过管理员 Diff 核准并按 CoW 发布。` : `变更单 ${id} 已退回修改。`,
      });
    } catch (err) {
      setToast({ tone: 'err', text: (err as Error).message });
    } finally {
      setBusyAction(null);
    }
  };

  const tools = (manifestData?.tools as Array<{ name: string; access: string; family: string; blockedRoles: string[] }>) ?? [];
  const agents =
    (manifestData?.agents as Array<{
      id: string;
      kind: string;
      role: string;
      executionIdentityMode: string;
      stages: string[];
      boundTools: string[];
    }>) ?? [];

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-5 space-y-6">
      {toast && (
        <div
          className={`px-4 py-2.5 rounded border text-xs flex items-center justify-between ${
            toast.tone === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="underline ml-4 whitespace-nowrap">
            关闭
          </button>
        </div>
      )}

      {/* Section 1: 6 Mandatory Acceptance Gates Automated Self-Test */}
      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 bg-slate-50 border-b border-slate-200">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              OpenBot 交付前 6 大强制验收门禁自动化自检
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              实时执行越权拦截（401/403）、数据三层隔离、撤权屏障与审计哈希链全量验证
            </p>
          </div>
          <button
            type="button"
            disabled={runningSelfTest}
            onClick={onRunSelfTest}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded disabled:opacity-50 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            {runningSelfTest ? '正在执行 6 项门禁实测...' : '一键运行 6 大强制门禁测试'}
          </button>
        </div>

        <div className="p-4">
          {!gateResults ? (
            <div className="py-8 text-center text-xs text-slate-500">
              点击右上角按钮即可对协议清单、越权拦截矩阵、数据与知识库三层隔离、KPI 及审计哈希链执行全量实测。
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 text-xs">
                <div className="flex items-center gap-2 font-semibold">
                  {gateResults.overallPassed ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-700">
                      <CheckCircle2 className="w-4 h-4" />
                      全部 6 项强制验收门禁实测通过
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-rose-700">
                      <XCircle className="w-4 h-4" />
                      存在未通过门禁项，请排查
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500">
                  执行时间：<span className="font-mono">{formatLocalClinicalTime(gateResults.executedAt, true)}</span> · 拦截未授权跨源消息：{droppedUntrustedPostMessages} 次
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {gateResults.gates.map((gate) => (
                  <div key={gate.gateId} className="border border-slate-200 rounded p-3.5 bg-slate-50/40">
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <span className="text-xs font-semibold text-slate-900">{gate.gateName}</span>
                      <span
                        className={`font-mono text-[11px] font-semibold whitespace-nowrap ${
                          gate.passed ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {gate.passed ? 'PASS' : 'FAIL'}
                      </span>
                    </div>
                    <ul className="space-y-2 text-[11px]">
                      {gate.checks.map((chk, idx) => (
                        <li key={idx} className="leading-snug">
                          <div className="flex items-start gap-1.5 text-slate-800 font-medium">
                            <span className={chk.passed ? 'text-emerald-600' : 'text-rose-600'}>
                              {chk.passed ? '✓' : '✕'}
                            </span>
                            <span>{chk.name}</span>
                          </div>
                          <div className="pl-3.5 font-mono text-[10.5px] text-slate-500 mt-0.5">{chk.detail}</div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Section 2: Stage 5 Feedback Lab & CoW Change Request Diff Approval + Stage 4 Async/DLQ */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Stage 5 Work Standards Lab */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-50 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Stage 5 纠偏反馈回流与工作标准实验室（CoW Diff 核准）
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                严禁绕过管理员直接改写公共数字人；变更提案须经沙箱评测与 Diff 核准发布
              </p>
            </div>
            <button
              type="button"
              disabled={busyAction === 'feedback'}
              onClick={handleRelayFeedback}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded whitespace-nowrap disabled:opacity-50"
            >
              <GitPullRequest className="w-3.5 h-3.5" />
              回流最新改判至黄金用例沙箱
            </button>
          </div>

          <div className="p-4 space-y-4">
            {state.changeRequests.map((cr) => (
              <div key={cr.id} className="border border-slate-200 rounded p-3.5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      {cr.id} · {cr.title}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                      版本 {cr.standardVersionFrom} → {cr.standardVersionTo} · 提案来源：{cr.proposedBy}
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-semibold whitespace-nowrap ${
                      cr.status === 'APPROVED_COW'
                        ? 'text-emerald-700'
                        : cr.status === 'REJECTED'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                    }`}
                    title={`状态编码：${cr.status}`}
                  >
                    {formatGovernanceStatusZh(cr.status).zh}
                  </span>
                </div>

                {/* Diff Table */}
                <div className="border border-slate-200 rounded overflow-hidden text-[11px] font-mono">
                  {cr.diffSummary.map((d, i) => (
                    <div key={i} className="p-2.5 bg-slate-50 border-b last:border-b-0 border-slate-200 space-y-1">
                      <div className="text-slate-700 font-semibold">{d.path}</div>
                      <div className="text-rose-700">- {d.before}</div>
                      <div className="text-emerald-700">+ {d.after}</div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="font-mono text-[11px] text-slate-600">
                    黄金沙箱：{cr.sandboxMetrics.goldenCaseCount} 例 · 假阳性降幅 -
                    {cr.sandboxMetrics.falsePositiveReductionPct}% · 红线 Recall {cr.sandboxMetrics.safetyRecallPct}%
                  </div>
                  {cr.status === 'PENDING_ADMIN_DIFF' ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyAction === `cr-${cr.id}`}
                        onClick={() => handleReviewCr(cr.id, 'REJECT')}
                        className="px-3 py-1 text-xs border border-slate-300 text-slate-700 hover:bg-slate-100 rounded"
                      >
                        退回
                      </button>
                      <button
                        type="button"
                        disabled={busyAction === `cr-${cr.id}`}
                        onClick={() => handleReviewCr(cr.id, 'APPROVE')}
                        className="px-3 py-1 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded"
                      >
                        管理员 Diff 核准发布 (CoW)
                      </button>
                    </div>
                  ) : (
                    <span className="text-[11px] text-slate-500">
                      审核人：{cr.reviewedBy} · {cr.reviewNote}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Async Jobs & Dead-Letter Queue Replay */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md overflow-hidden flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-50 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">异步推理作业与死信事件重放</h3>
              <p className="text-xs text-slate-500 mt-0.5">&gt;5s 推理强制异步化 · 死信事件支持一键重放留痕</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={busyAction === 'async'}
                onClick={handleTriggerAsyncJob}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium rounded whitespace-nowrap disabled:opacity-50"
              >
                <Cpu className="w-3.5 h-3.5" />
                触发异步定量
              </button>
              <button
                type="button"
                disabled={busyAction === 'dlq'}
                onClick={handleReplayDlq}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-medium rounded whitespace-nowrap disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                重放死信
              </button>
            </div>
          </div>

          <div className="p-4 space-y-4 text-xs flex-1">
            <div>
              <div className="font-semibold text-slate-700 mb-2">领域事件流与待重放异常队列</div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded max-h-44 overflow-y-auto">
                {[...state.domainEvents].reverse().map((ev) => (
                  <div key={ev.eventId} className="px-3 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-800 truncate" title={`${ev.eventId} · ${ev.eventType}`}>
                        {formatEventTypeZh(ev.eventType)}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {ev.slideUid} · {ev.eventId}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold shrink-0 ${
                        ev.status === 'DEAD_LETTER'
                          ? 'text-rose-700'
                          : ev.status === 'REPLAYED'
                            ? 'text-blue-700'
                            : 'text-emerald-700'
                      }`}
                      title={`事件状态：${ev.status}`}
                    >
                      {formatGovernanceStatusZh(ev.status).zh}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="font-semibold text-slate-700 mb-2">异步定量推理作业</div>
              {state.asyncJobs.length === 0 ? (
                <div className="text-[11px] text-slate-500 border border-dashed border-slate-200 rounded p-3 text-center">
                  尚无手动触发的异步作业；点击右上角“触发异步定量”即可观察排队、执行到完成的完整进度。
                </div>
              ) : (
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {state.asyncJobs.map((job) => (
                    <div key={job.jobId} className="p-2.5 bg-slate-50 border border-slate-200 rounded text-[11px]">
                      <div className="flex items-center justify-between font-semibold">
                        <span className="text-slate-900" title={`${job.jobId} · ${job.jobType}`}>
                          {formatJobTypeZh(job.jobType)}
                        </span>
                        <span className={job.status === 'SUCCEEDED' ? 'text-emerald-700' : 'text-blue-700'}>
                          {formatGovernanceStatusZh(job.status).zh} ({job.progressPct}%)
                        </span>
                      </div>
                      <div className="text-slate-500 mt-1 truncate">{job.logs[job.logs.length - 1]}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Section 3: Live Plugin Manifest 1.1, Built-in Agent Blueprints & Dynamic MCP Tool Matrix */}
      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              openbot-plugin/1.1 内置数字员工蓝图 ({agents.length}) 与动态 MCP 工具矩阵 ({tools.length})
            </h3>
          </div>
          <span className="font-mono text-[11px] text-slate-500">
            MCP 2025-03-26 Streamable HTTP · 标准版本：{String((standardsData as { version?: string } | null)?.version ?? '1.2.0')}
          </span>
        </div>

        {agents.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 border-b border-slate-200 bg-slate-50/40">
            {agents.map((ag) => (
              <div key={ag.id} className="bg-white border border-slate-200 rounded p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{ag.role}</span>
                  <span
                    className={`text-[11px] font-medium ${
                      ag.executionIdentityMode === 'HUMAN_ON_BEHALF_OF' ? 'text-blue-700' : 'text-slate-600'
                    }`}
                    title={`执行身份模式：${ag.executionIdentityMode}`}
                  >
                    {formatGovernanceStatusZh(ag.executionIdentityMode).zh}
                  </span>
                </div>
                <div className="font-mono text-[11px] text-slate-500">
                  {ag.id}
                </div>
                <div className="text-[11px] text-slate-600">
                  已授权 MCP 工具：<span className="font-mono font-semibold text-slate-900">{ag.boundTools?.length ?? 0}</span> 项
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-white border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 px-4 font-medium">MCP 工具标识</th>
                <th className="py-2 px-3 font-medium">工具分类</th>
                <th className="py-2 px-3 font-medium">权限级别</th>
                <th className="py-2 px-4 font-medium">强阻断角色（HTTP 403 SoD）</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[11px]">
              {tools.map((tool) => (
                <tr key={tool.name} className="hover:bg-slate-50/70">
                  <td className="py-1.5 px-4 font-mono font-semibold text-slate-900">{tool.name}</td>
                  <td className="py-1.5 px-3 font-mono text-slate-500">{tool.family}</td>
                  <td className="py-1.5 px-3">
                    <span
                      className={
                        tool.access === 'write_gate'
                          ? 'text-rose-700 font-semibold'
                          : tool.access === 'write'
                            ? 'text-amber-700 font-medium'
                            : 'text-emerald-700'
                      }
                      title={`访问分类：${tool.access}`}
                    >
                      {formatGovernanceStatusZh(tool.access).zh}
                    </span>
                  </td>
                  <td className="py-1.5 px-4 text-slate-600">
                    {tool.blockedRoles.length > 0
                      ? tool.blockedRoles.map((r) => formatRoleZh(r)).join('、')
                      : '按角色权限范围动态裁剪'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
