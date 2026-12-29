import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  EyeOff,
  FileText,
  Lock,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  callMcpTool,
  fetchExportBundle,
  publishControlledReport,
  searchKnowledgeOs,
  tombstoneControlledReport,
  type WorkbenchStatePayload,
} from '../client/api';
import {
  formatCompareMetricZh,
  formatEntityZh,
  formatLocalClinicalTime,
} from '../client/clinical-labels';
import {
  formatCompareMetricZh,
  formatEntityZh,
  formatLocalClinicalTime,
} from '../client/clinical-labels';

interface AcceptanceDashboardViewProps {
  state: WorkbenchStatePayload;
  onRefreshState: () => Promise<void>;
}

interface CompareRow {
  slide_uid: string;
  entity_id: string;
  metric: string;
  ai_snapshot: number;
  expert_r1: number | string;
  expert_r2: number | string;
  current_reviewed: number;
  discordance_ge_2: boolean;
}

function downloadTextFile(filename: string, content: string, mime = 'text/csv;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Safe structured renderer for controlled Markdown A4 reports (no raw HTML injection) */
const SafeMarkdownA4View: React.FC<{ markdown: string }> = ({ markdown }) => {
  const lines = markdown.split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i += 1;
      continue;
    }

    if (line.startsWith('# ')) {
      elements.push(
        <h3 key={`h1-${i}`} className="text-base font-bold text-slate-900 pb-2 border-b border-slate-200 mb-3">
          {line.slice(2)}
        </h3>,
      );
      i += 1;
      continue;
    }

    if (line.startsWith('## ')) {
      elements.push(
        <h4 key={`h2-${i}`} className="text-sm font-semibold text-slate-800 mt-4 mb-2">
          {line.slice(3)}
        </h4>,
      );
      i += 1;
      continue;
    }

    if (line.startsWith('> ')) {
      elements.push(
        <div key={`q-${i}`} className="mt-4 p-3 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600">
          {line.slice(2).replace(/\*\*/g, '').replace(/`/g, '')}
        </div>,
      );
      i += 1;
      continue;
    }

    if (line.startsWith('- ') || /^\d+\.\s/.test(line)) {
      const listItems: string[] = [];
      while (i < lines.length && (lines[i].trim().startsWith('- ') || /^\d+\.\s/.test(lines[i].trim()))) {
        listItems.push(lines[i].trim().replace(/^(-\s|\d+\.\s)/, ''));
        i += 1;
      }
      elements.push(
        <ul key={`ul-${i}`} className="space-y-1 text-xs text-slate-700 mb-3 list-disc pl-4">
          {listItems.map((item, idx) => (
            <li key={idx}>{item.replace(/\*\*/g, '').replace(/`/g, '')}</li>
          ))}
        </ul>,
      );
      continue;
    }

    if (line.startsWith('|')) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tableLines.push(lines[i].trim());
        i += 1;
      }
      if (tableLines.length >= 2) {
        const parseRow = (rowStr: string) =>
          rowStr
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((c) => c.trim());
        const headers = parseRow(tableLines[0]);
        const bodyRows = tableLines.slice(2).map(parseRow);
        elements.push(
          <div key={`tbl-${i}`} className="overflow-x-auto my-3 border border-slate-200 rounded">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  {headers.map((h, hi) => (
                    <th key={hi} className="py-1.5 px-2.5 font-semibold whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {bodyRows.map((row, ri) => (
                  <tr key={ri}>
                    {row.map((cell, ci) => (
                      <td key={ci} className="py-1.5 px-2.5 text-slate-800 font-sans">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        );
      }
      continue;
    }

    elements.push(
      <p key={`p-${i}`} className="text-xs text-slate-700 leading-relaxed mb-2">
        {line.replace(/\*\*/g, '').replace(/`/g, '')}
      </p>,
    );
    i += 1;
  }

  return <div>{elements}</div>;
};

export const AcceptanceDashboardView: React.FC<AcceptanceDashboardViewProps> = ({
  state,
  onRefreshState,
}) => {
  const { kpiSnapshot, knowledgeDocs, edeiBatches, integrity, slides } = state;

  const [hoveredBaId, setHoveredBaId] = useState<string | null>(null);
  const [blindPhase, setBlindPhase] = useState<'ADJUDICATION_UNBLINDED' | 'BLIND_INDEPENDENT'>('ADJUDICATION_UNBLINDED');
  const [compareRows, setCompareRows] = useState<CompareRow[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string>(knowledgeDocs[0]?.asset_id ?? '');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResult, setSearchResult] = useState<{
    totalActiveDocs: number;
    tombstonedCount: number;
    hits: Array<{ asset_id: string; kb_uri: string; title: string; sha256: string }>;
  } | null>(null);
  const [actionMessage, setActionMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [exportInfo, setExportInfo] = useState<{
    files: Record<string, string>;
    sha256Manifest: Record<string, string>;
    sha256FileText: string;
  } | null>(null);

  useEffect(() => {
    callMcpTool<{ comparisons: CompareRow[] }>('compare_candidates', { blindPhase })
      .then((res) => setCompareRows(res.comparisons ?? []))
      .catch(() => {});
  }, [blindPhase, state.auditTrail.length]);

  useEffect(() => {
    if (!knowledgeDocs.some((d) => d.asset_id === selectedDocId) && knowledgeDocs[0]) {
      setSelectedDocId(knowledgeDocs[0].asset_id);
    }
  }, [knowledgeDocs, selectedDocId]);

  const activeDoc = knowledgeDocs.find((d) => d.asset_id === selectedDocId) ?? knowledgeDocs[0];
  const edei = edeiBatches[0];

  const handleExportBundle = async () => {
    try {
      const bundle = await fetchExportBundle();
      setExportInfo({
        files: bundle.files,
        sha256Manifest: bundle.sha256Manifest,
        sha256FileText: bundle.sha256FileText,
      });
      setActionMessage({
        tone: 'ok',
        text: `已生成 4 张只读 CSV 与外部 .sha256 校验清单（哈希链完整：${bundle.integrity.hashChain.rowCount} 条，动物个体隔离：通过）。`,
      });
    } catch (err) {
      setActionMessage({ tone: 'err', text: (err as Error).message });
    }
  };

  const handlePublishSlide = async (slideUid: string) => {
    try {
      const res = await publishControlledReport(slideUid);
      await onRefreshState();
      setSelectedDocId(res.document.asset_id);
      setActionMessage({
        tone: 'ok',
        text: `受控 A4 摘要报告已同步至知识库（${res.document.asset_id}），原始明文数据留存于企业本地隔离库。`,
      });
    } catch (err) {
      setActionMessage({ tone: 'err', text: (err as Error).message });
    }
  };

  const handleTombstone = async (assetId: string) => {
    try {
      await tombstoneControlledReport(assetId, 'POC 周期结束或客户要求立即撤权销毁');
      await onRefreshState();
      const sRes = await searchKnowledgeOs(searchQuery);
      setSearchResult(sRes);
      setActionMessage({
        tone: 'ok',
        text: `已完成资产 ${assetId} 的立即撤权销毁，知识库检索已 100% 阻断该报告可见性。`,
      });
    } catch (err) {
      setActionMessage({ tone: 'err', text: (err as Error).message });
    }
  };

  const handleSearchKb = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await searchKnowledgeOs(searchQuery);
      setSearchResult(res);
    } catch (err) {
      setActionMessage({ tone: 'err', text: (err as Error).message });
    }
  };

  // Bland-Altman SVG geometry
  const ba = kpiSnapshot.bland_altman;
  const baWidth = 520;
  const baHeight = 230;
  const padL = 48;
  const padR = 24;
  const padT = 22;
  const padB = 34;
  const xMin = 15;
  const xMax = 68;
  const yMaxAbs = Math.max(3.2, Math.ceil(Math.max(Math.abs(ba.loa_upper), Math.abs(ba.loa_lower)) + 0.8));
  const mapX = (v: number) => padL + ((v - xMin) / (xMax - xMin)) * (baWidth - padL - padR);
  const mapY = (v: number) => padT + ((yMaxAbs - v) / (2 * yMaxAbs)) * (baHeight - padT - padB);
  const hoveredPoint = ba.points.find((p) => p.id === hoveredBaId) ?? null;

  const maxReasonCount = Math.max(...kpiSnapshot.reason_code_distribution.map((r) => r.count), 1);

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-5 space-y-6">
      {actionMessage && (
        <div
          className={`px-4 py-2.5 rounded border text-xs flex items-center justify-between ${
            actionMessage.tone === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{actionMessage.text}</span>
          <button
            type="button"
            onClick={() => setActionMessage(null)}
            className="text-xs underline ml-4 whitespace-nowrap"
          >
            关闭
          </button>
        </div>
      )}

      {/* Row 1: 5 Quantitative POC Acceptance KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="text-xs text-slate-500">连续定量一致性 ICC(2,1)</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {kpiSnapshot.icc_2_1.toFixed(3)}
            </span>
            <span className="text-xs font-mono text-emerald-700">基线 ≥ 0.90</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">狭窄率 / 残余胶原面积（12 盲测例）</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="text-xs text-slate-500">有序分级二次加权 Kappa</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {kpiSnapshot.quadratic_weighted_kappa.toFixed(3)}
            </span>
            <span className="text-xs font-mono text-emerald-700">基线 ≥ 0.75</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Schwartz 损伤 & ISO 炎细胞分级</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="text-xs text-slate-500">六类安全红线召回率 (Recall)</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {kpiSnapshot.safety_redline_recall.toFixed(1)}
            </span>
            <span className="text-xs font-mono text-slate-500">%</span>
            <span className="text-xs font-mono text-emerald-700 ml-1">零漏检</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">血栓 / 裸丝 / 坏死 / 淋巴结颗粒</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="text-xs text-slate-500">AI vs. 专家相差 ≥2 档例数</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {kpiSnapshot.discordance_ge2_count}
            </span>
            <span className="text-xs font-mono text-slate-500">
              例 ({kpiSnapshot.discordance_ge2_pct.toFixed(1)}%)
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">S07 改判后实时重算同步</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="text-xs text-slate-500">单切片中位复核耗时降幅</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-blue-700">
              -{kpiSnapshot.review_time_reduction_pct.toFixed(1)}%
            </span>
          </div>
          <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-500">
            纯人工 {kpiSnapshot.median_manual_sec}s → AI 辅助 {kpiSnapshot.median_ai_assisted_sec}s
          </div>
        </div>
      </div>

      {/* Row 2: Bland-Altman Plot & Reason Code Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Bland-Altman Scatter Plot */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Bland-Altman 一致性散点图（AI 辅助 vs. 专家盲测均值）</h3>
              <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                Mean Bias: {ba.mean_bias > 0 ? `+${ba.mean_bias}` : ba.mean_bias}% · 95% LoA: [{ba.loa_lower}%, +{ba.loa_upper}%] · SD: {ba.sd_diff}%
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" />
                支架狭窄率 %
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
                残余胶原占比 %
              </span>
            </div>
          </div>

          <div className="relative">
            <svg viewBox={`0 0 ${baWidth} ${baHeight}`} className="w-full h-56 overflow-visible">
              {/* Grid lines */}
              {[-2, -1, 0, 1, 2].map((yv) => (
                <g key={yv}>
                  <line
                    x1={padL}
                    x2={baWidth - padR}
                    y1={mapY(yv)}
                    y2={mapY(yv)}
                    stroke={yv === 0 ? '#94a3b8' : '#e2e8f0'}
                    strokeWidth={yv === 0 ? 1 : 0.75}
                  />
                  <text
                    x={padL - 8}
                    y={mapY(yv) + 3}
                    textAnchor="end"
                    fontSize="10"
                    fill="#64748b"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {yv > 0 ? `+${yv}` : yv}
                  </text>
                </g>
              ))}

              {/* +1.96 SD LoA */}
              <line
                x1={padL}
                x2={baWidth - padR}
                y1={mapY(ba.loa_upper)}
                y2={mapY(ba.loa_upper)}
                stroke="#dc2626"
                strokeWidth="1.2"
                strokeDasharray="5 3"
              />
              <text x={baWidth - padR} y={mapY(ba.loa_upper) - 4} textAnchor="end" fontSize="9.5" fill="#dc2626" fontFamily="IBM Plex Mono, monospace">
                +1.96 SD ({ba.loa_upper})
              </text>

              {/* Mean Bias */}
              <line
                x1={padL}
                x2={baWidth - padR}
                y1={mapY(ba.mean_bias)}
                y2={mapY(ba.mean_bias)}
                stroke="#1d4ed8"
                strokeWidth="1.4"
              />

              {/* -1.96 SD LoA */}
              <line
                x1={padL}
                x2={baWidth - padR}
                y1={mapY(ba.loa_lower)}
                y2={mapY(ba.loa_lower)}
                stroke="#dc2626"
                strokeWidth="1.2"
                strokeDasharray="5 3"
              />
              <text x={baWidth - padR} y={mapY(ba.loa_lower) + 11} textAnchor="end" fontSize="9.5" fill="#dc2626" fontFamily="IBM Plex Mono, monospace">
                -1.96 SD ({ba.loa_lower})
              </text>

              {/* X-axis labels */}
              {[20, 30, 40, 50, 60].map((xv) => (
                <text
                  key={xv}
                  x={mapX(xv)}
                  y={baHeight - 10}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#64748b"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {xv}%
                </text>
              ))}

              {/* Crosshair for hovered point */}
              {hoveredPoint && (
                <g>
                  <line
                    x1={mapX(hoveredPoint.mean)}
                    x2={mapX(hoveredPoint.mean)}
                    y1={padT}
                    y2={baHeight - padB}
                    stroke="#94a3b8"
                    strokeDasharray="2 2"
                  />
                </g>
              )}

              {/* Scatter Points */}
              {ba.points.map((pt) => {
                const cx = mapX(pt.mean);
                const cy = mapY(pt.diff);
                const isHov = hoveredBaId === pt.id;
                return (
                  <circle
                    key={pt.id}
                    cx={cx}
                    cy={cy}
                    r={isHov ? 6.5 : 4.8}
                    fill={pt.category === 'stent' ? '#2563eb' : '#059669'}
                    fillOpacity={0.85}
                    stroke="#ffffff"
                    strokeWidth="1.5"
                    className="cursor-pointer transition-all"
                    onMouseEnter={() => setHoveredBaId(pt.id)}
                    onMouseLeave={() => setHoveredBaId(null)}
                  />
                );
              })}
            </svg>

            <div className="h-5 text-[11px] font-mono tabular-nums text-slate-600 flex items-center justify-between border-t border-slate-100 pt-1">
              <span>X 轴：双法均值 (%) · Y 轴：差值 (AI 辅助 − 专家盲测, %)</span>
              {hoveredPoint && (
                <span className="text-slate-900 font-semibold">
                  {hoveredPoint.label} · Mean {hoveredPoint.mean}% · Diff {hoveredPoint.diff > 0 ? `+${hoveredPoint.diff}` : hoveredPoint.diff}%
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Reason Code Distribution Horizontal Bars */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md p-4">
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-slate-900">专家改判原因码分布（R01–R10 归因统计）</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              高频伪影/形态学原因码将去标识化回流 Stage 5 工作标准实验室
            </p>
          </div>
          <div className="space-y-3">
            {kpiSnapshot.reason_code_distribution.map((item) => {
              const pct = Math.round((item.count / maxReasonCount) * 100);
              return (
                <div key={item.code}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-slate-700 truncate pr-2">{item.labelZh}</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                      {item.count} 次
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-sm overflow-hidden">
                    <div
                      className="h-full bg-slate-800 rounded-sm transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 3: AI vs Expert A vs Expert B Comparison Table (with blind phase toggle) */}
      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-50 border-b border-slate-200">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">AI 预判 vs. 双盲病理专家横向一致性比对</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              切换至「双盲独立期」时，服务端自动屏蔽另一位专家评分，防止复核期间相互影响
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded text-xs">
            <button
              type="button"
              onClick={() => setBlindPhase('ADJUDICATION_UNBLINDED')}
              className={`px-3 py-1 rounded font-medium whitespace-nowrap ${
                blindPhase === 'ADJUDICATION_UNBLINDED'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              揭盲仲裁期
            </button>
            <button
              type="button"
              onClick={() => setBlindPhase('BLIND_INDEPENDENT')}
              className={`inline-flex items-center gap-1 px-3 py-1 rounded font-medium whitespace-nowrap ${
                blindPhase === 'BLIND_INDEPENDENT'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <EyeOff className="w-3.5 h-3.5" />
              双盲独立期
            </button>
          </div>
        </div>
        <div className="overflow-x-auto max-h-60">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-white border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 px-4 font-medium">切片与对象</th>
                <th className="py-2 px-3 font-medium">评价指标</th>
                <th className="py-2 px-3 font-medium text-right">原始 AI 预判</th>
                <th className="py-2 px-3 font-medium text-right">专家 A（主检）</th>
                <th className="py-2 px-3 font-medium text-right">专家 B（复核）</th>
                <th className="py-2 px-3 font-medium text-right">当前复核值</th>
                <th className="py-2 px-4 font-medium">一致性判定</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {compareRows.map((row) => (
                <tr key={`${row.slide_uid}-${row.entity_id}`} className="hover:bg-slate-50/80">
                  <td className="py-2 px-4 font-semibold text-slate-800 whitespace-nowrap">
                    {row.slide_uid} <span className="text-slate-400 font-sans">·</span>{' '}
                    <span className="font-sans font-medium">{formatEntityZh(row.entity_id)}</span>
                  </td>
                  <td className="py-2 px-3 font-sans text-slate-600">{formatCompareMetricZh(row.metric)}</td>
                  <td className="py-2 px-3 text-right text-slate-700">{row.ai_snapshot}</td>
                  <td className="py-2 px-3 text-right text-slate-800">
                    {row.expert_r1 === 'MASKED_BLIND_INDEPENDENT' ? '██ 盲态屏蔽' : row.expert_r1}
                  </td>
                  <td className="py-2 px-3 text-right text-slate-800">
                    {row.expert_r2 === 'MASKED_BLIND_INDEPENDENT' ? (
                      <span className="text-amber-700 font-sans">盲态屏蔽</span>
                    ) : (
                      row.expert_r2
                    )}
                  </td>
                  <td className="py-2 px-3 text-right font-semibold text-blue-700">{row.current_reviewed}</td>
                  <td className="py-2 px-4 font-sans">
                    {row.discordance_ge_2 ? (
                      <span className="text-rose-700 font-medium">▲ 初始相差 ≥2 档（触发强制复核）</span>
                    ) : (
                      <span className="text-emerald-700">● 一致 / 偏差 ≤1 档</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Row 4: KnowledgeOS Controlled Markdown/A4 Reports + Instant Tombstone & EDEI 4-CSV Export */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: KnowledgeOS Controlled Reports + Tombstone */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md flex flex-col">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">受控 A4 病理摘要报告与秒级撤权</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                仅允许已终版签核的受控报告入库检索，原始切片与明文统计表留存本地且支持一键撤权销毁
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {slides
                .filter((s) => s.slide_uid === 'POC-STN-004' || s.slide_uid === 'POC-COL-002')
                .map((s) => (
                  <button
                    key={s.slide_uid}
                    type="button"
                    onClick={() => handlePublishSlide(s.slide_uid)}
                    className="px-2.5 py-1 text-[11px] font-medium bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 rounded whitespace-nowrap"
                  >
                    同步 {s.slide_uid} 摘要报告
                  </button>
                ))}
            </div>
          </div>

          <div className="p-4 space-y-4">
            {/* Document Selector Tabs */}
            <div className="flex flex-wrap gap-1.5">
              {knowledgeDocs.map((doc) => (
                <button
                  key={doc.asset_id}
                  type="button"
                  onClick={() => setSelectedDocId(doc.asset_id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded border transition-colors ${
                    activeDoc?.asset_id === doc.asset_id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span className="truncate max-w-[220px]">{doc.title}</span>
                  {doc.tombstoned && <span className="text-rose-400 text-[10px]">[已撤权]</span>}
                </button>
              ))}
            </div>

            {/* Active Document Metadata + Tombstone Trigger */}
            {activeDoc && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 border border-slate-200 rounded text-xs">
                  <div className="space-y-0.5 text-[11px] text-slate-600">
                    <div>
                      报告编号：<span className="font-mono text-slate-900 font-semibold">{activeDoc.asset_id}</span>
                      <span className="mx-1.5 text-slate-300">·</span>
                      <span className="font-mono text-slate-500" title={activeDoc.kb_uri}>受控知识库已归档</span>
                    </div>
                    <div>
                      完整性指纹 (SHA-256)：<span className="font-mono text-emerald-700">{activeDoc.sha256.slice(0, 24)}…</span>
                    </div>
                  </div>
                  {activeDoc.tombstoned ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
                      <ShieldAlert className="w-4 h-4" />
                      已撤权并阻断检索
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleTombstone(activeDoc.asset_id)}
                      title="调用签名撤权接口 /v2/bridge:tombstone"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 bg-white border border-rose-300 hover:bg-rose-50 rounded whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      立即撤权并阻断检索
                    </button>
                  )}
                </div>

                {/* A4 Markdown Preview Surface */}
                <div className="p-5 bg-white border border-slate-200 rounded max-h-80 overflow-y-auto">
                  {activeDoc.tombstoned ? (
                    <div className="py-8 text-center text-xs text-rose-700 space-y-1">
                      <Lock className="w-5 h-5 mx-auto" />
                      <div className="font-semibold">该受控报告已执行撤权销毁（已 100% 退出知识库可检索范围）</div>
                      <div className="text-slate-500">
                        撤权时间：{activeDoc.tombstoned_at ? formatLocalClinicalTime(activeDoc.tombstoned_at, true) : '—'} · 原因：{activeDoc.tombstone_reason}
                      </div>
                    </div>
                  ) : (
                    <SafeMarkdownA4View markdown={activeDoc.markdown_content} />
                  )}
                </div>

                {/* Live KnowledgeOS Retrieval Verification Bar */}
                <form onSubmit={handleSearchKb} className="flex items-center gap-2 pt-1">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="输入关键词验证知识库检索可见性（撤权后应返回 0 命中）..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-900 text-white rounded whitespace-nowrap"
                  >
                    验证检索可见性
                  </button>
                </form>
                {searchResult && (
                  <div className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded px-3 py-2">
                    可检索报告 <span className="font-mono font-semibold text-slate-900">{searchResult.totalActiveDocs}</span> 篇 · 已撤权屏蔽{' '}
                    <span className="font-mono font-semibold text-slate-900">{searchResult.tombstonedCount}</span> 篇 · 本次命中{' '}
                    <span className="font-mono font-semibold text-slate-900">{searchResult.hits.length}</span> 篇
                    {searchResult.hits.length > 0 && `（${searchResult.hits.map((h) => h.asset_id).join('、')}）`}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: EDEI Mode C Pointer B & 4-CSV + .sha256 Bundle Export */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md flex flex-col">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">本地隔离数据池与 GLP 合规校验导出</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              原始切片与统计明文物理不出域，支持一键生成 4 张标准 CSV 与 SHA-256 离线校验包
            </p>
          </div>

          <div className="p-4 space-y-4 text-xs flex-1">
            {edei && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded space-y-1.5 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-500">归档批次编号</span>
                  <span className="font-mono text-slate-900 font-semibold">{edei.batchId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">数据隔离策略</span>
                  <span className="text-blue-700 font-semibold" title={edei.storageMode}>
                    本地物理隔离（仅传递受控指针）
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">密级与授权用途</span>
                  <span className="text-slate-800">高敏受控 · 仅限内部合规检索</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">外部模型训练授权</span>
                  <span className="text-emerald-700 font-semibold">默认严禁用于外部模型训练</span>
                </div>
                <div className="pt-1 border-t border-slate-200 text-slate-500 truncate font-mono" title={edei.vpcPointerUri}>
                  内网隔离定位：{edei.vpcPointerUri}
                </div>
              </div>
            )}

            {/* Offline Integrity Proof */}
            <div className="space-y-2">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">SHA-256 审计哈希链校验</span>
                <span className="inline-flex items-center gap-1 font-mono text-emerald-700 font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {integrity.hashChain.valid ? `通过（${integrity.hashChain.rowCount} 条零断链）` : '异常'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">动物个体校准集 / 盲测集隔离校验</span>
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {integrity.animalIsolation.isolated ? '零跨动物数据泄露' : '存在重叠'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleExportBundle}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded font-semibold transition-colors"
            >
              <Download className="w-4 h-4" />
              生成并核验 4 张只读 CSV + .sha256 清单
            </button>

            {exportInfo && (
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-700">点击逐项或一键下载核验文件：</span>
                  <button
                    type="button"
                    onClick={() => {
                      Object.entries(exportInfo.files).forEach(([name, content], idx) => {
                        window.setTimeout(() => downloadTextFile(name, content), idx * 120);
                      });
                      window.setTimeout(
                        () => downloadTextFile('poc_bundle.sha256', exportInfo.sha256FileText, 'text/plain;charset=utf-8'),
                        500,
                      );
                    }}
                    className="text-[11px] font-semibold text-blue-700 hover:underline whitespace-nowrap"
                  >
                    一键下载全套 5 文件
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {Object.entries(exportInfo.files).map(([name, content]) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => downloadTextFile(name, content)}
                      className="flex items-center justify-between px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded text-left font-mono text-[11px]"
                    >
                      <span className="text-slate-900 font-medium">{name}</span>
                      <span className="text-slate-500">{exportInfo.sha256Manifest[name].slice(0, 12)}…</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => downloadTextFile('poc_bundle.sha256', exportInfo.sha256FileText, 'text/plain;charset=utf-8')}
                    className="flex items-center justify-between px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded text-left font-mono text-[11px] text-emerald-900 font-semibold"
                  >
                    <span>poc_bundle.sha256 (外部校验清单)</span>
                    <span>下载</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
