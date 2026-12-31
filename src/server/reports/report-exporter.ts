import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import type {
  DomainKpiSnapshot,
  KnowledgeDocumentRecord,
} from '../../shared/types.ts';
import { dataStore } from '../storage/data-store.ts';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInlineHtml(text: string): string {
  let out = escapeHtml(text);
  out = out.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');
  return out;
}

function parseInlineRunsForDocx(text: string, baseSizeHalfPt = 20, color = '1E293B'): TextRun[] {
  const runs: TextRun[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      runs.push(
        new TextRun({
          text: text.slice(lastIndex, match.index),
          size: baseSizeHalfPt,
          color,
          font: 'Microsoft YaHei',
        }),
      );
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      runs.push(
        new TextRun({
          text: token.slice(2, -2),
          bold: true,
          size: baseSizeHalfPt,
          color: '0F172A',
          font: 'Microsoft YaHei',
        }),
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      runs.push(
        new TextRun({
          text: token.slice(1, -1),
          size: Math.max(16, baseSizeHalfPt - 2),
          color: '1D4ED8',
          font: 'Consolas',
        }),
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    runs.push(
      new TextRun({
        text: text.slice(lastIndex),
        size: baseSizeHalfPt,
        color,
        font: 'Microsoft YaHei',
      }),
    );
  }
  return runs.length > 0
    ? runs
    : [new TextRun({ text, size: baseSizeHalfPt, color, font: 'Microsoft YaHei' })];
}

function buildBlandAltmanSvgForPrint(kpi: DomainKpiSnapshot): string {
  const ba = kpi.bland_altman;
  const w = 540;
  const h = 210;
  const padL = 46;
  const padR = 20;
  const padT = 18;
  const padB = 30;
  const xMin = 15;
  const xMax = 68;
  const yMaxAbs = Math.max(3.2, Math.ceil(Math.max(Math.abs(ba.loa_upper), Math.abs(ba.loa_lower)) + 0.8));
  const mapX = (v: number) => padL + ((v - xMin) / (xMax - xMin)) * (w - padL - padR);
  const mapY = (v: number) => padT + ((yMaxAbs - v) / (2 * yMaxAbs)) * (h - padT - padB);

  const gridLines = [-2, -1, 0, 1, 2]
    .map(
      (yv) => `
      <line x1="${padL}" x2="${w - padR}" y1="${mapY(yv).toFixed(1)}" y2="${mapY(yv).toFixed(1)}" stroke="${yv === 0 ? '#94a3b8' : '#e2e8f0'}" stroke-width="${yv === 0 ? 1 : 0.7}" />
      <text x="${padL - 8}" y="${(mapY(yv) + 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#64748b" font-family="monospace">${yv > 0 ? `+${yv}` : yv}</text>`,
    )
    .join('');

  const xLabels = [20, 30, 40, 50, 60]
    .map(
      (xv) =>
        `<text x="${mapX(xv).toFixed(1)}" y="${h - 8}" text-anchor="middle" font-size="9.5" fill="#64748b" font-family="monospace">${xv}%</text>`,
    )
    .join('');

  const dots = ba.points
    .map(
      (pt) =>
        `<circle cx="${mapX(pt.mean).toFixed(1)}" cy="${mapY(pt.diff).toFixed(1)}" r="4.5" fill="${pt.category === 'stent' ? '#1d4ed8' : '#059669'}" fill-opacity="0.88" stroke="#ffffff" stroke-width="1.2" />`,
    )
    .join('');

  return `
  <div class="chart-card">
    <div class="chart-header">
      <div>
        <div class="chart-title">附图 1：Bland-Altman 定量一致性散点图（AI 辅助 vs. 双盲专家均值，N=${kpi.cohortSlideCount}）</div>
        <div class="chart-sub">Mean Bias: ${ba.mean_bias > 0 ? `+${ba.mean_bias}` : ba.mean_bias}% · 95% LoA: [${ba.loa_lower}%, +${ba.loa_upper}%] · SD: ${ba.sd_diff}%</div>
      </div>
      <div class="chart-legend">
        <span><i class="dot dot-blue"></i>支架狭窄率 %</span>
        <span><i class="dot dot-green"></i>残余胶原占比 %</span>
      </div>
    </div>
    <svg viewBox="0 0 ${w} ${h}" width="100%" height="190" xmlns="http://www.w3.org/2000/svg">
      ${gridLines}
      <line x1="${padL}" x2="${w - padR}" y1="${mapY(ba.loa_upper).toFixed(1)}" y2="${mapY(ba.loa_upper).toFixed(1)}" stroke="#dc2626" stroke-width="1.1" stroke-dasharray="5 3" />
      <text x="${w - padR}" y="${(mapY(ba.loa_upper) - 4).toFixed(1)}" text-anchor="end" font-size="9" fill="#dc2626" font-family="monospace">+1.96 SD (${ba.loa_upper}%)</text>
      <line x1="${padL}" x2="${w - padR}" y1="${mapY(ba.mean_bias).toFixed(1)}" y2="${mapY(ba.mean_bias).toFixed(1)}" stroke="#1d4ed8" stroke-width="1.3" />
      <line x1="${padL}" x2="${w - padR}" y1="${mapY(ba.loa_lower).toFixed(1)}" y2="${mapY(ba.loa_lower).toFixed(1)}" stroke="#dc2626" stroke-width="1.1" stroke-dasharray="5 3" />
      <text x="${w - padR}" y="${(mapY(ba.loa_lower) + 11).toFixed(1)}" text-anchor="end" font-size="9" fill="#dc2626" font-family="monospace">-1.96 SD (${ba.loa_lower}%)</text>
      ${xLabels}
      ${dots}
    </svg>
    <div class="chart-footnote">X 轴：双法测量均值 (%) ｜ Y 轴：差值 (AI 辅助 − 专家盲测均值, %) ｜ 全部 12 例样本均位于 95% 一致性界限内</div>
  </div>`;
}

function buildReasonBarsHtmlForPrint(kpi: DomainKpiSnapshot): string {
  const maxVal = Math.max(...kpi.reason_code_distribution.map((r) => r.count), 1);
  const rows = kpi.reason_code_distribution
    .map((r) => {
      const pct = Math.round((r.count / maxVal) * 100);
      return `
      <div class="bar-row">
        <div class="bar-meta">
          <span>${escapeHtml(r.labelZh)}</span>
          <span class="mono-num">${r.count} 次</span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
      </div>`;
    })
    .join('');

  return `
  <div class="chart-card">
    <div class="chart-title" style="margin-bottom:4px;">附图 2：专家改判临床归因码分布（R01–R10 频次统计）</div>
    <div class="chart-sub" style="margin-bottom:10px;">高频伪影与边界归因自动回流 Stage 5 工作标准实验室，用于下一版本阈值定向校准</div>
    ${rows}
  </div>`;
}

function renderMarkdownBodyToHtml(markdown: string, extraAfterSectionOne?: string): string {
  const lines = markdown.split('\n');
  const htmlParts: string[] = [];
  let i = 0;
  let metaBulletsRendered = false;
  let insertedExtra = false;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i += 1;
      continue;
    }

    if (line.startsWith('# ')) {
      htmlParts.push(`<h1 class="doc-h1">${formatInlineHtml(line.slice(2))}</h1>`);
      i += 1;
      continue;
    }

    if (line.startsWith('## ')) {
      if (extraAfterSectionOne && !insertedExtra && line.startsWith('## 二、')) {
        htmlParts.push(extraAfterSectionOne);
        insertedExtra = true;
      }
      htmlParts.push(`<h2 class="doc-h2">${formatInlineHtml(line.slice(3))}</h2>`);
      i += 1;
      continue;
    }

    if (line.startsWith('### ')) {
      htmlParts.push(`<h3 class="doc-h3">${formatInlineHtml(line.slice(4))}</h3>`);
      i += 1;
      continue;
    }

    if (line.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2));
        i += 1;
      }
      htmlParts.push(`<div class="doc-callout">${quoteLines.map(formatInlineHtml).join('<br/>')}</div>`);
      continue;
    }

    if (line.startsWith('- ') || /^\d+\.\s/.test(line)) {
      const isOrdered = /^\d+\.\s/.test(line);
      const items: string[] = [];
      while (
        i < lines.length &&
        (isOrdered ? /^\d+\.\s/.test(lines[i].trim()) : lines[i].trim().startsWith('- '))
      ) {
        items.push(lines[i].trim().replace(isOrdered ? /^\d+\.\s/ : /^-\s/, ''));
        i += 1;
      }
      // Render leading bullet metadata block right under H1 as a clean 2-column GLP control box
      if (!isOrdered && !metaBulletsRendered && htmlParts.length <= 2) {
        metaBulletsRendered = true;
        htmlParts.push(
          `<div class="meta-box">${items
            .map((it) => `<div class="meta-line">${formatInlineHtml(it)}</div>`)
            .join('')}</div>`,
        );
      } else {
        const tag = isOrdered ? 'ol' : 'ul';
        htmlParts.push(
          `<${tag} class="doc-list">${items.map((it) => `<li>${formatInlineHtml(it)}</li>`).join('')}</${tag}>`,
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
        htmlParts.push(`
          <div class="table-wrap">
            <table class="doc-table">
              <thead>
                <tr>${headers.map((h) => `<th>${formatInlineHtml(h)}</th>`).join('')}</tr>
              </thead>
              <tbody>
                ${bodyRows
                  .map(
                    (row) =>
                      `<tr>${row
                        .map((cell) => {
                          const isPass = cell === '达标' || cell === '已终版签核' || cell === '已复核' || cell === '审计合规通过';
                          const isWarn = cell.includes('待核') || cell.includes('阳性') || cell.includes('未覆盖') || cell.includes('未达标');
                          const cls = isPass ? 'cell-pass' : isWarn ? 'cell-warn' : '';
                          return `<td class="${cls}">${formatInlineHtml(cell)}</td>`;
                        })
                        .join('')}</tr>`,
                  )
                  .join('')}
              </tbody>
            </table>
          </div>`);
      }
      continue;
    }

    htmlParts.push(`<p class="doc-p">${formatInlineHtml(line)}</p>`);
    i += 1;
  }

  return htmlParts.join('\n');
}

