import React from 'react';

/**
 * Slide 2 Visual: Traditional CRO Growth & Valuation Ceiling Diagram
 */
export const CroCeilingDiagram: React.FC = () => (
  <svg viewBox="0 0 540 310" className="w-full h-full" role="img" aria-label="传统医疗器械CRO增长与估值天花板对比图">
    <defs>
      <linearGradient id="platformFill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#1d4ed8" stopOpacity="0.18" />
        <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.01" />
      </linearGradient>
    </defs>

    {/* Subtle architectural grid */}
    <rect x="0" y="0" width="540" height="310" rx="6" fill="#f8fafc" stroke="#e2e8f0" strokeWidth="1" />
    {[70, 125, 180, 235].map((y) => (
      <line key={y} x1="56" y1={y} x2="508" y2={y} stroke="#e2e8f0" strokeWidth="1" strokeDasharray="3 3" />
    ))}

    {/* Axes */}
    <line x1="56" y1="255" x2="508" y2="255" stroke="#64748b" strokeWidth="1.2" />
    <line x1="56" y1="42" x2="56" y2="255" stroke="#64748b" strokeWidth="1.2" />

    <text x="56" y="28" fontSize="11" fontWeight="600" fill="#0f172a">
      人均产值 / 毛利与估值倍数
    </text>
    <text x="412" y="280" fontSize="11" fill="#475569">
      项目规模与基地数量 →
    </text>

    {/* Platform curve (Tech-enabled CRO) */}
    <path
      d="M 68 232 C 165 215, 275 162, 488 62 L 488 255 L 68 255 Z"
      fill="url(#platformFill)"
    />
    <path
      d="M 68 232 C 165 215, 275 162, 488 62"
      fill="none"
      stroke="#1d4ed8"
      strokeWidth="2.8"
    />

    {/* Traditional CRO curve (flattening ceiling) */}
    <path
      d="M 68 238 C 165 224, 290 198, 488 192"
      fill="none"
      stroke="#94a3b8"
      strokeWidth="2.2"
      strokeDasharray="6 4"
    />

    {/* Inflection point marker */}
    <line x1="256" y1="168" x2="256" y2="255" stroke="#1d4ed8" strokeWidth="1" strokeDasharray="3 3" />
    <circle cx="256" cy="168" r="4.5" fill="#1d4ed8" />
    <circle cx="488" cy="62" r="5" fill="#1d4ed8" />
    <circle cx="488" cy="192" r="4" fill="#94a3b8" />

    {/* Value gap bracket */}
    <line x1="472" y1="74" x2="472" y2="184" stroke="#059669" strokeWidth="1.5" />
    <line x1="467" y1="74" x2="477" y2="74" stroke="#059669" strokeWidth="1.5" />
    <line x1="467" y1="184" x2="477" y2="184" stroke="#059669" strokeWidth="1.5" />
    <rect x="336" y="112" width="128" height="38" rx="4" fill="#ffffff" stroke="#a7f3d0" strokeWidth="1" />
    <text x="400" y="128" textAnchor="middle" fontSize="11" fontWeight="600" fill="#065f46">
      智能化估值剪刀差
    </text>
    <text x="400" y="143" textAnchor="middle" fontSize="10" fill="#047857">
      专家复用 · 标准溢价
    </text>

    {/* Direct labels */}
    <text x="274" y="88" fontSize="12" fontWeight="700" fill="#1e3a8a">
      AI 智能化临床前平台
    </text>
    <text x="274" y="103" fontSize="10" fill="#475569">
      系统沉淀标准，异地并购边际成本递减
    </text>

    <text x="272" y="214" fontSize="11.5" fontWeight="600" fill="#64748b">
      传统人力密集型 CRO
    </text>
    <text x="272" y="229" fontSize="10" fill="#64748b">
      线性堆笼位与专家，管理半径触顶
    </text>

    <text x="256" y="272" textAnchor="middle" fontSize="10" fontWeight="600" fill="#1d4ed8">
      AI 底座规模化拐点
    </text>
  </svg>
);

/**
 * Slide 3 Visual: Competitive Landscape 2x2 Quadrant
 */
