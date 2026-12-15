import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  ArpaEvaluation,
  ArpaThresholds,
  RadarState,
  RadarTarget,
  TargetKind,
} from '../types/radar';
import { normalizeAngle } from '../engine/arpa';

interface TargetArpaPanelProps {
  currentState: RadarState;
  targets: RadarTarget[];
  arpaMap: Record<string, ArpaEvaluation>;
  thresholds: ArpaThresholds;
  onChangeThresholds: (next: ArpaThresholds) => void;
  onAddTarget: (target: Omit<RadarTarget, 'detectedInS2' | 'plottedInS3' | 'measuredDistanceNm' | 'measuredBearingDeg' | 'lastSweptAngle' | 'lastEchoTimestamp' | 'trail'>) => void;
  onRemoveTarget: (id: string) => void;
  onClearTargets: () => void;
  onLoadPreset: (preset: 'single' | 'multi' | 'clutter') => void;
}

export function TargetArpaPanel({
  currentState,
  targets,
  arpaMap,
  thresholds,
  onChangeThresholds,
  onAddTarget,
  onRemoveTarget,
  onClearTargets,
  onLoadPreset,
}: TargetArpaPanelProps) {
  const [kind, setKind] = useState<TargetKind>('moving');
  const [name, setName] = useState('MV Vega');
  const [distanceNm, setDistanceNm] = useState(5.5);
  const [bearingDeg, setBearingDeg] = useState(65);
  const [speedKnots, setSpeedKnots] = useState(14);
  const [courseDeg, setCourseDeg] = useState(245);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const prefix = kind === 'clutter' ? 'CLUTTER' : kind === 'stationary' ? 'BUOY' : 'TGT';
    const nextNum = targets.length + 1;
    const id = `${prefix}-${nextNum.toString().padStart(2, '0')}`;
    onAddTarget({
      id,
      name: name.trim() || id,
      kind,
      distanceNm: Math.max(0.4, Math.min(24, Number(distanceNm) || 3)),
      bearingDeg: normalizeAngle(Number(bearingDeg) || 0),
      speedKnots: kind === 'moving' ? Math.max(0, Math.min(45, Number(speedKnots) || 0)) : 0,
      courseDeg: kind === 'moving' ? normalizeAngle(Number(courseDeg) || 0) : 0,
    });
  };

  return (
    <section className="rounded-lg border border-[#1C2D47] bg-[#0B1424] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#17263D] pb-2">
        <div>
          <h2 className="font-display text-sm font-semibold tracking-wide text-slate-100">
            Target Simulation &amp; ARPA Collision Risk
          </h2>
          <p className="text-[11px] text-slate-400">
            Simulated Ground Truth vs Radar-Measured Output (updated in S2/S3)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onLoadPreset('single')}
            className="rounded border border-[#243B5E] bg-[#070E1A] px-2 py-1 text-[11px] text-slate-300 hover:bg-[#112038]"
          >
            Single Vessel
          </button>
          <button
            type="button"
            onClick={() => onLoadPreset('multi')}
            className="rounded border border-[#243B5E] bg-[#070E1A] px-2 py-1 text-[11px] text-slate-300 hover:bg-[#112038]"
          >
            Multi-Ship + Buoy
          </button>
          <button
            type="button"
            onClick={() => onLoadPreset('clutter')}
            className="rounded border border-[#243B5E] bg-[#070E1A] px-2 py-1 text-[11px] text-slate-300 hover:bg-[#112038]"
          >
            Noise / Clutter
          </button>
          <button
            type="button"
            onClick={onClearTargets}
            className="rounded border border-rose-500/30 bg-rose-950/20 px-2 py-1 text-[11px] text-rose-300 hover:bg-rose-950/40"
          >
            Clear
          </button>
        </div>
      </div>

      {/* ARPA Safety Threshold Configuration */}
      <div className="mb-3 grid grid-cols-2 gap-2 rounded border border-[#17263D] bg-[#070E1A] p-2.5">
        <label className="flex flex-col gap-1 text-[11px] text-slate-400">
          <span>Min Safe CPA (NM)</span>
          <input
            type="number"
            min={0.2}
            max={5}
            step={0.1}
            value={thresholds.minSafeCpaNm}
            onChange={(e) =>
              onChangeThresholds({
                ...thresholds,
                minSafeCpaNm: Math.max(0.2, Math.min(5, Number(e.target.value) || 0.5)),
              })
            }
            className="rounded border border-[#243B5E] bg-[#0B1424] px-2 py-1 font-mono text-xs text-cyan-200 focus:border-cyan-500 focus:outline-none"
          />
        </label>
        <label className="flex flex-col gap-1 text-[11px] text-slate-400">
          <span>Warning TCPA (min)</span>
          <input
            type="number"
            min={1}
            max={60}
            step={1}
            value={thresholds.warnTcpaMin}
            onChange={(e) =>
              onChangeThresholds({
                ...thresholds,
                warnTcpaMin: Math.max(1, Math.min(60, Number(e.target.value) || 5)),
              })
            }
            className="rounded border border-[#243B5E] bg-[#0B1424] px-2 py-1 font-mono text-xs text-cyan-200 focus:border-cyan-500 focus:outline-none"
          />
        </label>
      </div>

      {/* Add Custom Target / Clutter Form */}
      <form
        onSubmit={handleSubmit}
        className="mb-3 grid grid-cols-2 gap-2 rounded border border-[#17263D] bg-[#070E1A] p-2.5 sm:grid-cols-3"
      >
        <label className="flex flex-col gap-1 text-[11px] text-slate-400">
          <span>Target Type</span>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as TargetKind)}
            className="rounded border border-[#243B5E] bg-[#0B1424] px-2 py-1 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
          >
            <option value="moving">Moving Vessel</option>
            <option value="stationary">Stationary Target</option>
            <option value="clutter">Noise / Clutter</option>
          </select>
        </label>

        <label className="flex flex-col gap-1 text-[11px] text-slate-400">
          <span>Label</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={24}
            className="rounded border border-[#243B5E] bg-[#0B1424] px-2 py-1 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1 text-[11px] text-slate-400">
          <span>Range (NM)</span>
          <input
            type="number"
            min={0.5}
            max={24}
            step={0.2}
            value={distanceNm}
            onChange={(e) => setDistanceNm(Number(e.target.value))}
            className="rounded border border-[#243B5E] bg-[#0B1424] px-2 py-1 font-mono text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1 text-[11px] text-slate-400">
          <span>Bearing (°)</span>
          <input
            type="number"
            min={0}
            max={359}
            step={5}
            value={bearingDeg}
            onChange={(e) => setBearingDeg(Number(e.target.value))}
            className="rounded border border-[#243B5E] bg-[#0B1424] px-2 py-1 font-mono text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1 text-[11px] text-slate-400">
          <span>Speed (kn)</span>
          <input
            type="number"
            min={0}
            max={40}
            step={1}
            disabled={kind !== 'moving'}
            value={kind === 'moving' ? speedKnots : 0}
            onChange={(e) => setSpeedKnots(Number(e.target.value))}
            className="rounded border border-[#243B5E] bg-[#0B1424] px-2 py-1 font-mono text-xs text-slate-100 disabled:opacity-40 focus:border-cyan-500 focus:outline-none"
          />
        </label>

        <div className="flex items-end gap-1.5">
          <label className="flex flex-1 flex-col gap-1 text-[11px] text-slate-400">
            <span>Course (°)</span>
            <input
              type="number"
              min={0}
              max={359}
              step={5}
              disabled={kind !== 'moving'}
              value={kind === 'moving' ? courseDeg : 0}
              onChange={(e) => setCourseDeg(Number(e.target.value))}
              className="w-full rounded border border-[#243B5E] bg-[#0B1424] px-2 py-1 font-mono text-xs text-slate-100 disabled:opacity-40 focus:border-cyan-500 focus:outline-none"
            />
          </label>
          <button
            type="submit"
            title="Add target to maritime environment"
            className="inline-flex items-center gap-1 rounded bg-cyan-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add</span>
          </button>
        </div>
      </form>

      {/* Target & ARPA Information Table */}
      <div className="overflow-x-auto">
        {targets.length === 0 ? (
          <div className="rounded border border-dashed border-[#1E3250] bg-[#070E1A] py-5 text-center text-xs text-slate-400">
            Clear maritime sector (no simulated targets or clutter). Radar remains in S1 scanning (E = 0).
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-[11px]">
            <thead>
              <tr className="border-b border-[#17263D] font-mono text-[10px] uppercase text-slate-400">
                <th className="py-1.5 pr-2">ID</th>
                <th className="py-1.5 px-1.5">Sim Truth</th>
                <th className="py-1.5 px-1.5">Radar Meas</th>
                <th className="py-1.5 px-1.5">CPA / TCPA</th>
                <th className="py-1.5 px-1.5">Risk</th>
                <th className="py-1.5 pl-1 text-right">Del</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#132036] font-mono">
              {targets.map((t) => {
                const arpa = arpaMap[t.id];
                const isDanger = Boolean(arpa?.isCollisionRisk && t.plottedInS3);
                const radarStatus =
                  t.kind === 'clutter'
                    ? t.detectedInS2 && currentState === 'S2'
                      ? 'NOISE RX'
                      : 'REJECTED'
                    : t.plottedInS3 && t.measuredDistanceNm !== null
                      ? `${t.measuredDistanceNm.toFixed(2)}NM / ${t.measuredBearingDeg?.toFixed(0).padStart(3, '0')}°`
                      : t.detectedInS2 && currentState === 'S2'
                        ? 'PROCESSING'
                        : 'UNSCANNED';

                return (
                  <tr
                    key={t.id}
                    className={
                      isDanger ? 'bg-rose-950/35 text-rose-100' : 'hover:bg-[#0F1B30]/60'
                    }
                  >
                    <td className="py-2 pr-2">
                      <div className="font-semibold text-slate-100">{t.id}</div>
                      <div className="font-sans text-[10px] text-slate-400">{t.kind}</div>
                    </td>
                    <td className="py-2 px-1.5 text-slate-300 whitespace-nowrap">
                      <div>
                        {t.distanceNm.toFixed(2)}NM · {t.bearingDeg.toFixed(0).padStart(3, '0')}°
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {t.kind === 'moving' ? `${t.speedKnots}kn @ ${t.courseDeg}°` : '0kn'}
                      </div>
                    </td>
                    <td className="py-2 px-1.5 whitespace-nowrap">
                      <span
                        className={
                          t.plottedInS3
                            ? 'text-emerald-300'
                            : t.detectedInS2
                              ? 'text-amber-300'
                              : 'text-slate-500'
                        }
                      >
                        {radarStatus}
                      </span>
                    </td>
                    <td className="py-2 px-1.5 whitespace-nowrap">
                      {t.kind === 'clutter' ? (
                        <span className="text-slate-500">—</span>
                      ) : !t.plottedInS3 ? (
                        <span className="text-slate-500">Wait S3</span>
                      ) : arpa ? (
                        <div>
                          <div className={isDanger ? 'text-rose-300 font-semibold' : 'text-slate-200'}>
                            CPA {arpa.cpaNm.toFixed(2)}NM
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {arpa.isClosing
                              ? `TCPA ${arpa.tcpaMin.toFixed(1)}m`
                              : 'Opening'}
                          </div>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2 px-1.5 whitespace-nowrap font-semibold">
                      {t.kind === 'clutter' ? (
                        <span className="text-amber-400">CLUTTER</span>
                      ) : !t.plottedInS3 ? (
                        <span className="text-slate-500">PENDING</span>
                      ) : isDanger ? (
                        <span className="text-rose-400">▲ WARNING</span>
                      ) : (
                        <span className="text-emerald-400">● SAFE</span>
                      )}
                    </td>
                    <td className="py-2 pl-1 text-right">
                      <button
                        type="button"
                        onClick={() => onRemoveTarget(t.id)}
                        aria-label={`Remove ${t.id}`}
                        className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
