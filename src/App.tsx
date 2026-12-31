import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Lock,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import {
  bootstrapDemoSession,
  callMcpTool,
  fetchWorkbenchState,
  issueTileTicket,
  resetDemoSeedData,
  runSelfTestGates,
  saveContourRecalc,
  setSessionCredentials,
  type WorkbenchStatePayload,
} from './client/api';
import {
  formatActorZh,
  formatContourZh,
  formatEntityZh,
  formatReasonShortZh,
} from './client/clinical-labels';
import { AcceptanceDashboardView } from './components/AcceptanceDashboardView';
import { AdjudicationModal } from './components/AdjudicationModal';
import { AuditTrailDrawer } from './components/AuditTrailDrawer';
import { ExecutivePitchDeckView, type PitchDemoTarget } from './components/ExecutivePitchDeckView';
import { OpenBotGovernanceView } from './components/OpenBotGovernanceView';
import { SlideIngestDrawer } from './components/SlideIngestDrawer';
import { SlideViewerCanvas, type FocusRequest } from './components/SlideViewerCanvas';
import type { GateCheckResult, OpenBotAssertion, Point2D, ReasonCode, WorkflowStageId } from './shared/types';

type ActiveWorkspaceTab = 'workbench' | 'dashboard' | 'governance' | 'pitch';

const WORKFLOW_STAGE_LABELS: Array<{ id: WorkflowStageId; short: string }> = [
  { id: 'stage_1_qc', short: '质控入组' },
  { id: 'stage_2_quant', short: 'AI 预分析' },
  { id: 'stage_3_review', short: '专家复核' },
  { id: 'stage_4_report', short: '受控报告' },
  { id: 'stage_5_feedback', short: '标准迭代' },
];