export const CompetitiveMatrixDiagram: React.FC = () => (
  <svg viewBox="0 0 560 340" className="w-full h-full" role="img" aria-label="医疗器械临床前CRO竞争格局定位矩阵">
    <rect x="0" y="0" width="560" height="340" rx="6" fill="#f8fafc" stroke="#e2e8f0" strokeWidth="1" />

    {/* Quadrant highlight (Top-Right Target Zone) */}
    <rect x="288" y="34" width="244" height="134" fill="#eff6ff" stroke="#bfdbfe" strokeWidth="1" />

    {/* Crosshair axes */}
    <line x1="56" y1="168" x2="532" y2="168" stroke="#94a3b8" strokeWidth="1.2" />
    <line x1="288" y1="34" x2="288" y2="296" stroke="#94a3b8" strokeWidth="1.2" />

    {/* Axis titles */}
    <text x="288" y="22" textAnchor="middle" fontSize="11" fontWeight="600" fill="#0f172a">
      高 · 跨区域并购复用能力与资本平台溢价 ↑
    </text>
    <text x="288" y="316" textAnchor="middle" fontSize="10.5" fill="#64748b">
      低 · 单点人力交付 / 线性估值
    </text>
    <text x="530" y="185" textAnchor="end" fontSize="10.5" fontWeight="600" fill="#0f172a">
      高 · 数字化标准与专有数据壁垒 →
    </text>
    <text x="58" y="185" textAnchor="start" fontSize="10" fill="#64748b">
      ← 非标手工交付
    </text>

    {/* Competitor 1: Regional Small CROs */}
    <circle cx="135" cy="244" r="24" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
    <text x="135" y="241" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#475569">
      区域中小
    </text>
    <text x="135" y="255" textAnchor="middle" fontSize="10" fill="#64748b">
      CRO
    </text>
    <text x="135" y="282" textAnchor="middle" fontSize="9.5" fill="#64748b">
      价格战承压 · 缺合规深度
    </text>

    {/* Competitor 2: Large Heavy-Asset CROs */}
    <circle cx="192" cy="112" r="30" fill="#ffffff" stroke="#94a3b8" strokeWidth="1.5" />
    <text x="192" y="109" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#334155">
      传统头部
    </text>
    <text x="192" y="123" textAnchor="middle" fontSize="10" fill="#475569">
      重资产 CRO
    </text>
    <text x="192" y="154" textAnchor="middle" fontSize="9.5" fill="#64748b">
      重设施堆人 · 跨基地标准难统一
    </text>

    {/* Competitor 3: Pure Software/AI Vendors */}
    <circle cx="426" cy="242" r="26" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
    <text x="426" y="239" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#475569">
      通用 AI /
    </text>
    <text x="426" y="253" textAnchor="middle" fontSize="10" fill="#64748b">
      软件工具商
    </text>
    <text x="426" y="281" textAnchor="middle" fontSize="9.5" fill="#64748b">
      无动物模型与 GLP 审评闭环
    </text>

    {/* Trajectory arrow */}
    <path
      d="M 224 106 C 276 92, 326 86, 368 88"
      fill="none"
      stroke="#1d4ed8"
      strokeWidth="2"
      strokeDasharray="5 3"
    />
    <polygon points="368,83 378,88 368,93" fill="#1d4ed8" />
    <text x="302" y="79" textAnchor="middle" fontSize="10" fontWeight="600" fill="#1d4ed8">
      AI 战略跃迁
    </text>

    {/* Target: Tonghe Litai */}
    <rect x="380" y="54" width="138" height="72" rx="6" fill="#0f172a" stroke="#1d4ed8" strokeWidth="1.5" />
    <text x="449" y="78" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#ffffff">
      通和立泰
    </text>
    <text x="449" y="96" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#93c5fd">
      智能化临床前标准平台
    </text>
    <text x="449" y="113" textAnchor="middle" fontSize="9.5" fill="#cbd5e1">
      专家壁垒 × AI 底座 × 资本复用
    </text>
  </svg>
);

/**
 * Slide 6 Visual: 5-Stage Controlled GLP Architecture Diagram
 */
