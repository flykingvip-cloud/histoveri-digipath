import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Download,
  EyeOff,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Globe,
  Lock,
  Maximize2,
  Printer,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  callMcpTool,
  downloadFullComplianceZip,
  downloadPocWorkbookXlsx,
  downloadReportDocx,
  downloadReportHtml,
  fetchExportBundle,
  fetchReportHtmlForPrint,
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
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizeDownloadTitle(title: string, fallback: string): string {
  const cleaned = title.replace(/[《》<>:"/\\|?*\s·]+/g, '_').replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

/** Safe inline Markdown token renderer (bold + inline code, zero raw HTML injection) */
function renderInlineTokens(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-slate-900">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`c-${keyIdx++}`}
          className="font-mono text-[11px] bg-slate-100 text-blue-800 px-1 py-0.5 rounded"
        >
          {token.slice(1, -1)}
        </code>,
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

/** Safe structured A4 clinical report renderer (pure React nodes, no dangerouslySetInnerHTML) */
const SafeMarkdownA4View: React.FC<{ markdown: string; comfortable?: boolean }> = ({
  markdown,
  comfortable = false,
}) => {
  const lines = markdown.split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;
  let metaBoxRendered = false;

  const textSize = comfortable ? 'text-[13px]' : 'text-xs';

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i += 1;
      continue;
    }

    if (line.startsWith('# ')) {
      elements.push(
        <div key={`h1-${i}`} className="pb-3 border-b-2 border-slate-900 mb-3">
          <div className="text-[11px] text-slate-500 font-medium mb-1">
            北京通和立泰生物科技有限公司 · 组织病理学实验室 / 硬质病理技术中心（GLP / CNAS / CMA）
          </div>
          <h3 className={`${comfortable ? 'text-xl' : 'text-base'} font-bold text-slate-900 leading-snug`}>
            {line.slice(2)}
          </h3>
        </div>,
      );
      i += 1;
      continue;
    }

    if (line.startsWith('## ')) {
      elements.push(
        <h4
          key={`h2-${i}`}
          className={`${comfortable ? 'text-[15px]' : 'text-[13px]'} font-bold text-blue-900 mt-5 mb-2 pb-1 border-b border-slate-200`}
        >
          {line.slice(3)}
        </h4>,
      );
      i += 1;
      continue;
    }

    if (line.startsWith('### ')) {
      elements.push(
        <h5 key={`h3-${i}`} className={`${textSize} font-semibold text-slate-900 mt-3 mb-1.5`}>
          {line.slice(4)}
        </h5>,
      );
      i += 1;
      continue;
    }

    if (line.startsWith('> ')) {
      const quotes: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quotes.push(lines[i].trim().slice(2));
        i += 1;
      }
      elements.push(
        <div
          key={`q-${i}`}
          className={`mt-4 p-3 bg-slate-50 border border-slate-200 rounded ${comfortable ? 'text-xs' : 'text-[11px]'} text-slate-600 leading-relaxed`}
        >
          {quotes.map((q, qi) => (
            <div key={qi}>{renderInlineTokens(q)}</div>
          ))}
        </div>,
      );
      continue;
    }

    if (line.startsWith('- ') || /^\d+\.\s/.test(line)) {
      const isOrdered = /^\d+\.\s/.test(line);
      const listItems: string[] = [];
      while (
        i < lines.length &&
        (isOrdered ? /^\d+\.\s/.test(lines[i].trim()) : lines[i].trim().startsWith('- '))
      ) {
        listItems.push(lines[i].trim().replace(isOrdered ? /^\d+\.\s/ : /^-\s/, ''));
        i += 1;
      }

      if (!isOrdered && !metaBoxRendered && elements.length <= 2) {
        metaBoxRendered = true;
        elements.push(
          <div
            key={`meta-${i}`}
            className="mb-4 p-3 bg-slate-50 border border-slate-200 rounded space-y-1 text-[11.5px] text-slate-700 leading-relaxed"
          >
            {listItems.map((item, idx) => (
              <div key={idx}>{renderInlineTokens(item)}</div>
            ))}
          </div>,
        );
      } else if (isOrdered) {
        elements.push(
          <ol key={`ol-${i}`} className={`space-y-1.5 ${textSize} text-slate-700 mb-3 list-decimal pl-5 leading-relaxed`}>
            {listItems.map((item, idx) => (
              <li key={idx}>{renderInlineTokens(item)}</li>
            ))}
          </ol>,
        );
      } else {
        elements.push(
          <ul key={`ul-${i}`} className={`space-y-1 ${textSize} text-slate-700 mb-3 list-disc pl-5 leading-relaxed`}>
            {listItems.map((item, idx) => (
              <li key={idx}>{renderInlineTokens(item)}</li>
            ))}
          </ul>,
        );
      }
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
            <table className={`w-full text-left border-collapse ${comfortable ? 'text-xs' : 'text-[11px]'}`}>
              <thead className="bg-slate-100/80 border-b border-slate-200 text-slate-700">
                <tr>
                  {headers.map((h, hi) => (
                    <th key={hi} className="py-1.5 px-2.5 font-semibold whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {bodyRows.map((row, ri) => (
                  <tr key={ri} className={ri % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'}>
                    {row.map((cell, ci) => {
                      const isPass =
                        cell === '达标' ||
                        cell === '已终版签核' ||
                        cell === '已复核' ||
                        cell === '审计合规通过';
                      const isWarn =
                        cell.includes('待核') ||
                        cell.includes('阳性') ||
                        cell.includes('未覆盖') ||
                        cell.includes('未达标');
                      return (
                        <td
                          key={ci}
                          className={`py-1.5 px-2.5 ${
                            isPass
                              ? 'text-emerald-700 font-semibold'
                              : isWarn
                                ? 'text-rose-700 font-semibold'
                                : 'text-slate-800'
                          }`}
                        >
                          {renderInlineTokens(cell)}
                        </td>
                      );
                    })}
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
      <p key={`p-${i}`} className={`${textSize} text-slate-700 leading-relaxed mb-2.5`}>
        {renderInlineTokens(line)}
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
  const { kpiSnapshot, knowledgeDocs, edeiBatches, integrity, slides, redlineAlerts } = state;

  const [hoveredBaId, setHoveredBaId] = useState<string | null>(null);
  const [blindPhase, setBlindPhase] = useState<'ADJUDICATION_UNBLINDED' | 'BLIND_INDEPENDENT'>('ADJUDICATION_UNBLINDED');
  const [compareFilter, setCompareFilter] = useState<'ALL' | 'DISCORDANT'>('ALL');
  const [compareRows, setCompareRows] = useState<CompareRow[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string>(knowledgeDocs[0]?.asset_id ?? '');
  const [readerOpen, setReaderOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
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

  const printFrameRef = useRef<HTMLIFrameElement | null>(null);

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

  useEffect(() => {
    if (!readerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setReaderOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [readerOpen]);

  const activeDoc = knowledgeDocs.find((d) => d.asset_id === selectedDocId) ?? knowledgeDocs[0];
  const pocMainDoc =
    knowledgeDocs.find((d) => d.doc_type === 'POC_BLIND_EVAL_REPORT') ?? knowledgeDocs[0];
  const edei = edeiBatches[0];

  const lockedSlidesCount = slides.filter((s) => s.review_status === 'LOCKED_SIGNED').length;
  const unresolvedCriticalCount = redlineAlerts.filter(
    (a) => a.severity === 'CRITICAL' && !a.resolved,
  ).length;

  const kpiPasses = useMemo(() => {
    const iccOk = kpiSnapshot.icc_2_1 >= 0.9;
    const qwkOk = kpiSnapshot.quadratic_weighted_kappa >= 0.75;
    const recallOk = kpiSnapshot.safety_redline_recall >= 100;
    const discOk = kpiSnapshot.discordance_ge2_pct <= 10;
    const biasOk = Math.abs(kpiSnapshot.bland_altman.mean_bias) <= 1.5;
    const speedOk = kpiSnapshot.review_time_reduction_pct >= 50;
    const list = [iccOk, qwkOk, recallOk, discOk, biasOk, speedOk];
    return {
      iccOk,
      qwkOk,
      recallOk,
      discOk,
      biasOk,
      speedOk,
      passedCount: list.filter(Boolean).length,
      totalCount: list.length,
    };
  }, [kpiSnapshot]);

  const filteredCompareRows = useMemo(() => {
    if (compareFilter === 'DISCORDANT') {
      return compareRows.filter((r) => r.discordance_ge_2);
    }
    return compareRows;
  }, [compareRows, compareFilter]);

  const compareSummary = useMemo(() => {
    const total = compareRows.length;
    const initialDisc = compareRows.filter((r) => r.discordance_ge_2).length;
    const unresolvedDisc = compareRows.filter((r) => {
      const r1 = typeof r.expert_r1 === 'number' ? r.expert_r1 : null;
      return r1 !== null && Math.abs(r.current_reviewed - r1) >= 2;
    }).length;
    return { total, initialDisc, unresolvedDisc };
  }, [compareRows]);

  const handlePrintA4Pdf = async (assetId: string, docTitle: string) => {
    setBusyAction(`print:${assetId}`);
    try {
      const html = await fetchReportHtmlForPrint(assetId);
      const iframe = printFrameRef.current;
      if (!iframe) throw new Error('打印载体尚未初始化');

      await new Promise<void>((resolve) => {
        iframe.onload = () => resolve();
        iframe.srcdoc = html;
      });
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setActionMessage({
        tone: 'ok',
        text: `已唤起 A4 排版打印/PDF 导出窗口（${docTitle}），请在打印对话框选择「另存为 PDF」保存正式报告。`,
      });
    } catch (err) {
      setActionMessage({ tone: 'err', text: (err as Error).message });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadDocx = async (assetId: string, docTitle: string) => {
    setBusyAction(`docx:${assetId}`);
    try {
      const slug = sanitizeDownloadTitle(docTitle, assetId);
      await downloadReportDocx(assetId, `${slug}.docx`);
      setActionMessage({
        tone: 'ok',
        text: `已下载原生 Word 报告「${slug}.docx」，可直接在 Microsoft Word 或 WPS 中审阅与签批。`,
      });
    } catch (err) {
      setActionMessage({ tone: 'err', text: (err as Error).message });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadHtml = async (assetId: string, docTitle: string) => {
    setBusyAction(`html:${assetId}`);
    try {
      const slug = sanitizeDownloadTitle(docTitle, assetId);
      await downloadReportHtml(assetId, `${slug}_A4打印版.html`);
      setActionMessage({
        tone: 'ok',
        text: `已下载离线 A4 排版报告「${slug}_A4打印版.html」（内嵌矢量图，双击浏览器即可阅读或打印 PDF）。`,
      });
    } catch (err) {
      setActionMessage({ tone: 'err', text: (err as Error).message });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadXlsx = async () => {
    setBusyAction('xlsx');
    try {
      await downloadPocWorkbookXlsx();
      setActionMessage({
        tone: 'ok',
        text: '已下载 5 工作表中文 Excel 统计工作簿「通和立泰_POC验收统计与审计汇总.xlsx」（无乱码，双击直读）。',
      });
    } catch (err) {
      setActionMessage({ tone: 'err', text: (err as Error).message });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadZip = async () => {
    setBusyAction('zip');
    try {
      await downloadFullComplianceZip();
      setActionMessage({
        tone: 'ok',
        text: '已打包下载完整 GLP 交付归档包「通和立泰_POC验收合规交付归档包.zip」（含 Word、A4 HTML、Excel、4 张 CSV、.sha256 清单与核验指南）。',
      });
    } catch (err) {
      setActionMessage({ tone: 'err', text: (err as Error).message });
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportBundle = async () => {
    setBusyAction('csv');
    try {
      const bundle = await fetchExportBundle();
      setExportInfo({
        files: bundle.files,
        sha256Manifest: bundle.sha256Manifest,
        sha256FileText: bundle.sha256FileText,
      });
      setActionMessage({
        tone: 'ok',
        text: `已核验并生成 4 张 UTF-8 BOM 只读 CSV 与外部 .sha256 清单（哈希链 ${bundle.integrity.hashChain.rowCount} 条零断链，动物隔离通过）。`,
      });
    } catch (err) {
      setActionMessage({ tone: 'err', text: (err as Error).message });
    } finally {
      setBusyAction(null);
    }
  };

  const handlePublishSlide = async (slideUid: string) => {
    setBusyAction(`pub:${slideUid}`);
    try {
      const res = await publishControlledReport(slideUid);
      await onRefreshState();
      setSelectedDocId(res.document.asset_id);
      setActionMessage({
        tone: 'ok',
        text: `受控 A4 摘要报告已同步至知识库（${res.document.asset_id}），可立即预览或导出 Word / A4 PDF。`,
      });
    } catch (err) {
      setActionMessage({ tone: 'err', text: (err as Error).message });
    } finally {
      setBusyAction(null);
    }
  };

  const handleTombstone = async (assetId: string) => {
    setBusyAction(`tomb:${assetId}`);
    try {
      await tombstoneControlledReport(assetId, 'POC 周期结束或客户要求立即撤权销毁');
      await onRefreshState();
      const sRes = await searchKnowledgeOs(searchQuery);
      setSearchResult(sRes);
      setActionMessage({
        tone: 'ok',
        text: `已完成资产 ${assetId} 的立即撤权销毁，知识库检索与导出接口已 100% 阻断该报告访问。`,
      });
    } catch (err) {
      setActionMessage({ tone: 'err', text: (err as Error).message });
    } finally {
      setBusyAction(null);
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

  const totalReasonCount = Math.max(
    1,
    kpiSnapshot.reason_code_distribution.reduce((sum, r) => sum + r.count, 0),
  );
  const maxReasonCount = Math.max(...kpiSnapshot.reason_code_distribution.map((r) => r.count), 1);

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-5 space-y-5">
      {/* Hidden same-origin iframe for isolated A4 Portrait PDF Printing (avoids window.open and 16:9 PPT print CSS) */}
      <iframe
        ref={printFrameRef}
        title="A4 受控报告打印载体"
        className="hidden"
        aria-hidden="true"
      />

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

      {/* Row 0: Executive Acceptance Verdict & One-Click Delivery Bar */}
      <section className="bg-white border border-slate-200 rounded-md px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2 className="text-base font-bold text-slate-900 tracking-tight">
              通和立泰数字病理 POC 盲测验收结论与报告交付
            </h2>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span
              className={`text-xs font-semibold ${
                kpiPasses.passedCount === kpiPasses.totalCount && integrity.hashChain.valid
                  ? 'text-emerald-700'
                  : 'text-amber-700'
              }`}
            >
              {kpiPasses.passedCount === kpiPasses.totalCount && integrity.hashChain.valid
                ? `● 核心统计门禁 ${kpiPasses.passedCount}/${kpiPasses.totalCount} 全部达标`
                : `▲ 核心门禁 ${kpiPasses.passedCount}/${kpiPasses.totalCount} 达标`}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 tabular-nums">
            <span>批次 <span className="font-mono text-slate-800">{edei?.batchId ?? 'BATCH-TH-POC-20260412'}</span></span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>终版签核 <span className="font-mono font-semibold text-slate-900">{lockedSlidesCount}/{slides.length}</span> 张</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className={unresolvedCriticalCount > 0 ? 'text-rose-700 font-medium' : 'text-emerald-700'}>
              待闭环安全红线 <span className="font-mono font-semibold">{unresolvedCriticalCount}</span> 项
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>
              哈希链 <span className="font-mono text-emerald-700 font-semibold">{integrity.hashChain.rowCount}</span> 条零断链
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>动物个体隔离{integrity.animalIsolation.isolated ? '通过' : '异常'}</span>
          </div>
        </div>

        {/* Clean Single-Line Delivery Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {pocMainDoc && !pocMainDoc.tombstoned && (
            <>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handleDownloadDocx(pocMainDoc.asset_id, pocMainDoc.title)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded transition-colors whitespace-nowrap disabled:opacity-50"
              >
                <FileText className="w-3.5 h-3.5 text-blue-700" />
                {busyAction === `docx:${pocMainDoc.asset_id}` ? '生成中…' : '导出 Word 验收报告'}
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handlePrintA4Pdf(pocMainDoc.asset_id, pocMainDoc.title)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded transition-colors whitespace-nowrap disabled:opacity-50"
              >
                <Printer className="w-3.5 h-3.5 text-slate-700" />
                {busyAction === `print:${pocMainDoc.asset_id}` ? '排版中…' : '打印 / 存为 PDF'}
              </button>
            </>
          )}
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleDownloadZip}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <Archive className="w-3.5 h-3.5" />
            {busyAction === 'zip' ? '打包归档中…' : '一键打包全套归档 (.zip)'}
          </button>
        </div>
      </section>

      {/* Row 1: 5 Quantitative POC Acceptance KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-500">连续定量一致性 ICC(2,1)</span>
            <span className={kpiPasses.iccOk ? 'text-emerald-700 font-medium' : 'text-rose-700 font-medium'}>
              {kpiPasses.iccOk ? '● 达标' : '▲ 未达标'}
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {kpiSnapshot.icc_2_1.toFixed(3)}
            </span>
            <span className="text-xs font-mono text-slate-500">基线 ≥ 0.900</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            狭窄率 / 残余胶原（4 例交互 + 8 例盲测队列，N=12）
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-500">有序分级二次加权 Kappa</span>
            <span className={kpiPasses.qwkOk ? 'text-emerald-700 font-medium' : 'text-rose-700 font-medium'}>
              {kpiPasses.qwkOk ? '● 达标' : '▲ 未达标'}
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {kpiSnapshot.quadratic_weighted_kappa.toFixed(3)}
            </span>
            <span className="text-xs font-mono text-slate-500">基线 ≥ 0.750</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Schwartz 损伤 & ISO 10993-6 炎细胞分级</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-500">六类安全红线召回率</span>
            <span className={kpiPasses.recallOk ? 'text-emerald-700 font-medium' : 'text-rose-700 font-medium'}>
              {kpiPasses.recallOk ? '● 零漏检' : '▲ 告警'}
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {kpiSnapshot.safety_redline_recall.toFixed(1)}
            </span>
            <span className="text-xs font-mono text-slate-500">% · 基线 100%</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">血栓 / 裸丝 / EEL / 坏死 / 淋巴结颗粒</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-500">AI vs. 专家相差 ≥2 档</span>
            <span className={kpiPasses.discOk ? 'text-emerald-700 font-medium' : 'text-rose-700 font-medium'}>
              {kpiPasses.discOk ? '● 达标' : '▲ 超限'}
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {kpiSnapshot.discordance_ge2_count}
            </span>
            <span className="text-xs font-mono text-slate-500">
              例 ({kpiSnapshot.discordance_ge2_pct.toFixed(1)}%) · 基线 ≤ 10%
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">S07 复核改判后实时重算同步</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-500">单切片中位复核耗时降幅</span>
            <span className={kpiPasses.speedOk ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
              {kpiPasses.speedOk ? '● 达标' : '▲ 待提效'}
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-blue-700">
              -{kpiSnapshot.review_time_reduction_pct.toFixed(1)}%
            </span>
            <span className="text-xs font-mono text-slate-500">基线 ≥ 50%</span>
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
              累计归因 <span className="font-mono font-semibold text-slate-700">{totalReasonCount}</span> 次 · 高频伪影归因自动回流 Stage 5 工作标准实验室
            </p>
          </div>
          <div className="space-y-3">
            {kpiSnapshot.reason_code_distribution.map((item) => {
              const barPct = Math.round((item.count / maxReasonCount) * 100);
              const sharePct = ((item.count / totalReasonCount) * 100).toFixed(0);
              return (
                <div key={item.code}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-slate-700 truncate pr-2">{item.labelZh}</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                      {item.count} 次 <span className="font-normal text-slate-500">({sharePct}%)</span>
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-sm overflow-hidden">
                    <div
                      className="h-full bg-slate-800 rounded-sm transition-all duration-300"
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 3: AI vs Expert A vs Expert B Comparison Table */}
      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-50 border-b border-slate-200">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">AI 预判 vs. 双盲病理专家横向一致性比对</h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              共 <span className="font-mono font-semibold text-slate-700">{compareSummary.total}</span> 项对比
              <span className="mx-1.5 text-slate-300">·</span>
              初始相差 ≥2 档 <span className="font-mono font-semibold text-slate-700">{compareSummary.initialDisc}</span> 项
              <span className="mx-1.5 text-slate-300">·</span>
              当前未决差异 <span className={`font-mono font-semibold ${compareSummary.unresolvedDisc > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{compareSummary.unresolvedDisc}</span> 项
              <span className="mx-1.5 text-slate-300">·</span>
              切换「双盲独立期」时服务端自动屏蔽另一位专家评分
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded text-xs">
              <button
                type="button"
                onClick={() => setCompareFilter('ALL')}
                className={`px-2.5 py-1 rounded font-medium whitespace-nowrap ${
                  compareFilter === 'ALL'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                全部条目
              </button>
              <button
                type="button"
                onClick={() => setCompareFilter('DISCORDANT')}
                className={`px-2.5 py-1 rounded font-medium whitespace-nowrap ${
                  compareFilter === 'DISCORDANT'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                仅看差异 ≥2 档
              </button>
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
        </div>
        <div className="overflow-x-auto max-h-64">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-white border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 px-4 font-medium">切片与对象</th>
                <th className="py-2 px-3 font-medium">评价指标</th>
                <th className="py-2 px-3 font-medium text-right">原始 AI 预判</th>
                <th className="py-2 px-3 font-medium text-right">专家 A（主检）</th>
                <th className="py-2 px-3 font-medium text-right">专家 B（复核）</th>
                <th className="py-2 px-3 font-medium text-right">当前复核值</th>
                <th className="py-2 px-4 font-medium">一致性与仲裁判定</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {filteredCompareRows.map((row) => {
                const r1Num = typeof row.expert_r1 === 'number' ? row.expert_r1 : null;
                const resolvedNow = r1Num !== null && Math.abs(row.current_reviewed - r1Num) < 2;
                return (
                  <tr key={`${row.slide_uid}-${row.entity_id}`} className="hover:bg-slate-50/80">
                    <td className="py-2 px-4 font-semibold text-slate-800 whitespace-nowrap">
                      {row.slide_uid} <span className="text-slate-400 font-sans">·</span>{' '}
                      <span className="font-sans font-medium">{formatEntityZh(row.entity_id)}</span>
                    </td>
                    <td className="py-2 px-3 font-sans text-slate-600">{formatCompareMetricZh(row.metric)}</td>
                    <td className="py-2 px-3 text-right text-slate-700">{row.ai_snapshot}</td>
                    <td className="py-2 px-3 text-right text-slate-800">
                      {row.expert_r1 === 'MASKED_BLIND_INDEPENDENT' ? (
                        <span className="text-amber-700 font-sans">盲态屏蔽</span>
                      ) : (
                        row.expert_r1
                      )}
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
                        resolvedNow ? (
                          <span className="text-emerald-700 font-medium">● 初始 ≥2 档（已完成专家仲裁定案）</span>
                        ) : (
                          <span className="text-rose-700 font-medium">▲ 初始相差 ≥2 档（待强制复核仲裁）</span>
                        )
                      ) : (
                        <span className="text-emerald-700">● 一致 / 偏差 ≤1 档</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Row 4: Controlled A4 Clinical Reports & Multi-Format Export Center */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Controlled A4 Reports + Full-Screen Reader + Word/PDF/HTML/MD Downloads */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md flex flex-col">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">受控 A4 病理评价报告中心（阅读 · 打印 · 多格式导出 · 秒级撤权）</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                主报告与看板指标实时联动；仅已终版签核切片允许生成受控摘要入库，支持 Word / A4 PDF / 离线网页导出
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {slides.slice(0, 4).map((s) => {
                const isLocked = s.review_status === 'LOCKED_SIGNED';
                return (
                  <button
                    key={s.slide_uid}
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handlePublishSlide(s.slide_uid)}
                    title={
                      isLocked
                        ? `同步 ${s.slide_uid} 受控 A4 摘要报告至知识库`
                        : `${s.slide_uid} 尚未完成终版 LOCK_SIGN 签核（点击可验证未签核强阻断）`
                    }
                    className={`px-2.5 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                      isLocked
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                        : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    同步 {s.slide_uid}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-4 space-y-3.5">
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
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate max-w-[230px]">{doc.title}</span>
                  {doc.tombstoned && <span className="text-rose-400 text-[10px]">[已撤权]</span>}
                </button>
              ))}
            </div>

            {/* Active Document Metadata + Download / Print / Fullscreen / Tombstone Bar */}
            {activeDoc && (
              <div className="space-y-3">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                    <div className="space-y-0.5">
                      <div>
                        资产编号：<span className="font-mono text-slate-900 font-semibold">{activeDoc.asset_id}</span>
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span>更新于 <span className="font-mono">{formatLocalClinicalTime(activeDoc.published_at, true)}</span></span>
                      </div>
                      <div>
                        完整性指纹 (SHA-256)：<span className="font-mono text-emerald-700">{activeDoc.sha256.slice(0, 28)}…</span>
                      </div>
                    </div>

                    {activeDoc.tombstoned ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
                        <ShieldAlert className="w-4 h-4" />
                        已撤权并阻断检索与导出
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => handleTombstone(activeDoc.asset_id)}
                        title="调用签名撤权接口 /v2/bridge:tombstone"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-rose-700 bg-white border border-rose-300 hover:bg-rose-50 rounded whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        立即撤权销毁
                      </button>
                    )}
                  </div>

                  {/* Per-Report Multi-Format Download & Reader Bar */}
                  {!activeDoc.tombstoned && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200">
                      <button
                        type="button"
                        onClick={() => setReaderOpen(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 rounded whitespace-nowrap"
                      >
                        <Maximize2 className="w-3.5 h-3.5 text-blue-700" />
                        全屏 A4 阅览
                      </button>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => handlePrintA4Pdf(activeDoc.asset_id, activeDoc.title)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded whitespace-nowrap disabled:opacity-50"
                      >
                        <Printer className="w-3.5 h-3.5 text-slate-600" />
                        打印 / PDF
                      </button>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => handleDownloadDocx(activeDoc.asset_id, activeDoc.title)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-blue-800 bg-blue-50/70 border border-blue-200 hover:bg-blue-100 rounded whitespace-nowrap disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        下载 Word (.docx)
                      </button>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => handleDownloadHtml(activeDoc.asset_id, activeDoc.title)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded whitespace-nowrap disabled:opacity-50"
                      >
                        <Globe className="w-3.5 h-3.5 text-slate-500" />
                        离线 A4 网页 (.html)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const slug = sanitizeDownloadTitle(activeDoc.title, activeDoc.asset_id);
                          downloadTextFile(
                            `${slug}.md`,
                            '\uFEFF' + activeDoc.markdown_content,
                            'text/markdown;charset=utf-8',
                          );
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded whitespace-nowrap"
                      >
                        <FileCode2 className="w-3.5 h-3.5 text-slate-500" />
                        Markdown (.md)
                      </button>
                    </div>
                  )}
                </div>

                {/* A4 Paper Preview Surface */}
                <div className="p-3 bg-slate-100/90 border border-slate-200 rounded">
                  <div className="p-6 bg-white border border-slate-200 shadow-xs rounded-xs max-h-[430px] overflow-y-auto">
                    {activeDoc.tombstoned ? (
                      <div className="py-10 text-center text-xs text-rose-700 space-y-1.5">
                        <Lock className="w-5 h-5 mx-auto" />
                        <div className="font-semibold">该受控报告已执行撤权销毁（已 100% 退出知识库检索与导出范围）</div>
                        <div className="text-slate-500">
                          撤权时间：{activeDoc.tombstoned_at ? formatLocalClinicalTime(activeDoc.tombstoned_at, true) : '—'} · 原因：{activeDoc.tombstone_reason}
                        </div>
                      </div>
                    ) : (
                      <SafeMarkdownA4View markdown={activeDoc.markdown_content} />
                    )}
                  </div>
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

        {/* Right: Structured Multi-Role GLP Delivery & Offline Verification Center */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md flex flex-col">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">本地隔离数据池与多角色合规导出</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              按阅读习惯分级交付：高层/QA 审阅直出 Word/Excel/ZIP，技术审计支持离线 SHA-256 独立验真
            </p>
          </div>

          <div className="p-4 space-y-4 text-xs flex-1">
            {/* Local EDEI Isolation Summary */}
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
                <span className="text-slate-600">动物个体校准集 / 盲测集隔离</span>
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {integrity.animalIsolation.isolated ? '零跨动物数据泄露' : '存在重叠'}
                </span>
              </div>
            </div>

            {/* Tiered Easy-to-Read Downloads */}
            <div className="space-y-2.5">
              <div className="text-[11px] font-semibold text-slate-700">推荐交付格式（免折腾，双击即读）</div>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleDownloadZip}
                className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded transition-colors text-left disabled:opacity-50"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Archive className="w-4 h-4 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-semibold text-xs">一键打包下载全套合规归档 (.zip)</div>
                    <div className="text-[10.5px] text-blue-100 truncate">
                      含 Word 报告 + A4 网页 + Excel + 4 张 CSV + .sha256 + 核验说明
                    </div>
                  </div>
                </div>
                <span className="text-[11px] font-mono shrink-0">{busyAction === 'zip' ? '打包中…' : '下载'}</span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleDownloadXlsx}
                className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200 text-emerald-950 rounded transition-colors text-left disabled:opacity-50"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-semibold text-xs">下载可读多表 Excel 工作簿 (.xlsx)</div>
                    <div className="text-[10.5px] text-emerald-800/80 truncate">
                      5 个中文工作表：KPI总览 / 切片清单 / 支架逐丝 / 胶原ISO / 审计链
                    </div>
                  </div>
                </div>
                <span className="text-[11px] font-mono text-emerald-700 shrink-0">
                  {busyAction === 'xlsx' ? '生成中…' : '下载'}
                </span>
              </button>
            </div>

            {/* Technical GLP Raw CSV + SHA-256 Offline Audit Verification */}
            <div className="pt-2 border-t border-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-700">GLP 原始只读底表与离线哈希验真</span>
                <span className="text-[10px] text-slate-500">已内置 UTF-8 BOM 防 Excel 乱码</span>
              </div>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleExportBundle}
                className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded font-medium transition-colors disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                {busyAction === 'csv' ? '核验生成中…' : '核验并展开 4 张只读 CSV + .sha256 清单'}
              </button>

              {exportInfo && (
                <div className="space-y-2 pt-1">
                  <div className="grid grid-cols-1 gap-1.5">
                    {Object.entries(exportInfo.files).map(([name, content]) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => downloadTextFile(name, content)}
                        className="flex items-center justify-between px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded text-left font-mono text-[11px]"
                      >
                        <span className="text-slate-900 font-medium">{name}</span>
                        <span className="text-slate-500">{exportInfo.sha256Manifest[name].slice(0, 12)}… · 下载</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile('poc_bundle.sha256', exportInfo.sha256FileText, 'text/plain;charset=utf-8')
                      }
                      className="flex items-center justify-between px-3 py-1.5 bg-slate-100 hover:bg-slate-200/70 border border-slate-300 rounded text-left font-mono text-[11px] text-slate-900 font-semibold"
                    >
                      <span>poc_bundle.sha256 (外部校验清单)</span>
                      <span>下载</span>
                    </button>
                  </div>
                  <div className="text-[10.5px] text-slate-500 font-mono bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5">
                    离线验真命令：sha256sum -c poc_bundle.sha256
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Full-Screen A4 Clinical Report Reader Modal */}
      {readerOpen && activeDoc && !activeDoc.tombstoned && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/75 flex flex-col"
          role="dialog"
          aria-modal="true"
          aria-label="A4 受控报告全屏阅览"
        >
          <div className="shrink-0 bg-slate-950 text-white px-6 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800">
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">{activeDoc.title} · A4 全屏阅览</div>
              <div className="text-[11px] font-mono text-slate-400">
                资产编号 {activeDoc.asset_id} · SHA-256 {activeDoc.sha256.slice(0, 24)}…
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handleDownloadDocx(activeDoc.asset_id, activeDoc.title)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-600 text-white rounded whitespace-nowrap disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                下载 Word (.docx)
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handlePrintA4Pdf(activeDoc.asset_id, activeDoc.title)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 rounded whitespace-nowrap disabled:opacity-50"
              >
                <Printer className="w-3.5 h-3.5" />
                打印 / 另存 PDF
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handleDownloadHtml(activeDoc.asset_id, activeDoc.title)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 rounded whitespace-nowrap disabled:opacity-50"
              >
                <Globe className="w-3.5 h-3.5" />
                离线 A4 网页
              </button>
              <button
                type="button"
                onClick={() => setReaderOpen(false)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded whitespace-nowrap"
              >
                <X className="w-4 h-4" />
                关闭 (Esc)
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto py-8 px-4">
            <article className="max-w-[820px] mx-auto bg-white border border-slate-300 shadow-xl rounded-xs px-10 py-9">
              <SafeMarkdownA4View markdown={activeDoc.markdown_content} comfortable />
              <div className="mt-8 pt-3 border-t border-slate-200 flex flex-wrap justify-between gap-2 text-[11px] font-mono text-slate-500">
                <span>SHA-256: {activeDoc.sha256.slice(0, 32)}…</span>
                <span>北京通和立泰生物科技有限公司 · 受控临床前数字病理评价报告</span>
              </div>
            </article>
          </div>
        </div>
      )}
    </div>
  );
};
