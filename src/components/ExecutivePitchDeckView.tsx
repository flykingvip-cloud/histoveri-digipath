import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Play,
  Printer,
  X,
} from 'lucide-react';
import pitchCoverOptics from '../assets/images/pitch_cover_optics_1798677702208.jpg';
import pitchLabScanner from '../assets/images/pitch_lab_scanner_1798677702508.jpg';
import { PITCH_SLIDES } from './pitch/pitchDeckData';
import {
  CompetitiveMatrixDiagram,
  CroCeilingDiagram,
  GlpClosedLoopDiagram,
  MaHubSpokeDiagram,
} from './pitch/PitchVisualDiagrams';

export type PitchDemoTarget =
  | { type: 'stent-redline' }
  | { type: 'collagen-quant' }
  | { type: 'acceptance-dashboard' };

interface ExecutivePitchDeckViewProps {
  initialSlideIndex?: number;
  onSlideIndexChange?: (index: number) => void;
  onLaunchDemo: (target: PitchDemoTarget) => void;
}

const SLIDE_W = 1280;
const SLIDE_H = 720;

interface SlideFrameProps {
  slideNum: number;
  chapter: string;
  title: string;
  subtitle?: string;
  dark?: boolean;
  children: React.ReactNode;
}

const SlideFrame: React.FC<SlideFrameProps> = ({
  slideNum,
  chapter,
  title,
  subtitle,
  dark = false,
  children,
}) => (
  <div
    className={`relative w-[1280px] h-[720px] flex flex-col justify-between overflow-hidden select-none ${
      dark ? 'bg-[#0B1324] text-white' : 'bg-white text-slate-900'
    }`}
  >
    {/* Top Editorial Header */}
    <div
      className={`px-14 pt-10 pb-4 shrink-0 ${
        dark ? 'border-b border-white/10' : 'border-b border-slate-200/80'
      }`}
    >
      <div className="flex items-center justify-between text-xs tracking-wide mb-2">
        <span className={dark ? 'text-blue-300 font-medium' : 'text-blue-700 font-semibold'}>
          {chapter}
        </span>
        <span className={`font-mono tabular-nums ${dark ? 'text-slate-400' : 'text-slate-400'}`}>
          通和立泰 · AI 智能化临床前战略汇报
        </span>
      </div>
      <h1
        className={`text-[28px] leading-[1.25] font-bold tracking-tight text-balance ${
          dark ? 'text-white' : 'text-slate-950'
        }`}
      >
        {title}
      </h1>
      {subtitle && (
        <p className={`mt-1.5 text-[14px] ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
          {subtitle}
        </p>
      )}
    </div>

    {/* Main Slide Body */}
    <div className="flex-1 px-14 py-6 min-h-0 flex flex-col justify-center">{children}</div>

    {/* Quiet Institutional Footer */}
    <div
      className={`px-14 py-3.5 shrink-0 flex items-center justify-between text-[11px] border-t ${
        dark
          ? 'border-white/10 text-slate-400'
          : 'border-slate-100 text-slate-400'
      }`}
    >
      <span>通和立泰临床前数字病理智能化平台 · 高层交流专稿</span>
      <span className="font-mono tabular-nums">
        {String(slideNum).padStart(2, '0')} / {String(PITCH_SLIDES.length).padStart(2, '0')}
      </span>
    </div>
  </div>
);

interface SlideRendererProps {
  slideNumber: number;
  onLaunchDemo?: (target: PitchDemoTarget) => void;
  interactive?: boolean;
}

const SlideContent: React.FC<SlideRendererProps> = ({
  slideNumber,
  onLaunchDemo,
  interactive = true,
}) => {
  const [coverImgErr, setCoverImgErr] = useState(false);
  const [labImgErr, setLabImgErr] = useState(false);

  switch (slideNumber) {
    /* =========================== SLIDE 1: COVER (SCENARIO-FIRST) =========================== */
    case 1:
      return (
        <div className="relative w-[1280px] h-[720px] bg-[#0B1324] text-white overflow-hidden select-none flex flex-col justify-between">
          {/* Right optical editorial photograph with measured dark scrim */}
          <div className="absolute inset-y-0 right-0 w-[56%] overflow-hidden">
            {!coverImgErr ? (
              <img
                src={pitchCoverOptics}
                alt="精密数字病理光学玻片"
                referrerPolicy="no-referrer"
                onError={() => setCoverImgErr(true)}
                className="w-full h-full object-cover object-center opacity-75"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-slate-900 via-blue-950 to-slate-950" />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[#0B1324] via-[#0B1324]/75 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B1324]/90 via-transparent to-[#0B1324]/40" />
          </div>

          {/* Subtle architectural top bar */}
          <div className="relative z-10 px-16 pt-12 flex items-center justify-between text-xs text-slate-300">
            <span className="font-semibold tracking-wider text-blue-300">
              通和立泰 · 实景演示与商业试点汇报
            </span>
            <span className="font-mono tabular-nums text-slate-400">
              CONFIDENTIAL · PRODUCT &amp; PILOT BRIEFING
            </span>
          </div>

          {/* Focal Hero Title (Grounded, Scenario-First) */}
          <div className="relative z-10 px-16 max-w-[790px] space-y-6">
            <div className="text-sm font-medium text-blue-300 tracking-wide">
              植介入医疗器械临床前数字病理 · AI 辅助定量评价系统
            </div>
            <h1 className="text-[46px] leading-[1.18] font-bold tracking-tight text-white text-balance">
              临床前数字病理智能化评价工作台
            </h1>
            <p className="text-[19px] leading-relaxed text-slate-200 font-normal max-w-[660px]">
              先看一线真实场景与现场实操 Demo：如何帮通和立泰把资深病理专家的定量效率放大 2–3 倍，并由此生长出行业标准与规模化并购复用底座
            </p>

            {/* Clean unboxed narrative milestones (Scenario -> Value -> Strategy) */}
            <div className="pt-4 grid grid-cols-3 gap-6 max-w-[680px] border-t border-white/15">
              <div>
                <div className="text-xs text-blue-300 font-mono">01 · 眼见为实</div>
                <div className="mt-1 text-sm font-medium text-white">一线场景与现场 Demo</div>
              </div>
              <div>
                <div className="text-xs text-blue-300 font-mono">02 · 算清价值</div>
                <div className="mt-1 text-sm font-medium text-white">经营 ROI 与全管线延展</div>
              </div>
              <div>
                <div className="text-xs text-blue-300 font-mono">03 · 长期红利</div>
                <div className="mt-1 text-sm font-medium text-white">标准输出与并购复用</div>
              </div>
            </div>
          </div>

          {/* Quiet Footer */}
          <div className="relative z-10 px-16 py-7 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
            <span>通和立泰临床前数字病理智能化工作台（私有化 GLP 合规版）</span>
            <span className="font-mono tabular-nums">01 / 12</span>
          </div>
        </div>
      );

    /* =========================== SLIDE 2: REAL FRONTLINE SCENARIO =========================== */
    case 2:
      return (
        <SlideFrame
          slideNum={2}
          chapter="一、一线场景直击与现场 Demo"
          title="从最痛的一线场景切入：植介入器械数字病理定量评价"
          subtitle="不谈空泛概念，先看通和立泰在日常高值器械项目中真实面临的四个交付瓶颈"
        >
          <div className="grid grid-cols-12 gap-9 items-stretch h-full">
            {/* Left documentary laboratory visual */}
            <div className="col-span-5 flex flex-col border border-slate-200 rounded-md overflow-hidden bg-slate-50">
              <div className="flex-1 min-h-0 overflow-hidden bg-slate-200">
                {!labImgErr ? (
                  <img
                    src={pitchLabScanner}
                    alt="临床前数字病理扫描与玻片制片工作台"
                    referrerPolicy="no-referrer"
                    onError={() => setLabImgErr(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-slate-100 flex items-center justify-center text-slate-500 text-sm">
                    临床前数字病理扫描实验室
                  </div>
                )}
              </div>
              <div className="p-5 bg-white border-t border-slate-200">
                <div className="text-xs font-mono text-blue-700 font-semibold">本次实景案例覆盖双管线</div>
                <div className="mt-1 text-[15px] font-bold text-slate-950">
                  软组织可降解胶原 × 树脂硬组织金属支架
                </div>
                <p className="mt-1.5 text-[12.5px] text-slate-600 leading-relaxed">
                  同时覆盖 H&amp;E / Masson / 天狼星红偏振光与 VVG 树脂磨片两大最具挑战性的制片与定量范式，打通后即具备向全器械品类复制的技术通配力。
                </p>
              </div>
            </div>

            {/* Right 2x2 frontline pain points */}
            <div className="col-span-7 grid grid-cols-2 gap-5">
              {[
                {
                  idx: '01',
                  heading: '最稀缺的专家杠杆点',
                  body: '动物饲养与常规手术可通过扩招扩建解决，唯独熟悉 ISO 10993-6 与植介入硬组织病理的资深专家培养周期长达 8–10 年，是项目吞吐量的最大卡点。',
                },
                {
                  idx: '02',
                  heading: '最耗时的手工定量痛点',
                  body: '人工在显微镜下逐根评估支架丝（12–24 根/截面）或手工勾画胶原降解区与纤维囊厚度耗时极长，且极易因树脂脱丝暗晕等伪影产生反复核查。',
                },
                {
                  idx: '03',
                  heading: '最严格的审评证据链',
                  body: '对于三类植入/降解医疗器械，面积狭窄率、内膜厚度、残余胶原占比、炎症与损伤评分是 NMPA/FDA 注册审评的核心依据，主观偏差难以解释。',
                },
                {
                  idx: '04',
                  heading: '最容易沉睡的数据资产',
                  body: '传统 Word 半定量报告交付完即沉睡归档，资深专家的鉴别经验与历史切片未能结构化留存，遇到新项目仍需重复投入大量人工核对工时。',
                },
              ].map((item) => (
                <div
                  key={item.idx}
                  className="bg-slate-50/60 border border-slate-200 rounded-md p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="font-mono text-xs font-semibold text-blue-700 mb-2">
                      CASE PAIN {item.idx}
                    </div>
                    <h3 className="text-[17px] font-bold text-slate-950 mb-2.5">{item.heading}</h3>
                    <p className="text-[13.5px] text-slate-600 leading-relaxed">{item.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </SlideFrame>
      );

    /* =========================== SLIDE 3: LIVE DEMO LAUNCHPAD =========================== */
    case 3:
      return (
        <SlideFrame
          slideNum={3}
          chapter="一、一线场景直击与现场 Demo"
          title="眼见为实：6 分钟现场实景演示植介入器械定量全链路"
          subtitle="以下为已真实运行的数字病理评价工作台，点击右侧入口直接切入实操，演示完毕一键返回第 4 页继续讲解"
        >
          <div className="grid grid-cols-12 gap-8 items-stretch h-full">
            {/* Left: 4-step live choreography */}
            <div className="col-span-6 bg-slate-50 border border-slate-200 rounded-md p-6 flex flex-col justify-between">
              <div>
                <div className="text-xs font-mono font-semibold text-blue-700 mb-3">
                  现场演示编排（建议时长 6 分钟）
                </div>
                <div className="space-y-4">
                  {[
                    {
                      step: '01',
                      time: '1.5 min',
                      name: '原片受控入组与安全红线置顶定位',
                      detail: '展示内网原片导入链路；点击左上角“S07 支架丝血栓/裸丝红线告警”，画布平滑放大至 40x 精准聚焦病灶。',
                    },
                    {
                      step: '02',
                      time: '1.5 min',
                      name: '专家规范归因改判与轮廓即时重算',
                      detail: '演示鉴别“树脂磨片脱丝暗晕伪影”：一键改判排除假阳性，强制选择规范原因码；或拖动管腔轮廓实时重算狭窄率。',
                    },
                    {
                      step: '03',
                      time: '1.5 min',
                      name: '终版锁定签核与防篡改审计链',
                      detail: '红线清零后门禁自动解锁，完成终版锁定签核；展开底部审计抽屉，展示临床变更摘要与 SHA-256 防篡改指纹。',
                    },
                    {
                      step: '04',
                      time: '1.5 min',
                      name: 'POC 验收统计看板与标准数据交付',
                      detail: '切至验收看板，查看 ICC / Kappa 一致性统计、受控 A4 摘要报告，以及 4 套标准 CSV 与校验文件的受控导出。',
                    },
                  ].map((s) => (
                    <div key={s.step} className="flex gap-3.5 items-start">
                      <span className="font-mono text-xs font-bold text-blue-700 pt-0.5 shrink-0">
                        {s.step}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[14px] font-bold text-slate-950">{s.name}</span>
                          <span className="font-mono text-[11px] text-slate-400">{s.time}</span>
                        </div>
                        <p className="text-[12.5px] text-slate-600 mt-0.5 leading-relaxed">
                          {s.detail}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="pt-3 border-t border-slate-200 text-xs text-slate-500">
                提示：所有演示动作均写入真实本地状态库，演示后支持一键“重置演示”恢复初始场景。
              </div>
            </div>

            {/* Right: 3 Direct Interactive Launch Triggers */}
            <div className="col-span-6 flex flex-col justify-between gap-4">
              {[
                {
                  target: { type: 'stent-redline' as const },
                  tag: '场景一 · 树脂硬组织血管支架',
                  title: '金属支架 S07 红线复核、轮廓微调与改判闭环',
                  desc: '直达 POC-STN-004 切片并聚焦 S07 支架丝：体验 40x 定位、脱丝暗晕伪影鉴别改判、终版门禁解锁与 SHA-256 审计链追加。',
                  cta: '立即切入支架复核现场',
                },
                {
                  target: { type: 'collagen-quant' as const },
                  tag: '场景二 · 可降解胶原软组织',
                  title: '胶原降解定量、偏振光分析与本地原片受控导入',
                  desc: '直达 POC-COL-001 切片：展示残余胶原占比、纤维囊厚度、ISO 10993-6 反应评分以及原片脱敏入组抽屉。',
                  cta: '立即切入胶原评价现场',
                },
                {
                  target: { type: 'acceptance-dashboard' as const },
                  tag: '场景三 · 验收交付与合规证据',
                  title: '一致性验收看板、受控摘要报告与 4-CSV 导出',
                  desc: '直达验收看板：展示专家一致性（ICC / Kappa）、耗时对比、受控 A4 摘要报告及标准统计交付包导出。',
                  cta: '立即查看验收交付看板',
                },
              ].map((card) => (
                <div
                  key={card.title}
                  className="flex-1 bg-white border border-slate-200 hover:border-blue-400 rounded-md p-5 flex flex-col justify-between transition-colors"
                >
                  <div>
                    <div className="text-xs font-mono font-semibold text-blue-700">{card.tag}</div>
                    <h3 className="text-[16px] font-bold text-slate-950 mt-1">{card.title}</h3>
                    <p className="text-[12.5px] text-slate-600 mt-1.5 leading-relaxed">{card.desc}</p>
                  </div>
                  <div className="pt-3 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">演示后可在顶部一键返回第 4 页</span>
                    {interactive && onLaunchDemo ? (
                      <button
                        type="button"
                        onClick={() => onLaunchDemo(card.target)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        {card.cta}
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-blue-700">{card.cta} →</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </SlideFrame>
      );

    /* =========================== SLIDE 4: NON-BLACKBOX GLP ARCHITECTURE =========================== */
    case 4:
      return (
        <SlideFrame
          slideNum={4}
          chapter="一、一线场景直击与现场 Demo"
          title="为什么敢进 GLP 交付？非黑盒五阶段受控闭环架构"
          subtitle="承接刚才 Demo 中的安全门禁与防篡改审计链——数据不出院、专家掌签核、算法不漂移、全程可追溯"
        >
          <div className="flex flex-col justify-between h-full gap-6">
            <div className="h-[240px]">
              <GlpClosedLoopDiagram />
            </div>

            <div className="grid grid-cols-3 gap-6 flex-1">
              <div className="bg-white border border-slate-200 rounded-md p-5 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-mono font-semibold text-blue-700 mb-1.5">合规底线 01</div>
                  <h3 className="text-[16px] font-bold text-slate-950 mb-2">私有化部署，原片零出院</h3>
                  <p className="text-[13px] text-slate-600 leading-relaxed">
                    所有 GB 级全视野原片（WSI）通过院内扫描仪监听目录直接进入本地受控金库，采用短期签名瓦片票据按需阅片，绝不上传第三方公有云，保护申办方核心知识产权。
                  </p>
                </div>
                <div className="pt-3 border-t border-slate-100 text-xs text-slate-500">
                  支持内网本地 GPU 私有部署 · 个体级盲测隔离
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-md p-5 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-mono font-semibold text-rose-700 mb-1.5">合规底线 02</div>
                  <h3 className="text-[16px] font-bold text-slate-950 mb-2">AI 预定量，专家掌安全门禁</h3>
                  <p className="text-[13px] text-slate-600 leading-relaxed">
                    AI 绝不替代病理专家签发结论。系统对高风险安全红线（血栓、裸丝、坏死、脱丝暗晕伪影）强制置顶提醒，专家必须逐项确认或规范归因改判后方可解锁终版签核。
                  </p>
                </div>
                <div className="pt-3 border-t border-slate-100 text-xs text-slate-500">
                  原始 AI 快照永久锁存 · 人工修改可双向对比
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-md p-5 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-mono font-semibold text-emerald-700 mb-1.5">合规底线 03</div>
                  <h3 className="text-[16px] font-bold text-slate-950 mb-2">冻结版本 + 防篡改审计链</h3>
                  <p className="text-[13px] text-slate-600 leading-relaxed">
                    杜绝“黑盒在线自学习漂移”。项目执行期内模型与参数完全冻结；所有人工改判按规范原因码记录至追加式 SHA-256 哈希链，需经离线审核与盲测验证后方可发布新版本。
                  </p>
                </div>
                <div className="pt-3 border-t border-slate-100 text-xs text-slate-500">
                  满足 GLP / 21 CFR Part 11 电子记录审计规范
                </div>
              </div>
            </div>
          </div>
        </SlideFrame>
      );

    /* =========================== SLIDE 5: QUANTITATIVE ROI =========================== */
    case 5:
      return (
        <SlideFrame
          slideNum={5}
          chapter="二、单点价值账与多场景延展"
          title="这个场景能算清什么账？降本、增效、提质与审评抗辩力"
          subtitle="将刚才演示的工作台能力直接映射为 CRO 经营账本（以下为 POC 实测机制与规模化商用目标区间）"
        >
          <div className="flex flex-col justify-between h-full gap-6">
            {/* Top 4 KPI Proof Cards */}
            <div className="grid grid-cols-4 gap-5">
              {[
                {
                  label: '单切片定量复核耗时',
                  value: '55–70%',
                  unit: '压缩幅度',
                  detail: '复杂支架/胶原由手工 18–25 分钟降至 5–8 分钟复核',
                },
                {
                  label: '资深病理专家吞吐杠杆',
                  value: '2.0–3.0×',
                  unit: '产能放大',
                  detail: '专家从画轮廓、填数据解放，专注高风险异常把关',
                },
                {
                  label: '高危安全红线拦截率',
                  value: '100%',
                  unit: '门禁强覆盖',
                  detail: '血栓/裸丝/坏死未核查处置，系统禁止终版锁定签核',
                },
                {
                  label: 'GLP 核查溯源准备',
                  value: '秒级',
                  unit: '防篡改导出',
                  detail: '一键输出 4 套标准化数据表与 SHA-256 哈希校验链',
                },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="bg-slate-50 border border-slate-200 rounded-md p-5 flex flex-col justify-between"
                >
                  <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
                  <div className="my-2.5 flex items-baseline gap-1.5">
                    <span className="font-mono tabular-nums text-[32px] font-bold text-slate-950 leading-none">
                      {kpi.value}
                    </span>
                    <span className="text-xs font-medium text-blue-700">{kpi.unit}</span>
                  </div>
                  <div className="text-[12px] text-slate-600 leading-snug">{kpi.detail}</div>
                </div>
              ))}
            </div>

            {/* Bottom 2-Column Management Value Ledger */}
            <div className="grid grid-cols-2 gap-6 flex-1">
              <div className="bg-white border border-slate-200 rounded-md p-6 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-mono font-semibold text-blue-700 mb-2">
                    对内经营账 · 降本增效与周期加速
                  </div>
                  <div className="divide-y divide-slate-100 text-[13.5px]">
                    <div className="py-2.5 flex justify-between gap-4">
                      <span className="font-semibold text-slate-900 shrink-0">缩短项目交付周期（TAT）</span>
                      <span className="text-slate-600 text-right">缓解病理报告积压，加快回款节点与笼位周转</span>
                    </div>
                    <div className="py-2.5 flex justify-between gap-4">
                      <span className="font-semibold text-slate-900 shrink-0">降低对单点人力的脆弱依赖</span>
                      <span className="text-slate-600 text-right">初级病理员可完成初筛，资深专家集中终审签核</span>
                    </div>
                    <div className="py-2.5 flex justify-between gap-4">
                      <span className="font-semibold text-slate-900 shrink-0">显著压缩 QA 人工核对工时</span>
                      <span className="text-slate-600 text-right">数据计算与修改原因自动关联，杜绝手工转录错漏</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-md p-6 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-mono font-semibold text-emerald-700 mb-2">
                    对外竞争账 · 客单溢价与头部客户粘性
                  </div>
                  <div className="divide-y divide-slate-100 text-[13.5px]">
                    <div className="py-2.5 flex justify-between gap-4">
                      <span className="font-semibold text-slate-900 shrink-0">增强 NMPA / FDA 审评抗辩力</span>
                      <span className="text-slate-600 text-right">以连续定量指标与完整溯源链应对发补质询</span>
                    </div>
                    <div className="py-2.5 flex justify-between gap-4">
                      <span className="font-semibold text-slate-900 shrink-0">提升高值创新器械中标率</span>
                      <span className="text-slate-600 text-right">差异化数字化证据包，跳出低端价格战竞争</span>
                    </div>
                    <div className="py-2.5 flex justify-between gap-4">
                      <span className="font-semibold text-slate-900 shrink-0">申办方只读协同体验升级</span>
                      <span className="text-slate-600 text-right">受控权限隔离下支持阶段性透明审阅，强化长期复购</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </SlideFrame>
      );

    /* =========================== SLIDE 6: HIGH-VALUE SCENARIO EXPANSION =========================== */
    case 6:
      return (
        <SlideFrame
          slideNum={6}
          chapter="二、单点价值账与多场景延展"
          title="从双管线走向全谱系：后续可快速纳入的高价值场景"
          subtitle="以当前软/硬组织双底座为内核，按通和立泰业务优先级横向复制至高客单器械与全自动报告工作流"
        >
          <div className="flex flex-col justify-between h-full gap-5">
            {/* Row 1: Vertical Deepening */}
            <div className="bg-blue-50/40 border border-blue-200 rounded-md p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-mono font-semibold text-blue-800">
                  方向一 · 现有优势管线深化（二期优先落地）
                </span>
                <span className="text-xs text-slate-500">直接放大已有模型与工程复用率</span>
              </div>
              <div className="grid grid-cols-3 gap-5">
                <div className="bg-white border border-slate-200 rounded p-4">
                  <div className="text-[14.5px] font-bold text-slate-950">本地高精视觉大模型接入</div>
                  <p className="text-[12.5px] text-slate-600 mt-1.5 leading-relaxed">
                    在通和立泰本地 GPU 服务器部署 nnU-Net v2、细胞核分割（CellViT）与病理基座模型，实现真实 WSI 全自动推理与 OpenSlide 金字塔瓦片直读。
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded p-4">
                  <div className="text-[14.5px] font-bold text-slate-950">双专家同侪复核（Peer Review）</div>
                  <p className="text-[12.5px] text-slate-600 mt-1.5 leading-relaxed">
                    内置主评专家 + 复核专家双盲判读、分歧自动高亮与仲裁锁定流程，一键生成符合 GLP 规范的 Peer Review 声明与一致性统计。
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded p-4">
                  <div className="text-[14.5px] font-bold text-slate-950">病理报告 Word 草稿自动成稿</div>
                  <p className="text-[12.5px] text-slate-600 mt-1.5 leading-relaxed">
                    依据签核后的定量表格与典型病灶高倍截图，自动套用通和立泰报告模板生成统计表、降解趋势图与初稿文字，告别手工复制粘贴。
                  </p>
                </div>
              </div>
            </div>

            {/* Row 2: Horizontal Device Expansion */}
            <div className="flex-1 bg-white border border-slate-200 rounded-md p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-mono font-semibold text-slate-700">
                  方向二 · 高客单创新医疗器械全管线复制
                </span>
                <span className="text-xs text-slate-500">复用同一套审核、门禁、审计与资产底座</span>
              </div>
              <div className="grid grid-cols-4 gap-4 flex-1">
                {[
                  {
                    domain: '骨科与齿科植入物',
                    metrics: 'BIC 骨-植入物接触率 · BA 新生骨面积 · 骨长入深度',
                    note: '硬组织不脱钙磨片定量，高客单、高复购',
                  },
                  {
                    domain: '人工心脏瓣膜与封堵器',
                    metrics: '瓣叶钙化占比 · 血管翳覆盖 · 内皮化完整性评估',
                    note: '大动物长期随访核心证据，定量要求极高',
                  },
                  {
                    domain: '神经介入与外周器械',
                    metrics: '密网支架贴壁 · 动脉瘤颈闭塞率 · 远端栓塞筛查',
                    note: '精细微血管截面与多器官远端切片联合阅片',
                  },
                  {
                    domain: '多时间点动态组间对比',
                    metrics: '4W / 12W / 26W / 52W 实验组 vs 对照组同屏联动',
                    note: '自动绘制降解/愈合时间动力学曲线，直出申报图',
                  },
                ].map((sc) => (
                  <div
                    key={sc.domain}
                    className="bg-slate-50 border border-slate-200 rounded p-4 flex flex-col justify-between"
                  >
                    <div>
                      <div className="text-[14.5px] font-bold text-slate-950">{sc.domain}</div>
                      <p className="text-[12px] text-blue-800 font-medium mt-2 leading-relaxed">
                        {sc.metrics}
                      </p>
                    </div>
                    <div className="pt-2.5 mt-2 border-t border-slate-200 text-[11.5px] text-slate-500">
                      {sc.note}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </SlideFrame>
      );

    /* =========================== SLIDE 7: INDUSTRY CEILING (NATURAL ELEVATION) =========================== */
    case 7:
      return (
        <SlideFrame
          slideNum={7}
          chapter="三、从业务落地自然推演企业级战略"
          title="跳出单点工具视角：传统医疗器械 CRO 正在面临的行业天花板"
          subtitle="当一套工作台铺开到全管线之后，它破解的其实不仅是效率问题，更是传统 CRO 的规模化与估值困局"
        >
          <div className="grid grid-cols-12 gap-10 items-stretch h-full">
            {/* Left: 3 structured dilemmas */}
            <div className="col-span-5 flex flex-col justify-between divide-y divide-slate-200">
              <div className="pb-5">
                <div className="text-xs font-mono font-semibold text-blue-700 mb-1.5">01 · 线性产能触顶</div>
                <h3 className="text-[17px] font-bold text-slate-950 mb-1.5">重资产动物房 + 强人治专家难以非线性增长</h3>
                <p className="text-[13.5px] leading-relaxed text-slate-600">
                  传统 CRO 扩张高度依赖新增笼位与扩招资深专家，业务规模越大、管理半径与质量一致性越难守住，人均产值与毛利率容易触及天花板。
                </p>
              </div>
              <div className="py-5">
                <div className="text-xs font-mono font-semibold text-blue-700 mb-1.5">02 · 交付价值耗散</div>
                <h3 className="text-[17px] font-bold text-slate-950 mb-1.5">没有系统化沉淀，就很难形成行业定价权</h3>
                <p className="text-[13.5px] leading-relaxed text-slate-600">
                  经验绑在专家个人脑中、结论封在静态文档里，难以跨项目复用，导致面对大客户招投标时仍被迫按实验单价内卷比价。
                </p>
              </div>
              <div className="pt-5">
                <div className="text-xs font-mono font-semibold text-blue-700 mb-1.5">03 · 跨区域并购难整合</div>
                <h3 className="text-[17px] font-bold text-slate-950 mb-1.5">异地收购往往“买得下、管不住、毛利拉不高”</h3>
                <p className="text-[13.5px] leading-relaxed text-slate-600">
                  每并购一家区域实验室都要重复搭建稀缺病理团队与质控体系；资本市场仍按“人头 + 笼位”给传统服务业估值，融资估值倍数受限。
                </p>
              </div>
            </div>

            {/* Right: Ceiling Curve Diagram + Bottom Summary */}
            <div className="col-span-7 flex flex-col justify-between gap-4">
              <div className="flex-1 min-h-0">
                <CroCeilingDiagram />
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-md px-5 py-3.5 flex items-center justify-between gap-6">
                <div>
                  <div className="text-xs font-semibold text-slate-900">由实入深的战略转折</div>
                  <div className="text-[13px] text-slate-600 mt-0.5">
                    刚才演示的数字病理底座，正是把通和立泰已有的顶级专家与大动物壁垒，转化为可复制、可跨基地复用系统能力的关键支点。
                  </div>
                </div>
              </div>
            </div>
          </div>
        </SlideFrame>
      );

    /* =========================== SLIDE 8: COMPETITIVE LANDSCAPE =========================== */
    case 8:
      return (
        <SlideFrame
          slideNum={8}
          chapter="三、从业务落地自然推演企业级战略"
          title="竞争格局研判：智能化交付能力如何拉开下一代 CRO 代差"
          subtitle="当同行仍在动物房扩建与价格战中内卷，率先跑通“专家壁垒 × AI 底座”的机构将抢占行业生态位"
        >
          <div className="grid grid-cols-12 gap-9 items-stretch h-full">
            <div className="col-span-7 flex flex-col">
              <CompetitiveMatrixDiagram />
            </div>

            <div className="col-span-5 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="border border-slate-200 rounded-md p-4 bg-white">
                  <div className="text-xs font-semibold text-slate-500">同类企业现状扫描</div>
                  <div className="mt-2.5 space-y-2.5 text-[13px] text-slate-700 leading-relaxed">
                    <div>
                      <span className="font-semibold text-slate-900">区域中小 CRO：</span>
                      同质化低价竞争，缺少复杂器械病理深度与 GLP 体系，面临加速出清与被并购。
                    </div>
                    <div>
                      <span className="font-semibold text-slate-900">传统头部重资产 CRO：</span>
                      动物房与产能规模大，但病理审评仍为手工作坊式流转，跨网点质量统一难。
                    </div>
                    <div>
                      <span className="font-semibold text-slate-900">纯 AI / 软件厂商：</span>
                      缺乏真实大动物实验、制片工艺与 NMPA 审评闭环，工具沦为脱离业务的演示玩具。
                    </div>
                  </div>
                </div>

                <div className="border border-blue-200 bg-blue-50/50 rounded-md p-4">
                  <div className="text-xs font-semibold text-blue-800">通和立泰的独特战略卡位</div>
                  <p className="mt-1.5 text-[13px] text-slate-700 leading-relaxed">
                    通和立泰已具备深厚的创新医疗器械临床前口碑与稀缺专家积累。通过导入私有化 AI 评价底座，可将“专家先发优势”固化为“系统代差优势”。
                  </p>
                </div>
              </div>

              <div className="bg-slate-900 text-white rounded-md px-5 py-4">
                <div className="text-[13.5px] leading-relaxed font-medium">
                  “过去 CRO 拼的是动物房面积和专家数量；未来五年，头部 CRO 拼的是把顶级专家经验转化为可复制、可审计的数字系统能力。”
                </div>
              </div>
            </div>
          </div>
        </SlideFrame>
      );

    /* =========================== SLIDE 9: FROM DELIVERY TO STANDARDS =========================== */
    case 9:
      return (
        <SlideFrame
          slideNum={9}
          chapter="三、从业务落地自然推演企业级战略"
          title="从“交付项目”到“输出标准”：构筑不可复制的数据与规则壁垒"
          subtitle="把每一次专家复核沉淀为复利增长的结构化资产，让通和立泰成为细分赛道的规则定义者"
        >
          <div className="flex flex-col justify-between h-full gap-6">
            {/* Paradigm Shift Comparison */}
            <div className="grid grid-cols-12 gap-6 items-stretch flex-1">
              <div className="col-span-5 bg-slate-50 border border-slate-200 rounded-md p-6 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-mono font-semibold text-slate-500 mb-2">
                    传统服务模式 · 一次性消耗
                  </div>
                  <h3 className="text-[18px] font-bold text-slate-800 mb-4">
                    交付 Word 报告即终点
                  </h3>
                  <ul className="space-y-3 text-[13.5px] text-slate-600">
                    <li>· 病理切片归档入库后沉睡，难以跨项目检索复用</li>
                    <li>· 资深专家的鉴别逻辑停留在口头带教，随人员流动流失</li>
                    <li>· 面对新器械品类仍需从零摸索评分尺度</li>
                    <li>· 客户仅按实验单价招标比价，缺乏标准粘性</li>
                  </ul>
                </div>
                <div className="pt-4 border-t border-slate-200 text-xs text-slate-500">
                  结果：收入与利润严格受限于人工工时与笼位上限
                </div>
              </div>

              <div className="col-span-7 bg-white border border-blue-200 rounded-md p-6 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-mono font-semibold text-blue-700 mb-2">
                    通和立泰智能化模式 · 标准资产复利增长
                  </div>
                  <h3 className="text-[18px] font-bold text-slate-950 mb-4">
                    每次项目交付都在加固企业级标准护城河
                  </h3>
                  <div className="grid grid-cols-3 gap-4">
                    <div className="bg-blue-50/50 border border-blue-100 rounded p-4">
                      <div className="font-mono text-xs font-bold text-blue-700">STEP 1 · 沉淀</div>
                      <div className="text-[14px] font-bold text-slate-950 mt-1">结构化专家共识库</div>
                      <p className="text-[12px] text-slate-600 mt-1.5 leading-relaxed">
                        每个项目的原片特征、定量指标与专家规范改判原因持续沉淀为受控金标准数据集。
                      </p>
                    </div>
                    <div className="bg-blue-50/50 border border-blue-100 rounded p-4">
                      <div className="font-mono text-xs font-bold text-blue-700">STEP 2 · 固化</div>
                      <div className="text-[14px] font-bold text-slate-950 mt-1">数字化评价 SOP</div>
                      <p className="text-[12px] text-slate-600 mt-1.5 leading-relaxed">
                        将质控分级、伪影鉴别规则与评分口径固化为企业标准模板，新人与异地基地即刻对齐。
                      </p>
                    </div>
                    <div className="bg-blue-50/50 border border-blue-100 rounded p-4">
                      <div className="font-mono text-xs font-bold text-blue-700">STEP 3 · 输出</div>
                      <div className="text-[14px] font-bold text-slate-950 mt-1">行业规范与团标输出</div>
                      <p className="text-[12px] text-slate-600 mt-1.5 leading-relaxed">
                        联合头部创新器械企业与学会发布细分领域数字病理定量评价规范，树立权威行业标尺。
                      </p>
                    </div>
                  </div>
                </div>
                <div className="pt-4 border-t border-slate-100 text-xs text-blue-800 font-medium">
                  结果：通和立泰从“执行实验的 CRO 供应商”升级为“创新器械临床前评价标准定义者”
                </div>
              </div>
            </div>

            {/* Executive Quote */}
            <div className="bg-[#0B1324] text-white rounded-md px-7 py-4 flex items-center justify-between gap-8">
              <div className="text-[14.5px] font-medium leading-relaxed">
                “手工报告交付完就结束了，智能化工作台交付的是带防篡改指纹的结构化评价资产——这是从‘接单型服务商’走向‘标准输出型平台’的关键一跃。”
              </div>
              <span className="font-mono text-xs text-blue-300 shrink-0">STANDARDIZATION</span>
            </div>
          </div>
        </SlideFrame>
      );

    /* =========================== SLIDE 10: M&A REPLICATOR & VALUATION =========================== */
    case 10:
      return (
        <SlideFrame
          slideNum={10}
          chapter="三、从业务落地自然推演企业级战略"
          title="并购整合的“数字复用器”：复用高端资源，打开估值与融资空间"
          subtitle="以“总部智能评价中枢 + 异地并购基地”架构，实现高端专家资源跨区域复用，支撑更高融资估值"
        >
          <div className="grid grid-cols-12 gap-8 items-stretch h-full">
            {/* Left Hub-and-Spoke Network SVG */}
            <div className="col-span-7 flex flex-col">
              <MaHubSpokeDiagram />
            </div>

            {/* Right Capital & M&A Value Logic */}
            <div className="col-span-5 flex flex-col justify-between gap-4">
              <div className="space-y-3.5">
                <div className="bg-white border border-slate-200 rounded-md p-4">
                  <div className="text-xs font-mono font-semibold text-blue-700">01 · 并购整合破局</div>
                  <div className="text-[15px] font-bold text-slate-950 mt-0.5">
                    买网点与客户，直接嫁接总部专家与标准
                  </div>
                  <p className="text-[12.5px] text-slate-600 mt-1 leading-relaxed">
                    并购地方动物房或制片中心后，无需在当地高价重招稀缺病理团队；通过受控专网同步数字原片，总部专家与 AI 中枢直接赋能，实现并购即提质、并购即提毛利。
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-md p-4">
                  <div className="text-xs font-mono font-semibold text-emerald-700">02 · 估值与融资重塑</div>
                  <div className="text-[15px] font-bold text-slate-950 mt-0.5">
                    切换至 Tech-enabled CRO 复合估值模型
                  </div>
                  <p className="text-[12.5px] text-slate-600 mt-1 leading-relaxed">
                    向资本市场呈现三大硬核故事：可验证的毛利改善曲线 + 专有临床前数据与标准壁垒 + 可快速复制的并购整合底座，显著提升融资吸引力与估值溢价。
                  </p>
                </div>
              </div>

              <div className="bg-slate-900 text-white rounded-md p-4">
                <div className="text-[13px] leading-relaxed font-medium">
                  “传统并购买的是分散的产能，整合靠派人；拥有智能中枢后，并购买的是区域入口与客户，总部的高端专家、AI 能力与 GLP 质量标准可以直接复制过去。”
                </div>
              </div>
            </div>
          </div>
        </SlideFrame>
      );

    /* =========================== SLIDE 11: 3-TIER STRATEGY SUMMARY =========================== */
    case 11:
      return (
        <SlideFrame
          slideNum={11}
          chapter="三、从业务落地自然推演企业级战略"
          title="通和立泰三阶段演进全景图：从交付降本到标准输出与并购复用"
          subtitle="每一层战略红利都生长自前面真实可验的业务闭环，算得清账、落得下地"
        >
          <div className="flex flex-col justify-between h-full gap-4">
            {/* Tier 3: Capital & M&A */}
            <div className="grid grid-cols-12 border border-blue-200 bg-blue-50/40 rounded-md overflow-hidden">
              <div className="col-span-3 bg-[#0B1324] text-white p-5 flex flex-col justify-center">
                <div className="text-xs font-mono text-blue-300">LAYER 03 · 18–36 个月</div>
                <div className="text-[18px] font-bold mt-1">资本估值与并购复用层</div>
                <div className="text-xs text-slate-300 mt-1">迈向规模化整合平台</div>
              </div>
              <div className="col-span-9 p-5 grid grid-cols-3 gap-5 items-center">
                <div>
                  <div className="text-[13.5px] font-bold text-slate-950">估值逻辑切换</div>
                  <p className="text-[12.5px] text-slate-600 mt-1 leading-relaxed">
                    从“人力服务型 CRO”升级为“Tech-enabled 智能化临床前平台”，打开更高融资估值倍数。
                  </p>
                </div>
                <div>
                  <div className="text-[13.5px] font-bold text-slate-950">并购整合加速</div>
                  <p className="text-[12.5px] text-slate-600 mt-1 leading-relaxed">
                    收购区域实验室后直接接入总部评价中枢，快速统一质量口径、缩短整合爬坡周期。
                  </p>
                </div>
                <div>
                  <div className="text-[13.5px] font-bold text-slate-950">高端资源复用</div>
                  <p className="text-[12.5px] text-slate-600 mt-1 leading-relaxed">
                    总部顶级病理专家与私有化 AI 算力跨区域远程复用，释放规模化扩张毛利弹性。
                  </p>
                </div>
              </div>
            </div>

            {/* Tier 2: Standards & Data Assets */}
            <div className="grid grid-cols-12 border border-slate-200 bg-slate-50/70 rounded-md overflow-hidden">
              <div className="col-span-3 bg-blue-700 text-white p-5 flex flex-col justify-center">
                <div className="text-xs font-mono text-blue-200">LAYER 02 · 6–18 个月</div>
                <div className="text-[18px] font-bold mt-1">标准输出与资产沉淀层</div>
                <div className="text-xs text-blue-100 mt-1">建立行业话语权壁垒</div>
              </div>
              <div className="col-span-9 p-5 grid grid-cols-3 gap-5 items-center">
                <div>
                  <div className="text-[13.5px] font-bold text-slate-950">专有定量数据集</div>
                  <p className="text-[12.5px] text-slate-600 mt-1 leading-relaxed">
                    专家改判与归因自动沉淀为带防篡改指纹的结构化共识资产，形成独有临床前数据护城河。
                  </p>
                </div>
                <div>
                  <div className="text-[13.5px] font-bold text-slate-950">数字化评价规范</div>
                  <p className="text-[12.5px] text-slate-600 mt-1 leading-relaxed">
                    覆盖支架、胶原、骨科、瓣膜等多品类器械的数字化定量 SOP，统一全集团审评标尺。
                  </p>
                </div>
                <div>
                  <div className="text-[13.5px] font-bold text-slate-950">对外输出行业标准</div>
                  <p className="text-[12.5px] text-slate-600 mt-1 leading-relaxed">
                    联合龙头器械企业与监管审评端共建细分评价规范/团标，从“接单执行”升维至“定义标准”。
                  </p>
                </div>
              </div>
            </div>

            {/* Tier 1: Intelligent R&D & Delivery */}
            <div className="grid grid-cols-12 border border-slate-200 bg-white rounded-md overflow-hidden">
              <div className="col-span-3 bg-slate-800 text-white p-5 flex flex-col justify-center">
                <div className="text-xs font-mono text-slate-300">LAYER 01 · 0–6 个月（当前切入）</div>
                <div className="text-[18px] font-bold mt-1">智能研发与交付底座</div>
                <div className="text-xs text-slate-300 mt-1">眼见为实的降本增效</div>
              </div>
              <div className="col-span-9 p-5 grid grid-cols-3 gap-5 items-center">
                <div>
                  <div className="text-[13.5px] font-bold text-slate-950">AI 预定量降本增效</div>
                  <p className="text-[12.5px] text-slate-600 mt-1 leading-relaxed">
                    自动完成血管轮廓、支架丝、胶原降解等高精度预测量，释放资深专家 60%+ 机械劳动。
                  </p>
                </div>
                <div>
                  <div className="text-[13.5px] font-bold text-slate-950">安全门禁与红线拦截</div>
                  <p className="text-[12.5px] text-slate-600 mt-1 leading-relaxed">
                    血栓、裸丝未覆盖、组织坏死强制置顶定位，专家未处置不可锁定签核，守住质量底线。
                  </p>
                </div>
                <div>
                  <div className="text-[13.5px] font-bold text-slate-950">GLP 审计合规交付</div>
                  <p className="text-[12.5px] text-slate-600 mt-1 leading-relaxed">
                    原片不出院 + 角色权限分离 + SHA-256 防篡改审计链，交付即满足 NMPA/FDA 核查要求。
                  </p>
                </div>
              </div>
            </div>
          </div>
        </SlideFrame>
      );

    /* =========================== SLIDE 12: PILOT PROPOSAL & NEXT STEPS =========================== */
    case 12:
    default:
      return (
        <SlideFrame
          slideNum={12}
          chapter="四、首期试点与合作落地"
          title="务实起步，最小风险验证：8–12 周首期商业试点方案"
          subtitle="以最小试错成本跑通标杆闭环，用通和立泰自己的真实业务与合规数据验证价值后再全面推广"
          dark
        >
          <div className="flex flex-col justify-between h-full gap-6">
            {/* 3-Phase Execution Roadmap */}
            <div className="grid grid-cols-3 gap-6 flex-1">
              {[
                {
                  phase: 'PHASE 01 · 8–12 周',
                  name: '首期商业试点（单点打穿）',
                  highlight: true,
                  items: [
                    '选定 1–2 条高频高值管线（如血管支架或可降解胶原）',
                    '在通和立泰内网私有化部署，对接现有全视野扫描仪目录',
                    '以真实脱敏历史项目开展盲测对照，量化验收耗时降幅、专家一致性与 GLP 留痕',
                  ],
                  goal: '交付物：可投产私有化工作台 + 商业试点 ROI 验收报告',
                },
                {
                  phase: 'PHASE 02 · 3–9 个月',
                  name: '多管线平台化与标准沉淀',
                  highlight: false,
                  items: [
                    '接入本地 GPU 高精视觉大模型，覆盖骨科硬组织、心瓣膜、神经介入等新管线',
                    '打通双专家 Peer Review 与 Word 报告自动成稿工作流',
                    '沉淀通和立泰专有定量数据集与企业级数字化评价 SOP',
                  ],
                  goal: '交付物：集团级数字病理智能评价平台与内部标准库',
                },
                {
                  phase: 'PHASE 03 · 12–36 个月',
                  name: '标准输出与并购整合赋能',
                  highlight: false,
                  items: [
                    '升级为“总部智能评价中枢”，支持异地新建与并购实验室零门槛接入',
                    '联合龙头药械客户与学术/审评生态输出细分行业数字评价规范',
                    '形成可写进融资与 IPO 招股书的核心数字化壁垒资产',
                  ],
                  goal: '交付物：跨区域专家复用中枢与行业标准影响力',
                },
              ].map((st) => (
                <div
                  key={st.phase}
                  className={`rounded-md p-6 flex flex-col justify-between border ${
                    st.highlight
                      ? 'bg-blue-950/50 border-blue-500/70'
                      : 'bg-white/5 border-white/15'
                  }`}
                >
                  <div>
                    <div className="font-mono text-xs font-semibold text-blue-300">{st.phase}</div>
                    <h3 className="text-[18px] font-bold text-white mt-1.5 mb-3">{st.name}</h3>
                    <ul className="space-y-2.5 text-[13px] text-slate-200 leading-relaxed">
                      {st.items.map((it) => (
                        <li key={it}>· {it}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="pt-3.5 mt-4 border-t border-white/10 text-xs text-blue-200 font-medium">
                    {st.goal}
                  </div>
                </div>
              ))}
            </div>

            {/* Bottom Decision Strip for Today's Meeting */}
            <div className="bg-white/10 border border-white/15 rounded-md px-7 py-5 grid grid-cols-12 items-center gap-6">
              <div className="col-span-3">
                <div className="text-xs font-mono text-blue-300 font-semibold">NEXT ACTIONS</div>
                <div className="text-[17px] font-bold text-white mt-0.5">建议本次会议拍板三件事</div>
              </div>
              <div className="col-span-9 grid grid-cols-3 gap-5 text-[13px] text-slate-200">
                <div>
                  <span className="font-mono text-blue-300 font-semibold">01 / </span>
                  明确通和立泰试点业务、病理及 IT 联合牵头人
                </div>
                <div>
                  <span className="font-mono text-blue-300 font-semibold">02 / </span>
                  圈定首批 1–2 条优先器械管线及 30–50 张历史脱敏样例
                </div>
                <div>
                  <span className="font-mono text-blue-300 font-semibold">03 / </span>
                  确定两周内启动内网环境调研与商业试点立项排期
                </div>
              </div>
            </div>
          </div>
        </SlideFrame>
      );
  }
};

export const ExecutivePitchDeckView: React.FC<ExecutivePitchDeckViewProps> = ({
  initialSlideIndex = 0,
  onSlideIndexChange,
  onLaunchDemo,
}) => {
  const [currentIdx, setCurrentIdx] = useState(initialSlideIndex);
  const [showOverview, setShowOverview] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [downloadingPptx, setDownloadingPptx] = useState(false);
  const [scale, setScale] = useState(0.85);

  const deckRootRef = useRef<HTMLDivElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  const totalSlides = PITCH_SLIDES.length;
  const activeMeta = PITCH_SLIDES[currentIdx] ?? PITCH_SLIDES[0];

  const goToSlide = useCallback(
    (nextIndex: number) => {
      const clamped = Math.max(0, Math.min(totalSlides - 1, nextIndex));
      setCurrentIdx(clamped);
      onSlideIndexChange?.(clamped);
    },
    [totalSlides, onSlideIndexChange],
  );

  // Sync if parent updates initialSlideIndex (e.g., returning from Demo to Slide 8)
  useEffect(() => {
    setCurrentIdx(initialSlideIndex);
  }, [initialSlideIndex]);

  // Measure available stage box and compute crisp exact 16:9 scale factor
  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el) return;
    const recompute = () => {
      const rect = el.getBoundingClientRect();
      const padX = isFullscreen ? 24 : 32;
      const padY = isFullscreen ? 24 : 24;
      const availW = Math.max(320, rect.width - padX);
      const availH = Math.max(180, rect.height - padY);
      const nextScale = Math.min(availW / SLIDE_W, availH / SLIDE_H);
      setScale(Math.max(0.25, Math.min(1.6, nextScale)));
    };
    recompute();
    const ro = new ResizeObserver(recompute);
    ro.observe(el);
    window.addEventListener('resize', recompute);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', recompute);
    };
  }, [isFullscreen, showNotes]);

  // Track Fullscreen API state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement && deckRootRef.current) {
        await deckRootRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Fallback safely if iframe policy restricts native fullscreen
      setIsFullscreen((v) => !v);
    }
  }, []);

  // Keyboard navigation
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ' || e.key === 'PageDown') {
        if (!showOverview) {
          e.preventDefault();
          goToSlide(currentIdx + 1);
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
        if (!showOverview) {
          e.preventDefault();
          goToSlide(currentIdx - 1);
        }
      } else if (e.key === 'Home') {
        e.preventDefault();
        goToSlide(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        goToSlide(totalSlides - 1);
      } else if (e.key === 'g' || e.key === 'G') {
        e.preventDefault();
        setShowOverview((v) => !v);
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setShowNotes((v) => !v);
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === 'Escape') {
        setShowOverview(false);
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [currentIdx, goToSlide, showOverview, toggleFullscreen, totalSlides]);

  const handlePrintPdf = () => {
    window.print();
  };

  const handleDownloadPptx = async () => {
    if (downloadingPptx) return;
    setDownloadingPptx(true);
    try {
      const res = await fetch('/api/pitch/download.pptx');
      if (!res.ok) throw new Error('PPTX 下载失败');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = '通和立泰_AI智能化临床前评价战略汇报.pptx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } finally {
      setDownloadingPptx(false);
    }
  };

  return (
    <>
      {/* Interactive Screen Presentation Shell (Hidden when printing PDF) */}
      <div
        ref={deckRootRef}
        className={`pitch-screen-shell flex flex-col bg-slate-900 text-slate-100 select-none ${
          isFullscreen ? 'fixed inset-0 z-50 h-screen w-screen' : 'h-full w-full'
        }`}
      >
        {/* Slim Executive Presenter Control Bar */}
        <div className="h-11 shrink-0 bg-slate-950/90 border-b border-slate-800 px-4 flex items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-mono tabular-nums font-semibold text-blue-400 whitespace-nowrap">
              {String(currentIdx + 1).padStart(2, '0')} / {String(totalSlides).padStart(2, '0')}
            </span>
            <span className="text-slate-600" aria-hidden="true">|</span>
            <span className="text-slate-300 font-medium truncate">
              {activeMeta.chapter} · {activeMeta.shortTitle}
            </span>
            <span className="hidden lg:inline text-slate-500 whitespace-nowrap">
              （面向：{activeMeta.audience}）
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => goToSlide(currentIdx - 1)}
              disabled={currentIdx === 0}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-slate-200 hover:bg-slate-800 disabled:opacity-30 whitespace-nowrap"
              title="上一页 (←)"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              上一页
            </button>
            <button
              type="button"
              onClick={() => goToSlide(currentIdx + 1)}
              disabled={currentIdx === totalSlides - 1}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-slate-200 hover:bg-slate-800 disabled:opacity-30 whitespace-nowrap"
              title="下一页 (→ / Space)"
            >
              下一页
              <ChevronRight className="w-3.5 h-3.5" />
            </button>

            <span className="text-slate-700 mx-1" aria-hidden="true">|</span>

            <button
              type="button"
              onClick={() => setShowOverview((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded transition-colors whitespace-nowrap ${
                showOverview ? 'bg-blue-700 text-white' : 'text-slate-300 hover:bg-slate-800'
              }`}
              title="12 页目录总览 (快捷键 G)"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              目录总览
            </button>

            <button
              type="button"
              onClick={() => setShowNotes((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded transition-colors whitespace-nowrap ${
                showNotes ? 'bg-blue-700 text-white' : 'text-slate-300 hover:bg-slate-800'
              }`}
              title="显示/隐藏演讲提词备注 (快捷键 N)"
            >
              <FileText className="w-3.5 h-3.5" />
              演讲备注
            </button>

            <button
              type="button"
              onClick={handleDownloadPptx}
              disabled={downloadingPptx}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-blue-700 hover:bg-blue-600 text-white font-semibold transition-colors whitespace-nowrap disabled:opacity-50"
              title="下载可编辑 16:9 原生 PowerPoint (.pptx) 文件"
            >
              <Download className="w-3.5 h-3.5" />
              {downloadingPptx ? '导出中…' : '下载 PPTX'}
            </button>

            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-slate-300 hover:bg-slate-800 whitespace-nowrap"
              title="调用浏览器打印并另存为 16:9 横版 PDF"
            >
              <Printer className="w-3.5 h-3.5" />
              导出 PDF
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-white font-medium whitespace-nowrap"
              title="切换全屏演示 (快捷键 F)"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              {isFullscreen ? '退出全屏' : '全屏演示'}
            </button>
          </div>
        </div>

        {/* Main 16:9 Scaled Stage */}
        <div
          ref={stageContainerRef}
          className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden bg-slate-900"
        >
          {/* Left / Right Subtle Edge Click Arrows */}
          {currentIdx > 0 && (
            <button
              type="button"
              aria-label="上一页"
              onClick={() => goToSlide(currentIdx - 1)}
              className="absolute left-3 z-20 p-2 rounded-full bg-slate-950/60 hover:bg-slate-950 text-slate-300 hover:text-white border border-slate-700/70 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          {currentIdx < totalSlides - 1 && (
            <button
              type="button"
              aria-label="下一页"
              onClick={() => goToSlide(currentIdx + 1)}
              className="absolute right-3 z-20 p-2 rounded-full bg-slate-950/60 hover:bg-slate-950 text-slate-300 hover:text-white border border-slate-700/70 transition-colors"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {/* Exact 16:9 Scaled Container */}
          <div
            style={{
              width: `${SLIDE_W * scale}px`,
              height: `${SLIDE_H * scale}px`,
            }}
            className="relative shrink-0 shadow-2xl ring-1 ring-white/10 overflow-hidden bg-white"
          >
            <div
              style={{
                width: `${SLIDE_W}px`,
                height: `${SLIDE_H}px`,
                transform: `scale(${scale})`,
                transformOrigin: 'top left',
              }}
            >
              <SlideContent
                slideNumber={currentIdx + 1}
                onLaunchDemo={onLaunchDemo}
                interactive
              />
            </div>
          </div>
        </div>

        {/* Bottom Progress Rail (Clickable Slide Index) */}
        <div className="h-8 shrink-0 bg-slate-950 border-t border-slate-800 px-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-1 flex-1 max-w-2xl">
            {PITCH_SLIDES.map((s, idx) => (
              <button
                key={s.index}
                type="button"
                onClick={() => goToSlide(idx)}
                title={`P${s.index} ${s.shortTitle}`}
                className={`h-1.5 flex-1 rounded-sm transition-colors ${
                  idx === currentIdx
                    ? 'bg-blue-500'
                    : idx < currentIdx
                      ? 'bg-slate-600 hover:bg-slate-500'
                      : 'bg-slate-800 hover:bg-slate-700'
                }`}
              />
            ))}
          </div>
          <div className="text-[11px] text-slate-500 font-mono hidden md:block whitespace-nowrap">
            键盘翻页 ← / → · 目录 G · 备注 N · 全屏 F
          </div>
        </div>

        {/* Collapsible Speaker Notes Drawer */}
        {showNotes && (
          <div className="shrink-0 bg-slate-950 border-t border-slate-700 px-6 py-3.5 max-h-44 overflow-y-auto">
            <div className="max-w-5xl mx-auto flex items-start justify-between gap-6">
              <div className="space-y-1.5 text-xs leading-relaxed">
                <div className="font-semibold text-blue-300">
                  P{activeMeta.index} 演讲提词 · {activeMeta.shortTitle}（面向：{activeMeta.audience}）
                </div>
                {activeMeta.speakerNotes.map((line, i) => (
                  <p key={i} className="text-slate-200">
                    {i + 1}. {line}
                  </p>
                ))}
                {activeMeta.qaCue && (
                  <p className="text-amber-300 pt-1">
                    高频追问应对：{activeMeta.qaCue}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowNotes(false)}
                className="p-1 text-slate-400 hover:text-white shrink-0"
                aria-label="关闭演讲备注"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* 12-Slide Overview Grid Modal */}
        {showOverview && (
          <div className="fixed inset-0 z-50 bg-slate-950/92 backdrop-blur-xs flex flex-col p-6 overflow-hidden">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800 shrink-0">
              <div>
                <h2 className="text-base font-bold text-white">通和立泰高层战略汇报 · 12 页目录总览</h2>
                <p className="text-xs text-slate-400 mt-0.5">点击任意页面即可快速跳转，按 Esc 返回演示</p>
              </div>
              <button
                type="button"
                onClick={() => setShowOverview(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded"
              >
                <X className="w-3.5 h-3.5" />
                返回演示
              </button>
            </div>
            <div className="flex-1 overflow-y-auto pt-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 max-w-7xl mx-auto">
                {PITCH_SLIDES.map((s, idx) => {
                  const active = idx === currentIdx;
                  return (
                    <button
                      key={s.index}
                      type="button"
                      onClick={() => {
                        goToSlide(idx);
                        setShowOverview(false);
                      }}
                      className={`text-left rounded-md border p-3.5 transition-colors flex flex-col justify-between min-h-[124px] ${
                        active
                          ? 'bg-blue-950/60 border-blue-500 text-white'
                          : 'bg-slate-900 border-slate-800 hover:border-slate-600 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono font-bold text-blue-400">
                          P{String(s.index).padStart(2, '0')}
                        </span>
                        <span className="text-slate-400 truncate">{s.chapter}</span>
                      </div>
                      <div className="mt-2 text-sm font-semibold leading-snug text-white">
                        {s.shortTitle}
                      </div>
                      <div className="mt-2 text-[11px] text-slate-400 line-clamp-2">
                        {s.title}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Print-Only Full 12-Slide 16:9 Export Deck (Rendered only when user clicks Export PDF / Print) */}
      <div className="pitch-print-deck hidden">
        {PITCH_SLIDES.map((s) => (
          <div key={s.index} className="pitch-print-page">
            <SlideContent slideNumber={s.index} interactive={false} />
          </div>
        ))}
      </div>
    </>
  );
};
