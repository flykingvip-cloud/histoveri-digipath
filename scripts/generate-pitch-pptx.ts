import fs from 'fs';
import path from 'path';
import PptxGenJS from 'pptxgenjs';
import { PITCH_SLIDES } from '../src/components/pitch/pitchDeckData.ts';

const ROOT_DIR = process.cwd();
const OUT_DIR = path.resolve(ROOT_DIR, 'public/downloads');
const OUT_FILE_ZH = path.join(OUT_DIR, '通和立泰_AI智能化临床前评价战略汇报.pptx');
const OUT_FILE_ASCII = path.join(OUT_DIR, 'tonghelitai-ai-strategy-deck.pptx');

const COVER_IMG = path.resolve(ROOT_DIR, 'src/assets/images/pitch_cover_optics_1798677702208.jpg');
const LAB_IMG = path.resolve(ROOT_DIR, 'src/assets/images/pitch_lab_scanner_1798677702508.jpg');

// Institutional clinical biotech palette (no leading '#' for PptxGenJS)
const C = {
  navy: '0B1324',
  navyCard: '131E36',
  navyBlueCard: '14264A',
  ink: '0F172A',
  slate800: '1E293B',
  slate600: '475569',
  slate500: '64748B',
  slate400: '94A3B8',
  border: 'CBD5E1',
  borderLight: 'E2E8F0',
  surface: 'F8FAFC',
  white: 'FFFFFF',
  blue: '1D4ED8',
  blueLight: 'EFF6FF',
  blueBorder: 'BFDBFE',
  blueTextLight: '93C5FD',
  emerald: '047857',
  emeraldLight: 'ECFDF5',
  rose: 'BE123C',
  roseLight: 'FFF1F2',
};

const FONT = 'Microsoft YaHei';

function addNotes(slide: PptxGenJS.Slide, slideIndex: number) {
  const meta = PITCH_SLIDES[slideIndex - 1];
  if (!meta) return;
  const lines = [
    `【P${String(slideIndex).padStart(2, '0')} ${meta.chapter} · ${meta.shortTitle}】（面向：${meta.audience}）`,
    ...meta.speakerNotes.map((n, i) => `${i + 1}. ${n}`),
  ];
  if (meta.qaCue) {
    lines.push(`高频追问应对：${meta.qaCue}`);
  }
  slide.addNotes(lines.join('\n\n'));
}

function addChrome(
  slide: PptxGenJS.Slide,
  slideNum: number,
  chapter: string,
  title: string,
  subtitle: string,
  dark = false,
) {
  slide.background = { color: dark ? C.navy : C.white };

  slide.addText(chapter, {
    x: 0.65,
    y: 0.38,
    w: 6.5,
    h: 0.25,
    fontFace: FONT,
    fontSize: 10,
    bold: true,
    color: dark ? C.blueTextLight : C.blue,
  });
  slide.addText('通和立泰 · 临床前数字病理智能化汇报', {
    x: 7.5,
    y: 0.38,
    w: 5.18,
    h: 0.25,
    align: 'right',
    fontFace: FONT,
    fontSize: 9.5,
    color: C.slate400,
  });

  slide.addText(title, {
    x: 0.65,
    y: 0.66,
    w: 12.0,
    h: 0.45,
    fontFace: FONT,
    fontSize: 21.5,
    bold: true,
    color: dark ? C.white : C.ink,
  });

  slide.addText(subtitle, {
    x: 0.65,
    y: 1.12,
    w: 12.0,
    h: 0.32,
    fontFace: FONT,
    fontSize: 11.5,
    color: dark ? 'CBD5E1' : C.slate600,
  });

  slide.addShape('line', {
    x: 0.65,
    y: 1.5,
    w: 12.03,
    h: 0,
    line: { color: dark ? '22304C' : C.borderLight, pt: 1 },
  });

  slide.addShape('line', {
    x: 0.65,
    y: 6.98,
    w: 12.03,
    h: 0,
    line: { color: dark ? '22304C' : C.borderLight, pt: 0.75 },
  });
  slide.addText('通和立泰临床前数字病理智能化平台 · 高层交流专稿', {
    x: 0.65,
    y: 7.05,
    w: 8.5,
    h: 0.28,
    fontFace: FONT,
    fontSize: 9,
    color: C.slate400,
  });
  slide.addText(`${String(slideNum).padStart(2, '0')} / 12`, {
    x: 11.2,
    y: 7.05,
    w: 1.48,
    h: 0.28,
    align: 'right',
    fontFace: FONT,
    fontSize: 9.5,
    color: C.slate400,
  });

  addNotes(slide, slideNum);
}