export const GlpClosedLoopDiagram: React.FC = () => {
  const stages = [
    { num: '01', name: '原片入组与脱敏', desc: '内网监听/受控导入\n自动去标签与质量分级', tone: '#0f172a' },
    { num: '02', name: 'AI 预定量分析', desc: '冻结版本本地推理\n软/硬组织自动分割定量', tone: '#1d4ed8' },
    { num: '03', name: '专家安全门禁', desc: '红线强制置顶复核\n规范归因改判与轮廓修正', tone: '#be123c' },
    { num: '04', name: '防篡改交付归档', desc: 'SHA-256 哈希审计链\n受控摘要与 4-CSV 输出', tone: '#047857' },
    { num: '05', name: '受控标准迭代', desc: '改判沉淀为候选共识\n人工审批与盲测后升版', tone: '#334155' },
  ];

  return (
    <svg viewBox="0 0 960 220" className="w-full h-full" role="img" aria-label="原片不出院五阶段受控合规闭环架构图">
      {/* Outer intranet boundary */}
      <rect x="8" y="8" width="944" height="204" rx="8" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.2" strokeDasharray="6 4" />
      <text x="26" y="30" fontSize="11" fontWeight="600" fill="#1e3a8a">
        通和立泰本地私有化受控内网边界（原始切片与 GLP 数据零出院 · 权限分离与操作留痕）
      </text>

      {stages.map((s, idx) => {
        const x = 24 + idx * 186;
        return (
          <g key={s.num}>
            <rect x={x} y="48" width="166" height="122" rx="6" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.2" />
            <rect x={x} y="48" width="166" height="28" rx="6" fill={s.tone} />
            <rect x={x} y="66" width="166" height="10" fill={s.tone} />
            <text x={x + 12} y="66" fontSize="11" fontWeight="700" fill="#ffffff">
              {s.num} · {s.name}
            </text>
            {s.desc.split('\n').map((line, li) => (
              <text key={li} x={x + 12} y={102 + li * 20} fontSize="10.5" fill="#334155">
                {line}
              </text>
            ))}
            <text x={x + 12} y="154" fontSize="9.5" fill="#64748b">
              {idx === 0 && '个体级盲测隔离校验'}
              {idx === 1 && '禁止黑盒在线漂移'}
              {idx === 2 && '终版锁定签核门禁'}
              {idx === 3 && '21 CFR Part 11 可验'}
              {idx === 4 && '离线离线验证后发布'}
            </text>

            {idx < stages.length - 1 && (
              <g>
                <line x1={x + 166} y1="109" x2={x + 182} y2="109" stroke="#64748b" strokeWidth="1.6" />
                <polygon points={`${x + 180},104 ${x + 187},109 ${x + 180},114`} fill="#64748b" />
              </g>
            )}
          </g>
        );
      })}

      {/* Bottom audit bar */}
      <rect x="24" y="180" width="912" height="22" rx="4" fill="#eff6ff" stroke="#bfdbfe" strokeWidth="1" />
      <text x="480" y="195" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#1e40af">
        全流程贯通：OpenBot 标准化插件接口 · 角色权限分离（签核专家 / QA 稽查 / 外部申办方）· 追加式 SHA-256 审计链
      </text>
    </svg>
  );
};

/**
 * Slide 11 Visual: Hub-and-Spoke M&A Replication Network
 */
export const MaHubSpokeDiagram: React.FC = () => {
  const spokes = [
    { x: 64, y: 42, title: '并购基地 A', sub: '区域大动物实验中心', benefit: '免重复组建顶级病理团队' },
    { x: 432, y: 42, title: '并购基地 B', sub: '硬组织树脂制片实验室', benefit: '质控分级与定量口径秒级对齐' },
    { x: 64, y: 242, title: '并购基地 C', sub: '特色骨科 / 瓣膜模型机构', benefit: '直接复用总部 AI 算力与模板' },
    { x: 432, y: 242, title: '新建区域网点 D', sub: '贴近器械产业集群前沿', benefit: '轻资产快启动 · 统一 GLP 交付' },
  ];

  return (
    <svg viewBox="0 0 640 340" className="w-full h-full" role="img" aria-label="通和立泰总部智能评价中枢与异地并购基地复用网络">
      <rect x="0" y="0" width="640" height="340" rx="6" fill="#f8fafc" stroke="#e2e8f0" strokeWidth="1" />

      {/* Connecting lines from center hub (320, 170) */}
      {[
        { x: 146, y: 78 },
        { x: 514, y: 78 },
        { x: 146, y: 278 },
        { x: 514, y: 278 },
      ].map((pt, i) => (
        <g key={i}>
          <line x1="320" y1="170" x2={pt.x} y2={pt.y} stroke="#1d4ed8" strokeWidth="1.8" strokeDasharray="5 3" />
          <circle cx={(320 + pt.x) / 2} cy={(170 + pt.y) / 2} r="3.5" fill="#1d4ed8" />
        </g>
      ))}

      {/* Spokes */}
      {spokes.map((sp) => (
        <g key={sp.title}>
          <rect x={sp.x - 42} y={sp.y - 16} width="224" height="78" rx="6" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.2" />
          <text x={sp.x - 28} y={sp.y + 6} fontSize="12" fontWeight="700" fill="#0f172a">
            {sp.title}
          </text>
          <text x={sp.x - 28} y={sp.y + 24} fontSize="10.5" fill="#475569">
            {sp.sub}
          </text>
          <text x={sp.x - 28} y={sp.y + 44} fontSize="10" fontWeight="600" fill="#1d4ed8">
            {sp.benefit}
          </text>
        </g>
      ))}

      {/* Central Hub */}
      <rect x="206" y="120" width="228" height="100" rx="8" fill="#0f172a" stroke="#2563eb" strokeWidth="2" />
      <text x="320" y="148" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#ffffff">
        通和立泰 · 总部智能评价中枢
      </text>
      <text x="320" y="170" textAnchor="middle" fontSize="10.5" fill="#93c5fd">
        顶级病理专家团 · 私有化 AI 引擎
      </text>
      <text x="320" y="188" textAnchor="middle" fontSize="10.5" fill="#cbd5e1">
        统一 GLP 质控 · 专有定量标准库
      </text>
      <text x="320" y="208" textAnchor="middle" fontSize="9.5" fill="#6ee7b7">
        受控专网协同 · 远程高并发复核签核
      </text>
    </svg>
  );
};
