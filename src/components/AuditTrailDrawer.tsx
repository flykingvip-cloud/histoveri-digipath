import React, { useState } from 'react';
import { BarChart3, ChevronDown, ChevronUp, ShieldCheck } from 'lucide-react';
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
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMode((m) => (m === 'collapsed' ? 'compact' : m === 'compact' ? 'expanded' : 'collapsed'))}
            className="inline-flex items-center gap-1.5 font-semibold text-slate-800 hover:text-blue-700 whitespace-nowrap"
          >
            {mode === 'expanded' ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            只追加审计留痕 poc_audit_trail.csv
          </button>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-slate-600">共 {rows.length} 条只读记录</span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span className={`inline-flex items-center gap-1 font-medium ${hashValid ? 'text-emerald-700' : 'text-rose-700'}`}>
            <ShieldCheck className="w-3.5 h-3.5" />
            {hashValid ? 'SHA-256 哈希链完整（防篡改）' : '哈希链校验异常'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode((m) => (m === 'expanded' ? 'compact' : 'expanded'))}
            className="px-2.5 py-1 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded whitespace-nowrap"
          >
            {mode === 'expanded' ? '收起至最近 3 行' : '展开全部日志'}
          </button>
          <button
            type="button"
            onClick={onJumpToDashboard}
            className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded font-medium whitespace-nowrap"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            导出与 POC 盲测验收看板 (ICC/Kappa)
          </button>
        </div>
      </div>

      {/* Append-Only Read-Only Audit Rows */}
      {mode !== 'collapsed' && (
        <div className={`${mode === 'expanded' ? 'max-h-56' : 'max-h-32'} overflow-y-auto`}>
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-white border-b border-slate-200 text-[11px] text-slate-500">
              <tr>
                <th className="py-1.5 px-3 font-medium whitespace-nowrap">序号</th>
                <th className="py-1.5 px-2 font-medium whitespace-nowrap">ISO-8601 时间戳</th>
                <th className="py-1.5 px-2 font-medium whitespace-nowrap">切片 / 实体</th>
                <th className="py-1.5 px-2 font-medium whitespace-nowrap">执行主体</th>
                <th className="py-1.5 px-2 font-medium">变更前后值</th>
                <th className="py-1.5 px-2 font-medium whitespace-nowrap">原因码</th>
                <th className="py-1.5 px-2 font-medium text-right whitespace-nowrap">耗时</th>
                <th className="py-1.5 px-3 font-medium whitespace-nowrap">哈希链 (prev → row_hash)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {visibleRows.map((row) => (
                <tr key={row.audit_seq_id} className="hover:bg-slate-50/80">
                  <td className="py-1.5 px-3 font-semibold text-slate-800 whitespace-nowrap">{row.audit_seq_id}</td>
                  <td className="py-1.5 px-2 text-slate-500 whitespace-nowrap">
                    {row.timestamp_iso.replace('T', ' ').slice(0, 19)}Z
                  </td>
                  <td className="py-1.5 px-2 text-slate-800 whitespace-nowrap">
                    {row.slide_uid} / {row.entity_id}
                  </td>
                  <td className="py-1.5 px-2 text-slate-700 whitespace-nowrap">
                    {row.actor_id} <span className="text-slate-400">({row.actor_role})</span>
                  </td>
                  <td className="py-1.5 px-2 font-sans text-slate-800 max-w-md truncate" title={row.comment}>
                    <span className="font-mono text-[11px] text-slate-600">{row.field_name}:</span>{' '}
                    <span className="text-slate-500">{row.old_value}</span> →{' '}
                    <span className="font-semibold text-blue-800">{row.new_value}</span>
                  </td>
                  <td className="py-1.5 px-2 whitespace-nowrap">
                    <span className={row.reason_code === 'NA' ? 'text-slate-400' : 'text-amber-800 font-semibold'}>
                      {row.reason_code}
                    </span>
                  </td>
                  <td className="py-1.5 px-2 text-right text-slate-600 whitespace-nowrap">{row.review_sec}s</td>
                  <td className="py-1.5 px-3 text-[11px] text-slate-500 whitespace-nowrap" title={`prev: ${row.prev_row_hash}\nrow: ${row.row_hash}`}>
                    {row.prev_row_hash.slice(0, 6)}→<span className="text-emerald-700">{row.row_hash.slice(0, 10)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
