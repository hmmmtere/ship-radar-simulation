import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Compass, Eye, EyeOff } from 'lucide-react';
import {
  ArpaEvaluation,
  OwnShipState,
  RadarState,
  RadarTarget,
} from '../types/radar';
import { normalizeAngle, polarToCartesianNm } from '../engine/arpa';

interface RadarDisplayProps {
  currentState: RadarState;
  sweepAngleDeg: number;
  rangeNm: number;
  onRangeChange: (range: number) => void;
  ownShip: OwnShipState;
  onOwnShipChange: (next: OwnShipState) => void;
  targets: RadarTarget[];
  arpaMap: Record<string, ArpaEvaluation>;
  collisionAlarmActive: boolean;
  lastRejectedNoiseAt: number | null;
}

const RANGE_OPTIONS = [3, 6, 12, 24];
const CARDINAL_BEARINGS = [0, 45, 90, 135, 180, 225, 270, 315];

export function RadarDisplay({
  currentState,
  sweepAngleDeg,
  rangeNm,
  onRangeChange,
  ownShip,
  onOwnShipChange,
  targets,
  arpaMap,
  collisionAlarmActive,
  lastRejectedNoiseAt,
}: RadarDisplayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [showTruthOverlay, setShowTruthOverlay] = useState(true);
  const [cursorPolar, setCursorPolar] = useState<{
    distanceNm: number;
    bearingDeg: number;
  } | null>(null);

  // Render PPI radar screen
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const size = 500;
    if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
      canvas.width = size * dpr;
      canvas.height = size * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    const cx = size / 2;
    const cy = size / 2;
    const radius = 212;

    // Clear canvas
    ctx.clearRect(0, 0, size, size);

    // Outer scope bezel glow
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 12, 0, Math.PI * 2);
    ctx.fillStyle = '#040912';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = currentState === 'S0' ? '#17253B' : '#1E3A5F';
    ctx.stroke();

    // Inner radar background
    const bgGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, radius);
    if (currentState === 'S0') {
      bgGrad.addColorStop(0, '#07101C');
      bgGrad.addColorStop(1, '#03070E');
    } else {
      bgGrad.addColorStop(0, '#091A2B');
      bgGrad.addColorStop(0.7, '#061220');
      bgGrad.addColorStop(1, '#030A14');
    }
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = bgGrad;
    ctx.fill();

    // Range rings (4 concentric circles)
    const ringCount = 4;
    for (let i = 1; i <= ringCount; i++) {
      const r = (radius / ringCount) * i;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle =
        currentState === 'S0' ? 'rgba(30, 58, 95, 0.35)' : 'rgba(6, 182, 212, 0.22)';
      ctx.lineWidth = i === ringCount ? 1.5 : 1;
      ctx.stroke();

      // Range ring labels along 0°/45° offset
      const ringDist = ((rangeNm / ringCount) * i).toFixed(rangeNm <= 3 ? 2 : 1);
      ctx.fillStyle = currentState === 'S0' ? '#475569' : '#67E8F9';
      ctx.font = '500 10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${ringDist} NM`, cx + 4, cy - r + 12);
    }

    // Azimuth radial lines (every 45°)
    CARDINAL_BEARINGS.forEach((deg) => {
      const rad = ((deg - 90) * Math.PI) / 180;
      const x2 = cx + Math.cos(rad) * radius;
      const y2 = cy + Math.sin(rad) * radius;

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle =
        currentState === 'S0' ? 'rgba(30, 58, 95, 0.28)' : 'rgba(6, 182, 212, 0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Outer bearing labels
      const lx = cx + Math.cos(rad) * (radius + 22);
      const ly = cy + Math.sin(rad) * (radius + 22);
      ctx.fillStyle = deg === 0 ? '#22D3EE' : '#94A3B8';
      ctx.font = '600 11px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${deg.toString().padStart(3, '0')}°`, lx, ly);
    });

    // Compass tick marks around outer circumference (every 5° / 15°)
    for (let deg = 0; deg < 360; deg += 5) {
      const rad = ((deg - 90) * Math.PI) / 180;
      const isMajor = deg % 15 === 0;
      const tickLen = isMajor ? 7 : 3.5;
      const x1 = cx + Math.cos(rad) * (radius - tickLen);
      const y1 = cy + Math.sin(rad) * (radius - tickLen);
      const x2 = cx + Math.cos(rad) * radius;
      const y2 = cy + Math.sin(rad) * radius;

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = isMajor ? 'rgba(103, 232, 249, 0.45)' : 'rgba(103, 232, 249, 0.2)';
      ctx.lineWidth = isMajor ? 1.2 : 0.8;
      ctx.stroke();
    }

    // Clip dynamic radar sweep & targets inside circular scope
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    // Radar sweep phosphor wedge + scanning line
    // Sweeps actively in S1; shows frozen beam position in S2/S3; hidden in S0
    if (currentState !== 'S0') {
      const sweepRad = ((sweepAngleDeg - 90) * Math.PI) / 180;
      const trailSpan = (52 * Math.PI) / 180;
      const wedgeSteps = 22;

      if (currentState === 'S1') {
        for (let s = 0; s < wedgeSteps; s++) {
          const frac0 = s / wedgeSteps;
          const frac1 = (s + 1) / wedgeSteps;
          const a0 = sweepRad - trailSpan * (1 - frac0);
          const a1 = sweepRad - trailSpan * (1 - frac1);
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, radius, a0, a1);
          ctx.closePath();
          ctx.fillStyle = `rgba(6, 182, 212, ${0.22 * frac1 * frac1})`;
          ctx.fill();
        }
      }

      // Rotating / paused scanning beam line
      const beamX = cx + Math.cos(sweepRad) * radius;
      const beamY = cy + Math.sin(sweepRad) * radius;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(beamX, beamY);
      ctx.strokeStyle =
        currentState === 'S1'
          ? '#22D3EE'
          : currentState === 'S2'
            ? 'rgba(245, 158, 11, 0.65)'
            : 'rgba(16, 185, 129, 0.45)';
      ctx.lineWidth = currentState === 'S1' ? 2 : 1.25;
      ctx.stroke();
    }

    // Own ship heading vector line
    const ownHeadingRad = ((ownShip.courseDeg - 90) * Math.PI) / 180;
    ctx.beginPath();
    ctx.setLineDash([4, 4]);
    ctx.moveTo(cx, cy);
    ctx.lineTo(
      cx + Math.cos(ownHeadingRad) * Math.min(radius, 54),
      cy + Math.sin(ownHeadingRad) * Math.min(radius, 54)
    );
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);

    const scalePxPerNm = radius / rangeNm;

    // Render targets
    targets.forEach((target) => {
      const truthPos = polarToCartesianNm(target.distanceNm, target.bearingDeg);
      const truthPxX = cx + truthPos.xNm * scalePxPerNm;
      const truthPxY = cy - truthPos.yNm * scalePxPerNm;

      // 1. Optional simulated ground-truth marker (clearly distinct hollow crosshair)
      if (showTruthOverlay && currentState !== 'S0') {
        ctx.save();
        ctx.strokeStyle =
          target.kind === 'clutter'
            ? 'rgba(245, 158, 11, 0.35)'
            : 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(truthPxX - 5, truthPxY);
        ctx.lineTo(truthPxX + 5, truthPxY);
        ctx.moveTo(truthPxX, truthPxY - 5);
        ctx.lineTo(truthPxX, truthPxY + 5);
        ctx.stroke();
        ctx.restore();
      }

      // Skip radar-processed blips in S0
      if (currentState === 'S0') return;

      // 2. Echo detected in S2 (pending validation) -> Amber processing pulse
      if (currentState === 'S2' && target.detectedInS2) {
        ctx.beginPath();
        ctx.arc(truthPxX, truthPxY, 9, 0, Math.PI * 2);
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(truthPxX, truthPxY, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#FBBF24';
        ctx.fill();

        ctx.fillStyle = '#FCD34D';
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`ECHO:${target.id}`, truthPxX + 11, truthPxY - 4);
      }

      // 3. Validated & Plotted target blip (appears in S3 and remains visible across scan cycles)
      if (target.plottedInS3 && target.measuredDistanceNm !== null && target.measuredBearingDeg !== null) {
        const measPos = polarToCartesianNm(
          target.measuredDistanceNm,
          target.measuredBearingDeg
        );
        const px = cx + measPos.xNm * scalePxPerNm;
        const py = cy - measPos.yNm * scalePxPerNm;
        const arpa = arpaMap[target.id];
        const isDanger = Boolean(arpa?.isCollisionRisk);

        // Target trail history
        if (target.trail.length > 1) {
          target.trail.forEach((pt, idx) => {
            const tx = cx + pt.xNm * scalePxPerNm;
            const ty = cy - pt.yNm * scalePxPerNm;
            const alpha = ((idx + 1) / target.trail.length) * 0.55;
            ctx.beginPath();
            ctx.arc(tx, ty, 1.8, 0, Math.PI * 2);
            ctx.fillStyle = isDanger
              ? `rgba(239, 68, 68, ${alpha})`
              : `rgba(16, 185, 129, ${alpha})`;
            ctx.fill();
          });
        }

        // Velocity / course vector arrow for moving targets
        if (target.kind === 'moving' && target.speedKnots > 0) {
          const vecLenPx = Math.min(46, Math.max(14, target.speedKnots * 1.9));
          const cRad = ((target.courseDeg - 90) * Math.PI) / 180;
          const vx = px + Math.cos(cRad) * vecLenPx;
          const vy = py + Math.sin(cRad) * vecLenPx;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(vx, vy);
          ctx.strokeStyle = isDanger ? '#F87171' : '#34D399';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }

        // CPA warning bracket
        if (isDanger) {
          ctx.beginPath();
          ctx.arc(px, py, 11, 0, Math.PI * 2);
          ctx.strokeStyle = '#EF4444';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }

        // Primary phosphor blip
        ctx.beginPath();
        ctx.arc(px, py, target.kind === 'stationary' ? 4 : 4.8, 0, Math.PI * 2);
        ctx.fillStyle = isDanger ? '#EF4444' : '#10B981';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(px, py, 7.5, 0, Math.PI * 2);
        ctx.strokeStyle = isDanger
          ? 'rgba(239, 68, 68, 0.55)'
          : 'rgba(16, 185, 129, 0.45)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Target ID & range label
        ctx.fillStyle = isDanger ? '#FCA5A5' : '#6EE7B7';
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(
          `${target.id} ${target.measuredDistanceNm.toFixed(1)}NM`,
          px + 10,
          py + 3
        );
      }
    });

    // Own Ship Center Marker
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((ownShip.courseDeg * Math.PI) / 180);
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fillStyle = currentState === 'S0' ? '#64748B' : '#22D3EE';
    ctx.fill();
    ctx.restore();

    ctx.restore(); // End clip

    // Standby center notice if S0
    if (currentState === 'S0') {
      ctx.fillStyle = 'rgba(6, 11, 20, 0.72)';
      ctx.fillRect(cx - 108, cy + 20, 216, 36);
      ctx.strokeStyle = '#1E3250';
      ctx.strokeRect(cx - 108, cy + 20, 216, 36);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 11px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('STANDBY · TRANSMITTER OFF', cx, cy + 42);
    }

    ctx.restore();
  }, [
    currentState,
    sweepAngleDeg,
    rangeNm,
    ownShip.courseDeg,
    targets,
    arpaMap,
    showTruthOverlay,
  ]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = 500 / rect.width;
    const scaleY = 500 / rect.height;
    const mx = (e.clientX - rect.left) * scaleX - 250;
    const my = 250 - (e.clientY - rect.top) * scaleY;
    const radius = 212;
    const distPx = Math.hypot(mx, my);
    if (distPx > radius) {
      setCursorPolar(null);
      return;
    }
    const distanceNm = (distPx / radius) * rangeNm;
    const bearingDeg = normalizeAngle((Math.atan2(mx, my) * 180) / Math.PI);
    setCursorPolar({ distanceNm, bearingDeg });
  };

  const pipelineStep =
    currentState === 'S0'
      ? 0
      : currentState === 'S1'
        ? 1
        : currentState === 'S2'
          ? 4
          : 6;

  const noiseRejectedRecently =
    lastRejectedNoiseAt !== null && Date.now() - lastRejectedNoiseAt < 3500;

  return (
    <section className="flex flex-col rounded-lg border border-[#1C2D47] bg-[#0B1424] p-4">
      {/* Header Row */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#17263D] pb-2.5">
        <div>
          <h2 className="font-display text-base font-semibold tracking-wide text-slate-100">
            Plan Position Indicator (PPI) Radar Scope
          </h2>
          <p className="text-xs text-slate-400">
            Sweep rotates strictly in S1 · Echoes appear in S2 · ARPA blips persist in S3
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Range Scale Selector */}
          <div className="flex items-center gap-1 rounded border border-[#1C2D47] bg-[#060B14] p-0.5">
            {RANGE_OPTIONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onRangeChange(r)}
                className={`px-2 py-1 text-[11px] font-mono rounded transition-colors ${
                  rangeNm === r
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {r} NM
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowTruthOverlay((prev) => !prev)}
            title="Toggle simulated ground-truth position crosshairs vs radar-measured blips"
            className="inline-flex items-center gap-1.5 rounded border border-[#1C2D47] bg-[#060B14] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:bg-[#111E33] whitespace-nowrap"
          >
            {showTruthOverlay ? (
              <Eye className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
            ) : (
              <EyeOff className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            )}
            <span>Truth Crosshairs</span>
          </button>
        </div>
      </div>

      {/* Collision Warning Banner */}
      {collisionAlarmActive && currentState !== 'S0' && (
        <div
          role="alert"
          className="mb-3 flex items-center justify-between gap-2 rounded border border-rose-500/60 bg-rose-950/50 px-3 py-2 text-xs text-rose-200"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" aria-hidden="true" />
            <span>COLLISION WARNING: ARPA CPA / TCPA SAFETY THRESHOLD VIOLATED</span>
          </div>
          <span className="font-mono text-[11px] text-rose-300">ALARM ACTIVE</span>
        </div>
      )}

      {noiseRejectedRecently && currentState === 'S1' && (
        <div className="mb-3 flex items-center justify-between rounded border border-amber-500/40 bg-amber-950/30 px-3 py-1.5 text-xs text-amber-200">
          <span>Signal Processor rejected invalid echo / sea clutter (R = 0) · Resuming S1 scan</span>
          <span className="font-mono text-[11px]">S2 → S1</span>
        </div>
      )}

      {/* Radar Canvas Container */}
      <div className="relative flex flex-col items-center justify-center rounded-md border border-[#142238] bg-[#040912] p-2">
        <canvas
          ref={canvasRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setCursorPolar(null)}
          className="aspect-square w-full max-w-[490px] cursor-crosshair"
        />

        {/* Telemetry Readout Strip */}
        <div className="mt-2 flex w-full flex-wrap items-center justify-between gap-2 border-t border-[#142238] px-2 pt-2 text-[11px] font-mono text-slate-400">
          <span>
            AZIMUTH:{' '}
            <strong className="text-cyan-300">
              {currentState === 'S0' ? '---°' : `${sweepAngleDeg.toFixed(0).padStart(3, '0')}°`}
            </strong>
          </span>
          <span>
            RANGE SCALE: <strong className="text-slate-200">{rangeNm} NM</strong>
          </span>
          <span>
            CURSOR:{' '}
            <strong className="text-slate-200">
              {cursorPolar
                ? `${cursorPolar.distanceNm.toFixed(2)} NM / ${cursorPolar.bearingDeg
                    .toFixed(0)
                    .padStart(3, '0')}°`
                : '--- NM / ---°'}
            </strong>
          </span>
        </div>
      </div>

      {/* Own Ship Heading/Speed & Signal Pipeline */}
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded border border-[#17263D] bg-[#070E1A] p-2.5">
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <Compass className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
            <span>Own Ship Kinematics (Center)</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-[11px] text-slate-400">
              <span>Speed (kn)</span>
              <input
                type="number"
                min={0}
                max={40}
                step={1}
                value={ownShip.speedKnots}
                onChange={(e) =>
                  onOwnShipChange({
                    ...ownShip,
                    speedKnots: Math.max(0, Math.min(40, Number(e.target.value) || 0)),
                  })
                }
                className="rounded border border-[#243B5E] bg-[#0B1424] px-2 py-1 font-mono text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-slate-400">
              <span>Course (°)</span>
              <input
                type="number"
                min={0}
                max={359}
                step={5}
                value={ownShip.courseDeg}
                onChange={(e) =>
                  onOwnShipChange({
                    ...ownShip,
                    courseDeg: normalizeAngle(Number(e.target.value) || 0),
                  })
                }
                className="rounded border border-[#243B5E] bg-[#0B1424] px-2 py-1 font-mono text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
              />
            </label>
          </div>
        </div>

        <div className="rounded border border-[#17263D] bg-[#070E1A] p-2.5">
          <div className="mb-1.5 text-xs font-semibold text-slate-200">
            RF-to-Blip Detection Pipeline
          </div>
          <div className="grid grid-cols-3 gap-1 text-[10px] font-mono">
            {[
              { step: 1, label: '1. RF Pulse' },
              { step: 2, label: '2. Echo Rx' },
              { step: 3, label: '3. Filter' },
              { step: 4, label: '4. Rng/Brg' },
              { step: 5, label: '5. Validate' },
              { step: 6, label: '6. Blip/ARPA' },
            ].map((item) => {
              const active = pipelineStep >= item.step;
              return (
                <div
                  key={item.step}
                  className={`rounded border px-1.5 py-1 text-center ${
                    active
                      ? currentState === 'S2' && item.step >= 2 && item.step <= 5
                        ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                        : currentState === 'S3'
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                          : 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200'
                      : 'border-[#17263D] bg-[#0B1424] text-slate-500'
                  }`}
                >
                  {item.label}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
        <span>+ Ground-Truth Simulated</span>
        <span>·</span>
        <span className="text-amber-300">● S2 Echo Processing</span>
        <span>·</span>
        <span className="text-emerald-300">● S3 Validated Blip</span>
        <span>·</span>
        <span className="text-rose-400">◎ ARPA Collision Risk</span>
      </div>
    </section>
  );
}