async function generateDeck() {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 in (16:9)
  pptx.author = '通和立泰 AI 智能化项目组';
  pptx.company = '通和立泰';
  pptx.title = '临床前数字病理智能化评价工作台——通和立泰实景演示与商业试点汇报';
  pptx.subject = '先场景与现场 Demo，再延展至行业标准输出与并购复用';

  /* ==================== SLIDE 1: COVER (SCENARIO-FIRST) ==================== */
  {
    const s = pptx.addSlide();
    s.background = { color: C.navy };

    if (fs.existsSync(COVER_IMG)) {
      s.addImage({
        path: COVER_IMG,
        x: 6.2,
        y: 0,
        w: 7.133,
        h: 7.5,
        sizing: { type: 'cover', w: 7.133, h: 7.5 },
      });
      s.addShape('rect', {
        x: 0,
        y: 0,
        w: 8.6,
        h: 7.5,
        fill: { color: C.navy, transparency: 14 },
        line: { color: C.navy, transparency: 100 },
      });
      s.addShape('rect', {
        x: 6.2,
        y: 0,
        w: 7.133,
        h: 7.5,
        fill: { color: C.navy, transparency: 48 },
        line: { color: C.navy, transparency: 100 },
      });
    }

    s.addText('通和立泰 · 实景演示与商业试点汇报', {
      x: 0.8,
      y: 0.6,
      w: 6.5,
      h: 0.3,
      fontFace: FONT,
      fontSize: 11,
      bold: true,
      color: C.blueTextLight,
    });
    s.addText('CONFIDENTIAL · PRODUCT & PILOT BRIEFING', {
      x: 8.2,
      y: 0.6,
      w: 4.3,
      h: 0.3,
      align: 'right',
      fontFace: FONT,
      fontSize: 9.5,
      color: C.slate400,
    });

    s.addText('植介入医疗器械临床前数字病理 · AI 辅助定量评价系统', {
      x: 0.8,
      y: 2.05,
      w: 8.2,
      h: 0.35,
      fontFace: FONT,
      fontSize: 13,
      color: C.blueTextLight,
    });
    s.addText('临床前数字病理智能化评价工作台', {
      x: 0.8,
      y: 2.5,
      w: 8.8,
      h: 0.85,
      fontFace: FONT,
      fontSize: 36,
      bold: true,
      color: C.white,
    });
    s.addText(
      '先看一线真实场景与现场实操 Demo：如何帮通和立泰把资深病理专家的定量效率放大 2–3 倍，并由此生长出行业标准与规模化并购复用底座',
      {
        x: 0.8,
        y: 3.45,
        w: 7.5,
        h: 0.9,
        fontFace: FONT,
        fontSize: 15.5,
        color: 'E2E8F0',
        lineSpacingMultiple: 1.35,
      },
    );

    s.addShape('line', {
      x: 0.8,
      y: 4.65,
      w: 7.2,
      h: 0,
      line: { color: '334155', pt: 1 },
    });

    const milestones = [
      { k: '01 · 眼见为实', v: '一线场景与现场 Demo' },
      { k: '02 · 算清价值', v: '经营 ROI 与全管线延展' },
      { k: '03 · 长期红利', v: '标准输出与并购复用' },
    ];
    milestones.forEach((m, i) => {
      s.addText(m.k, {
        x: 0.8 + i * 2.45,
        y: 4.88,
        w: 2.35,
        h: 0.25,
        fontFace: FONT,
        fontSize: 10.5,
        bold: true,
        color: C.blueTextLight,
      });
      s.addText(m.v, {
        x: 0.8 + i * 2.45,
        y: 5.15,
        w: 2.35,
        h: 0.32,
        fontFace: FONT,
        fontSize: 12.5,
        bold: true,
        color: C.white,
      });
    });

    s.addShape('line', {
      x: 0.8,
      y: 6.72,
      w: 11.73,
      h: 0,
      line: { color: '24324D', pt: 0.8 },
    });
    s.addText('通和立泰临床前数字病理智能化工作台（私有化 GLP 合规版）', {
      x: 0.8,
      y: 6.85,
      w: 8.5,
      h: 0.3,
      fontFace: FONT,
      fontSize: 10,
      color: C.slate400,
    });
    s.addText('01 / 12', {
      x: 11.2,
      y: 6.85,
      w: 1.33,
      h: 0.3,
      align: 'right',
      fontFace: FONT,
      fontSize: 10,
      color: C.slate400,
    });
    addNotes(s, 1);
  }

  /* ==================== SLIDE 2: REAL FRONTLINE SCENARIO ==================== */
  {
    const s = pptx.addSlide();
    addChrome(
      s,
      2,
      '一、一线场景直击与现场 Demo',
      '从最痛的一线场景切入：植介入器械数字病理定量评价',
      '不谈空泛概念，先看通和立泰在日常高值器械项目中真实面临的四个交付瓶颈',
    );

    s.addShape('rect', {
      x: 0.65,
      y: 1.72,
      w: 5.05,
      h: 5.05,
      fill: { color: C.white },
      line: { color: C.borderLight, pt: 1 },
    });
    if (fs.existsSync(LAB_IMG)) {
      s.addImage({
        path: LAB_IMG,
        x: 0.65,
        y: 1.72,
        w: 5.05,
        h: 3.15,
        sizing: { type: 'cover', w: 5.05, h: 3.15 },
      });
    }
    s.addText('本次实景案例覆盖双管线', {
      x: 0.88,
      y: 5.05,
      w: 4.6,
      h: 0.24,
      fontFace: FONT,
      fontSize: 10,
      bold: true,
      color: C.blue,
    });
    s.addText('软组织可降解胶原 × 树脂硬组织金属支架', {
      x: 0.88,
      y: 5.32,
      w: 4.6,
      h: 0.34,
      fontFace: FONT,
      fontSize: 13.5,
      bold: true,
      color: C.ink,
    });
    s.addText(
      '同时覆盖 H&E / Masson / 天狼星红偏振光与 VVG 树脂磨片两大最具挑战性的制片与定量范式，打通后即具备向全器械品类复制的技术通配力。',
      {
        x: 0.88,
        y: 5.72,
        w: 4.6,
        h: 0.9,
        fontFace: FONT,
        fontSize: 10.5,
        color: C.slate600,
        lineSpacingMultiple: 1.3,
      },
    );

    const cards = [
      ['CASE PAIN 01', '最稀缺的专家杠杆点', '动物饲养与常规手术可通过扩招扩建解决，唯独熟悉 ISO 10993-6 与植介入硬组织病理的资深专家培养周期长达 8–10 年，是项目吞吐量的最大卡点。'],
      ['CASE PAIN 02', '最耗时的手工定量痛点', '人工在显微镜下逐根评估支架丝（12–24 根/截面）或手工勾画胶原降解区与纤维囊厚度耗时极长，且极易因树脂脱丝暗晕等伪影产生反复核查。'],
      ['CASE PAIN 03', '最严格的审评证据链', '对于三类植入/降解医疗器械，面积狭窄率、内膜厚度、残余胶原占比、炎症与损伤评分是 NMPA/FDA 注册审评的核心依据，主观偏差难以解释。'],
      ['CASE PAIN 04', '最容易沉睡的数据资产', '传统 Word 半定量报告交付完即沉睡归档，资深专家的鉴别经验与历史切片未能结构化留存，遇到新项目仍需重复投入大量人工核对工时。'],
    ];
    cards.forEach(([k, h, p], i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 6.02 + col * 3.42;
      const y = 1.72 + row * 2.62;
      s.addShape('rect', {
        x,
        y,
        w: 3.24,
        h: 2.42,
        fill: { color: C.surface },
        line: { color: C.borderLight, pt: 1 },
      });
      s.addText(k, {
        x: x + 0.22,
        y: y + 0.22,
        w: 2.8,
        h: 0.24,
        fontFace: FONT,
        fontSize: 10,
        bold: true,
        color: C.blue,
      });
      s.addText(h, {
        x: x + 0.22,
        y: y + 0.5,
        w: 2.8,
        h: 0.34,
        fontFace: FONT,
        fontSize: 14,
        bold: true,
        color: C.ink,
      });
      s.addText(p, {
        x: x + 0.22,
        y: y + 0.92,
        w: 2.8,
        h: 1.32,
        fontFace: FONT,
        fontSize: 10.8,
        color: C.slate600,
        lineSpacingMultiple: 1.3,
      });
    });
  }

  /* ==================== SLIDE 3: LIVE DEMO CHOREOGRAPHY ==================== */
  {
    const s = pptx.addSlide();
    addChrome(
      s,
      3,
      '一、一线场景直击与现场 Demo',
      '眼见为实：6 分钟现场实景演示植介入器械定量全链路',
      '切入已真实运行的数字病理临床前评价工作台，现场演示从红线拦截到合规归档的完整闭环',
    );

    s.addShape('rect', {
      x: 0.65,
      y: 1.72,
      w: 5.9,
      h: 5.05,
      fill: { color: C.surface },
      line: { color: C.borderLight, pt: 1 },
    });
    s.addText('现场演示编排（建议时长 6 分钟）', {
      x: 0.9,
      y: 1.9,
      w: 5.4,
      h: 0.26,
      fontFace: FONT,
      fontSize: 10.5,
      bold: true,
      color: C.blue,
    });

    const steps = [
      ['01 · 1.5 min', '原片受控入组与安全红线置顶定位', '展示内网原片导入链路；点击左上角“S07 支架丝血栓/裸丝红线告警”，画布平滑放大至 40x 精准聚焦病灶。'],
      ['02 · 1.5 min', '专家规范归因改判与轮廓即时重算', '演示鉴别“树脂磨片脱丝暗晕伪影”：一键改判排除假阳性，强制选择规范原因码；拖动管腔轮廓实时重算狭窄率。'],
      ['03 · 1.5 min', '终版锁定签核与防篡改审计链', '红线清零后门禁自动解锁，完成终版锁定签核；展开底部审计抽屉，展示临床变更摘要与 SHA-256 防篡改指纹。'],
      ['04 · 1.5 min', 'POC 验收统计看板与标准数据交付', '切至验收看板，查看 ICC / Kappa 一致性统计、受控 A4 摘要报告，以及 4 套标准 CSV 与校验文件的受控导出。'],
    ];
    steps.forEach(([tm, t, d], i) => {
      const y = 2.28 + i * 1.05;
      s.addText(tm, { x: 0.9, y, w: 1.2, h: 0.24, fontFace: FONT, fontSize: 9.5, bold: true, color: C.blue });
      s.addText(t, { x: 2.1, y: y - 0.02, w: 4.25, h: 0.26, fontFace: FONT, fontSize: 12, bold: true, color: C.ink });
      s.addText(d, { x: 2.1, y: y + 0.26, w: 4.25, h: 0.72, fontFace: FONT, fontSize: 10, color: C.slate600, lineSpacingMultiple: 1.25 });
    });

    const demos = [
      {
        tag: '场景一 · 树脂硬组织血管支架（POC-STN-004 / S07）',
        t: '金属支架 S07 红线复核、轮廓微调与改判闭环',
        d: '直达 POC-STN-004 切片并聚焦 S07 支架丝：体验 40x 定位、脱丝暗晕伪影鉴别改判、终版门禁解锁与 SHA-256 审计链追加。',
      },
      {
        tag: '场景二 · 可降解胶原软组织（POC-COL-001）',
        t: '胶原降解定量、偏振光分析与本地原片受控导入',
        d: '直达 POC-COL-001 切片：展示残余胶原占比、纤维囊厚度、ISO 10993-6 反应评分以及原片脱敏入组抽屉。',
      },
      {
        tag: '场景三 · 验收交付与合规证据（POC 验收看板）',
        t: '一致性验收看板、受控摘要报告与 4-CSV 导出',
        d: '直达验收看板：展示专家一致性（ICC / Kappa）、耗时对比、受控 A4 摘要报告及标准统计交付包导出。',
      },
    ];
    demos.forEach((dm, i) => {
      const y = 1.72 + i * 1.74;
      s.addShape('rect', { x: 6.85, y, w: 5.83, h: 1.56, fill: { color: C.white }, line: { color: C.blueBorder, pt: 1.2 } });
      s.addText(dm.tag, { x: 7.08, y: y + 0.18, w: 5.4, h: 0.24, fontFace: FONT, fontSize: 9.8, bold: true, color: C.blue });
      s.addText(dm.t, { x: 7.08, y: y + 0.45, w: 5.4, h: 0.3, fontFace: FONT, fontSize: 13.5, bold: true, color: C.ink });
      s.addText(dm.d, { x: 7.08, y: y + 0.8, w: 5.4, h: 0.64, fontFace: FONT, fontSize: 10.2, color: C.slate600, lineSpacingMultiple: 1.25 });
    });
  }

  /* ==================== SLIDE 4: NON-BLACKBOX GLP ARCHITECTURE ==================== */
  {
    const s = pptx.addSlide();
    addChrome(
      s,
      4,
      '一、一线场景直击与现场 Demo',
      '为什么敢进 GLP 交付？非黑盒五阶段受控闭环架构',
      '承接刚才 Demo 中的安全门禁与防篡改审计链——数据不出院、专家掌签核、算法不漂移、全程可追溯',
    );

    s.addShape('rect', {
      x: 0.65,
      y: 1.7,
      w: 12.03,
      h: 2.52,
      fill: { color: C.surface },
      line: { color: C.border, pt: 1.2, dashType: 'dash' },
    });
    s.addText('通和立泰本地私有化受控内网边界（原始切片与 GLP 数据零出院 · 角色权限分离与操作留痕）', {
      x: 0.85,
      y: 1.82,
      w: 11.6,
      h: 0.24,
      fontFace: FONT,
      fontSize: 10,
      bold: true,
      color: C.blue,
    });

    const stages = [
      { n: '01 · 原片入组脱敏', d: '扫描仪监听/受控导入\n自动去标签与质量分级', foot: '个体级盲测隔离校验', head: C.ink },
      { n: '02 · AI 预定量分析', d: '冻结版本本地推理\n软/硬组织自动分割定量', foot: '禁止黑盒在线漂移', head: C.blue },
      { n: '03 · 专家安全门禁', d: '红线强制置顶复核\n规范归因改判与轮廓修正', foot: '终版锁定签核门禁', head: C.rose },
      { n: '04 · 防篡改交付归档', d: 'SHA-256 哈希审计链\n受控摘要与 4-CSV 输出', foot: '21 CFR Part 11 可验', head: C.emerald },
      { n: '05 · 受控标准迭代', d: '改判沉淀为候选共识\n人工审批与盲测后升版', foot: '离线验证后受控发布', head: C.slate800 },
    ];
    stages.forEach((st, i) => {
      const x = 0.85 + i * 2.36;
      s.addShape('rect', { x, y: 2.16, w: 2.16, h: 1.54, fill: { color: C.white }, line: { color: C.border, pt: 1 } });
      s.addShape('rect', { x, y: 2.16, w: 2.16, h: 0.36, fill: { color: st.head }, line: { color: st.head, pt: 1 } });
      s.addText(st.n, { x: x + 0.08, y: 2.2, w: 2.0, h: 0.28, fontFace: FONT, fontSize: 10.5, bold: true, color: C.white });
      s.addText(st.d, { x: x + 0.1, y: 2.62, w: 1.96, h: 0.65, fontFace: FONT, fontSize: 9.8, color: C.slate800, lineSpacingMultiple: 1.25 });
      s.addText(st.foot, { x: x + 0.1, y: 3.36, w: 1.96, h: 0.24, fontFace: FONT, fontSize: 8.8, color: C.slate500 });
      if (i < 4) {
        s.addText('→', { x: x + 2.16, y: 2.75, w: 0.2, h: 0.3, align: 'center', fontFace: FONT, fontSize: 13, bold: true, color: C.slate500 });
      }
    });

    s.addShape('rect', { x: 0.85, y: 3.82, w: 11.63, h: 0.28, fill: { color: C.blueLight }, line: { color: C.blueBorder, pt: 0.8 } });
    s.addText('全流程贯通：OpenBot 标准化插件接口 · 角色权限分离（签核专家 / QA 稽查 / 外部申办方）· 追加式 SHA-256 审计链', {
      x: 0.95,
      y: 3.84,
      w: 11.43,
      h: 0.24,
      align: 'center',
      fontFace: FONT,
      fontSize: 9.5,
      bold: true,
      color: C.blue,
    });

    const promises = [
      {
        k: '合规底线 01',
        kc: C.blue,
        t: '私有化部署，原片零出院',
        p: '所有 GB 级全视野原片通过院内扫描仪监听目录直接进入本地受控金库，采用短期签名瓦片票据按需阅片，绝不上传第三方公有云，保护申办方核心知识产权。',
        f: '支持内网本地 GPU 私有部署 · 个体级盲测隔离',
      },
      {
        k: '合规底线 02',
        kc: C.rose,
        t: 'AI 预定量，专家掌安全门禁',
        p: 'AI 绝不替代病理专家签发结论。系统对血栓、裸丝、坏死及脱丝暗晕伪影强制置顶提醒，专家逐项确认或规范归因改判后方可解锁终版签核。',
        f: '原始 AI 快照永久锁存 · 人工修改双向对比',
      },
      {
        k: '合规底线 03',
        kc: C.emerald,
        t: '冻结版本 + 防篡改审计链',
        p: '杜绝“黑盒在线自学习漂移”。项目执行期内模型与参数完全冻结；所有人工改判按规范原因码写入追加式 SHA-256 哈希链，离线验证后方可升版。',
        f: '满足 GLP / 21 CFR Part 11 电子记录规范',
      },
    ];
    promises.forEach((pr, i) => {
      const x = 0.65 + i * 4.11;
      s.addShape('rect', { x, y: 4.42, w: 3.82, h: 2.36, fill: { color: C.white }, line: { color: C.borderLight, pt: 1 } });
      s.addText(pr.k, { x: x + 0.2, y: 4.58, w: 3.4, h: 0.22, fontFace: FONT, fontSize: 9.8, bold: true, color: pr.kc });
      s.addText(pr.t, { x: x + 0.2, y: 4.84, w: 3.4, h: 0.3, fontFace: FONT, fontSize: 13.5, bold: true, color: C.ink });
      s.addText(pr.p, { x: x + 0.2, y: 5.2, w: 3.42, h: 1.12, fontFace: FONT, fontSize: 10.2, color: C.slate600, lineSpacingMultiple: 1.28 });
      s.addShape('line', { x: x + 0.2, y: 6.42, w: 3.42, h: 0, line: { color: C.borderLight, pt: 0.75 } });
      s.addText(pr.f, { x: x + 0.2, y: 6.48, w: 3.42, h: 0.22, fontFace: FONT, fontSize: 9.2, color: C.slate500 });
    });
  }

  /* ==================== SLIDE 5: QUANTITATIVE ROI ==================== */
  {
    const s = pptx.addSlide();
    addChrome(
      s,
      5,
      '二、单点价值账与多场景延展',
      '这个场景能算清什么账？降本、增效、提质与审评抗辩力',
      '将刚才演示的工作台能力直接映射为 CRO 经营账本（以下为 POC 实测机制与规模化商用目标区间）',
    );

    const kpis = [
      ['单切片定量复核耗时', '55–70%', '压缩幅度', '复杂支架/胶原由手工 18–25 分钟降至 5–8 分钟复核'],
      ['资深病理专家吞吐杠杆', '2.0–3.0×', '产能放大', '专家从画轮廓、填数据解放，专注高风险异常把关'],
      ['高危安全红线拦截率', '100%', '门禁强覆盖', '血栓/裸丝/坏死未核查处置，系统禁止终版锁定签核'],
      ['GLP 核查溯源准备', '秒级', '防篡改导出', '一键输出 4 套标准化数据表与 SHA-256 哈希校验链'],
    ];
    kpis.forEach(([label, val, unit, desc], i) => {
      const x = 0.65 + i * 3.07;
      s.addShape('rect', { x, y: 1.72, w: 2.84, h: 1.85, fill: { color: C.surface }, line: { color: C.borderLight, pt: 1 } });
      s.addText(label, { x: x + 0.18, y: 1.86, w: 2.48, h: 0.24, fontFace: FONT, fontSize: 10, color: C.slate500 });
      s.addText(val, { x: x + 0.18, y: 2.16, w: 1.8, h: 0.52, fontFace: FONT, fontSize: 24, bold: true, color: C.ink });
      s.addText(unit, { x: x + 1.92, y: 2.34, w: 0.8, h: 0.26, fontFace: FONT, fontSize: 9.5, bold: true, color: C.blue });
      s.addText(desc, { x: x + 0.18, y: 2.78, w: 2.48, h: 0.68, fontFace: FONT, fontSize: 9.8, color: C.slate600, lineSpacingMultiple: 1.25 });
    });

    const ledgers = [
      {
        x: 0.65,
        title: '对内经营账 · 降本增效与周期加速',
        color: C.blue,
        rows: [
          ['缩短项目交付周期（TAT）', '缓解病理报告积压，加快回款节点与笼位周转'],
          ['降低对单点人力的脆弱依赖', '初级病理员完成初筛，资深专家集中终审签核'],
          ['显著压缩 QA 人工核对工时', '数据计算与修改原因自动关联，杜绝转录错漏'],
        ],
      },
      {
        x: 6.82,
        title: '对外竞争账 · 客单溢价与头部客户粘性',
        color: C.emerald,
        rows: [
          ['增强 NMPA / FDA 审评抗辩力', '以连续定量指标与完整溯源链应对发补质询'],
          ['提升高值创新器械中标率', '差异化数字化证据包，跳出低端价格战竞争'],
          ['申办方只读协同体验升级', '受控权限隔离下支持透明审阅，强化长期复购'],
        ],
      },
    ];
    ledgers.forEach((lg) => {
      s.addShape('rect', { x: lg.x, y: 3.82, w: 5.86, h: 2.95, fill: { color: C.white }, line: { color: C.borderLight, pt: 1 } });
      s.addText(lg.title, { x: lg.x + 0.24, y: 4.0, w: 5.38, h: 0.28, fontFace: FONT, fontSize: 11, bold: true, color: lg.color });
      lg.rows.forEach(([k, v], ri) => {
        const ry = 4.42 + ri * 0.76;
        s.addText(k, { x: lg.x + 0.24, y: ry, w: 2.35, h: 0.56, fontFace: FONT, fontSize: 11, bold: true, color: C.ink, valign: 'middle' });
        s.addText(v, { x: lg.x + 2.62, y: ry, w: 3.0, h: 0.56, align: 'right', fontFace: FONT, fontSize: 10.5, color: C.slate600, valign: 'middle' });
        if (ri < 2) {
          s.addShape('line', { x: lg.x + 0.24, y: ry + 0.68, w: 5.38, h: 0, line: { color: C.borderLight, pt: 0.75 } });
        }
      });
    });
  }

  /* ==================== SLIDE 6: HIGH-VALUE SCENARIO EXPANSION ==================== */
  {
    const s = pptx.addSlide();
    addChrome(
      s,
      6,
      '二、单点价值账与多场景延展',
      '从双管线走向全谱系：后续可快速纳入的高价值场景',
      '以当前软/硬组织双底座为内核，按通和立泰业务优先级横向复制至高客单器械与全自动报告工作流',
    );

    s.addShape('rect', { x: 0.65, y: 1.72, w: 12.03, h: 2.32, fill: { color: C.blueLight }, line: { color: C.blueBorder, pt: 1 } });
    s.addText('方向一 · 现有优势管线深化（二期优先落地）', { x: 0.88, y: 1.86, w: 6.5, h: 0.26, fontFace: FONT, fontSize: 10.5, bold: true, color: C.blue });
    const verticals = [
      ['本地高精视觉大模型接入', '在通和立泰本地 GPU 服务器部署 nnU-Net v2、细胞核分割（CellViT）与病理基座模型，实现真实 WSI 全自动推理与 OpenSlide 金字塔瓦片直读。'],
      ['双专家同侪复核（Peer Review）', '内置主评专家 + 复核专家双盲判读、分歧自动高亮与仲裁锁定流程，一键生成符合 GLP 规范的 Peer Review 声明与一致性统计。'],
      ['病理报告 Word 草稿自动成稿', '依据签核后的定量表格与典型病灶高倍截图，自动套用通和立泰报告模板生成统计表、降解趋势图与初稿文字，告别手工复制粘贴。'],
    ];
    verticals.forEach(([h, p], i) => {
      const x = 0.88 + i * 3.92;
      s.addShape('rect', { x, y: 2.22, w: 3.72, h: 1.62, fill: { color: C.white }, line: { color: C.borderLight, pt: 1 } });
      s.addText(h, { x: x + 0.16, y: 2.36, w: 3.4, h: 0.28, fontFace: FONT, fontSize: 12, bold: true, color: C.ink });
      s.addText(p, { x: x + 0.16, y: 2.7, w: 3.4, h: 1.05, fontFace: FONT, fontSize: 10, color: C.slate600, lineSpacingMultiple: 1.25 });
    });

    s.addShape('rect', { x: 0.65, y: 4.24, w: 12.03, h: 2.54, fill: { color: C.white }, line: { color: C.borderLight, pt: 1 } });
    s.addText('方向二 · 高客单创新医疗器械全管线复制（复用同一套审核、门禁与审计底座）', { x: 0.88, y: 4.4, w: 11.4, h: 0.26, fontFace: FONT, fontSize: 10.5, bold: true, color: C.slate800 });
    const horizontals = [
      ['骨科与齿科植入物', 'BIC 骨-植入物接触率 · BA 新生骨面积 · 骨长入深度', '硬组织不脱钙磨片定量，高客单、高复购'],
      ['人工心脏瓣膜与封堵器', '瓣叶钙化占比 · 血管翳覆盖 · 内皮化完整性评估', '大动物长期随访核心证据，定量要求极高'],
      ['神经介入与外周器械', '密网支架贴壁 · 动脉瘤颈闭塞率 · 远端栓塞筛查', '精细微血管截面与多器官远端切片联合阅片'],
      ['多时间点动态组间对比', '4W / 12W / 26W / 52W 实验组 vs 对照组同屏联动', '自动绘制降解/愈合动力学曲线，直出申报图'],
    ];
    horizontals.forEach(([h, m, n], i) => {
      const x = 0.88 + i * 2.94;
      s.addShape('rect', { x, y: 4.76, w: 2.74, h: 1.82, fill: { color: C.surface }, line: { color: C.borderLight, pt: 1 } });
      s.addText(h, { x: x + 0.14, y: 4.9, w: 2.46, h: 0.28, fontFace: FONT, fontSize: 11.8, bold: true, color: C.ink });
      s.addText(m, { x: x + 0.14, y: 5.26, w: 2.46, h: 0.68, fontFace: FONT, fontSize: 9.8, bold: true, color: C.blue, lineSpacingMultiple: 1.25 });
      s.addText(n, { x: x + 0.14, y: 6.04, w: 2.46, h: 0.44, fontFace: FONT, fontSize: 9.2, color: C.slate500 });
    });
  }

  /* ==================== SLIDE 7: INDUSTRY CEILING (NATURAL ELEVATION) ==================== */
  {
    const s = pptx.addSlide();
    addChrome(
      s,
      7,
      '三、从业务落地自然推演企业级战略',
      '跳出单点工具视角：传统医疗器械 CRO 正在面临的行业天花板',
      '当一套工作台铺开到全管线之后，它破解的其实不仅是效率问题，更是传统 CRO 的规模化与估值困局',
    );

    const dilemmas = [
      {
        k: '01 · 线性产能触顶',
        t: '重资产动物房 + 强人治专家难以非线性增长',
        d: '传统 CRO 扩张高度依赖新增笼位与扩招资深专家，业务规模越大、管理半径与质量一致性越难守住，人均产值与毛利率容易触及天花板。',
      },
      {
        k: '02 · 交付价值耗散',
        t: '没有系统化沉淀，就很难形成行业定价权',
        d: '经验绑在专家个人脑中、结论封在静态文档里，难以跨项目复用，导致面对大客户招投标时仍被迫按实验单价内卷比价。',
      },
      {
        k: '03 · 跨区域并购难整合',
        t: '异地收购往往“买得下、管不住、毛利拉不高”',
        d: '每并购一家区域实验室都要重复搭建稀缺病理团队与质控体系；资本市场仍按“人头 + 笼位”给传统服务业估值，融资估值倍数受限。',
      },
    ];

    dilemmas.forEach((item, i) => {
      const y = 1.72 + i * 1.68;
      s.addText(item.k, { x: 0.65, y, w: 5.0, h: 0.24, fontFace: FONT, fontSize: 10, bold: true, color: C.blue });
      s.addText(item.t, { x: 0.65, y: y + 0.26, w: 5.0, h: 0.3, fontFace: FONT, fontSize: 13.5, bold: true, color: C.ink });
      s.addText(item.d, { x: 0.65, y: y + 0.58, w: 5.0, h: 0.92, fontFace: FONT, fontSize: 11, color: C.slate600, lineSpacingMultiple: 1.28 });
      if (i < 2) {
        s.addShape('line', { x: 0.65, y: y + 1.56, w: 5.0, h: 0, line: { color: C.borderLight, pt: 1 } });
      }
    });

    s.addShape('rect', { x: 5.95, y: 1.72, w: 6.73, h: 4.15, fill: { color: C.surface }, line: { color: C.borderLight, pt: 1 } });
    s.addText('规模扩张期：人均产值 / 毛利与估值倍数趋势对比（示意）', { x: 6.18, y: 1.88, w: 6.2, h: 0.28, fontFace: FONT, fontSize: 11, bold: true, color: C.ink });
    s.addChart(
      'line',
      [
        {
          name: 'AI 智能化临床前平台（标准复用 · 边际成本递减）',
          labels: ['单基地', '2 基地', '3 基地', '并购扩张', '全国网络'],
          values: [20, 34, 54, 78, 100],
        },
        {
          name: '传统人力密集型 CRO（线性堆人 · 估值触顶）',
          labels: ['单基地', '2 基地', '3 基地', '并购扩张', '全国网络'],
          values: [20, 29, 36, 40, 42],
        },
      ],
      {
        x: 6.12,
        y: 2.22,
        w: 6.4,
        h: 3.45,
        chartColors: [C.blue, C.slate400],
        lineSize: 3,
        showLegend: true,
        legendPos: 'b',
        legendFontFace: FONT,
        legendFontSize: 9.5,
        catAxisLabelFontFace: FONT,
        catAxisLabelFontSize: 9.5,
        valAxisLabelFontSize: 9,
        valAxisMaxVal: 110,
        valGridLine: { color: C.borderLight, style: 'dash' },
        showTitle: false,
      },
    );

    s.addShape('rect', { x: 5.95, y: 6.02, w: 6.73, h: 0.78, fill: { color: C.blueLight }, line: { color: C.blueBorder, pt: 1 } });
    s.addText(
      '由实入深的战略转折：刚才演示的数字病理底座，正是把通和立泰已有的顶级专家与大动物壁垒，转化为可复制、可跨基地复用系统能力的关键支点。',
      { x: 6.15, y: 6.12, w: 6.35, h: 0.58, fontFace: FONT, fontSize: 11.2, bold: true, color: C.ink, valign: 'middle' },
    );
  }

  /* ==================== SLIDE 8: COMPETITIVE LANDSCAPE ==================== */
  {
    const s = pptx.addSlide();
    addChrome(
      s,
      8,
      '三、从业务落地自然推演企业级战略',
      '竞争格局研判：智能化交付能力如何拉开下一代 CRO 代差',
      '当同行仍在动物房扩建与价格战中内卷，率先跑通“专家壁垒 × AI 底座”的机构将抢占行业生态位',
    );

    const mx = 0.65;
    const my = 1.72;
    const mw = 6.95;
    const mh = 5.05;
    s.addShape('rect', { x: mx, y: my, w: mw, h: mh, fill: { color: C.surface }, line: { color: C.borderLight, pt: 1 } });
    s.addShape('rect', { x: mx + mw / 2, y: my + 0.42, w: mw / 2 - 0.25, h: mh / 2 - 0.42, fill: { color: C.blueLight }, line: { color: C.blueBorder, pt: 1 } });
    s.addShape('line', { x: mx + 0.35, y: my + mh / 2, w: mw - 0.6, h: 0, line: { color: C.slate400, pt: 1.2 } });
    s.addShape('line', { x: mx + mw / 2, y: my + 0.42, w: 0, h: mh - 0.85, line: { color: C.slate400, pt: 1.2 } });

    s.addText('高 · 跨区域并购复用能力与资本平台溢价 ↑', { x: mx, y: my + 0.1, w: mw, h: 0.26, align: 'center', fontFace: FONT, fontSize: 10, bold: true, color: C.ink });
    s.addText('低 · 单点人力交付 / 线性估值', { x: mx, y: my + mh - 0.34, w: mw, h: 0.24, align: 'center', fontFace: FONT, fontSize: 9.5, color: C.slate500 });
    s.addText('高 · 数字化标准与专有数据壁垒 →', { x: mx + mw / 2 + 0.1, y: my + mh / 2 + 0.06, w: mw / 2 - 0.35, h: 0.24, align: 'right', fontFace: FONT, fontSize: 9.5, bold: true, color: C.ink });

    const boxes = [
      { x: 1.15, y: 4.8, w: 2.35, h: 0.95, t: '区域中小 CRO', sub: '价格战承压 · 缺合规深度', fill: C.white, border: C.border },
      { x: 1.45, y: 2.55, w: 2.4, h: 1.0, t: '传统头部重资产 CRO', sub: '重设施堆人 · 跨基地难统一', fill: C.white, border: C.slate400 },
      { x: 4.75, y: 4.8, w: 2.45, h: 0.95, t: '通用 AI / 软件厂商', sub: '无动物模型与 GLP 审评闭环', fill: C.white, border: C.border },
    ];
    boxes.forEach((b) => {
      s.addShape('rect', { x: b.x, y: b.y, w: b.w, h: b.h, fill: { color: b.fill }, line: { color: b.border, pt: 1.2 } });
      s.addText(b.t, { x: b.x + 0.1, y: b.y + 0.16, w: b.w - 0.2, h: 0.3, align: 'center', fontFace: FONT, fontSize: 11, bold: true, color: C.ink });
      s.addText(b.sub, { x: b.x + 0.1, y: b.y + 0.5, w: b.w - 0.2, h: 0.32, align: 'center', fontFace: FONT, fontSize: 9.2, color: C.slate600 });
    });

    s.addShape('rect', { x: 4.65, y: 2.4, w: 2.58, h: 1.2, fill: { color: C.navy }, line: { color: C.blue, pt: 1.8 } });
    s.addText('通和立泰', { x: 4.75, y: 2.52, w: 2.38, h: 0.34, align: 'center', fontFace: FONT, fontSize: 14, bold: true, color: C.white });
    s.addText('智能化临床前标准平台', { x: 4.75, y: 2.88, w: 2.38, h: 0.28, align: 'center', fontFace: FONT, fontSize: 11, bold: true, color: C.blueTextLight });
    s.addText('专家壁垒 × AI 底座 × 资本复用', { x: 4.75, y: 3.2, w: 2.38, h: 0.26, align: 'center', fontFace: FONT, fontSize: 9.2, color: 'CBD5E1' });

    s.addShape('rect', { x: 7.9, y: 1.72, w: 4.78, h: 2.38, fill: { color: C.white }, line: { color: C.borderLight, pt: 1 } });
    s.addText('同类企业现状扫描', { x: 8.12, y: 1.88, w: 4.3, h: 0.28, fontFace: FONT, fontSize: 10.5, bold: true, color: C.slate500 });
    s.addText(
      [
        { text: '区域中小 CRO：', options: { bold: true, color: C.ink } },
        { text: '同质化低价竞争，缺少复杂器械病理深度与 GLP 体系，面临出清与整合。\n\n', options: { color: C.slate600 } },
        { text: '传统头部重资产 CRO：', options: { bold: true, color: C.ink } },
        { text: '设施与产能规模大，但病理审评仍为手工流转，跨网点口径难统一。\n\n', options: { color: C.slate600 } },
        { text: '纯 AI / 软件厂商：', options: { bold: true, color: C.ink } },
        { text: '缺乏真实大动物实验与 NMPA 审评闭环，工具难以真正进入合规交付。', options: { color: C.slate600 } },
      ],
      { x: 8.12, y: 2.22, w: 4.35, h: 1.78, fontFace: FONT, fontSize: 10.5, valign: 'top' },
    );

    s.addShape('rect', { x: 7.9, y: 4.28, w: 4.78, h: 1.25, fill: { color: C.blueLight }, line: { color: C.blueBorder, pt: 1 } });
    s.addText('通和立泰的独特战略卡位', { x: 8.12, y: 4.4, w: 4.3, h: 0.26, fontFace: FONT, fontSize: 10.5, bold: true, color: C.blue });
    s.addText(
      '通和立泰已具备深厚的创新医疗器械临床前口碑与稀缺专家积累。通过导入私有化 AI 评价底座，可将“专家先发优势”固化为“系统代差优势”。',
      { x: 8.12, y: 4.7, w: 4.35, h: 0.72, fontFace: FONT, fontSize: 10.5, color: C.slate800, lineSpacingMultiple: 1.28 },
    );

    s.addShape('rect', { x: 7.9, y: 5.72, w: 4.78, h: 1.05, fill: { color: C.navy }, line: { color: C.navy, pt: 1 } });
    s.addText(
      '“过去 CRO 拼的是动物房面积和专家数量；未来五年，头部 CRO 拼的是把顶级专家经验转化为可复制、可审计的数字系统能力。”',
      { x: 8.12, y: 5.84, w: 4.35, h: 0.82, fontFace: FONT, fontSize: 11, bold: true, color: C.white, valign: 'middle', lineSpacingMultiple: 1.3 },
    );
  }

  /* ==================== SLIDE 9: FROM DELIVERY TO STANDARDS ==================== */
  {
    const s = pptx.addSlide();
    addChrome(
      s,
      9,
      '三、从业务落地自然推演企业级战略',
      '从“交付项目”到“输出标准”：构筑不可复制的数据与规则壁垒',
      '把每一次专家复核沉淀为复利增长的结构化资产，让通和立泰成为细分赛道的规则定义者',
    );

    s.addShape('rect', { x: 0.65, y: 1.72, w: 4.75, h: 4.02, fill: { color: C.surface }, line: { color: C.borderLight, pt: 1 } });
    s.addText('传统服务模式 · 一次性消耗', { x: 0.9, y: 1.92, w: 4.25, h: 0.24, fontFace: FONT, fontSize: 10, bold: true, color: C.slate500 });
    s.addText('交付 Word 报告即终点', { x: 0.9, y: 2.22, w: 4.25, h: 0.36, fontFace: FONT, fontSize: 16, bold: true, color: C.slate800 });
    s.addText(
      '· 病理切片归档入库后沉睡，难以跨项目检索复用\n\n· 资深专家鉴别逻辑停留在口头带教，随人员流动流失\n\n· 面对新器械品类仍需从零摸索评分尺度\n\n· 客户仅按实验单价招标比价，缺乏标准粘性',
      { x: 0.9, y: 2.74, w: 4.25, h: 2.25, fontFace: FONT, fontSize: 11.2, color: C.slate600, lineSpacingMultiple: 1.25 },
    );
    s.addShape('line', { x: 0.9, y: 5.18, w: 4.25, h: 0, line: { color: C.border, pt: 0.8 } });
    s.addText('结果：收入与利润严格受限于人工工时与笼位上限', { x: 0.9, y: 5.3, w: 4.25, h: 0.3, fontFace: FONT, fontSize: 10, color: C.slate500 });

    s.addShape('rect', { x: 5.65, y: 1.72, w: 7.03, h: 4.02, fill: { color: C.white }, line: { color: C.blueBorder, pt: 1.2 } });
    s.addText('通和立泰智能化模式 · 标准资产复利增长', { x: 5.9, y: 1.92, w: 6.5, h: 0.24, fontFace: FONT, fontSize: 10, bold: true, color: C.blue });
    s.addText('每次项目交付都在加固企业级标准护城河', { x: 5.9, y: 2.22, w: 6.5, h: 0.36, fontFace: FONT, fontSize: 16, bold: true, color: C.ink });

    const stdSteps = [
      ['STEP 1 · 沉淀', '结构化专家共识库', '每个项目的原片特征、定量指标与专家规范改判原因持续沉淀为受控金标准数据集。'],
      ['STEP 2 · 固化', '数字化评价 SOP', '将质控分级、伪影鉴别规则与评分口径固化为企业标准模板，新人与异地基地即刻对齐。'],
      ['STEP 3 · 输出', '行业规范与团标输出', '联合头部创新器械企业与学会发布细分领域数字病理定量评价规范，树立权威行业标尺。'],
    ];
    stdSteps.forEach(([k, h, p], i) => {
      const x = 5.9 + i * 2.22;
      s.addShape('rect', { x, y: 2.75, w: 2.08, h: 2.28, fill: { color: C.blueLight }, line: { color: C.blueBorder, pt: 0.9 } });
      s.addText(k, { x: x + 0.14, y: 2.9, w: 1.8, h: 0.22, fontFace: FONT, fontSize: 9.5, bold: true, color: C.blue });
      s.addText(h, { x: x + 0.14, y: 3.18, w: 1.8, h: 0.3, fontFace: FONT, fontSize: 12, bold: true, color: C.ink });
      s.addText(p, { x: x + 0.14, y: 3.56, w: 1.8, h: 1.32, fontFace: FONT, fontSize: 9.8, color: C.slate600, lineSpacingMultiple: 1.25 });
    });

    s.addShape('line', { x: 5.9, y: 5.18, w: 6.53, h: 0, line: { color: C.borderLight, pt: 0.8 } });
    s.addText('结果：通和立泰从“执行实验的 CRO 供应商”升级为“创新器械临床前评价标准定义者”', { x: 5.9, y: 5.3, w: 6.53, h: 0.3, fontFace: FONT, fontSize: 10.5, bold: true, color: C.blue });

    s.addShape('rect', { x: 0.65, y: 5.94, w: 12.03, h: 0.84, fill: { color: C.navy }, line: { color: C.navy, pt: 1 } });
    s.addText(
      '“手工报告交付完就结束了，智能化工作台交付的是带防篡改指纹的结构化评价资产——这是从‘接单型服务商’走向‘标准输出型平台’的关键一跃。”',
      { x: 0.9, y: 6.06, w: 11.53, h: 0.6, fontFace: FONT, fontSize: 12, bold: true, color: C.white, valign: 'middle' },
    );
  }

  /* ==================== SLIDE 10: M&A HUB & SPOKE ==================== */
  {
    const s = pptx.addSlide();
    addChrome(
      s,
      10,
      '三、从业务落地自然推演企业级战略',
      '并购整合的“数字复用器”：复用高端资源，打开估值与融资空间',
      '以“总部智能评价中枢 + 异地并购基地”架构，实现高端专家资源跨区域复用，支撑更高融资估值',
    );

    s.addShape('rect', { x: 0.65, y: 1.72, w: 7.05, h: 5.05, fill: { color: C.surface }, line: { color: C.borderLight, pt: 1 } });

    const spokes = [
      { x: 0.9, y: 2.0, t: '并购基地 A', sub: '区域大动物实验中心', ben: '免重复组建顶级病理团队' },
      { x: 4.55, y: 2.0, t: '并购基地 B', sub: '硬组织树脂制片实验室', ben: '质控分级与定量口径秒级对齐' },
      { x: 0.9, y: 5.4, t: '并购基地 C', sub: '特色骨科 / 瓣膜模型机构', ben: '直接复用总部 AI 算力与模板' },
      { x: 4.55, y: 5.4, t: '新建区域网点 D', sub: '贴近器械产业集群前沿', ben: '轻资产快启动 · 统一 GLP 交付' },
    ];
    spokes.forEach((sp) => {
      s.addShape('rect', { x: sp.x, y: sp.y, w: 2.9, h: 1.12, fill: { color: C.white }, line: { color: C.border, pt: 1 } });
      s.addText(sp.t, { x: sp.x + 0.14, y: sp.y + 0.1, w: 2.6, h: 0.26, fontFace: FONT, fontSize: 11.5, bold: true, color: C.ink });
      s.addText(sp.sub, { x: sp.x + 0.14, y: sp.y + 0.4, w: 2.6, h: 0.24, fontFace: FONT, fontSize: 9.8, color: C.slate600 });
      s.addText(sp.ben, { x: sp.x + 0.14, y: sp.y + 0.72, w: 2.6, h: 0.26, fontFace: FONT, fontSize: 9.5, bold: true, color: C.blue });
    });

    s.addShape('line', { x: 2.35, y: 3.12, w: 0.6, h: 0.46, line: { color: C.blue, pt: 1.4, dashType: 'dash' } });
    s.addShape('line', { x: 5.4, y: 3.12, w: 0.6, h: 0.46, flipH: true, line: { color: C.blue, pt: 1.4, dashType: 'dash' } });
    s.addShape('line', { x: 2.35, y: 4.94, w: 0.6, h: 0.46, flipV: true, line: { color: C.blue, pt: 1.4, dashType: 'dash' } });
    s.addShape('line', { x: 5.4, y: 4.94, w: 0.6, h: 0.46, flipH: true, flipV: true, line: { color: C.blue, pt: 1.4, dashType: 'dash' } });

    s.addShape('rect', { x: 2.32, y: 3.56, w: 3.72, h: 1.4, fill: { color: C.navy }, line: { color: C.blue, pt: 2 } });
    s.addText('通和立泰 · 总部智能评价中枢', { x: 2.42, y: 3.7, w: 3.52, h: 0.34, align: 'center', fontFace: FONT, fontSize: 13.5, bold: true, color: C.white });
    s.addText('顶级病理专家团 · 私有化 AI 引擎\n统一 GLP 质控 · 专有定量标准库', { x: 2.42, y: 4.08, w: 3.52, h: 0.52, align: 'center', fontFace: FONT, fontSize: 10, color: C.blueTextLight, lineSpacingMultiple: 1.25 });
    s.addText('受控专网协同 · 远程高并发复核签核', { x: 2.42, y: 4.62, w: 3.52, h: 0.24, align: 'center', fontFace: FONT, fontSize: 9.2, color: '6EE7B7' });

    s.addShape('rect', { x: 7.98, y: 1.72, w: 4.7, h: 1.8, fill: { color: C.white }, line: { color: C.borderLight, pt: 1 } });
    s.addText('01 · 并购整合破局', { x: 8.2, y: 1.88, w: 4.25, h: 0.24, fontFace: FONT, fontSize: 10, bold: true, color: C.blue });
    s.addText('买网点与客户，直接嫁接总部专家与标准', { x: 8.2, y: 2.15, w: 4.25, h: 0.3, fontFace: FONT, fontSize: 13, bold: true, color: C.ink });
    s.addText(
      '并购地方动物房或制片中心后，无需在当地高价重招稀缺病理团队；通过受控专网同步数字原片，总部专家与 AI 中枢直接赋能，实现并购即提质、并购即提毛利。',
      { x: 8.2, y: 2.52, w: 4.25, h: 0.9, fontFace: FONT, fontSize: 10.2, color: C.slate600, lineSpacingMultiple: 1.25 },
    );

    s.addShape('rect', { x: 7.98, y: 3.7, w: 4.7, h: 1.8, fill: { color: C.white }, line: { color: C.borderLight, pt: 1 } });
    s.addText('02 · 估值与融资重塑', { x: 8.2, y: 3.86, w: 4.25, h: 0.24, fontFace: FONT, fontSize: 10, bold: true, color: C.emerald });
    s.addText('切换至 Tech-enabled CRO 复合估值模型', { x: 8.2, y: 4.13, w: 4.25, h: 0.3, fontFace: FONT, fontSize: 13, bold: true, color: C.ink });
    s.addText(
      '向资本市场呈现三大硬核故事：可验证的毛利改善曲线 + 专有临床前数据与标准壁垒 + 可快速复制的并购整合底座，显著提升融资吸引力与估值溢价。',
      { x: 8.2, y: 4.5, w: 4.25, h: 0.9, fontFace: FONT, fontSize: 10.2, color: C.slate600, lineSpacingMultiple: 1.25 },
    );

    s.addShape('rect', { x: 7.98, y: 5.68, w: 4.7, h: 1.09, fill: { color: C.navy }, line: { color: C.navy, pt: 1 } });
    s.addText(
      '“传统并购买的是分散的产能，整合靠派人；拥有智能中枢后，并购买的是区域入口与客户，总部的高端专家、AI 能力与 GLP 质量标准可以直接复制过去。”',
      { x: 8.2, y: 5.78, w: 4.28, h: 0.9, fontFace: FONT, fontSize: 10.5, bold: true, color: C.white, valign: 'middle', lineSpacingMultiple: 1.28 },
    );
  }

  /* ==================== SLIDE 11: 3-TIER STRATEGY SUMMARY ==================== */
  {
    const s = pptx.addSlide();
    addChrome(
      s,
      11,
      '三、从业务落地自然推演企业级战略',
      '通和立泰三阶段演进全景图：从交付降本到标准输出与并购复用',
      '每一层战略红利都生长自前面真实可验的业务闭环，算得清账、落得下地',
    );

    const tiers = [
      {
        y: 1.72,
        tag: 'LAYER 03 · 18–36 个月',
        title: '资本估值与并购复用层',
        sub: '迈向规模化整合平台',
        leftBg: C.navy,
        rightBg: C.blueLight,
        border: C.blueBorder,
        cols: [
          ['估值逻辑切换', '从“人力服务型 CRO”升级为“Tech-enabled 智能化临床前平台”，打开更高融资估值倍数。'],
          ['并购整合加速', '收购区域实验室后直接接入总部评价中枢，快速统一质量口径、缩短整合爬坡周期。'],
          ['高端资源复用', '总部顶级病理专家与私有化 AI 算力跨区域远程复用，释放规模化扩张毛利弹性。'],
        ],
      },
      {
        y: 3.46,
        tag: 'LAYER 02 · 6–18 个月',
        title: '标准输出与资产沉淀层',
        sub: '建立行业话语权壁垒',
        leftBg: C.blue,
        rightBg: C.surface,
        border: C.borderLight,
        cols: [
          ['专有定量数据集', '专家改判与归因自动沉淀为带防篡改指纹的结构化共识资产，形成独有临床前数据护城河。'],
          ['数字化评价规范', '覆盖支架、胶原、骨科、瓣膜等多品类器械的数字化定量 SOP，统一全集团审评标尺。'],
          ['对外输出行业标准', '联合龙头器械企业与监管审评端共建细分评价规范/团标，从“接单执行”升维至“定义标准”。'],
        ],
      },
      {
        y: 5.2,
        tag: 'LAYER 01 · 0–6 个月（当前切入）',
        title: '智能研发与交付底座',
        sub: '眼见为实的降本增效',
        leftBg: C.slate800,
        rightBg: C.white,
        border: C.borderLight,
        cols: [
          ['AI 预定量降本增效', '自动完成血管轮廓、支架丝、胶原降解等高精度预测量，释放资深专家 60%+ 机械劳动。'],
          ['安全门禁与红线拦截', '血栓、裸丝未覆盖、组织坏死强制置顶定位，专家未处置不可锁定签核，守住质量底线。'],
          ['GLP 审计合规交付', '原片不出院 + 角色权限分离 + SHA-256 防篡改审计链，交付即满足 NMPA/FDA 核查要求。'],
        ],
      },
    ];

    tiers.forEach((tier) => {
      s.addShape('rect', { x: 0.65, y: tier.y, w: 12.03, h: 1.54, fill: { color: tier.rightBg }, line: { color: tier.border, pt: 1 } });
      s.addShape('rect', { x: 0.65, y: tier.y, w: 3.1, h: 1.54, fill: { color: tier.leftBg }, line: { color: tier.leftBg, pt: 1 } });
      s.addText(tier.tag, { x: 0.85, y: tier.y + 0.24, w: 2.75, h: 0.24, fontFace: FONT, fontSize: 9.5, bold: true, color: C.blueTextLight });
      s.addText(tier.title, { x: 0.85, y: tier.y + 0.54, w: 2.75, h: 0.36, fontFace: FONT, fontSize: 15, bold: true, color: C.white });
      s.addText(tier.sub, { x: 0.85, y: tier.y + 0.98, w: 2.75, h: 0.26, fontFace: FONT, fontSize: 10.5, color: 'CBD5E1' });

      tier.cols.forEach(([h, p], ci) => {
        const cx = 3.98 + ci * 2.86;
        s.addText(h, { x: cx, y: tier.y + 0.22, w: 2.66, h: 0.28, fontFace: FONT, fontSize: 12, bold: true, color: C.ink });
        s.addText(p, { x: cx, y: tier.y + 0.54, w: 2.66, h: 0.88, fontFace: FONT, fontSize: 10.2, color: C.slate600, lineSpacingMultiple: 1.25 });
      });
    });
  }

  /* ==================== SLIDE 12: PILOT PROPOSAL & NEXT STEPS ==================== */
  {
    const s = pptx.addSlide();
    addChrome(
      s,
      12,
      '四、首期试点与合作落地',
      '务实起步，最小风险验证：8–12 周首期商业试点方案',
      '以最小试错成本跑通标杆闭环，用通和立泰自己的真实业务与合规数据验证价值后再全面推广',
      true,
    );

    const phases = [
      {
        tag: 'PHASE 01 · 8–12 周',
        title: '首期商业试点（单点打穿）',
        bg: C.navyBlueCard,
        border: C.blue,
        items: [
          '选定 1–2 条高频高值管线（如血管支架或可降解胶原）',
          '在通和立泰内网私有化部署，对接现有全视野扫描仪目录',
          '以真实脱敏历史项目开展盲测对照，量化验收耗时降幅、专家一致性与 GLP 留痕',
        ],
        goal: '交付物：可投产私有化工作台 + 商业试点 ROI 验收报告',
      },
      {
        tag: 'PHASE 02 · 3–9 个月',
        title: '多管线平台化与标准沉淀',
        bg: C.navyCard,
        border: '2A3B5C',
        items: [
          '接入本地 GPU 高精视觉大模型，覆盖骨科硬组织、心瓣膜、神经介入等新管线',
          '打通双专家 Peer Review 与 Word 报告自动成稿工作流',
          '沉淀通和立泰专有定量数据集与企业级数字化评价 SOP',
        ],
        goal: '交付物：集团级数字病理智能评价平台与内部标准库',
      },
      {
        tag: 'PHASE 03 · 12–36 个月',
        title: '标准输出与并购整合赋能',
        bg: C.navyCard,
        border: '2A3B5C',
        items: [
          '升级为“总部智能评价中枢”，支持异地新建与并购实验室零门槛接入',
          '联合龙头药械客户与学术/审评生态输出细分行业数字评价规范',
          '形成可写进融资与 IPO 招股书的核心数字化壁垒资产',
        ],
        goal: '交付物：跨区域专家复用中枢与行业标准影响力',
      },
    ];

    phases.forEach((ph, i) => {
      const x = 0.65 + i * 4.11;
      s.addShape('rect', { x, y: 1.72, w: 3.82, h: 3.92, fill: { color: ph.bg }, line: { color: ph.border, pt: 1.2 } });
      s.addText(ph.tag, { x: x + 0.22, y: 1.92, w: 3.38, h: 0.24, fontFace: FONT, fontSize: 10, bold: true, color: C.blueTextLight });
      s.addText(ph.title, { x: x + 0.22, y: 2.22, w: 3.38, h: 0.34, fontFace: FONT, fontSize: 15, bold: true, color: C.white });
      s.addText(ph.items.map((it) => `· ${it}`).join('\n\n'), { x: x + 0.22, y: 2.68, w: 3.38, h: 2.15, fontFace: FONT, fontSize: 10.5, color: 'E2E8F0', lineSpacingMultiple: 1.25 });
      s.addShape('line', { x: x + 0.22, y: 5.0, w: 3.38, h: 0, line: { color: '2E4163', pt: 0.8 } });
      s.addText(ph.goal, { x: x + 0.22, y: 5.08, w: 3.38, h: 0.45, fontFace: FONT, fontSize: 9.8, bold: true, color: C.blueTextLight });
    });

    s.addShape('rect', { x: 0.65, y: 5.84, w: 12.03, h: 0.96, fill: { color: '172540' }, line: { color: '2D436B', pt: 1 } });
    s.addText('NEXT ACTIONS', { x: 0.9, y: 6.02, w: 2.6, h: 0.22, fontFace: FONT, fontSize: 9.5, bold: true, color: C.blueTextLight });
    s.addText('建议本次会议拍板三件事', { x: 0.9, y: 6.26, w: 2.7, h: 0.34, fontFace: FONT, fontSize: 14, bold: true, color: C.white });

    const actions = [
      '01 / 明确通和立泰试点业务、病理及 IT 联合牵头人',
      '02 / 圈定首批 1–2 条优先器械管线及 30–50 张历史脱敏样例',
      '03 / 确定两周内启动内网环境调研与商业试点立项排期',
    ];
    actions.forEach((act, i) => {
      s.addText(act, { x: 3.78 + i * 2.95, y: 6.04, w: 2.75, h: 0.56, fontFace: FONT, fontSize: 10.5, color: 'E2E8F0', valign: 'middle', lineSpacingMultiple: 1.25 });
    });
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  await pptx.writeFile({ fileName: OUT_FILE_ZH });
  fs.copyFileSync(OUT_FILE_ZH, OUT_FILE_ASCII);
  const stat = fs.statSync(OUT_FILE_ZH);
  console.log(`Generated Scenario-First PPTX successfully: ${OUT_FILE_ZH} (${stat.size} bytes)`);
}

generateDeck().catch((err) => {
  console.error('Failed to generate PPTX:', err);
  process.exit(1);
});
