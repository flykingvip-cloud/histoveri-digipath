import React, { useEffect, useState } from 'react';
import { AlertTriangle, Clock, ShieldCheck, X } from 'lucide-react';
import {
  formatEntityZh,
  formatReasonShortZh,
} from '../client/clinical-labels';
import {
  formatEntityZh,
  formatReasonShortZh,
} from '../client/clinical-labels';
import {
  REASON_CODE_DICTIONARY,
  type CollagenMetricRow,
  type ReasonCode,
  type SlideManifestRow,
  type StentMetricRow,
} from '../shared/types';

interface AdjudicationModalProps {
  open: boolean;
  slide: SlideManifestRow;
  stentEntity: StentMetricRow | null;
  collagenEntity: CollagenMetricRow | null;
  elapsedReviewSec: number;
  onClose: () => void;
  onSubmit: (payload: {
    entity_id: string;
    changes: Record<string, unknown>;
    reason_code: ReasonCode;
    comment: string;
    review_sec: number;
  }) => Promise<void>;
}

export const AdjudicationModal: React.FC<AdjudicationModalProps> = ({
  open,
  slide,
  stentEntity,
  collagenEntity,
  elapsedReviewSec,
  onClose,
  onSubmit,
}) => {
  const [thrombusFlag, setThrombusFlag] = useState(false);
  const [uncoveredFlag, setUncoveredFlag] = useState(false);
  const [eelPenFlag, setEelPenFlag] = useState(false);
  const [injuryScore, setInjuryScore] = useState(0);
  const [inflScore, setInflScore] = useState(0);

  const [necrosisFlag, setNecrosisFlag] = useState(false);
  const [lnParticleFlag, setLnParticleFlag] = useState(false);
  const [macrophageScore, setMacrophageScore] = useState(1);
  const [giantCellScore, setGiantCellScore] = useState(1);

  const [reasonCode, setReasonCode] = useState<ReasonCode | ''>('');
  const [comment, setComment] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setComment('');
    if (stentEntity) {
      // Pre-fill sensible adjudication defaults for S07 false-positive demo while allowing expert to adjust freely
      setThrombusFlag(stentEntity.strut_id === 'S07' ? false : stentEntity.thrombus_flag);
      setUncoveredFlag(stentEntity.strut_id === 'S07' ? false : stentEntity.uncovered_flag);
      setEelPenFlag(stentEntity.eel_penetration_flag);
      setInjuryScore(stentEntity.strut_id === 'S07' ? 0 : stentEntity.schwartz_injury_score);
      setInflScore(stentEntity.strut_id === 'S07' ? 1 : stentEntity.inflammation_score);
      setReasonCode(stentEntity.strut_id === 'S07' ? 'R03_POSTMORTEM_CLOT' : '');
    } else if (collagenEntity) {
      setNecrosisFlag(collagenEntity.necrosis_flag);
      setLnParticleFlag(collagenEntity.lymph_node_particle_flag);
      setMacrophageScore(collagenEntity.macrophage_score);
      setGiantCellScore(collagenEntity.giant_cell_score);
      setReasonCode(collagenEntity.lymph_node_particle_flag ? 'R09_FOREIGN_PARTICLE_CONFIRMED' : '');
    }
  }, [open, stentEntity, collagenEntity]);

  if (!open || (!stentEntity && !collagenEntity)) return null;

  const entityId = stentEntity ? stentEntity.strut_id : collagenEntity!.roi_id;
  const savedPct = Math.max(
    0,
    Math.round(((slide.manual_baseline_sec - Math.max(elapsedReviewSec, 15)) / slide.manual_baseline_sec) * 100),
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reasonCode) {
      setErrorMsg('合规强护栏：执行改判操作必须选择有效原因码（R01–R10 / R99）。');
      return;
    }
    if (reasonCode === 'R99_OTHER_SPECIFIED' && comment.trim().length < 4) {
      setErrorMsg('选择 R99 时请在备注中填写不少于 4 字的具体临床原因。');
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      const changes = stentEntity
        ? {
            thrombus_flag: thrombusFlag,
            uncovered_flag: uncoveredFlag,
            eel_penetration_flag: eelPenFlag,
            schwartz_injury_score: injuryScore,
            inflammation_score: inflScore,
          }
        : {
            necrosis_flag: necrosisFlag,
            lymph_node_particle_flag: lnParticleFlag,
            macrophage_score: macrophageScore,
            giant_cell_score: giantCellScore,
          };

      await onSubmit({
        entity_id: entityId,
        changes,
        reason_code: reasonCode,
        comment: comment.trim(),
        review_sec: Math.max(12, elapsedReviewSec),
      });
      onClose();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-md shadow-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-slate-50 border-b border-slate-200">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              专家复核改判 · {slide.slide_uid} · {formatEntityZh(entityId)}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              原始 AI 预判将永久保留只读快照，保存改判后自动写入防篡改审计记录
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-200/70"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4">
          {/* Efficiency comparison strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded text-xs">
            <div className="flex items-center gap-2 text-slate-700">
              <Clock className="w-4 h-4 text-blue-600 shrink-0" />
              <span>
                本次视野复核计时：<strong className="font-mono tabular-nums text-slate-900">{elapsedReviewSec}s</strong>
              </span>
            </div>
            <div className="font-mono tabular-nums text-slate-600">
              纯人工估时参考 {slide.manual_baseline_sec}s · AI 辅助提效约{' '}
              <span className="text-emerald-700 font-semibold">{savedPct}%</span>
            </div>
          </div>

          {/* Entity-specific adjudication fields */}
          {stentEntity ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="p-3 border border-slate-200 rounded bg-white">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                  <span>血栓判定</span>
                  <span>
                    AI 预判：{stentEntity.ai_raw_snapshot.thrombus_flag ? '阳性' : '阴性'}
                  </span>
                </div>
                <div className="flex gap-2">
                  {[true, false].map((val) => (
                    <button
                      key={String(val)}
                      type="button"
                      onClick={() => setThrombusFlag(val)}
                      className={`flex-1 py-1.5 text-xs font-medium rounded border transition-colors ${
                        thrombusFlag === val
                          ? val
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {val ? '血栓阳性' : '排除血栓'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3 border border-slate-200 rounded bg-white">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                  <span>裸丝未覆盖判定</span>
                  <span>
                    AI 预判：{stentEntity.ai_raw_snapshot.uncovered_flag ? '未覆盖' : '已覆盖'}
                  </span>
                </div>
                <div className="flex gap-2">
                  {[true, false].map((val) => (
                    <button
                      key={String(val)}
                      type="button"
                      onClick={() => setUncoveredFlag(val)}
                      className={`flex-1 py-1.5 text-xs font-medium rounded border transition-colors ${
                        uncoveredFlag === val
                          ? val
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {val ? '未覆盖（裸丝）' : '内膜已覆盖'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3 border border-slate-200 rounded bg-white">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                  <span>Schwartz 损伤评分 (0–3)</span>
                  <span className="font-mono tabular-nums">AI 预判：{stentEntity.ai_raw_snapshot.schwartz_injury_score} 级</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[0, 1, 2, 3].map((score) => (
                    <button
                      key={score}
                      type="button"
                      onClick={() => setInjuryScore(score)}
                      className={`py-1.5 text-xs font-mono font-semibold rounded border transition-colors ${
                        injuryScore === score
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {score} 级
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3 border border-slate-200 rounded bg-white">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                  <span>支架周围炎症评分 (0–3)</span>
                  <span className="font-mono tabular-nums">AI 预判：{stentEntity.ai_raw_snapshot.inflammation_score} 级</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[0, 1, 2, 3].map((score) => (
                    <button
                      key={score}
                      type="button"
                      onClick={() => setInflScore(score)}
                      className={`py-1.5 text-xs font-mono font-semibold rounded border transition-colors ${
                        inflScore === score
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {score} 级
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="p-3 border border-slate-200 rounded bg-white">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                  <span>引流淋巴结可疑颗粒</span>
                  <span>
                    AI 预判：{collagenEntity!.ai_raw_snapshot.lymph_node_particle_flag ? '发现颗粒' : '无颗粒'}
                  </span>
                </div>
                <div className="flex gap-2">
                  {[true, false].map((val) => (
                    <button
                      key={String(val)}
                      type="button"
                      onClick={() => setLnParticleFlag(val)}
                      className={`flex-1 py-1.5 text-xs font-medium rounded border transition-colors ${
                        lnParticleFlag === val
                          ? val
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {val ? '确认存在颗粒' : '排除（伪影）'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3 border border-slate-200 rounded bg-white">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                  <span>局部组织坏死判定</span>
                  <span>
                    AI 预判：{collagenEntity!.ai_raw_snapshot.necrosis_flag ? '坏死阳性' : '无坏死'}
                  </span>
                </div>
                <div className="flex gap-2">
                  {[true, false].map((val) => (
                    <button
                      key={String(val)}
                      type="button"
                      onClick={() => setNecrosisFlag(val)}
                      className={`flex-1 py-1.5 text-xs font-medium rounded border transition-colors ${
                        necrosisFlag === val
                          ? val
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {val ? '坏死阳性' : '无组织坏死'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3 border border-slate-200 rounded bg-white">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                  <span>巨噬细胞评分 (0–4)</span>
                  <span className="font-mono tabular-nums">AI 预判：{collagenEntity!.ai_raw_snapshot.macrophage_score} 级</span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {[0, 1, 2, 3, 4].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setMacrophageScore(s)}
                      className={`py-1.5 text-xs font-mono font-semibold rounded border ${
                        macrophageScore === s
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3 border border-slate-200 rounded bg-white">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                  <span>多核巨细胞评分 (0–4)</span>
                  <span className="font-mono tabular-nums">AI 预判：{collagenEntity!.ai_raw_snapshot.giant_cell_score} 级</span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {[0, 1, 2, 3, 4].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setGiantCellScore(s)}
                      className={`py-1.5 text-xs font-mono font-semibold rounded border ${
                        giantCellScore === s
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Mandatory Reason Code Dropdown */}
          <div>
            <label className="block text-xs font-semibold text-slate-800 mb-1.5">
              强制改判原因码 (R01–R10 / R99 必选) <span className="text-rose-600">*</span>
            </label>
            <select
              value={reasonCode}
              onChange={(e) => setReasonCode(e.target.value as ReasonCode | '')}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="">-- 请选择改判原因 --</option>
              {REASON_CODE_DICTIONARY.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.labelZh}
                </option>
              ))}
            </select>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {(stentEntity
                ? (['R03_POSTMORTEM_CLOT', 'R02_STRUT_HALO_SEPARATION', 'R01_ARTIFACT_FALSE_POS'] as ReasonCode[])
                : (['R09_FOREIGN_PARTICLE_CONFIRMED', 'R01_ARTIFACT_FALSE_POS', 'R07_CELL_CLASS_MISASSIGN'] as ReasonCode[])
              ).map((quick) => (
                <button
                  key={quick}
                  type="button"
                  onClick={() => setReasonCode(quick)}
                  title={`规范原因编码：${quick}`}
                  className={`px-2.5 py-1 text-[11px] rounded border transition-colors ${
                    reasonCode === quick
                      ? 'bg-blue-50 border-blue-600 text-blue-800 font-semibold'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {formatReasonShortZh(quick)}
                </button>
              ))}
            </div>
          </div>

          {/* Clinical Adjudication Note */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              专家复核形态学备注（去标识化，不含甲方/委托方隐私）
            </label>
            <textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={
                stentEntity?.strut_id === 'S07'
                  ? '例如：高倍镜下见游离红细胞团块且无血小板-纤维素交联机化，伴树脂收缩暗晕，判定为死后凝血块与脱丝伪影。'
                  : '请输入形态学依据或复核说明...'
              }
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 p-3 bg-rose-50 border border-rose-200 rounded text-xs text-rose-800">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4" />
              {submitting ? '正在计算哈希链并保存...' : '保存改判并写入审计链'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