export default function App() {
  // Detect ?embed=1 from OpenBot host shell to hide standalone top navigation automatically
  const isEmbedded = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('embed') === '1';
  }, []);

  const [activeTab, setActiveTab] = useState<ActiveWorkspaceTab>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('view') === 'pitch' ? 'pitch' : 'workbench';
  });
  const [pitchSlideIndex, setPitchSlideIndex] = useState(0);
  const [launchedDemoFromPitch, setLaunchedDemoFromPitch] = useState(false);
  const [state, setState] = useState<WorkbenchStatePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);

  const [selectedSlideUid, setSelectedSlideUid] = useState<string>('POC-STN-004');
  const [selectedEntityId, setSelectedEntityId] = useState<string>('S07');
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const [metricsExpanded, setMetricsExpanded] = useState(true);
  const [adjudicationOpen, setAdjudicationOpen] = useState(false);
  const [ingestDrawerOpen, setIngestDrawerOpen] = useState(false);
  const [tileImageUrls, setTileImageUrls] = useState<Record<string, string>>({});

  // Per-slide live review timer (seconds)
  const [reviewTimerSec, setReviewTimerSec] = useState(42);
  const [statusNotice, setStatusNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [busyLockSign, setBusyLockSign] = useState(false);

  // Trusted origins allowlist for postMessage + counter of silently dropped untrusted messages
  const [trustedOrigins, setTrustedOrigins] = useState<string[]>([
    'https://www.openbot.love',
    window.location.origin,
  ]);
  const [droppedUntrustedPostMessages, setDroppedUntrustedPostMessages] = useState(0);

  // Gate 1-6 automated self-test results
  const [gateResults, setGateResults] = useState<{
    overallPassed: boolean;
    executedAt: string;
    gates: GateCheckResult[];
  } | null>(null);
  const [runningSelfTest, setRunningSelfTest] = useState(false);

  const refreshState = useCallback(async () => {
    const next = await fetchWorkbenchState();
    setState(next);
  }, []);

  // Bootstrap OpenBot session (in DEMO_SEED_MODE) and load workbench data
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const session = await bootstrapDemoSession();
        if (!active) return;
        setTrustedOrigins((prev) =>
          Array.from(new Set([...prev, ...session.trustedOrigins, window.location.origin])),
        );
        const wb = await fetchWorkbenchState();
        if (!active) return;
        setState(wb);
      } catch (err) {
        if (active) setBootError((err as Error).message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Strict Origin-Whitelisted postMessage listener & outbound OPENBOT_NAVIGATE sync (never targetOrigin: '*')
  const [verifiedHostOrigin, setVerifiedHostOrigin] = useState<string | null>(null);
  const [pendingNavigateFocus, setPendingNavigateFocus] = useState<{
    slideUid?: string;
    entityId?: string;
    zoom: number;
    nonce: number;
  } | null>(null);
  const navigateFocusTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (navigateFocusTimerRef.current !== null) {
        window.clearTimeout(navigateFocusTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const handleHostMessage = (event: MessageEvent) => {
      if (!trustedOrigins.includes(event.origin)) {
        // Gate 2 requirement: Silently drop untrusted origin postMessages
        setDroppedUntrustedPostMessages((c) => c + 1);
        return;
      }
      setVerifiedHostOrigin(event.origin);
      const data = event.data as
        | {
            type?: string;
            payload?: {
              token?: string;
              assertion?: string;
              principal?: OpenBotAssertion;
              view?: ActiveWorkspaceTab;
              slide_uid?: string;
              entity_id?: string;
              zoom?: number;
            };
          }
        | undefined;
      if (!data || typeof data.type !== 'string') return;

      if (data.type === 'OPENBOT_IDENTITY_SYNC' && data.payload?.assertion && data.payload?.token && data.payload?.principal) {
        setSessionCredentials({
          token: data.payload.token,
          assertion: data.payload.assertion,
          principal: data.payload.principal,
          trustedOrigins,
          runMode: state?.runMode ?? 'POC_LOCAL_MODE',
        });
        refreshState().catch(() => {});
      } else if (data.type === 'OPENBOT_NAVIGATE' && data.payload) {
        if (data.payload.view) {
          setActiveTab(data.payload.view);
        } else if (data.payload.entity_id) {
          setActiveTab('workbench');
        }
        if (data.payload.slide_uid) setSelectedSlideUid(data.payload.slide_uid);
        if (data.payload.entity_id) setSelectedEntityId(data.payload.entity_id);
        if (data.payload.entity_id || typeof data.payload.zoom === 'number') {
          setPendingNavigateFocus({
            slideUid: data.payload.slide_uid,
            entityId: data.payload.entity_id,
            zoom: typeof data.payload.zoom === 'number' ? data.payload.zoom : 4,
            nonce: Date.now(),
          });
        }
      }
    };

    window.addEventListener('message', handleHostMessage);
    return () => window.removeEventListener('message', handleHostMessage);
  }, [trustedOrigins, refreshState, state?.runMode]);

  // Resolve entity coordinates and smoothly zoom SlideViewerCanvas to 40x after OPENBOT_NAVIGATE
  useEffect(() => {
    if (!pendingNavigateFocus || !state || activeTab !== 'workbench') return;
    const targetSlideUid = pendingNavigateFocus.slideUid ?? selectedSlideUid;
    if (selectedSlideUid !== targetSlideUid) return;

    const targetEntityId = pendingNavigateFocus.entityId;
    let x = 500;
    let y = 375;
    if (targetEntityId) {
      const stentHit = state.stentMetrics.find(
        (m) => m.slide_uid === targetSlideUid && m.strut_id === targetEntityId,
      );
      const collagenHit = state.collagenMetrics.find(
        (m) => m.slide_uid === targetSlideUid && m.roi_id === targetEntityId,
      );
      const redlineHit = state.redlineAlerts.find(
        (a) => a.slide_uid === targetSlideUid && a.entity_id === targetEntityId,
      );
      if (stentHit) {
        x = stentHit.focus_x;
        y = stentHit.focus_y;
      } else if (collagenHit) {
        x = collagenHit.focus_x;
        y = collagenHit.focus_y;
      } else if (redlineHit) {
        x = redlineHit.focus_x;
        y = redlineHit.focus_y;
      }
    }

    const req = {
      x,
      y,
      zoom: pendingNavigateFocus.zoom,
      nonce: pendingNavigateFocus.nonce,
    };
    setPendingNavigateFocus(null);

    if (navigateFocusTimerRef.current !== null) {
      window.clearTimeout(navigateFocusTimerRef.current);
    }
    navigateFocusTimerRef.current = window.setTimeout(() => {
      setFocusRequest(req);
      navigateFocusTimerRef.current = null;
    }, 80);
  }, [pendingNavigateFocus, state, activeTab, selectedSlideUid]);

  useEffect(() => {
    if (!isEmbedded || !verifiedHostOrigin || !trustedOrigins.includes(verifiedHostOrigin)) return;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        {
          type: 'OPENBOT_NAVIGATE',
          pluginId: 'histoveri-digipath',
          payload: { view: activeTab, slide_uid: selectedSlideUid, entity_id: selectedEntityId },
        },
        verifiedHostOrigin,
      );
    }
  }, [isEmbedded, verifiedHostOrigin, trustedOrigins, activeTab, selectedSlideUid, selectedEntityId]);

  // Increment review timer while on the review workbench tab for unlocked slides
  useEffect(() => {
    if (activeTab !== 'workbench') return;
    const currentSlide = state?.slides.find((s) => s.slide_uid === selectedSlideUid);
    if (!currentSlide || currentSlide.review_status === 'LOCKED_SIGNED') return;
    const interval = window.setInterval(() => {
      setReviewTimerSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeTab, selectedSlideUid, state?.slides]);

  const currentSlide = useMemo(
    () => state?.slides.find((s) => s.slide_uid === selectedSlideUid) ?? state?.slides[0] ?? null,
    [state, selectedSlideUid],
  );

  // Poll workbench state briefly while any newly ingested slide is still moving through SANITIZING -> QC_PENDING -> QUANT_RUNNING
  const hasActiveIngest = useMemo(
    () =>
      Boolean(
        state?.slides.some(
          (s) => s.ingest_status && s.ingest_status !== 'READY' && s.ingest_status !== 'FAILED',
        ),
      ),
    [state?.slides],
  );

  useEffect(() => {
    if (!hasActiveIngest) return;
    const timer = window.setInterval(() => {
      refreshState().catch(() => {});
    }, 600);
    return () => window.clearInterval(timer);
  }, [hasActiveIngest, refreshState]);

  // Exchange short-lived HMAC tile_token automatically when viewing a vaulted lightweight upload (/api/tiles/:slideId/image)
  useEffect(() => {
    if (!currentSlide || !currentSlide.image_url.startsWith('/api/tiles/')) return;
    if (tileImageUrls[currentSlide.slide_uid]) return;
    let cancelled = false;
    issueTileTicket(currentSlide.slide_uid)
      .then((ticket) => {
        if (!cancelled) {
          setTileImageUrls((prev) => ({ ...prev, [currentSlide.slide_uid]: ticket.imageUrl }));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setStatusNotice({ tone: 'err', text: `原片瓦片票据签发失败：${(err as Error).message}` });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [currentSlide, tileImageUrls]);

  const effectiveCurrentSlide = useMemo(() => {
    if (!currentSlide) return null;
    const tokenized = tileImageUrls[currentSlide.slide_uid];
    if (tokenized && currentSlide.image_url.startsWith('/api/tiles/')) {
      return { ...currentSlide, image_url: tokenized };
    }
    return currentSlide;
  }, [currentSlide, tileImageUrls]);

  const currentGeometry = currentSlide ? state?.geometries[currentSlide.slide_uid] ?? null : null;

  const slideStentMetrics = useMemo(
    () => (currentSlide ? state?.stentMetrics.filter((m) => m.slide_uid === currentSlide.slide_uid) ?? [] : []),
    [state, currentSlide],
  );

  const slideCollagenMetrics = useMemo(
    () => (currentSlide ? state?.collagenMetrics.filter((m) => m.slide_uid === currentSlide.slide_uid) ?? [] : []),
    [state, currentSlide],
  );

  const selectedStentEntity = useMemo(
    () => slideStentMetrics.find((m) => m.strut_id === selectedEntityId) ?? slideStentMetrics[0] ?? null,
    [slideStentMetrics, selectedEntityId],
  );

  const selectedCollagenEntity = useMemo(
    () => slideCollagenMetrics.find((m) => m.roi_id === selectedEntityId) ?? slideCollagenMetrics[0] ?? null,
    [slideCollagenMetrics, selectedEntityId],
  );

  const handleSelectSlide = (slideUid: string) => {
    setSelectedSlideUid(slideUid);
    setReviewTimerSec(18);
    setFocusRequest(null);
    const firstStent = state?.stentMetrics.find((m) => m.slide_uid === slideUid);
    if (slideUid === 'POC-STN-004') {
      setSelectedEntityId('S07');
    } else if (firstStent) {
      setSelectedEntityId(firstStent.strut_id);
    } else {
      const firstCol = state?.collagenMetrics.find((c) => c.slide_uid === slideUid);
      if (firstCol) setSelectedEntityId(firstCol.roi_id);
    }
  };

  const handleSlideIngested = async (newSlideUid: string, noticeText: string) => {
    const nextState = await fetchWorkbenchState();
    setState(nextState);
    setSelectedSlideUid(newSlideUid);
    setFocusRequest(null);
    setReviewTimerSec(0);
    const firstStent = nextState.stentMetrics.find((m) => m.slide_uid === newSlideUid);
    const firstCol = nextState.collagenMetrics.find((c) => c.slide_uid === newSlideUid);
    if (firstStent) {
      setSelectedEntityId(firstStent.strut_id);
    } else if (firstCol) {
      setSelectedEntityId(firstCol.roi_id);
    }
    setStatusNotice({ tone: 'ok', text: noticeText });
  };

  const handleJumpToRedline = (slideUid: string, entityId: string, x: number, y: number, zoom: number) => {
    setActiveTab('workbench');
    setSelectedSlideUid(slideUid);
    setSelectedEntityId(entityId);
    // Delay fly-to slightly if switching slides so stage rect is mounted
    window.setTimeout(() => {
      setFocusRequest({ x, y, zoom, nonce: Date.now() });
    }, 60);
  };

  const handleLaunchDemoFromPitch = (target: PitchDemoTarget) => {
    setLaunchedDemoFromPitch(true);
    setPitchSlideIndex(3); // Return seamlessly to Slide 4 (Non-Blackbox GLP Architecture) after Demo on Slide 3
    if (target.type === 'acceptance-dashboard') {
      setActiveTab('dashboard');
      return;
    }
    if (target.type === 'collagen-quant') {
      const colSlide = state?.slides.find((s) => s.category === 'COLLAGEN_SOFT_TISSUE') ?? state?.slides[0];
      if (colSlide) {
        handleSelectSlide(colSlide.slide_uid);
      }
      setActiveTab('workbench');
      return;
    }
    // Default: Stent redline focus on POC-STN-004 / S07
    const s07Alert = state?.redlineAlerts.find((a) => a.slide_uid === 'POC-STN-004' && a.entity_id === 'S07');
    if (s07Alert) {
      handleJumpToRedline(s07Alert.slide_uid, s07Alert.entity_id, s07Alert.focus_x, s07Alert.focus_y, s07Alert.focus_zoom);
    } else {
      handleSelectSlide('POC-STN-004');
      setActiveTab('workbench');
    }
  };

  const handleSelectEntityOnCanvas = (entityId: string) => {
    setSelectedEntityId(entityId);
    const st = slideStentMetrics.find((m) => m.strut_id === entityId);
    if (st) {
      setFocusRequest({ x: st.focus_x, y: st.focus_y, zoom: 3.3, nonce: Date.now() });
      return;
    }
    const col = slideCollagenMetrics.find((c) => c.roi_id === entityId);
    if (col) {
      setFocusRequest({ x: col.focus_x, y: col.focus_y, zoom: 2.8, nonce: Date.now() });
    }
  };

  const handleConfirmEntity = async () => {
    if (!currentSlide) return;
    const entityId = selectedStentEntity ? selectedStentEntity.strut_id : selectedCollagenEntity?.roi_id ?? 'SLIDE';
    try {
      await callMcpTool('submit_human_gate_decision', {
        slide_uid: currentSlide.slide_uid,
        entity_id: entityId,
        actionType: 'CONFIRM',
        review_sec: reviewTimerSec,
        comment: `专家一键确认 ${entityId} 定量指标与 AI 快照一致`,
      });
      await refreshState();
      setStatusNotice({ tone: 'ok', text: `已确认 ${currentSlide.slide_uid} · ${formatEntityZh(entityId)}，并写入防篡改审计记录。` });
    } catch (err) {
      setStatusNotice({ tone: 'err', text: (err as Error).message });
    }
  };

  const handleAdjudicateSubmit = async (payload: {
    entity_id: string;
    changes: Record<string, unknown>;
    reason_code: ReasonCode;
    comment: string;
    review_sec: number;
  }) => {
    if (!currentSlide) return;
    await callMcpTool('submit_human_gate_decision', {
      slide_uid: currentSlide.slide_uid,
      entity_id: payload.entity_id,
      actionType: 'ADJUDICATE_OVERRIDE',
      changes: payload.changes,
      reason_code: payload.reason_code,
      comment: payload.comment,
      review_sec: payload.review_sec,
    });
    await refreshState();
    setStatusNotice({
      tone: 'ok',
      text: `改判已生效（${formatReasonShortZh(payload.reason_code)}），底部审计记录与验收统计已同步更新。`,
    });
  };

  const handleLockSign = async () => {
    if (!currentSlide) return;
    setBusyLockSign(true);
    try {
      await callMcpTool('submit_human_gate_decision', {
        slide_uid: currentSlide.slide_uid,
        entity_id: 'SLIDE_LOCK',
        actionType: 'LOCK_SIGN',
        review_sec: reviewTimerSec,
      });
      await refreshState();
      setStatusNotice({
        tone: 'ok',
        text: `${currentSlide.slide_uid} 已完成终版锁定签核，受控 A4 摘要报告已同步生成至验收看板。`,
      });
    } catch (err) {
      setStatusNotice({ tone: 'err', text: (err as Error).message });
    } finally {
      setBusyLockSign(false);
    }
  };

  const handleCommitContour = async (
    contourKey: 'laPolygon' | 'ielPolygon' | 'eelPolygon' | 'implantPolygon' | 'capsulePolygon',
    points: Point2D[],
  ) => {
    if (!currentSlide) return;
    try {
      await saveContourRecalc({
        slide_uid: currentSlide.slide_uid,
        contourKey,
        points,
        reason_code: 'R06_BOUNDARY_CONTOUR_DRIFT',
        review_sec: reviewTimerSec,
      });
      await refreshState();
      setStatusNotice({
        tone: 'ok',
        text: `${formatContourZh(contourKey)} 已更新并完成定量指标重算，已记入审计留痕。`,
      });
    } catch (err) {
      setStatusNotice({ tone: 'err', text: (err as Error).message });
    }
  };

  const handleRunSelfTest = async () => {
    setRunningSelfTest(true);
    setActiveTab('governance');
    try {
      const res = await runSelfTestGates();
      setGateResults({
        overallPassed: res.overallPassed,
        executedAt: res.executedAt,
        gates: res.gates,
      });
    } catch (err) {
      setStatusNotice({ tone: 'err', text: (err as Error).message });
    } finally {
      setRunningSelfTest(false);
    }
  };

  const handleResetDemo = async () => {
    try {
      await resetDemoSeedData();
      setTileImageUrls({});
      await refreshState();
      setSelectedSlideUid('POC-STN-004');
      setSelectedEntityId('S07');
      setFocusRequest(null);
      setReviewTimerSec(42);
      setStatusNotice({ tone: 'ok', text: '演示样例已恢复至初始状态（含 S07 预设血栓/脱丝暗晕红线）。' });
    } catch (err) {
      setStatusNotice({ tone: 'err', text: (err as Error).message });
    }
  };

  const formatTimer = (sec: number) => {
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 text-sm">
        正在验签 OpenBot 身份断言并加载数字病理工作台…
      </div>
    );
  }

  if (bootError || !state || !currentSlide || !currentGeometry) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md bg-white border border-slate-200 rounded-md p-6 space-y-3 text-sm">
          <div className="font-semibold text-rose-700">OpenBot 插件会话初始化受阻</div>
          <p className="text-slate-600 text-xs">{bootError ?? '未能获取有效切片清单数据'}</p>
          <p className="text-xs text-slate-500">
            在 POC_LOCAL_MODE 下请通过 OpenBot 宿主网关注入签名断言 X-OpenBot-Assertion。
          </p>
        </div>
      </div>
    );
  }

  const canIngest =
    !state.principal.roles.every((r) => r === 'QA_AUDITOR') &&
    !state.principal.roles.includes('EXTERNAL_SPONSOR');

  const unresolvedAlerts = state.redlineAlerts.filter((a) => !a.resolved);
  const currentSlideHasCriticalRedline = unresolvedAlerts.some(
    (a) => a.slide_uid === currentSlide.slide_uid && a.severity === 'CRITICAL',
  );

  // Stent cross-section aggregate metrics
  const stentMeanNit =
    slideStentMetrics.length > 0
      ? slideStentMetrics.reduce((acc, s) => acc + s.neointimal_thickness_um, 0) / slideStentMetrics.length
      : 0;
  const stentMeanInjury =
    slideStentMetrics.length > 0
      ? slideStentMetrics.reduce((acc, s) => acc + s.schwartz_injury_score, 0) / slideStentMetrics.length
      : 0;
  const stentMeanInfl =
    slideStentMetrics.length > 0
      ? slideStentMetrics.reduce((acc, s) => acc + s.inflammation_score, 0) / slideStentMetrics.length
      : 0;

  return (
    <div className="min-h-screen md:h-screen flex flex-col bg-slate-50 text-slate-900 md:overflow-hidden">
      {/* Standalone Top Bar (Automatically hidden when ?embed=1 in OpenBot host shell) */}
      {!isEmbedded && (
        <header className="app-chrome-no-print h-14 shrink-0 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            数字病理临床前评价工作台
          </span>

          {/* Zone 2: Clean single-line text navigation tabs */}
          <nav className="flex items-center gap-4 md:gap-7 text-sm font-medium overflow-x-auto">
            {[
              { id: 'workbench' as const, label: '阅片复核工作台' },
              { id: 'dashboard' as const, label: 'POC 验收看板与导出' },
              { id: 'governance' as const, label: 'OpenBot 底座与门禁' },
              { id: 'pitch' as const, label: '高层汇报 PPT' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'border-blue-700 text-blue-700 font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="shrink-0">
            <button
              type="button"
              disabled={runningSelfTest}
              onClick={handleRunSelfTest}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {runningSelfTest ? '门禁自检中…' : '运行 6 项门禁自检'}
            </button>
          </div>
        </header>
      )}

      {/* Compact Clinical Context Ribbon (Hidden during standalone full-canvas PPT presentation) */}
      {(activeTab !== 'pitch' || isEmbedded) && (
      <div className="app-chrome-no-print shrink-0 bg-slate-100/90 border-b border-slate-200 px-4 py-1.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          {isEmbedded && (
            <div className="flex items-center gap-1 pr-2 border-r border-slate-300">
              {(
                [
                  { id: 'workbench', label: '阅片复核' },
                  { id: 'dashboard', label: '验收看板' },
                  { id: 'governance', label: '底座门禁' },
                  { id: 'pitch', label: '高层汇报' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`px-2 py-0.5 rounded font-medium whitespace-nowrap ${
                    activeTab === t.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}

          <span className="font-mono font-semibold text-slate-900 whitespace-nowrap">
            {currentSlide.slide_uid}
          </span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span className="text-slate-700 truncate max-w-xs">{currentSlide.specimen_label}</span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span className="font-mono text-slate-600 whitespace-nowrap">
            个体 {currentSlide.animal_uid} ({currentSlide.dataset_split === 'BLIND_TEST' ? '盲测隔离集' : '校准集'})
          </span>
          <span className="text-slate-400 hidden xl:inline" aria-hidden="true">·</span>
          <span
            className="hidden xl:inline text-slate-600 whitespace-nowrap"
            title={`运行模式标识：${state.runMode}`}
          >
            {state.runMode === 'DEMO_SEED_MODE' ? '演示环境' : '本地生产环境'}
          </span>
        </div>

        {/* Stage 1 -> 5 Relay Strip & Live Timer */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden lg:flex items-center gap-1.5 text-[11px] font-mono">
            {WORKFLOW_STAGE_LABELS.map((st, idx) => {
              const currentIdx = WORKFLOW_STAGE_LABELS.findIndex((x) => x.id === currentSlide.workflow_stage);
              const isCurrent = st.id === currentSlide.workflow_stage;
              const isDone = idx < currentIdx || (currentSlide.review_status === 'LOCKED_SIGNED' && idx <= 3);
              return (
                <React.Fragment key={st.id}>
                  <span
                    className={
                      isCurrent
                        ? 'text-blue-700 font-semibold'
                        : isDone
                          ? 'text-emerald-700'
                          : 'text-slate-400'
                    }
                  >
                    {st.short}
                  </span>
                  {idx < WORKFLOW_STAGE_LABELS.length - 1 && <span className="text-slate-300">→</span>}
                </React.Fragment>
              );
            })}
          </div>

          <span className="text-slate-300 hidden lg:inline">|</span>

          <div className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-800 whitespace-nowrap">
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span>复核计时 {formatTimer(reviewTimerSec)}</span>
          </div>

          {launchedDemoFromPitch && (
            <button
              type="button"
              onClick={() => setActiveTab('pitch')}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded whitespace-nowrap"
            >
              返回汇报 PPT（P04）
            </button>
          )}

          {state.runMode === 'DEMO_SEED_MODE' && (
            <button
              type="button"
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded whitespace-nowrap"
              title="重置 DEMO_SEED_MODE 初始演示样例"
            >
              <RotateCcw className="w-3 h-3" />
              重置演示
            </button>
          )}
        </div>
      </div>
      )}

      {/* Inline Toast Feedback */}
      {statusNotice && activeTab === 'workbench' && (
        <div
          className={`shrink-0 px-4 py-1.5 text-xs flex items-center justify-between border-b ${
            statusNotice.tone === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{statusNotice.text}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-xs underline ml-3 whitespace-nowrap"
          >
            关闭
          </button>
        </div>
      )}

      {/* Main Content Area */}
      {activeTab === 'workbench' ? (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Three-Column Digital Pathology Workbench (Side-by-side from 768px up so viewer stays full-height) */}
          <div className="flex-1 grid grid-cols-1 md:grid-cols-[228px_minmax(0,1fr)_276px] xl:grid-cols-[276px_minmax(0,1fr)_328px] gap-3 p-3 min-h-0 md:overflow-hidden">
            {/* LEFT COLUMN: Pinned Safety Redlines & Slide Queue */}
            <aside className="flex flex-col bg-white border border-slate-200 rounded-md overflow-hidden min-h-0 max-h-[360px] md:max-h-none">
              {/* Pinned Safety Redlines */}
              <div className="p-3 border-b border-slate-200 bg-rose-50/40 shrink-0">
                <div className="flex items-center justify-between mb-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-800">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    安全红线告警（强制置顶）
                  </span>
                  <span className="font-mono tabular-nums text-[11px] font-semibold text-rose-700">
                    {unresolvedAlerts.length} 项待核
                  </span>
                </div>

                {unresolvedAlerts.length === 0 ? (
                  <div className="text-xs text-emerald-700 py-2 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    全部安全红线已完成专家复核处置
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                    {unresolvedAlerts.map((alert) => {
                      const isTarget =
                        alert.slide_uid === currentSlide.slide_uid && alert.entity_id === selectedEntityId;
                      return (
                        <button
                          key={alert.id}
                          type="button"
                          onClick={() =>
                            handleJumpToRedline(
                              alert.slide_uid,
                              alert.entity_id,
                              alert.focus_x,
                              alert.focus_y,
                              alert.focus_zoom,
                            )
                          }
                          className={`w-full text-left p-2 rounded border transition-colors ${
                            isTarget
                              ? 'bg-rose-50 border-rose-500'
                              : 'bg-white border-slate-200 hover:border-rose-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 text-xs font-semibold">
                            <span className={alert.severity === 'CRITICAL' ? 'text-rose-700' : 'text-amber-700'}>
                              {alert.severity === 'CRITICAL' ? '✖ ' : '▲ '}
                              {alert.title}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 mt-0.5 line-clamp-2 leading-snug">
                            {alert.detail}
                          </div>
                          <div className="mt-1 font-mono text-[10px] text-slate-500">
                            {alert.slide_uid} · 点击平滑放大至 40x 定位
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Routine Slide Queue */}
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 mb-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="truncate">切片入组与待复核清单</span>
                    <span className="font-mono text-[11px] text-slate-500 shrink-0">{state.slides.length} 张</span>
                  </div>
                  {canIngest && (
                    <button
                      type="button"
                      onClick={() => setIngestDrawerOpen(true)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded transition-colors whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3 h-3" />
                      导入原片
                    </button>
                  )}
                </div>

                {state.slides.map((s) => {
                  const active = s.slide_uid === currentSlide.slide_uid;
                  const slideRedCount = unresolvedAlerts.filter((a) => a.slide_uid === s.slide_uid).length;
                  const ingestBadge =
                    s.ingest_status === 'SANITIZING'
                      ? { label: '脱敏去标签中…', cls: 'text-amber-700' }
                      : s.ingest_status === 'QC_PENDING'
                        ? { label: '质控分级中…', cls: 'text-amber-700' }
                        : s.ingest_status === 'QUANT_RUNNING'
                          ? { label: 'AI 预分析中…', cls: 'text-blue-700' }
                          : s.ingest_status === 'FAILED'
                            ? { label: '入组失败', cls: 'text-rose-700' }
                            : null;
                  return (
                    <button
                      key={s.slide_uid}
                      type="button"
                      onClick={() => handleSelectSlide(s.slide_uid)}
                      className={`w-full text-left p-2.5 rounded border transition-colors ${
                        active
                          ? 'bg-blue-50/60 border-blue-600'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-900">{s.slide_uid}</span>
                        {ingestBadge ? (
                          <span className={`text-[11px] font-medium ${ingestBadge.cls}`}>{ingestBadge.label}</span>
                        ) : (
                          <span
                            className={`text-[11px] font-medium ${
                              s.review_status === 'LOCKED_SIGNED'
                                ? 'text-emerald-700'
                                : slideRedCount > 0
                                  ? 'text-rose-700'
                                  : 'text-blue-700'
                            }`}
                          >
                            {s.review_status === 'LOCKED_SIGNED'
                              ? '已签核锁定'
                              : slideRedCount > 0
                                ? `红线门禁 (${slideRedCount})`
                                : '待复核'}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-700 mt-0.5 truncate">{s.specimen_label}</div>
                      <div className="mt-1 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-500">
                        <span>
                          QC {s.qc_grade}级 · {s.mpp} μm/px · 斜切 {s.oblique_axis_ratio}
                        </span>
                        {s.source_format && (
                          <span className="text-[10px] text-slate-500 shrink-0">
                            {s.render_source === 'DZI_PYRAMID' ? `${s.source_format}/DZI` : s.source_format}
                          </span>
                        )}
                      </div>
                      {s.qc_grade === 'B' && (
                        <div className="mt-1 text-[11px] text-amber-700">
                          ▲ 含脱丝暗晕伪影标记，复核注意鉴别
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* CENTER STAGE: Interactive Digital Pathology Canvas */}
            <main className="min-h-[460px] md:min-h-0 flex flex-col">
              <SlideViewerCanvas
                slide={effectiveCurrentSlide ?? currentSlide}
                geometry={currentGeometry}
                stentMetrics={slideStentMetrics}
                collagenMetrics={slideCollagenMetrics}
                selectedEntityId={selectedEntityId}
                focusRequest={focusRequest}
                onSelectEntity={handleSelectEntityOnCanvas}
                onCommitContour={handleCommitContour}
              />
            </main>

            {/* RIGHT COLUMN: Quantitative Metrics & Adjudication Control Panel */}
            <aside className="flex flex-col bg-white border border-slate-200 rounded-md overflow-hidden min-h-0">
              <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
                {/* Accordion 1: Cross-Section Core Metrics */}
                <div className="p-3.5">
                  <button
                    type="button"
                    onClick={() => setMetricsExpanded((v) => !v)}
                    className="w-full flex items-center justify-between text-xs font-semibold text-slate-900"
                  >
                    <span>
                      {currentSlide.category === 'STENT_HARD_TISSUE'
                        ? '截面定量核心指标（VVG 硬组织）'
                        : 'ISO 10993-6 定量核心指标（软组织/淋巴结）'}
                    </span>
                    {metricsExpanded ? <ChevronDown className="w-4 h-4 text-slate-500" /> : <ChevronRight className="w-4 h-4 text-slate-500" />}
                  </button>

                  {metricsExpanded && (
                    <div className="mt-3 space-y-2.5">
                      {currentSlide.category === 'STENT_HARD_TISSUE' && slideStentMetrics[0] ? (
                        <>
                          <div className="grid grid-cols-2 gap-2.5">
                            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
                              <div className="text-[11px] text-slate-500">面积狭窄率 (%AS)</div>
                              <div className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-slate-900">
                                {slideStentMetrics[0].area_stenosis_pct.toFixed(1)}
                                <span className="text-xs font-normal text-slate-500 ml-0.5">%</span>
                              </div>
                            </div>
                            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
                              <div className="text-[11px] text-slate-500">平均内膜厚度</div>
                              <div className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-slate-900">
                                {stentMeanNit.toFixed(1)}
                                <span className="text-xs font-normal text-slate-500 ml-0.5">μm</span>
                              </div>
                            </div>
                          </div>
                          <div className="space-y-1.5 text-xs font-mono tabular-nums text-slate-700 pt-1">
                            <div className="flex justify-between">
                              <span className="font-sans text-slate-500">管腔面积 LA / IEL / EEL</span>
                              <span>
                                {slideStentMetrics[0].lumen_area_mm2.toFixed(2)} / {slideStentMetrics[0].iel_area_mm2.toFixed(2)} /{' '}
                                {slideStentMetrics[0].eel_area_mm2.toFixed(2)} mm²
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="font-sans text-slate-500">平均 Schwartz 损伤分</span>
                              <span>{stentMeanInjury.toFixed(2)} / 3.0</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="font-sans text-slate-500">平均支架周围炎症分</span>
                              <span>{stentMeanInfl.toFixed(2)} / 3.0</span>
                            </div>
                          </div>
                        </>
                      ) : selectedCollagenEntity ? (
                        <>
                          <div className="grid grid-cols-2 gap-2.5">
                            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
                              <div className="text-[11px] text-slate-500">残余胶原面积占比</div>
                              <div className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-slate-900">
                                {selectedCollagenEntity.residual_collagen_area_pct.toFixed(1)}
                                <span className="text-xs font-normal text-slate-500 ml-0.5">%</span>
                              </div>
                            </div>
                            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
                              <div className="text-[11px] text-slate-500">纤维囊平均厚度</div>
                              <div className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-slate-900">
                                {selectedCollagenEntity.fibrous_capsule_thickness_um.toFixed(1)}
                                <span className="text-xs font-normal text-slate-500 ml-0.5">μm</span>
                              </div>
                            </div>
                          </div>
                          <div className="space-y-1.5 text-xs font-mono tabular-nums text-slate-700 pt-1">
                            <div className="flex justify-between">
                              <span className="font-sans text-slate-500">ISO 10993-6 刺激反应总分</span>
                              <span className="font-semibold text-slate-900">{selectedCollagenEntity.iso_irritancy_total} 分</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="font-sans text-slate-500">I / III 型胶原双折射比</span>
                              <span>
                                {selectedCollagenEntity.type1_type3_ratio === null
                                  ? 'NA (非偏振光)'
                                  : selectedCollagenEntity.type1_type3_ratio.toFixed(2)}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="font-sans text-slate-500">新生血管 / 淋巴细胞</span>
                              <span>
                                {selectedCollagenEntity.neovascularization_score} / {selectedCollagenEntity.lymphocyte_score} 级
                              </span>
                            </div>
                          </div>
                        </>
                      ) : null}
                    </div>
                  )}
                </div>

                {/* Section 2: Selected Entity Inspector & Adjudication Controls */}
                <div className="p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-slate-900">
                      当前选中：{selectedStentEntity ? `支架丝 ${selectedStentEntity.strut_id}（${selectedStentEntity.clock_position} 点位）` : selectedCollagenEntity ? formatEntityZh(selectedCollagenEntity.roi_id) : '—'}
                    </h4>
                    {currentSlide.category === 'STENT_HARD_TISSUE' && (
                      <select
                        value={selectedStentEntity?.strut_id ?? 'S07'}
                        onChange={(e) => handleSelectEntityOnCanvas(e.target.value)}
                        className="text-xs font-mono border border-slate-300 rounded px-2 py-0.5 bg-white"
                      >
                        {slideStentMetrics.map((m) => (
                          <option key={m.strut_id} value={m.strut_id}>
                            {m.strut_id} {m.thrombus_flag || m.uncovered_flag ? '[红线]' : ''}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {selectedStentEntity ? (
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                        <span className="text-slate-600">血栓判定</span>
                        <div className="flex items-center gap-2">
                          <span className={selectedStentEntity.thrombus_flag ? 'text-rose-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                            {selectedStentEntity.thrombus_flag ? '阳性（待核）' : '阴性（排除）'}
                          </span>
                          <button
                            type="button"
                            disabled={currentSlide.review_status === 'LOCKED_SIGNED'}
                            onClick={() => setAdjudicationOpen(true)}
                            className="text-blue-700 hover:underline font-medium disabled:opacity-40"
                          >
                            改判
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                        <span className="text-slate-600">裸丝未覆盖判定</span>
                        <div className="flex items-center gap-2">
                          <span className={selectedStentEntity.uncovered_flag ? 'text-rose-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                            {selectedStentEntity.uncovered_flag ? '未覆盖（裸丝）' : '内膜已覆盖'}
                          </span>
                          <button
                            type="button"
                            disabled={currentSlide.review_status === 'LOCKED_SIGNED'}
                            onClick={() => setAdjudicationOpen(true)}
                            className="text-blue-700 hover:underline font-medium disabled:opacity-40"
                          >
                            改判
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                        <span className="text-slate-600">Schwartz 损伤评分</span>
                        <div className="flex items-center gap-2 font-mono tabular-nums">
                          <span className="font-sans text-slate-400 text-[11px]">
                            AI 预判 {selectedStentEntity.ai_raw_snapshot.schwartz_injury_score} 级
                          </span>
                          <span className="font-semibold text-slate-900">
                            {selectedStentEntity.schwartz_injury_score} 级
                          </span>
                          <button
                            type="button"
                            disabled={currentSlide.review_status === 'LOCKED_SIGNED'}
                            onClick={() => setAdjudicationOpen(true)}
                            className="text-blue-700 hover:underline font-sans font-medium disabled:opacity-40"
                          >
                            改判
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                        <span className="text-slate-600">内膜覆盖厚度 / 置信度</span>
                        <span className="font-mono tabular-nums text-slate-800">
                          {selectedStentEntity.neointimal_thickness_um.toFixed(1)} μm · {(selectedStentEntity.confidence * 100).toFixed(0)}%
                        </span>
                      </div>

                      {selectedStentEntity.strut_id === 'S07' && selectedStentEntity.thrombus_flag && (
                        <div className="p-2.5 bg-amber-50 border border-amber-200 rounded text-[11px] text-amber-900 leading-relaxed">
                          <strong>AI 复核助手提示：</strong>
                          S07 处存在树脂收缩暗晕与红细胞团块，请在高倍镜下鉴别死后凝血块（R03）或脱丝伪影（R02）后执行改判。
                        </div>
                      )}
                    </div>
                  ) : selectedCollagenEntity ? (
                    <div className="space-y-2 text-xs">
                      <div className="text-[11px] text-slate-500">{selectedCollagenEntity.roi_label}</div>
                      <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                        <span className="text-slate-600">淋巴结可疑颗粒</span>
                        <div className="flex items-center gap-2">
                          <span className={selectedCollagenEntity.lymph_node_particle_flag ? 'text-rose-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                            {selectedCollagenEntity.lymph_node_particle_flag ? '发现可疑颗粒' : '无颗粒'}
                          </span>
                          <button
                            type="button"
                            disabled={currentSlide.review_status === 'LOCKED_SIGNED'}
                            onClick={() => setAdjudicationOpen(true)}
                            className="text-blue-700 hover:underline font-medium disabled:opacity-40"
                          >
                            改判
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                        <span className="text-slate-600">局部组织坏死</span>
                        <span className={selectedCollagenEntity.necrosis_flag ? 'text-rose-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                          {selectedCollagenEntity.necrosis_flag ? '坏死阳性' : '无坏死'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                        <span className="text-slate-600">巨噬细胞 / 多核巨细胞</span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900">
                          {selectedCollagenEntity.macrophage_score} / {selectedCollagenEntity.giant_cell_score} 级 (0–4)
                        </span>
                      </div>
                    </div>
                  ) : null}

                  {/* Primary Expert Review Action Buttons */}
                  <div className="pt-2 space-y-2">
                    <button
                      type="button"
                      disabled={currentSlide.review_status === 'LOCKED_SIGNED'}
                      onClick={() => setAdjudicationOpen(true)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded transition-colors disabled:opacity-40"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      专家复核改判（规范原因归因）
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={currentSlide.review_status === 'LOCKED_SIGNED'}
                        onClick={handleConfirmEntity}
                        className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded disabled:opacity-40"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                        一键确认
                      </button>

                      <button
                        type="button"
                        disabled={busyLockSign || currentSlide.review_status === 'LOCKED_SIGNED'}
                        onClick={handleLockSign}
                        className={`inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold rounded transition-colors disabled:opacity-50 ${
                          currentSlide.review_status === 'LOCKED_SIGNED'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : currentSlideHasCriticalRedline
                              ? 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                              : 'bg-slate-900 text-white hover:bg-slate-800'
                        }`}
                      >
                        <Lock className="w-3.5 h-3.5" />
                        {currentSlide.review_status === 'LOCKED_SIGNED'
                          ? '已终版签核'
                          : busyLockSign
                            ? '签核中…'
                            : '锁定签核'}
                      </button>
                    </div>

                    {currentSlideHasCriticalRedline && currentSlide.review_status !== 'LOCKED_SIGNED' && (
                      <div className="flex items-start gap-1.5 text-[11px] text-rose-700 pt-1">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>门禁保护：请先完成当前切片安全红线改判或确认，方可解锁终版锁定签核。</span>
                      </div>
                    )}

                    {currentSlide.review_status === 'LOCKED_SIGNED' && (
                      <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded text-[11px] text-emerald-900">
                        已由 {formatActorZh(currentSlide.locked_by ?? 'PATH_A').primary} 终版锁定签核，受控 A4 摘要报告已同步至验收看板。
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Footer Reference: Time Efficiency & Principal Identity */}
              <div className="p-3 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500 space-y-1 shrink-0">
                <div className="flex justify-between font-mono tabular-nums">
                  <span className="font-sans">纯人工参考 vs. AI 辅助</span>
                  <span className="text-slate-800">
                    {currentSlide.manual_baseline_sec}s → {currentSlide.ai_assisted_sec}s
                  </span>
                </div>
                <div
                  className="flex justify-between truncate"
                  title={`OpenBot 认证主体：${state.principal.principalId} (${state.principal.roles.join(', ')})`}
                >
                  <span>当前签核专家</span>
                  <span className="font-medium text-slate-700">
                    {formatActorZh(state.principal.principalId, state.principal.roles[0]).primary}
                  </span>
                </div>
              </div>
            </aside>
          </div>

          {/* BOTTOM COLLAPSIBLE DRAWER: Append-Only SHA-256 Audit Trail */}
          <AuditTrailDrawer
            rows={state.auditTrail}
            hashValid={state.integrity.hashChain.valid}
            onJumpToDashboard={() => setActiveTab('dashboard')}
          />
        </div>
      ) : activeTab === 'dashboard' ? (
        <div className="flex-1 overflow-y-auto">
          <AcceptanceDashboardView state={state} onRefreshState={refreshState} />
        </div>
      ) : activeTab === 'pitch' ? (
        <div className="flex-1 min-h-0 flex flex-col">
          <ExecutivePitchDeckView
            initialSlideIndex={pitchSlideIndex}
            onSlideIndexChange={setPitchSlideIndex}
            onLaunchDemo={handleLaunchDemoFromPitch}
          />
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto">
          <OpenBotGovernanceView
            state={state}
            gateResults={gateResults}
            runningSelfTest={runningSelfTest}
            onRunSelfTest={handleRunSelfTest}
            onRefreshState={refreshState}
            droppedUntrustedPostMessages={droppedUntrustedPostMessages}
          />
        </div>
      )}

      {/* Streamlined Adjudication Modal (Step 3 Core Highlight) */}
      <AdjudicationModal
        open={adjudicationOpen}
        slide={currentSlide}
        stentEntity={currentSlide.category === 'STENT_HARD_TISSUE' ? selectedStentEntity : null}
        collagenEntity={currentSlide.category !== 'STENT_HARD_TISSUE' ? selectedCollagenEntity : null}
        elapsedReviewSec={reviewTimerSec}
        onClose={() => setAdjudicationOpen(false)}
        onSubmit={handleAdjudicateSubmit}
      />

      {/* Phase-1 Original Slide Ingestion Drawer (Watch Folder WSI + Lightweight <=15MB Upload) */}
      <SlideIngestDrawer
        open={ingestDrawerOpen}
        onClose={() => setIngestDrawerOpen(false)}
        onIngested={handleSlideIngested}
      />
    </div>
  );
}
