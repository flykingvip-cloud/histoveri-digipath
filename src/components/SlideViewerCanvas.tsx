import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Columns2,
  Maximize2,
  Minimize2,
  Move,
  PenTool,
  RotateCcw,
  Ruler,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  CollagenMetricRow,
  Point2D,
  SlideGeometry,
  SlideManifestRow,
  StentMetricRow,
} from '../shared/types';

export type ViewerToolMode = 'pan' | 'measure' | 'contour' | 'compare';

export interface FocusRequest {
  x: number;
  y: number;
  zoom: number;
  nonce: number;
}

interface SlideViewerCanvasProps {
  slide: SlideManifestRow;
  geometry: SlideGeometry;
  stentMetrics: StentMetricRow[];
  collagenMetrics: CollagenMetricRow[];
  selectedEntityId: string;
  focusRequest: FocusRequest | null;
  onSelectEntity: (entityId: string) => void;
  onCommitContour: (
    contourKey: 'laPolygon' | 'ielPolygon' | 'eelPolygon' | 'implantPolygon' | 'capsulePolygon',
    points: Point2D[],
  ) => Promise<void>;
}

function polygonAreaPx2(pts: Point2D[]): number {
  if (pts.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    sum += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return Math.abs(sum) / 2;
}

function toSvgPoints(pts: Point2D[]): string {
  return pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

export const SlideViewerCanvas: React.FC<SlideViewerCanvasProps> = ({
  slide,
  geometry,
  stentMetrics,
  collagenMetrics,
  selectedEntityId,
  focusRequest,
  onSelectEntity,
  onCommitContour,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isAnimatingView, setIsAnimatingView] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [toolMode, setToolMode] = useState<ViewerToolMode>('pan');
  const [compareSplitPct, setCompareSplitPct] = useState(50);
  const [imgError, setImgError] = useState(false);

  // Layer toggles
  const [layers, setLayers] = useState({
    la: true,
    iel: true,
    eel: true,
    struts: true,
    artifact: true,
    implant: true,
    capsule: true,
    cells: true,
    particles: true,
  });

  // Live cursor coordinate in μm
  const [cursorCoord, setCursorCoord] = useState<{ x: number; y: number } | null>(null);

  // Ruler measurement state (in SVG coords)
  const [rulerStart, setRulerStart] = useState<Point2D | null>(null);
  const [rulerEnd, setRulerEnd] = useState<Point2D | null>(null);

  // Contour vertex editing state
  const [activeContourKey, setActiveContourKey] = useState<
    'laPolygon' | 'ielPolygon' | 'eelPolygon' | 'implantPolygon' | 'capsulePolygon'
  >(slide.category === 'STENT_HARD_TISSUE' ? 'laPolygon' : 'capsulePolygon');
  const [draftPolygons, setDraftPolygons] = useState<Partial<Record<string, Point2D[]>>>({});
  const [draggingVertex, setDraggingVertex] = useState<{ key: string; idx: number } | null>(null);
  const [isSavingContour, setIsSavingContour] = useState(false);

  // Panning drag state
  const panStartRef = useRef<{ clientX: number; clientY: number; panX: number; panY: number } | null>(null);

  // Reset view and draft contours when switching slides
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setDraftPolygons({});
    setRulerStart(null);
    setRulerEnd(null);
    setImgError(false);
    setActiveContourKey(slide.category === 'STENT_HARD_TISSUE' ? 'laPolygon' : 'capsulePolygon');
  }, [slide.slide_uid, slide.category]);

  // Measure optical stage dynamically so the 4:3 microscopy canvas always maximizes available space
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      setStageSize({ width: rect.width, height: rect.height });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isFullscreen]);

  // Escape key exits fullscreen viewing cleanly
  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  // Compute exact 4:3 fitted box inside optical stage
  const fittedBox = useMemo(() => {
    if (stageSize.width <= 0 || stageSize.height <= 0) {
      return { width: 640, height: 480 };
    }
    const pad = 16;
    const availW = Math.max(120, stageSize.width - pad);
    const availH = Math.max(90, stageSize.height - pad);
    const imgAspect = 4 / 3;
    if (availW / availH > imgAspect) {
      return { width: Math.floor(availH * imgAspect), height: Math.floor(availH) };
    }
    return { width: Math.floor(availW), height: Math.floor(availW / imgAspect) };
  }, [stageSize]);

  // Smooth animated fly-to when user clicks Strut S07 or any Redline Alert
  useEffect(() => {
    if (!focusRequest || fittedBox.width <= 0) return;
    const targetZoom = Math.min(4.2, Math.max(1, focusRequest.zoom));
    const dxFromCenter = ((focusRequest.x - 500) / 1000) * fittedBox.width;
    const dyFromCenter = ((focusRequest.y - 375) / 750) * fittedBox.height;

    setIsAnimatingView(true);
    setZoom(targetZoom);
    setPan({
      x: -dxFromCenter * targetZoom,
      y: -dyFromCenter * targetZoom,
    });
    const timer = window.setTimeout(() => setIsAnimatingView(false), 450);
    return () => window.clearTimeout(timer);
  }, [focusRequest, fittedBox.width, fittedBox.height]);

  const getPolygon = useCallback(
    (key: 'laPolygon' | 'ielPolygon' | 'eelPolygon' | 'implantPolygon' | 'capsulePolygon'): Point2D[] | undefined => {
      return draftPolygons[key] ?? geometry[key];
    },
    [draftPolygons, geometry],
  );

  // Live preview of recalculated stenosis / capsule thickness while dragging polygon vertices
  const liveDraftPreview = useMemo(() => {
    if (Object.keys(draftPolygons).length === 0) return null;
    if (slide.category === 'STENT_HARD_TISSUE') {
      const la = getPolygon('laPolygon');
      const iel = getPolygon('ielPolygon');
      if (!la || !iel) return null;
      const mmPerSvgPx = 0.00618;
      const laArea = polygonAreaPx2(la) * mmPerSvgPx * mmPerSvgPx;
      const ielArea = polygonAreaPx2(iel) * mmPerSvgPx * mmPerSvgPx;
      const stenosis = Math.max(0, Math.min(99.9, ((ielArea - laArea) / Math.max(ielArea, 0.01)) * 100));
      return `重算预览 · LA ${laArea.toFixed(2)} mm² · IEL ${ielArea.toFixed(2)} mm² · 狭窄率 ${stenosis.toFixed(1)}%`;
    } else {
      const imp = getPolygon('implantPolygon');
      const cap = getPolygon('capsulePolygon');
      if (!imp || !cap) return null;
      const impPx = polygonAreaPx2(imp);
      const capPx = polygonAreaPx2(cap);
      const residualPct = Math.max(1, Math.min(95, (impPx / 380000) * 100));
      const capsuleUm = Math.max(18, (Math.sqrt(capPx / Math.PI) - Math.sqrt(impPx / Math.PI)) * 2.35);
      return `重算预览 · 残余胶原 ${residualPct.toFixed(1)}% · 纤维囊厚 ${capsuleUm.toFixed(1)} μm`;
    }
  }, [draftPolygons, getPolygon, slide.category]);

  const clientToSvgCoords = (clientX: number, clientY: number): Point2D | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const x = ((clientX - rect.left) / rect.width) * 1000;
    const y = ((clientY - rect.top) / rect.height) * 750;
    return {
      x: Math.max(0, Math.min(1000, x)),
      y: Math.max(0, Math.min(750, y)),
    };
  };

  const zoomToLevel = useCallback((targetZoom: number, animate = true) => {
    const clamped = Math.min(5, Math.max(1, Number(targetZoom.toFixed(2))));
    setIsAnimatingView(animate);
    setZoom(clamped);
    if (clamped === 1) {
      setPan({ x: 0, y: 0 });
    }
    if (animate) {
      window.setTimeout(() => setIsAnimatingView(false), 320);
    }
  }, []);

  const resetViewport = useCallback(() => {
    setIsAnimatingView(true);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    window.setTimeout(() => setIsAnimatingView(false), 360);
  }, []);

  // Non-passive wheel listener so mouse-wheel zooming is smooth and anchored around cursor without scrolling page
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cursorDx = e.clientX - (rect.left + rect.width / 2);
      const cursorDy = e.clientY - (rect.top + rect.height / 2);
      const factor = e.deltaY < 0 ? 1.2 : 0.83;

      setIsAnimatingView(false);
      setZoom((prevZoom) => {
        const nextZoom = Math.min(5, Math.max(1, Number((prevZoom * factor).toFixed(2))));
        if (nextZoom === 1) {
          setPan({ x: 0, y: 0 });
        } else if (nextZoom !== prevZoom) {
          const ratio = nextZoom / prevZoom;
          setPan((prevPan) => ({
            x: cursorDx - (cursorDx - prevPan.x) * ratio,
            y: cursorDy - (cursorDy - prevPan.y) * ratio,
          }));
        }
        return nextZoom;
      });
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, [isFullscreen]);

  const handleStageDoubleClick = (e: React.MouseEvent) => {
    if (toolMode !== 'pan') return;
    const el = stageRef.current;
    if (!el) return;
    if (zoom >= 2.8) {
      resetViewport();
      return;
    }
    const rect = el.getBoundingClientRect();
    const cursorDx = e.clientX - (rect.left + rect.width / 2);
    const cursorDy = e.clientY - (rect.top + rect.height / 2);
    const nextZoom = zoom < 1.8 ? 2.2 : 4.0;
    const ratio = nextZoom / zoom;
    setIsAnimatingView(true);
    setZoom(nextZoom);
    setPan({
      x: cursorDx - (cursorDx - pan.x) * ratio,
      y: cursorDy - (cursorDy - pan.y) * ratio,
    });
    window.setTimeout(() => setIsAnimatingView(false), 360);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (draggingVertex) return;
    const svgPt = clientToSvgCoords(e.clientX, e.clientY);

    if (toolMode === 'measure' && svgPt) {
      setRulerStart(svgPt);
      setRulerEnd(svgPt);
      return;
    }

    if (toolMode === 'pan' || toolMode === 'compare') {
      setIsAnimatingView(false);
      panStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        panX: pan.x,
        panY: pan.y,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const svgPt = clientToSvgCoords(e.clientX, e.clientY);
    if (svgPt) {
      setCursorCoord({ x: svgPt.x, y: svgPt.y });
    }

    if (draggingVertex && svgPt) {
      setDraftPolygons((prev) => {
        const base = prev[draggingVertex.key] ?? geometry[draggingVertex.key as keyof SlideGeometry];
        if (!Array.isArray(base)) return prev;
        const copy = [...(base as Point2D[])];
        copy[draggingVertex.idx] = { x: Math.round(svgPt.x * 10) / 10, y: Math.round(svgPt.y * 10) / 10 };
        return { ...prev, [draggingVertex.key]: copy };
      });
      return;
    }

    if (toolMode === 'measure' && rulerStart && e.buttons === 1 && svgPt) {
      setRulerEnd(svgPt);
      return;
    }

    if (panStartRef.current && e.buttons === 1) {
      const dx = e.clientX - panStartRef.current.clientX;
      const dy = e.clientY - panStartRef.current.clientY;
      setPan({
        x: panStartRef.current.panX + dx,
        y: panStartRef.current.panY + dy,
      });
    }
  };

  const handlePointerUp = () => {
    panStartRef.current = null;
    setDraggingVertex(null);
  };

  const handleSaveDraftContour = async () => {
    const pts = draftPolygons[activeContourKey];
    if (!pts) return;
    setIsSavingContour(true);
    try {
      await onCommitContour(activeContourKey, pts);
      setDraftPolygons({});
    } finally {
      setIsSavingContour(false);
    }
  };

  const measuredUm = useMemo(() => {
    if (!rulerStart || !rulerEnd) return null;
    const dx = rulerEnd.x - rulerStart.x;
    const dy = rulerEnd.y - rulerStart.y;
    const distPx = Math.hypot(dx, dy);
    // Calibrated optical scale: 1 SVG px = 6.18 μm at 1x whole-vessel overview for stent, 2.35 μm for soft tissue
    const umPerSvgPx = slide.category === 'STENT_HARD_TISSUE' ? 6.18 : 2.35;
    return Math.round(distPx * umPerSvgPx * 10) / 10;
  }, [rulerStart, rulerEnd, slide.category]);

  const effectiveObjective = Math.round(zoom * 10);
  const scaleBarUm = zoom >= 3 ? 100 : zoom >= 1.8 ? 200 : 500;
  const umPerSvgPx = slide.category === 'STENT_HARD_TISSUE' ? 6.18 : 2.35;

  const isStent = slide.category === 'STENT_HARD_TISSUE';
  const isLymph = slide.category === 'LYMPH_NODE_DRAINING';

  const laPoly = getPolygon('laPolygon');
  const ielPoly = getPolygon('ielPolygon');
  const eelPoly = getPolygon('eelPolygon');
  const implantPoly = getPolygon('implantPolygon');
  const capsulePoly = getPolygon('capsulePolygon');

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-white overflow-hidden'
          : 'flex flex-col h-full bg-white border border-slate-200 rounded-md overflow-hidden'
      }
    >
      {/* Top Overlay Control Strip: Layer Toggles */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs shrink-0">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-medium text-slate-600 whitespace-nowrap">图层开关</span>
          {isStent ? (
            <>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-slate-700 whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={layers.la}
                  onChange={(e) => setLayers((l) => ({ ...l, la: e.target.checked }))}
                  className="accent-cyan-600"
                />
                <span className="font-mono text-cyan-700">LA</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-slate-700 whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={layers.iel}
                  onChange={(e) => setLayers((l) => ({ ...l, iel: e.target.checked }))}
                  className="accent-blue-600"
                />
                <span className="font-mono text-blue-700">IEL</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-slate-700 whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={layers.eel}
                  onChange={(e) => setLayers((l) => ({ ...l, eel: e.target.checked }))}
                  className="accent-amber-600"
                />
                <span className="font-mono text-amber-700">EEL</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-slate-700 whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={layers.struts}
                  onChange={(e) => setLayers((l) => ({ ...l, struts: e.target.checked }))}
                  className="accent-slate-800"
                />
                <span>支架丝标注</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-slate-700 whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={layers.artifact}
                  onChange={(e) => setLayers((l) => ({ ...l, artifact: e.target.checked }))}
                  className="accent-rose-600"
                />
                <span className="text-rose-700">伪影掩膜</span>
              </label>
            </>
          ) : (
            <>
              {!isLymph && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-slate-700 whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={layers.implant}
                    onChange={(e) => setLayers((l) => ({ ...l, implant: e.target.checked }))}
                    className="accent-blue-600"
                  />
                  <span>残余胶原边界</span>
                </label>
              )}
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-slate-700 whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={layers.capsule}
                  onChange={(e) => setLayers((l) => ({ ...l, capsule: e.target.checked }))}
                  className="accent-emerald-600"
                />
                <span>{isLymph ? '淋巴结被膜轮廓' : '纤维囊边界'}</span>
              </label>
              {!isLymph && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-slate-700 whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={layers.cells}
                    onChange={(e) => setLayers((l) => ({ ...l, cells: e.target.checked }))}
                    className="accent-amber-600"
                  />
                  <span>五类细胞热点</span>
                </label>
              )}
              {isLymph && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-slate-700 whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={layers.particles}
                    onChange={(e) => setLayers((l) => ({ ...l, particles: e.target.checked }))}
                    className="accent-rose-600"
                  />
                  <span className="text-rose-700">可疑外源微颗粒</span>
                </label>
              )}
            </>
          )}
        </div>

        {/* Optical Magnification, Calibration & Fullscreen Exit */}
        <div className="flex items-center gap-2 font-mono tabular-nums text-[11px] text-slate-500">
          <span className="font-semibold text-slate-800">物镜 {effectiveObjective}x</span>
          <span aria-hidden="true">·</span>
          <span>标尺 {slide.mpp.toFixed(3)} μm/px</span>
          {cursorCoord && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                ({Math.round(cursorCoord.x * umPerSvgPx)}, {Math.round(cursorCoord.y * umPerSvgPx)}) μm
              </span>
            </>
          )}
          {isFullscreen && (
            <button
              type="button"
              onClick={() => setIsFullscreen(false)}
              className="ml-2 inline-flex items-center gap-1 px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded font-sans text-xs font-medium whitespace-nowrap"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              退出全屏 (Esc)
            </button>
          )}
        </div>
      </div>

      {/* Main Optical Viewport Stage */}
      <div
        ref={stageRef}
        onDoubleClick={handleStageDoubleClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className={`relative flex-1 min-h-[340px] overflow-hidden select-none bg-slate-950 ${
          toolMode === 'measure'
            ? 'cursor-crosshair'
            : toolMode === 'contour'
              ? 'cursor-default'
              : 'cursor-grab active:cursor-grabbing'
        }`}
      >
        <div
          className="w-full h-full flex items-center justify-center"
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            transformOrigin: 'center center',
            transition: isAnimatingView ? 'transform 380ms cubic-bezier(0.16, 1, 0.3, 1)' : 'none',
          }}
        >
          <div
            className="relative shrink-0 flex items-center justify-center"
            style={{ width: `${fittedBox.width}px`, height: `${fittedBox.height}px` }}
          >
            {!imgError ? (
              <img
                src={slide.image_url}
                alt={slide.specimen_label}
                referrerPolicy="no-referrer"
                draggable={false}
                onError={() => setImgError(true)}
                className="w-full h-full object-contain pointer-events-none"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-slate-900 text-slate-400 text-sm">
                <span>数字切片图像加载中</span>
                <span className="font-mono text-xs mt-1">{slide.slide_uid}</span>
              </div>
            )}

            {/* Vector Annotation & Interactive SVG Layer */}
            <svg
              ref={svgRef}
              viewBox="0 0 1000 750"
              preserveAspectRatio="xMidYMid meet"
              className="absolute inset-0 w-full h-full"
              style={
                toolMode === 'compare'
                  ? { clipPath: `inset(0 ${100 - compareSplitPct}% 0 0)` }
                  : undefined
              }
            >
              <defs>
                <pattern id="artifactHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <line x1="0" y1="0" x2="0" y2="8" stroke="#e11d48" strokeWidth="2" strokeOpacity="0.65" />
                </pattern>
              </defs>

              {/* Stent Polygons: EEL, IEL, LA */}
              {isStent && layers.eel && eelPoly && (
                <polygon
                  points={toSvgPoints(eelPoly)}
                  fill="none"
                  stroke="#d97706"
                  strokeWidth={toolMode === 'contour' && activeContourKey === 'eelPolygon' ? 3 : 2}
                  strokeDasharray="7 4"
                  opacity={0.9}
                />
              )}
              {isStent && layers.iel && ielPoly && (
                <polygon
                  points={toSvgPoints(ielPoly)}
                  fill="rgba(37, 99, 235, 0.06)"
                  stroke="#2563eb"
                  strokeWidth={toolMode === 'contour' && activeContourKey === 'ielPolygon' ? 3 : 2.2}
                />
              )}
              {isStent && layers.la && laPoly && (
                <polygon
                  points={toSvgPoints(laPoly)}
                  fill="rgba(6, 182, 212, 0.08)"
                  stroke="#06b6d4"
                  strokeWidth={toolMode === 'contour' && activeContourKey === 'laPolygon' ? 3 : 2.2}
                />
              )}

              {/* Soft Tissue Polygons: Capsule & Residual Collagen */}
              {!isStent && layers.capsule && capsulePoly && (
                <polygon
                  points={toSvgPoints(capsulePoly)}
                  fill="rgba(16, 185, 129, 0.06)"
                  stroke="#10b981"
                  strokeWidth={toolMode === 'contour' && activeContourKey === 'capsulePolygon' ? 3 : 2.2}
                  strokeDasharray="6 3"
                />
              )}
              {!isStent && !isLymph && layers.implant && implantPoly && (
                <polygon
                  points={toSvgPoints(implantPoly)}
                  fill="rgba(37, 99, 235, 0.1)"
                  stroke="#2563eb"
                  strokeWidth={toolMode === 'contour' && activeContourKey === 'implantPolygon' ? 3 : 2.2}
                />
              )}

              {/* Artifact Halo Mask */}
              {isStent &&
                layers.artifact &&
                geometry.artifactRegions?.map((art) => (
                  <g key={art.id}>
                    <ellipse
                      cx={art.x}
                      cy={art.y}
                      rx={art.rx}
                      ry={art.ry}
                      fill="url(#artifactHatch)"
                      stroke="#e11d48"
                      strokeWidth="1.8"
                      strokeDasharray="4 3"
                    />
                  </g>
                ))}

              {/* Stent Struts S01-S10 Interactive Markers */}
              {isStent &&
                layers.struts &&
                stentMetrics.map((strut) => {
                  const isSelected = selectedEntityId === strut.strut_id;
                  const isRedline = strut.thrombus_flag || strut.uncovered_flag || strut.eel_penetration_flag;
                  const strokeColor = isRedline ? '#dc2626' : strut.reviewed ? '#059669' : '#0284c7';
                  return (
                    <g
                      key={strut.strut_id}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectEntity(strut.strut_id);
                      }}
                      className="cursor-pointer"
                    >
                      {isSelected && (
                        <circle
                          cx={strut.focus_x}
                          cy={strut.focus_y}
                          r={24}
                          fill="none"
                          stroke="#ffffff"
                          strokeWidth="2.2"
                          strokeDasharray="4 3"
                        />
                      )}
                      <circle
                        cx={strut.focus_x}
                        cy={strut.focus_y}
                        r={isSelected ? 18 : 14}
                        fill={isRedline ? 'rgba(220, 38, 38, 0.22)' : 'rgba(15, 23, 42, 0.25)'}
                        stroke={strokeColor}
                        strokeWidth={isSelected ? 3 : 2}
                      />
                      <rect
                        x={strut.focus_x - 16}
                        y={strut.focus_y - 31}
                        width={32}
                        height={15}
                        rx={3}
                        fill={isRedline ? '#dc2626' : '#0f172a'}
                        fillOpacity={0.9}
                      />
                      <text
                        x={strut.focus_x}
                        y={strut.focus_y - 20}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize="10"
                        fontFamily="IBM Plex Mono, monospace"
                        fontWeight="600"
                      >
                        {strut.strut_id}
                      </text>
                    </g>
                  );
                })}

              {/* Collagen / Lymph Node Cell Hotspots & Particles */}
              {!isStent &&
                layers.cells &&
                geometry.cellHotspots?.map((pt) => {
                  const color =
                    pt.cellType === 'giant_cell'
                      ? '#d97706'
                      : pt.cellType === 'macrophage'
                        ? '#2563eb'
                        : pt.cellType === 'lymphocyte'
                          ? '#7c3aed'
                          : '#059669';
                  return (
                    <g key={pt.id}>
                      <circle cx={pt.x} cy={pt.y} r={10} fill={color} fillOpacity={0.28} stroke={color} strokeWidth="2" />
                      <circle cx={pt.x} cy={pt.y} r={3} fill={color} />
                    </g>
                  );
                })}

              {isLymph &&
                layers.particles &&
                geometry.particleRegions?.map((p) => (
                  <g
                    key={p.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectEntity('ROI-LN-01');
                    }}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={p.r}
                      fill="rgba(220, 38, 38, 0.16)"
                      stroke="#dc2626"
                      strokeWidth="2.2"
                      strokeDasharray="5 3"
                    />
                  </g>
                ))}

              {/* Collagen ROI Markers */}
              {!isStent &&
                collagenMetrics
                  .filter((c) => c.slide_uid === slide.slide_uid)
                  .map((roi) => {
                    const isSelected = selectedEntityId === roi.roi_id;
                    const isRedline = roi.necrosis_flag || roi.lymph_node_particle_flag;
                    return (
                      <g
                        key={roi.roi_id}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectEntity(roi.roi_id);
                        }}
                        className="cursor-pointer"
                      >
                        <rect
                          x={roi.focus_x - 34}
                          y={roi.focus_y - 26}
                          width={68}
                          height={52}
                          rx={4}
                          fill={isRedline ? 'rgba(220, 38, 38, 0.12)' : 'rgba(37, 99, 235, 0.10)'}
                          stroke={isRedline ? '#dc2626' : isSelected ? '#1d4ed8' : '#0f172a'}
                          strokeWidth={isSelected ? 2.6 : 1.8}
                        />
                        <rect
                          x={roi.focus_x - 34}
                          y={roi.focus_y - 42}
                          width={68}
                          height={15}
                          rx={2}
                          fill={isRedline ? '#dc2626' : '#0f172a'}
                          fillOpacity={0.92}
                        />
                        <text
                          x={roi.focus_x}
                          y={roi.focus_y - 31}
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="9.5"
                          fontFamily="IBM Plex Mono, monospace"
                          fontWeight="600"
                        >
                          {roi.roi_id}
                        </text>
                      </g>
                    );
                  })}

              {/* Draggable Contour Vertices in Contour Mode */}
              {toolMode === 'contour' &&
                getPolygon(activeContourKey)?.map((pt, idx) => (
                  <circle
                    key={`${activeContourKey}-${idx}`}
                    cx={pt.x}
                    cy={pt.y}
                    r={7 / Math.sqrt(zoom)}
                    fill="#ffffff"
                    stroke="#1d4ed8"
                    strokeWidth={2.2 / Math.sqrt(zoom)}
                    className="cursor-move"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setDraggingVertex({ key: activeContourKey, idx });
                    }}
                  />
                ))}

              {/* Calibrated Optical Ruler Overlay */}
              {rulerStart && rulerEnd && (
                <g>
                  <line
                    x1={rulerStart.x}
                    y1={rulerStart.y}
                    x2={rulerEnd.x}
                    y2={rulerEnd.y}
                    stroke="#f59e0b"
                    strokeWidth="2.5"
                  />
                  <circle cx={rulerStart.x} cy={rulerStart.y} r="4" fill="#f59e0b" />
                  <circle cx={rulerEnd.x} cy={rulerEnd.y} r="4" fill="#f59e0b" />
                  {measuredUm !== null && (
                    <g>
                      <rect
                        x={(rulerStart.x + rulerEnd.x) / 2 - 44}
                        y={(rulerStart.y + rulerEnd.y) / 2 - 22}
                        width={88}
                        height={18}
                        rx={3}
                        fill="#0f172a"
                        fillOpacity={0.92}
                      />
                      <text
                        x={(rulerStart.x + rulerEnd.x) / 2}
                        y={(rulerStart.y + rulerEnd.y) / 2 - 9}
                        textAnchor="middle"
                        fill="#fde68a"
                        fontSize="11"
                        fontFamily="IBM Plex Mono, monospace"
                        fontWeight="600"
                      >
                        {measuredUm.toFixed(1)} μm
                      </text>
                    </g>
                  )}
                </g>
              )}
            </svg>
          </div>
        </div>

        {/* Compare Split Curtain Handle */}
        {toolMode === 'compare' && (
          <div className="absolute inset-0 pointer-events-none">
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-white shadow"
              style={{ left: `${compareSplitPct}%` }}
            />
            <div className="absolute top-3 left-3 bg-slate-900/85 text-white text-[11px] px-2.5 py-1 rounded font-medium">
              左侧：AI 矢量分割与红线叠加
            </div>
            <div className="absolute top-3 right-3 bg-slate-900/85 text-white text-[11px] px-2.5 py-1 rounded font-medium">
              右侧：原始高倍显微切片
            </div>
            <div
              onPointerDown={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              className="absolute bottom-14 left-1/2 -translate-x-1/2 pointer-events-auto bg-slate-900/90 px-3 py-1.5 rounded flex items-center gap-3 text-white text-xs"
            >
              <span className="whitespace-nowrap">分屏卷帘对比</span>
              <input
                type="range"
                min={5}
                max={95}
                value={compareSplitPct}
                onChange={(e) => setCompareSplitPct(Number(e.target.value))}
                className="w-40 accent-blue-500"
              />
              <span className="font-mono tabular-nums w-9 text-right">{compareSplitPct}%</span>
            </div>
          </div>
        )}

        {/* Live Contour Dragging HUD */}
        {toolMode === 'contour' && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 bg-slate-900/92 text-white px-3 py-2 rounded text-xs"
          >
            <div className="flex items-center gap-2">
              <span>编辑轮廓：</span>
              {(isStent
                ? ([
                    { key: 'laPolygon', label: 'LA 管腔' },
                    { key: 'ielPolygon', label: 'IEL 内弹力板' },
                    { key: 'eelPolygon', label: 'EEL 外弹力板' },
                  ] as const)
                : ([
                    { key: 'capsulePolygon', label: '纤维囊边界' },
                    ...(!isLymph ? ([{ key: 'implantPolygon', label: '残余胶原边界' }] as const) : []),
                  ] as const)
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveContourKey(item.key)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                    activeContourKey === item.key
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              {liveDraftPreview ? (
                <>
                  <span className="font-mono text-amber-300">{liveDraftPreview}</span>
                  <button
                    type="button"
                    disabled={isSavingContour}
                    onClick={handleSaveDraftContour}
                    className="inline-flex items-center gap-1 px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-medium whitespace-nowrap disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {isSavingContour ? '重算入链中...' : '保存重算并留痕'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftPolygons({})}
                    className="px-2 py-1 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded whitespace-nowrap"
                  >
                    撤销
                  </button>
                </>
              ) : (
                <span className="text-slate-300">拖动任意白色控制顶点即可实时重算狭窄率 / 囊厚</span>
              )}
            </div>
          </div>
        )}

        {/* Bottom-left Calibrated Scale Bar */}
        <div className="absolute bottom-3 left-3 bg-slate-900/85 text-white px-2.5 py-1.5 rounded pointer-events-none">
          <div className="font-mono tabular-nums text-[11px] leading-none mb-1">{scaleBarUm} μm</div>
          <div
            className="h-1 bg-white border-x border-white"
            style={{ width: `${Math.max(36, Math.min(140, (scaleBarUm / umPerSvgPx) * zoom * 0.72))}px` }}
          />
        </div>

        {/* Bottom-right Zoom, Magnification Presets, Reset & Fullscreen Controls */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          className="absolute bottom-3 right-3 flex items-center gap-1 bg-slate-900/90 border border-slate-700/80 p-1 rounded shadow-lg"
        >
          {/* Quick Optical Magnification Presets */}
          {[
            { label: '10x', z: 1 },
            { label: '20x', z: 2 },
            { label: '40x', z: 4 },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              title={`切换至 ${preset.label} 物镜倍率`}
              onClick={() => zoomToLevel(preset.z, true)}
              className={`px-2 py-1 text-[11px] font-mono tabular-nums rounded transition-colors ${
                Math.abs(zoom - preset.z) < 0.25
                  ? 'bg-blue-600 text-white font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-slate-700'
              }`}
            >
              {preset.label}
            </button>
          ))}
          <span className="w-px h-4 bg-slate-700 mx-0.5" aria-hidden="true" />
          <button
            type="button"
            title="放大 (或滚轮上滚)"
            onClick={() => zoomToLevel(zoom * 1.3, true)}
            className="p-1.5 text-slate-200 hover:text-white hover:bg-slate-700 rounded"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="缩小 (或滚轮下滚)"
            onClick={() => zoomToLevel(zoom / 1.3, true)}
            className="p-1.5 text-slate-200 hover:text-white hover:bg-slate-700 rounded"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="复位全景 (1:1)"
            onClick={resetViewport}
            className="p-1.5 text-slate-200 hover:text-white hover:bg-slate-700 rounded"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <span className="w-px h-4 bg-slate-700 mx-0.5" aria-hidden="true" />
          <button
            type="button"
            title={isFullscreen ? '退出全屏阅片 (Esc)' : '全屏阅片'}
            onClick={() => setIsFullscreen((f) => !f)}
            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-white bg-slate-800 hover:bg-blue-600 rounded transition-colors whitespace-nowrap"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{isFullscreen ? '退出全屏' : '全屏'}</span>
          </button>
        </div>
      </div>

      {/* Bottom Interactive Tool Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 border-t border-slate-200 text-xs">
        <div className="flex items-center gap-1">
          {[
            { id: 'pan' as const, label: '缩放/平移', icon: Move },
            { id: 'measure' as const, label: '测量标尺 (μm)', icon: Ruler },
            { id: 'contour' as const, label: '轮廓微调重算', icon: PenTool },
            { id: 'compare' as const, label: '对比 AI 原图', icon: Columns2 },
          ].map((tool) => {
            const Icon = tool.icon;
            const active = toolMode === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => setToolMode(tool.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tool.label}
              </button>
            );
          })}
          {toolMode === 'measure' && rulerStart && (
            <button
              type="button"
              onClick={() => {
                setRulerStart(null);
                setRulerEnd(null);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-slate-600 hover:text-slate-900 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              清除标尺
            </button>
          )}
        </div>

        <div
          className="text-[11px] text-slate-500 tabular-nums truncate"
          title={`底层瓦片描述：${slide.dzi_url}\nAI 算法模型指纹：${slide.model_version_hash}`}
        >
          {slide.render_source === 'STATIC_IMAGE' ? '受控本地原片' : '高清瓦片就绪'}
          <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
          <span>算法版本 {slide.model_version_hash.slice(0, 12)}</span>
        </div>
      </div>
    </div>
  );
};