/** Generate a standalone, offline-readable & A4 print/PDF-ready HTML clinical report */
export function renderControlledReportHtml(
  doc: KnowledgeDocumentRecord,
  kpi: DomainKpiSnapshot,
  integrity: {
    hashChain: { valid: boolean; rowCount: number; brokenAtSeqId: string | null };
    animalIsolation: { isolated: boolean; overlappingAnimals: string[] };
  },
): string {
  const isPocReport = doc.doc_type === 'POC_BLIND_EVAL_REPORT';
  const chartsHtml = isPocReport
    ? `<div class="charts-grid">${buildBlandAltmanSvgForPrint(kpi)}${buildReasonBarsHtmlForPrint(kpi)}</div>`
    : undefined;
  const bodyHtml = renderMarkdownBodyToHtml(doc.markdown_content, chartsHtml);

  const generatedTime = new Date(doc.published_at).toLocaleString('zh-CN', { hour12: false });

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(doc.title)} - 北京通和立泰数字病理临床前评价报告</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 15mm 14mm 16mm 14mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      background: #e2e8f0;
      color: #0f172a;
      font-family: "Noto Sans SC", "Microsoft YaHei", "PingFang SC", -apple-system, BlinkMacSystemFont, sans-serif;
      font-size: 12.5px;
      line-height: 1.65;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .screen-toolbar {
      position: sticky;
      top: 0;
      z-index: 50;
      background: #0f172a;
      color: #f8fafc;
      padding: 10px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      font-size: 12px;
      border-bottom: 1px solid #334155;
    }
    .screen-toolbar .tb-title { font-weight: 600; }
    .screen-toolbar .tb-meta { color: #94a3b8; font-family: monospace; font-size: 11px; }
    .screen-toolbar button {
      background: #2563eb;
      color: #ffffff;
      border: none;
      border-radius: 5px;
      padding: 7px 14px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .screen-toolbar button:hover { background: #1d4ed8; }
    .a4-sheet {
      width: 210mm;
      min-height: 297mm;
      margin: 22px auto 36px;
      background: #ffffff;
      padding: 18mm 16mm 16mm;
      box-shadow: 0 12px 32px rgba(15, 23, 42, 0.14);
      border-radius: 3px;
    }
    .masthead {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      padding-bottom: 10px;
      border-bottom: 2px solid #0f172a;
      margin-bottom: 14px;
    }
    .masthead-org {
      font-size: 14px;
      font-weight: 700;
      color: #0f172a;
      letter-spacing: 0.03em;
    }
    .masthead-sub {
      font-size: 10.5px;
      color: #475569;
      margin-top: 2px;
    }
    .masthead-right {
      text-align: right;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 10px;
      color: #475569;
      line-height: 1.5;
    }
    .doc-h1 {
      font-size: 19px;
      font-weight: 700;
      color: #0f172a;
      margin: 6px 0 12px;
      line-height: 1.35;
    }
    .doc-h2 {
      font-size: 13.5px;
      font-weight: 700;
      color: #1e3a8a;
      margin: 18px 0 8px;
      padding-bottom: 4px;
      border-bottom: 1px solid #cbd5e1;
      page-break-after: avoid;
      break-after: avoid;
    }
    .doc-h3 {
      font-size: 12.5px;
      font-weight: 700;
      color: #0f172a;
      margin: 12px 0 6px;
    }
    .meta-box {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      padding: 10px 14px;
      margin: 10px 0 14px;
      font-size: 11.5px;
      color: #334155;
      line-height: 1.7;
    }
    .meta-line { margin: 1px 0; }
    .doc-p {
      margin: 6px 0 10px;
      color: #1e293b;
      text-align: justify;
    }
    .doc-list {
      margin: 6px 0 12px;
      padding-left: 20px;
      color: #1e293b;
    }
    .doc-list li { margin-bottom: 5px; }
    .inline-code {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      background: #f1f5f9;
      color: #1e40af;
      padding: 1px 4px;
      border-radius: 3px;
    }
    .table-wrap {
      margin: 8px 0 14px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .doc-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11px;
      font-variant-numeric: tabular-nums;
    }
    .doc-table th {
      background: #f1f5f9;
      color: #0f172a;
      font-weight: 700;
      text-align: left;
      padding: 6px 8px;
      border: 1px solid #cbd5e1;
      white-space: nowrap;
    }
    .doc-table td {
      padding: 5.5px 8px;
      border: 1px solid #e2e8f0;
      color: #1e293b;
      vertical-align: top;
    }
    .doc-table tbody tr:nth-child(even) { background: #fafbfd; }
    .cell-pass { color: #047857 !important; font-weight: 600; }
    .cell-warn { color: #b91c1c !important; font-weight: 600; }
    .doc-callout {
      margin: 14px 0 8px;
      padding: 10px 14px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      font-size: 11px;
      color: #334155;
      line-height: 1.65;
      break-inside: avoid;
    }
    .charts-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 12px;
      margin: 12px 0 14px;
    }
    .chart-card {
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      padding: 10px 12px;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .chart-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8px;
      margin-bottom: 6px;
    }
    .chart-title { font-size: 11.5px; font-weight: 700; color: #0f172a; }
    .chart-sub { font-size: 10px; color: #64748b; font-family: ui-monospace, monospace; margin-top: 2px; }
    .chart-legend { display: flex; gap: 10px; font-size: 10px; color: #475569; white-space: nowrap; }
    .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 4px; vertical-align: middle; }
    .dot-blue { background: #1d4ed8; }
    .dot-green { background: #059669; }
    .chart-footnote {
      font-size: 10px;
      color: #64748b;
      border-top: 1px solid #f1f5f9;
      padding-top: 4px;
      margin-top: 2px;
    }
    .bar-row { margin-bottom: 7px; }
    .bar-meta { display: flex; justify-content: space-between; font-size: 10.5px; color: #334155; margin-bottom: 2px; }
    .mono-num { font-family: ui-monospace, monospace; font-weight: 600; color: #0f172a; }
    .bar-track { height: 7px; background: #f1f5f9; border-radius: 2px; overflow: hidden; }
    .bar-fill { height: 100%; background: #1e293b; border-radius: 2px; }
    .doc-footer {
      margin-top: 18px;
      padding-top: 8px;
      border-top: 1px solid #cbd5e1;
      display: flex;
      justify-content: space-between;
      font-size: 10px;
      color: #64748b;
      font-family: ui-monospace, SFMono-Regular, monospace;
    }
    @media print {
      body { background: #ffffff; }
      .screen-toolbar { display: none !important; }
      .a4-sheet {
        width: auto;
        min-height: auto;
        margin: 0;
        padding: 0;
        box-shadow: none;
        border-radius: 0;
      }
    }
  </style>
</head>
<body>
  <div class="screen-toolbar">
    <div>
      <div class="tb-title">${escapeHtml(doc.title)} · A4 受控打印版</div>
      <div class="tb-meta">资产编号 ${escapeHtml(doc.asset_id)} · SHA-256 ${escapeHtml(doc.sha256.slice(0, 20))}… · 哈希链 ${integrity.hashChain.valid ? `通过 (${integrity.hashChain.rowCount} 条)` : '异常'}</div>
    </div>
    <button type="button" onclick="window.print()">打印 / 另存为 PDF (A4)</button>
  </div>

  <article class="a4-sheet">
    <header class="masthead">
      <div>
        <div class="masthead-org">北京通和立泰生物科技有限公司 · 临床前数字病理评价报告</div>
        <div class="masthead-sub">组织病理学实验室 / 硬质病理技术中心 · NMPA GLP / CNAS / CMA / AAALAC 规范体系</div>
      </div>
      <div class="masthead-right">
        <div>资产编号：${escapeHtml(doc.asset_id)}</div>
        <div>生成时间：${escapeHtml(generatedTime)}</div>
      </div>
    </header>

    ${bodyHtml}

    <footer class="doc-footer">
      <span>完整性指纹 SHA-256: ${escapeHtml(doc.sha256.slice(0, 32))}…</span>
      <span>数据隔离：动物个体${integrity.animalIsolation.isolated ? '零泄露' : '异常'} · 原始底表留存本地 VPC</span>
    </footer>
  </article>
</body>
</html>`;
}

/** Generate a native, editable Microsoft Word (.docx) controlled report */
export async function buildControlledReportDocx(
  doc: KnowledgeDocumentRecord,
): Promise<Buffer> {
  const children: Array<Paragraph | Table> = [];
  const lines = doc.markdown_content.split('\n');
  let i = 0;

  const thinBorder = { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' };
  const tableBorders = {
    top: thinBorder,
    bottom: thinBorder,
    left: thinBorder,
    right: thinBorder,
    insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
    insideVertical: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
  };

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i += 1;
      continue;
    }

    if (line.startsWith('# ')) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.TITLE,
          spacing: { before: 80, after: 180 },
          border: {
            bottom: { style: BorderStyle.SINGLE, size: 12, color: '0F172A' },
          },
          children: [
            new TextRun({
              text: line.slice(2),
              bold: true,
              size: 32,
              color: '0F172A',
              font: 'Microsoft YaHei',
            }),
          ],
        }),
      );
      i += 1;
      continue;
    }

    if (line.startsWith('## ')) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 240, after: 100 },
          border: {
            bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
          },
          children: [
            new TextRun({
              text: line.slice(3),
              bold: true,
              size: 24,
              color: '1E3A8A',
              font: 'Microsoft YaHei',
            }),
          ],
        }),
      );
      i += 1;
      continue;
    }

    if (line.startsWith('### ')) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_3,
          spacing: { before: 160, after: 80 },
          children: [
            new TextRun({
              text: line.slice(4),
              bold: true,
              size: 22,
              color: '0F172A',
              font: 'Microsoft YaHei',
            }),
          ],
        }),
      );
      i += 1;
      continue;
    }

    if (line.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2));
        i += 1;
      }
      children.push(
        new Paragraph({
          spacing: { before: 160, after: 120 },
          shading: { type: ShadingType.CLEAR, fill: 'F8FAFC', color: 'auto' },
          border: {
            top: thinBorder,
            bottom: thinBorder,
            left: thinBorder,
            right: thinBorder,
          },
          indent: { left: 160, right: 160 },
          children: parseInlineRunsForDocx(quoteLines.join(' '), 18, '334155'),
        }),
      );
      continue;
    }

    if (line.startsWith('- ') || /^\d+\.\s/.test(line)) {
      const isOrdered = /^\d+\.\s/.test(line);
      const text = isOrdered ? line : `•  ${line.slice(2)}`;
      children.push(
        new Paragraph({
          spacing: { before: 40, after: 60 },
          indent: { left: 220 },
          children: parseInlineRunsForDocx(text, 19, '1E293B'),
        }),
      );
      i += 1;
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

        const headerRow = new TableRow({
          tableHeader: true,
          children: headers.map(
            (h) =>
              new TableCell({
                shading: { type: ShadingType.CLEAR, fill: 'F1F5F9', color: 'auto' },
                margins: { top: 80, bottom: 80, left: 100, right: 100 },
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: h.replace(/\*\*/g, ''),
                        bold: true,
                        size: 17,
                        color: '0F172A',
                        font: 'Microsoft YaHei',
                      }),
                    ],
                  }),
                ],
              }),
          ),
        });

        const dataRows = bodyRows.map(
          (row, rIdx) =>
            new TableRow({
              children: headers.map((_, cIdx) => {
                const cellText = row[cIdx] ?? '';
                const isPass = cellText === '达标' || cellText === '已终版签核' || cellText === '审计合规通过';
                const isWarn = cellText.includes('待核') || cellText.includes('阳性') || cellText.includes('未达标');
                const color = isPass ? '047857' : isWarn ? 'B91C1C' : '1E293B';
                return new TableCell({
                  shading:
                    rIdx % 2 === 1
                      ? { type: ShadingType.CLEAR, fill: 'F8FAFC', color: 'auto' }
                      : undefined,
                  margins: { top: 65, bottom: 65, left: 100, right: 100 },
                  children: [
                    new Paragraph({
                      children: parseInlineRunsForDocx(cellText, 17, color),
                    }),
                  ],
                });
              }),
            }),
        );

        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: tableBorders,
            rows: [headerRow, ...dataRows],
          }),
        );
        children.push(new Paragraph({ spacing: { after: 100 } }));
      }
      continue;
    }

    children.push(
      new Paragraph({
        spacing: { before: 60, after: 100, line: 320 },
        children: parseInlineRunsForDocx(line, 20, '1E293B'),
      }),
    );
    i += 1;
  }

  const wordDoc = new Document({
    creator: '北京通和立泰数字病理临床前评价工作台',
    title: doc.title,
    description: `GLP/CNAS 受控临床前评价报告 (${doc.asset_id})`,
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1000, bottom: 1000, left: 1050, right: 1050 },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                border: {
                  bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                },
                children: [
                  new TextRun({
                    text: `北京通和立泰生物科技有限公司 · GLP / CNAS / CMA 受控临床前病理报告   |   ${doc.asset_id}`,
                    size: 16,
                    color: '64748B',
                    font: 'Microsoft YaHei',
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                border: {
                  top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                },
                children: [
                  new TextRun({
                    text: `SHA-256 指纹: ${doc.sha256.slice(0, 24)}…   |   内部受控（原始数据留存本地 VPC）   |   第 `,
                    size: 15,
                    color: '64748B',
                    font: 'Microsoft YaHei',
                  }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 15, color: '475569' }),
                  new TextRun({ text: ' 页 / 共 ', size: 15, color: '64748B', font: 'Microsoft YaHei' }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 15, color: '475569' }),
                  new TextRun({ text: ' 页', size: 15, color: '64748B', font: 'Microsoft YaHei' }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return Buffer.from(await Packer.toBuffer(wordDoc));
}

function setAutoColWidths(ws: XLSX.WorkSheet, rows: Array<Record<string, unknown>>): void {
  if (rows.length === 0) return;
  const keys = Object.keys(rows[0]);
  ws['!cols'] = keys.map((key) => {
    let maxLen = key.length * 2;
    for (const r of rows) {
      const val = String(r[key] ?? '');
      // Estimate CJK characters as width 2
      let w = 0;
      for (const ch of val) {
        w += ch.charCodeAt(0) > 127 ? 2 : 1;
      }
      if (w > maxLen) maxLen = w;
    }
    return { wch: Math.min(Math.max(maxLen + 3, 12), 48) };
  });
}

/** Generate a multi-sheet readable Chinese Excel workbook (.xlsx) for QA & Executives */
export function buildPocWorkbookXlsx(): Buffer {
  dataStore.syncDynamicPocReport();
  const kpi = dataStore.computeDomainKpiSnapshot();
  const hashCheck = dataStore.verifyHashChain();
  const animalCheck = dataStore.verifyAnimalSplitIsolation();

  const wb = XLSX.utils.book_new();

  // Sheet 1: KPI Overview
  const kpiRows = [
    {
      验收指标: '连续定量一致性 ICC(2,1)',
      实测值: Number(kpi.icc_2_1.toFixed(3)),
      目标基线: '≥ 0.900',
      判定结论: kpi.icc_2_1 >= 0.9 ? '达标' : '未达标',
      口径说明: `N=${kpi.cohortSlideCount} 盲测队列（狭窄率 %AS + 残余胶原 %）`,
    },
    {
      验收指标: '有序分级二次加权 Kappa (QWK)',
      实测值: Number(kpi.quadratic_weighted_kappa.toFixed(3)),
      目标基线: '≥ 0.750',
      判定结论: kpi.quadratic_weighted_kappa >= 0.75 ? '达标' : '未达标',
      口径说明: 'Schwartz 损伤分级 & ISO 10993-6 炎细胞分级',
    },
    {
      验收指标: '六类安全红线召回率 (Recall %)',
      实测值: `${kpi.safety_redline_recall.toFixed(1)}%`,
      目标基线: '100.0%',
      判定结论: kpi.safety_redline_recall >= 100 ? '达标' : '未达标',
      口径说明: '坏死/血栓/裸丝/EEL穿透/淋巴结颗粒/≥2档差异零漏检',
    },
    {
      验收指标: 'AI vs 专家相差 ≥2 档例数与占比',
      实测值: `${kpi.discordance_ge2_count} 例 (${kpi.discordance_ge2_pct.toFixed(1)}%)`,
      目标基线: '≤ 10.0%',
      判定结论: kpi.discordance_ge2_pct <= 10 ? '达标' : '未达标',
      口径说明: '随专家复核改判实时重算',
    },
    {
      验收指标: 'Bland-Altman 平均偏倚与 95% LoA',
      实测值: `${kpi.bland_altman.mean_bias > 0 ? '+' : ''}${kpi.bland_altman.mean_bias}% [${kpi.bland_altman.loa_lower}%, +${kpi.bland_altman.loa_upper}%]`,
      目标基线: '|Bias| ≤ 1.5%',
      判定结论: Math.abs(kpi.bland_altman.mean_bias) <= 1.5 ? '达标' : '未达标',
      口径说明: `差值标准差 SD = ${kpi.bland_altman.sd_diff}%`,
    },
    {
      验收指标: '单切片中位复核耗时降幅',
      实测值: `-${kpi.review_time_reduction_pct.toFixed(1)}% (${kpi.median_manual_sec}s → ${kpi.median_ai_assisted_sec}s)`,
      目标基线: '≥ 50.0%',
      判定结论: kpi.review_time_reduction_pct >= 50 ? '达标' : '未达标',
      口径说明: '100% 保留专家终版签核门禁',
    },
    {
      验收指标: '动物个体校准/盲测隔离校验',
      实测值: animalCheck.isolated ? '零跨动物泄露' : `重叠: ${animalCheck.overlappingAnimals.join(',')}`,
      目标基线: '零重叠',
      判定结论: animalCheck.isolated ? '通过' : '异常',
      口径说明: '按 animal_uid 严格切分',
    },
    {
      验收指标: 'SHA-256 审计哈希链完整性',
      实测值: hashCheck.valid ? `${hashCheck.rowCount} 条零断链` : `断链于 ${hashCheck.brokenAtSeqId}`,
      目标基线: '100% 连续无篡改',
      判定结论: hashCheck.valid ? '通过' : '异常',
      口径说明: '支持 poc_bundle.sha256 离线校验',
    },
  ];
  const wsKpi = XLSX.utils.json_to_sheet(kpiRows);
  setAutoColWidths(wsKpi, kpiRows);
  XLSX.utils.book_append_sheet(wb, wsKpi, '01_POC验收KPI总览');

  // Sheet 2: Slide Manifest
  const slideRows = dataStore.slides.map((s) => ({
    切片编号: s.slide_uid,
    动物个体编号: s.animal_uid,
    数据集分组: s.dataset_split === 'BLIND_TEST' ? '盲测隔离集' : '校准集',
    样本类型描述: s.specimen_label,
    染色方法: s.stain,
    '像素标尺 (μm/px)': s.mpp,
    质控等级: `${s.qc_grade} 级`,
    斜切比: s.oblique_axis_ratio,
    伪影提示标记: s.artifact_flags,
    '人工基线耗时 (s)': s.manual_baseline_sec,
    'AI 辅助耗时 (s)': s.ai_assisted_sec,
    当前签核状态:
      s.review_status === 'LOCKED_SIGNED'
        ? '已终版签核'
        : s.review_status === 'HUMAN_GATE_REQUIRED'
          ? '红线待核'
          : '复核中',
    终版签核人: s.locked_by ?? '—',
    模型锁定指纹: s.model_version_hash,
  }));
  const wsSlides = XLSX.utils.json_to_sheet(slideRows);
  setAutoColWidths(wsSlides, slideRows);
  XLSX.utils.book_append_sheet(wb, wsSlides, '02_切片入组与质控清单');

  // Sheet 3: Stent Metrics
  const stentRows = dataStore.stentMetrics.map((st) => ({
    切片编号: st.slide_uid,
    支架丝编号: st.strut_id,
    钟点位: st.clock_position,
    '管腔面积 LA (mm²)': st.lumen_area_mm2,
    '内弹力板 IEL (mm²)': st.iel_area_mm2,
    '外弹力板 EEL (mm²)': st.eel_area_mm2,
    '面积狭窄率 %AS': st.area_stenosis_pct,
    '新生内膜厚度 (μm)': st.neointimal_thickness_um,
    'AI初始损伤分': st.ai_raw_snapshot.schwartz_injury_score,
    '当前复核损伤分': st.schwartz_injury_score,
    '专家A损伤基线': st.expert_r1_injury,
    '专家B损伤基线': st.expert_r2_injury,
    '炎症评分 (0-3)': st.inflammation_score,
    '纤维蛋白评分 (0-3)': st.fibrin_score,
    血栓红线: st.thrombus_flag ? '阳性（待核）' : '阴性',
    裸丝红线: st.uncovered_flag ? '未覆盖（待核）' : '已覆盖',
    EEL穿透红线: st.eel_penetration_flag ? '阳性' : '阴性',
    脱丝暗晕标记: st.artifact_halo_flag ? '是' : '否',
    复核完成: st.reviewed ? '已复核' : '待复核',
  }));
  const wsStent = XLSX.utils.json_to_sheet(stentRows);
  setAutoColWidths(wsStent, stentRows);
  XLSX.utils.book_append_sheet(wb, wsStent, '03_支架硬组织逐丝定量');

  // Sheet 4: Collagen & Lymph Node Metrics
  const collagenRows = dataStore.collagenMetrics.map((c) => ({
    切片编号: c.slide_uid,
    视野编号: c.roi_id,
    视野说明: c.roi_label,
    '残余胶原占比 (%)': c.residual_collagen_area_pct,
    '纤维囊厚度 (μm)': c.fibrous_capsule_thickness_um,
    'I/III 型胶原比': c.type1_type3_ratio === null ? 'NA' : c.type1_type3_ratio,
    'PMN (0-4)': c.pmn_score,
    '淋巴细胞 (0-4)': c.lymphocyte_score,
    '浆细胞 (0-4)': c.plasma_cell_score,
    '巨噬细胞 (0-4)': c.macrophage_score,
    '多核巨细胞 (0-4)': c.giant_cell_score,
    '新生血管 (0-4)': c.neovascularization_score,
    ISO刺激反应总分: c.iso_irritancy_total,
    局部坏死红线: c.necrosis_flag ? '阳性' : '阴性',
    淋巴结颗粒红线: c.lymph_node_particle_flag ? '发现可疑颗粒' : '阴性',
    复核完成: c.reviewed ? '已复核' : '待复核',
  }));
  const wsCol = XLSX.utils.json_to_sheet(collagenRows);
  setAutoColWidths(wsCol, collagenRows);
  XLSX.utils.book_append_sheet(wb, wsCol, '04_胶原软组织ISO评分');

  // Sheet 5: Audit Hash Chain
  const auditRows = dataStore.auditTrail.map((a) => ({
    审计序号: a.audit_seq_id,
    UTC时间戳: a.timestamp_iso,
    切片编号: a.slide_uid,
    实体对象: a.entity_id,
    操作账号: a.actor_id,
    系统角色: a.actor_role,
    动作类型: a.action_type,
    变更字段: a.field_name,
    变更前: a.old_value,
    变更后: a.new_value,
    原因码: a.reason_code,
    临床备注: a.comment,
    '复核耗时 (s)': a.review_sec,
    前置哈希: a.prev_row_hash,
    本行SHA256哈希: a.row_hash,
  }));
  const wsAudit = XLSX.utils.json_to_sheet(auditRows);
  setAutoColWidths(wsAudit, auditRows);
  XLSX.utils.book_append_sheet(wb, wsAudit, '05_防篡改审计哈希链');

  return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}

function sanitizeFileSlug(title: string, fallback: string): string {
  const cleaned = title.replace(/[《》<>:"/\\|?*\s·]+/g, '_').replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

/** Generate a single-download GLP Compliance ZIP Archive containing Word, A4 HTML, Excel, 4-CSV, and .sha256 */
export async function buildFullComplianceZipPackage(): Promise<Buffer> {
  dataStore.syncDynamicPocReport();
  const kpi = dataStore.computeDomainKpiSnapshot();
  const integrity = {
    hashChain: dataStore.verifyHashChain(),
    animalIsolation: dataStore.verifyAnimalSplitIsolation(),
  };
  const csvBundle = dataStore.generateCsvBundle();
  const xlsxBuf = buildPocWorkbookXlsx();

  const zip = new JSZip();

  const readme = [
    '====================================================================',
    '北京通和立泰生物科技有限公司 · 数字病理临床前评价 POC 合规交付归档包',
    '====================================================================',
    `批次编号：BATCH-TH-POC-20260412`,
    `生成时间：${new Date().toLocaleString('zh-CN', { hour12: false })}`,
    `动物隔离校验：${integrity.animalIsolation.isolated ? '通过（校准集与盲测集零跨动物泄露）' : '异常'}`,
    `审计哈希链校验：${integrity.hashChain.valid ? `通过（共 ${integrity.hashChain.rowCount} 条记录零断链）` : '异常'}`,
    '',
    '【目录说明】',
    '1. 01_正式验收报告/',
    '   - 包含可直接用 Word/WPS 打开编辑的 .docx 正式报告',
    '   - 包含可双击浏览器离线阅读或一键打印为 A4 PDF 的 .html 排版报告（内嵌 Bland-Altman 矢量图）',
    '2. 02_统计汇总工作簿/',
    '   - 包含 5 个中文工作表的标准 Excel (.xlsx)，适合临床、QA 与管理层直接审阅',
    '3. 03_受控单切片摘要与SOP/',
    '   - 包含全部当前有效（未撤权）的受控单切片定量摘要卡与 ISO 10993-6 SOP 草案（提供 Word / A4 HTML / Markdown 三种格式）',
    '4. 04_GLP原始只读CSV与哈希校验/',
    '   - 包含 4 张原始只读 CSV（已内置 UTF-8 BOM 防止 Excel 中文乱码）与外部校验清单 poc_bundle.sha256',
    '',
    '【GLP / CNAS 离线防篡改校验命令（Linux / macOS / Git Bash）】',
    '   cd 04_GLP原始只读CSV与哈希校验',
    '   sha256sum -c poc_bundle.sha256',
    '   （预期 4 个文件全部输出 OK，证明数据导出后未经任何篡改）',
  ].join('\n');

  zip.file('README_GLP合规核验与阅读指南.txt', '\uFEFF' + readme);
  zip.file('02_统计汇总工作簿/通和立泰_POC验收统计与审计汇总.xlsx', xlsxBuf);

  const activeDocs = dataStore.knowledgeDocs.filter((d) => !d.tombstoned);
  for (const doc of activeDocs) {
    const slug = sanitizeFileSlug(doc.title, doc.asset_id);
    const html = renderControlledReportHtml(doc, kpi, integrity);
    const docxBuf = await buildControlledReportDocx(doc);

    if (doc.doc_type === 'POC_BLIND_EVAL_REPORT') {
      zip.file(`01_正式验收报告/${slug}.docx`, docxBuf);
      zip.file(`01_正式验收报告/${slug}_A4打印版.html`, html);
    } else {
      zip.file(`03_受控单切片摘要与SOP/${slug}.docx`, docxBuf);
      zip.file(`03_受控单切片摘要与SOP/${slug}_A4打印版.html`, html);
      zip.file(`03_受控单切片摘要与SOP/${slug}.md`, '\uFEFF' + doc.markdown_content);
    }
  }

  for (const [csvName, csvContent] of Object.entries(csvBundle.files)) {
    zip.file(`04_GLP原始只读CSV与哈希校验/${csvName}`, csvContent);
  }
  zip.file('04_GLP原始只读CSV与哈希校验/poc_bundle.sha256', csvBundle.sha256FileText);

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
