import React, { useState } from 'react';
import { BarChart3, ChevronDown, ChevronUp, ShieldCheck } from 'lucide-react';
import {
  formatActorZh,
  formatAuditChangeSummary,
  formatEntityZh,
  formatLocalClinicalTime,
  formatReasonShortZh,
} from '../client/clinical-labels';
import type { AuditTrailRow } from '../shared/types';

interface AuditTrailDrawerProps {
  rows: AuditTrailRow[];
  hashValid: boolean;
  onJumpToDashboard: () => void;
}

export const AuditTrailDrawer: React.FC<AuditTrailDrawerProps> = ({
  rows,
  hashValid,
  onJumpToDashboard,
}) => {
  const [mode, setMode] = useState<'compact' | 'expanded' | 'collapsed'>('compact');

  const reversed = [...rows].reverse();
  const visibleRows = mode === 'compact' ? reversed.slice(0, 3) : mode === 'expanded' ? reversed : [];

  return (
    <div className="bg-white border-t border-slate-200 shrink-0">
      {/* Drawer Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMode((m) => (m === 'collapsed' ? 'compact' : m === 'compact' ? 'expanded' : 'collapsed'))}
            className="inline-flex items-center gap-1.5 font-semibold text-slate-800 hover:text-blue-700 whitespace-nowrap"
          >
            {mode === 'expanded' ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            复核审计留痕（只追加）
          </button>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-slate-600 whitespace-nowrap">共 {rows.length} 条记录</span>
          <span className="text-slate-300 hidden sm:inline" aria-hidden="true">·</span>
          <span
            className={`hidden sm:inline-flex items-center gap-1 font-medium whitespace-nowrap ${
              hashValid ? 'text-emerald-700' : 'text-rose-700'
            }`}
            title="底层基于 SHA-256 逐行串联防篡改校验，导出 poc_audit_trail.csv 可离线复核"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {hashValid ? '防篡改校验完整' : '防篡改校验异常'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMode((m) => (m === 'expanded' ? 'compact' : 'expanded'))}
            className="px-2.5 py-1 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded whitespace-nowrap"
          >
            {mode === 'expanded' ? '收起至最近 3 条' : '展开全部记录'}
          </button>
          <button
            type="button"
            onClick={onJumpToDashboard}
            className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded font-medium whitespace-nowrap"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            POC 验收看板与合规导出
          </button>
        </div>
      </div>

      {/* Append-Only Read-Only Audit Rows (Zero horizontal clipping on standard desktop screens) */}
      {mode !== 'collapsed' && (
        <div className={`${mode === 'expanded' ? 'max-h-56' : 'max-h-32'} overflow-y-auto overflow-x-auto`}>
          <table className="w-full text-left border-collapse text-xs table-auto">
            <thead className="sticky top-0 bg-white border-b border-slate-200 text-[11px] text-slate-500">
              <tr>
                <th className="py-1.5 pl-4 pr-2 font-medium whitespace-nowrap w-16">序号</th>
                <th className="py-1.5 px-2 font-medium whitespace-nowrap w-32">操作时间</th>
                <th className="py-1.5 px-2 font-medium whitespace-nowrap w-44">切片与对象</th>
                <th className="py-1.5 px-2 font-medium whitespace-nowrap w-32">操作人</th>
                <th className="py-1.5 px-2 font-medium">临床变更摘要</th>
                <th className="py-1.5 px-2 font-medium whitespace-nowrap w-36">改判原因</th>
                <th className="py-1.5 px-2 font-medium text-right whitespace-nowrap w-14">耗时</th>
                <th className="py-1.5 pl-2 pr-4 font-medium text-right whitespace-nowrap w-24">防篡改指纹</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleRows.map((row) => {
                const actor = formatActorZh(row.actor_id, row.actor_role);
                const summary = formatAuditChangeSummary(row);
                const reasonText = formatReasonShortZh(row.reason_code);
                const isReasonActive = row.reason_code !== 'NA';
                return (
                  <tr key={row.audit_seq_id} className="hover:bg-slate-50/80">
                    <td className="py-1.5 pl-4 pr-2 font-mono tabular-nums font-semibold text-slate-700 whitespace-nowrap">
                      {row.audit_seq_id}
                    </td>
                    <td
                      className="py-1.5 px-2 font-mono tabular-nums text-slate-500 whitespace-nowrap"
                      title={`UTC 时间：${row.timestamp_iso}`}
                    >
                      {formatLocalClinicalTime(row.timestamp_iso)}
                    </td>
                    <td className="py-1.5 px-2 text-slate-800 whitespace-nowrap">
                      <span className="font-mono font-medium text-slate-900">{row.slide_uid}</span>
                      <span className="text-slate-400 mx-1">·</span>
                      <span className="text-slate-700">{formatEntityZh(row.entity_id)}</span>
                    </td>
                    <td
                      className="py-1.5 px-2 text-slate-700 whitespace-nowrap"
                      title={`原始身份标识：${row.actor_id} (${row.actor_role})`}
                    >
                      <span>{actor.primary}</span>
                    </td>
                    <td
                      className="py-1.5 px-2 text-slate-800 max-w-[340px] xl:max-w-[460px] truncate"
                      title={summary.rawDetail}
                    >
                      <span className="text-slate-500 mr-1.5">[{summary.actionLabel}]</span>
                      <span className="font-medium text-slate-900">{summary.summaryText}</span>
                    </td>
                    <td
                      className="py-1.5 px-2 whitespace-nowrap"
                      title={isReasonActive ? `原始原因码：${row.reason_code}` : '无需原因码'}
                    >
                      <span className={isReasonActive ? 'text-amber-800 font-medium' : 'text-slate-400'}>
                        {reasonText}
                      </span>
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {row.review_sec}s
                    </td>
                    <td
                      className="py-1.5 pl-2 pr-4 text-right font-mono tabular-nums text-[11px] text-emerald-700 whitespace-nowrap"
                      title={`SHA-256 哈希链校验\n前序哈希：${row.prev_row_hash}\n当前哈希：${row.row_hash}`}
                    >
                      {row.row_hash.slice(0, 8)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
