import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FolderSearch,
  HardDrive,
  ImageUp,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  fetchInboxCandidates,
  registerInboxSlide,
  uploadLightSlide,
  type InboxScanResponse,
} from '../client/api';
import type { DatasetSplit, InboxSlideCandidate, SlideCategory } from '../shared/types';

interface SlideIngestDrawerProps {
  open: boolean;
  onClose: () => void;
  onIngested: (slideUid: string, noticeText: string) => Promise<void> | void;
}

type IngestChannelTab = 'watch_folder' | 'light_upload';

const CATEGORY_OPTIONS: Array<{ value: SlideCategory; label: string; defaultStain: string; defaultMpp: number }> = [
  { value: 'STENT_HARD_TISSUE', label: '血管支架硬组织截面（VVG / 树脂包埋）', defaultStain: 'VVG_HardTissue', defaultMpp: 0.452 },
  { value: 'COLLAGEN_SOFT_TISSUE', label: '胶原植入物软组织（H&E / Masson）', defaultStain: 'HE', defaultMpp: 0.254 },
  { value: 'COLLAGEN_POLARIZED', label: '偏振光胶原双折射（天狼星红 Picrosirius）', defaultStain: 'PicrosiriusRed_Polarized', defaultMpp: 0.254 },
  { value: 'LYMPH_NODE_DRAINING', label: '引流淋巴结切片（H&E 颗粒筛查）', defaultStain: 'HE', defaultMpp: 0.254 },
];

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const SlideIngestDrawer: React.FC<SlideIngestDrawerProps> = ({ open, onClose, onIngested }) => {
  const [tab, setTab] = useState<IngestChannelTab>('watch_folder');

  // Channel A: Watch Folder state
  const [inboxLoading, setInboxLoading] = useState(false);
  const [inboxData, setInboxData] = useState<InboxScanResponse | null>(null);
  const [selectedCandidate, setSelectedCandidate] = useState<InboxSlideCandidate | null>(null);

  // Channel B: Lightweight image upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadFileName, setUploadFileName] = useState('');
  const [uploadFileBytes, setUploadFileBytes] = useState(0);
  const [uploadDataUrl, setUploadDataUrl] = useState('');
  const [uploadDims, setUploadDims] = useState<{ width: number; height: number } | null>(null);

  // Shared de-identified specimen metadata form
  const [slideUid, setSlideUid] = useState('POC-STN-005');
  const [animalUid, setAnimalUid] = useState('ANM-PIG-019');
  const [datasetSplit, setDatasetSplit] = useState<DatasetSplit>('BLIND_TEST');
  const [category, setCategory] = useState<SlideCategory>('STENT_HARD_TISSUE');
  const [specimenLabel, setSpecimenLabel] = useState('猪冠脉支架硬组织切片 · 28d 盲测新批次');
  const [stain, setStain] = useState('VVG_HardTissue');
  const [mpp, setMpp] = useState('0.452');
  const [obliqueRatio, setObliqueRatio] = useState('1.09');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadInbox = async () => {
    setInboxLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchInboxCandidates();
      setInboxData(res);
      if (res.candidates.length > 0) {
        applyCandidateDefaults(res.candidates[0]);
      } else {
        setSelectedCandidate(null);
      }
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setInboxLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    loadInbox().catch(() => {});
  }, [open]);

  const applyCandidateDefaults = (c: InboxSlideCandidate) => {
    setSelectedCandidate(c);
    setSlideUid(c.suggestedSlideUid);
    setAnimalUid(c.suggestedAnimalUid);
    setDatasetSplit('BLIND_TEST');
    setCategory(c.suggestedCategory);
    const meta = CATEGORY_OPTIONS.find((o) => o.value === c.suggestedCategory);
    if (meta) {
      setStain(meta.defaultStain);
      setMpp(String(meta.defaultMpp));
    }
    setSpecimenLabel(
      c.suggestedCategory === 'STENT_HARD_TISSUE'
        ? `猪冠脉支架硬组织原片 (${c.format}) · ${c.suggestedSlideUid}`
        : `可降解胶原皮下植入原片 (${c.format}) · ${c.suggestedSlideUid}`,
    );
    setObliqueRatio(c.suggestedCategory === 'STENT_HARD_TISSUE' ? '1.08' : '1.04');
  };

  const handleTabSwitch = (nextTab: IngestChannelTab) => {
    setTab(nextTab);
    setErrorMsg(null);
    if (nextTab === 'light_upload') {
      setSlideUid('POC-POL-009');
      setAnimalUid('ANM-RAT-129');
      setDatasetSplit('BLIND_TEST');
      setCategory('COLLAGEN_POLARIZED');
      setStain('PicrosiriusRed_Polarized');
      setMpp('0.254');
      setObliqueRatio('1.04');
      setSpecimenLabel('偏振光天狼星红胶原局部显微原片 · 28d');
    } else if (selectedCandidate) {
      applyCandidateDefaults(selectedCandidate);
    }
  };

  const handleCategoryChange = (nextCategory: SlideCategory) => {
    setCategory(nextCategory);
    const meta = CATEGORY_OPTIONS.find((o) => o.value === nextCategory);
    if (meta) {
      setStain(meta.defaultStain);
      setMpp(String(meta.defaultMpp));
    }
  };

  const handleFileSelected = (file: File | null) => {
    setErrorMsg(null);
    if (!file) return;
    const maxBytes = 15 * 1024 * 1024;
    if (file.size > maxBytes) {
      setErrorMsg('文件超过 15MB 轻量直传上限；大容量 WSI（.svs/.ndpi/.kfb）请拷入内网共享目录后走「本地目录扫描」通道。');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setErrorMsg('无法读取本地图像文件，请确认文件为有效 PNG / JPEG / WebP。');
        return;
      }
      setUploadFileName(file.name);
      setUploadFileBytes(file.size);
      setUploadDataUrl(dataUrl);

      const probe = new Image();
      probe.onload = () => {
        setUploadDims({ width: probe.naturalWidth, height: probe.naturalHeight });
      };
      probe.onerror = () => {
        setUploadDims(null);
      };
      probe.src = dataUrl;
    };
    reader.onerror = () => {
      setErrorMsg('本地文件读取失败，请重试。');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const parsedMpp = Number(mpp);
      const parsedOblique = Number(obliqueRatio);
      if (!Number.isFinite(parsedMpp) || parsedMpp <= 0) {
        throw new Error('MPP 物理像素比例尺须为正数（如 0.452 或 0.254 μm/px）。');
      }

      if (tab === 'watch_folder') {
        if (!selectedCandidate) {
          throw new Error('请先在入组目录中选择一张待登记的原片文件。');
        }
        const res = await registerInboxSlide({
          fileName: selectedCandidate.fileName,
          slide_uid: slideUid.trim(),
          animal_uid: animalUid.trim(),
          dataset_split: datasetSplit,
          category,
          specimen_label: specimenLabel.trim(),
          stain: stain.trim(),
          mpp: parsedMpp,
          oblique_axis_ratio: Number.isFinite(parsedOblique) ? parsedOblique : 1.08,
        });
        await onIngested(
          res.slide.slide_uid,
          `原片 ${res.slide.slide_uid}（${selectedCandidate.format}）已通过目录扫描登记至 EDEI Mode C，正在自动执行去标签脱敏、质控分级与 AI 预分析…`,
        );
        onClose();
      } else {
        if (!uploadDataUrl) {
          throw new Error('请先选择一张本地 PNG / JPEG / WebP 显微原片图像。');
        }
        const res = await uploadLightSlide({
          fileName: uploadFileName || 'microscopy.png',
          imageDataBase64: uploadDataUrl,
          pixel_width: uploadDims?.width,
          pixel_height: uploadDims?.height,
          slide_uid: slideUid.trim(),
          animal_uid: animalUid.trim(),
          dataset_split: datasetSplit,
          category,
          specimen_label: specimenLabel.trim(),
          stain: stain.trim(),
          mpp: parsedMpp,
          oblique_axis_ratio: Number.isFinite(parsedOblique) ? parsedOblique : 1.04,
        });
        await onIngested(
          res.slide.slide_uid,
          `轻量原片 ${res.slide.slide_uid} 已受控落盘至 EDEI 本地库并通过短时 HMAC 瓦片票据授权渲染。`,
        );
        onClose();
      }
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end" role="dialog" aria-modal="true" aria-label="导入病理原片">
      <div className="w-full max-w-xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">导入病理原片（本地安全入组）</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              原始影像与玻片标签全程留存在企业本地存储库，不经公网外流，入组自动完成防泄露校验与审计留痕。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-100"
            aria-label="关闭导入抽屉"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Channel Switcher Tabs */}
        <div className="px-5 border-b border-slate-200 flex items-center gap-6 bg-slate-50/70 shrink-0">
          <button
            type="button"
            onClick={() => handleTabSwitch('watch_folder')}
            className={`py-2.5 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 transition-colors ${
              tab === 'watch_folder'
                ? 'border-blue-700 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <FolderSearch className="w-3.5 h-3.5" />
            本地目录扫描（全切片主通道）
          </button>
          <button
            type="button"
            onClick={() => handleTabSwitch('light_upload')}
            className={`py-2.5 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 transition-colors ${
              tab === 'light_upload'
                ? 'border-blue-700 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <ImageUp className="w-3.5 h-3.5" />
            局部显微图直传（≤ 15MB）
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded text-rose-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
          )}

          {/* Channel-Specific Source Picker */}
          {tab === 'watch_folder' ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-slate-700 font-medium">
                  <HardDrive className="w-3.5 h-3.5 text-slate-500" />
                  <span>内网扫描仪共享目录 · 待入组原片</span>
                </div>
                <button
                  type="button"
                  onClick={() => loadInbox()}
                  disabled={inboxLoading}
                  className="inline-flex items-center gap-1 text-[11px] text-blue-700 hover:underline disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${inboxLoading ? 'animate-spin' : ''}`} />
                  重新扫描
                </button>
              </div>

              {inboxData && (
                <div
                  className="px-2.5 py-1.5 bg-slate-100 border border-slate-200 rounded text-[11px] text-slate-600 flex items-center justify-between gap-2"
                  title={`服务器监听目录：${inboxData.inboxDir}`}
                >
                  <span>已连接本地待入组接收目录（支持 .svs / .ndpi / .kfb / .mrxs / .sdpc）</span>
                  <span className="font-mono text-slate-500 shrink-0">{inboxData.candidates.length} 个待入组</span>
                </div>
              )}

              {inboxLoading ? (
                <div className="py-6 text-center text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  正在扫描本地待入组目录…
                </div>
              ) : inboxData && inboxData.candidates.length > 0 ? (
                <div className="space-y-2">
                  {inboxData.candidates.map((item) => {
                    const isSelected = selectedCandidate?.fileName === item.fileName;
                    return (
                      <button
                        key={item.fileName}
                        type="button"
                        onClick={() => applyCandidateDefaults(item)}
                        className={`w-full text-left p-3 rounded border transition-colors ${
                          isSelected
                            ? 'bg-blue-50/70 border-blue-600'
                            : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-slate-900 truncate">{item.fileName}</span>
                          <span className="font-mono tabular-nums text-[11px] text-slate-600 shrink-0">
                            {formatFileSize(item.sizeBytes)}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                          <span className="font-mono font-medium text-slate-800">{item.format}</span>
                          <span className="text-slate-300">·</span>
                          <span>
                            {item.requiresTranscode
                              ? '国产专有格式（入组自动转码标准化金字塔）'
                              : '标准 OpenSlide/libvips 瓦片直读'}
                          </span>
                          {item.simulated && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span className="text-blue-700 font-medium">模拟演示样例</span>
                            </>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="p-4 bg-slate-50 border border-dashed border-slate-300 rounded text-center text-slate-500 space-y-1">
                  <div>当前 inbox 目录暂无新的待入组 WSI 原片</div>
                  <div className="text-[11px]">
                    请由扫描工作站将 .svs / .ndpi / .kfb / .sdpc / .mrxs 原片拷入上述目录后点击「重新扫描」。
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <label className="block font-medium text-slate-700">
                选择本地显微 / 偏振光图像（支持 PNG / JPEG / WebP，≤ 15MB）
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => handleFileSelected(e.target.files?.[0] ?? null)}
                className="hidden"
              />
              <div
                onClick={() => fileInputRef.current?.click()}
                className="p-4 border border-dashed border-slate-300 hover:border-blue-500 rounded bg-slate-50/70 hover:bg-blue-50/30 cursor-pointer transition-colors"
              >
                {uploadDataUrl ? (
                  <div className="flex items-center gap-3">
                    <img
                      src={uploadDataUrl}
                      alt="待上传原片预览"
                      className="w-20 h-16 object-cover rounded border border-slate-200 bg-white shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="font-mono font-semibold text-slate-900 truncate">{uploadFileName}</div>
                      <div className="font-mono tabular-nums text-[11px] text-slate-600">
                        {formatFileSize(uploadFileBytes)}
                        {uploadDims ? ` · ${uploadDims.width} × ${uploadDims.height} px` : ''}
                      </div>
                      <div className="text-[11px] text-blue-700">点击重新选择其他局部显微图</div>
                    </div>
                  </div>
                ) : (
                  <div className="py-3 text-center space-y-1">
                    <ImageUp className="w-5 h-5 text-slate-400 mx-auto" />
                    <div className="text-slate-700 font-medium">点击选择本地脱敏显微图像</div>
                    <div className="text-[11px] text-slate-500">
                      服务端校验文件魔数并落盘至本地 Vault，前端通过 15 分钟短时 HMAC 票据访问
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* De-Identified Metadata Form */}
          <div className="pt-2 border-t border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900">脱敏样本信息登记</span>
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700">
                <ShieldCheck className="w-3.5 h-3.5" />
                自动校验隐私词与动物防交叉泄漏
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">切片编号 *</label>
                <input
                  type="text"
                  required
                  value={slideUid}
                  onChange={(e) => setSlideUid(e.target.value)}
                  placeholder="例如 POC-STN-005"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-600 mb-1">动物个体编号 *</label>
                <input
                  type="text"
                  required
                  value={animalUid}
                  onChange={(e) => setAnimalUid(e.target.value)}
                  placeholder="例如 ANM-PIG-019"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">所属数据集分集 *</label>
                <select
                  value={datasetSplit}
                  onChange={(e) => setDatasetSplit(e.target.value as DatasetSplit)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                >
                  <option value="BLIND_TEST">盲测隔离集（用于盲态验收）</option>
                  <option value="CALIBRATION">算法校准集（用于阈值标定）</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-600 mb-1">病理评价类别 *</label>
                <select
                  value={category}
                  onChange={(e) => handleCategoryChange(e.target.value as SlideCategory)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                >
                  {CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-slate-600 mb-1">脱敏样本说明（严禁含申办方/受试者/产品真名）*</label>
              <input
                type="text"
                required
                value={specimenLabel}
                onChange={(e) => setSpecimenLabel(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">染色方式</label>
                <input
                  type="text"
                  required
                  value={stain}
                  onChange={(e) => setStain(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-600 mb-1">MPP (μm/px) *</label>
                <input
                  type="number"
                  step="0.001"
                  min="0.05"
                  required
                  value={mpp}
                  onChange={(e) => setMpp(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono tabular-nums text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-600 mb-1">斜切长短轴比</label>
                <input
                  type="number"
                  step="0.01"
                  min="1.0"
                  max="3.0"
                  required
                  value={obliqueRatio}
                  onChange={(e) => setObliqueRatio(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono tabular-nums text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-[11px] text-slate-600 space-y-1">
              <div className="flex items-center gap-1.5 font-medium text-slate-800">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                入组自动化流水线（质控 → AI 预分析 → 专家复核）
              </div>
              <p className="leading-relaxed">
                提交后系统将自动剥离玻片二维码与标签图、校验动物跨集隔离、生成防篡改审计记录并启动 AI 轮廓预分析，完成后即可在主视口直接阅片复核。
              </p>
            </div>
          </div>
        </form>

        {/* Footer Actions */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded"
          >
            取消
          </button>
          <button
            type="button"
            disabled={submitting || (tab === 'watch_folder' && !selectedCandidate) || (tab === 'light_upload' && !uploadDataUrl)}
            onClick={(e) => handleSubmit(e)}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded transition-colors disabled:opacity-45"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {tab === 'watch_folder' ? '登记入组并启动预分析' : '受控上传并入组复核'}
          </button>
        </div>
      </div>
    </div>
  );
};
