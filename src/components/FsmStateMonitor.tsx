import {
  BinaryBit,
  FsmInputs,
  OperationMode,
  RadarState,
  ScenarioId,
  TransitionResult,
} from '../types/radar';
import { FSM_STATES, OPERATING_SCENARIOS } from '../engine/fsm';

interface FsmStateMonitorProps {
  currentState: RadarState;
  previousState: RadarState | null;
  lastGuardCondition: string | null;
  nextExpected: TransitionResult;
  inputs: FsmInputs;
  mode: OperationMode;
  simSpeed: number;
  activeScenario: ScenarioId;
  onChangeMode: (mode: OperationMode) => void;
  onChangeSpeed: (speed: number) => void;
  onChangeInput: (key: keyof FsmInputs, value: BinaryBit) => void;
}

const ORDERED_STATES: RadarState[] = ['S0', 'S1', 'S2', 'S3'];
const SPEED_OPTIONS = [0.5, 1, 2, 4];

export function FsmStateMonitor({
  currentState,
  previousState,
  lastGuardCondition,
  nextExpected,
  inputs,
  mode,
  simSpeed,
  activeScenario,
  onChangeMode,
  onChangeSpeed,
  onChangeInput,
}: FsmStateMonitorProps) {
  const activeMeta = FSM_STATES[currentState];
  const scenarioObj = OPERATING_SCENARIOS.find((s) => s.id === activeScenario);

  const stateBorderAndBg = (id: RadarState, active: boolean) => {
    if (!active) return 'border-[#18273F] bg-[#070E1A] text-slate-400';
    switch (id) {
      case 'S0':
        return 'border-slate-400 bg-slate-800/60 text-slate-100';
      case 'S1':
        return 'border-cyan-400 bg-cyan-950/50 text-cyan-100';
      case 'S2':
        return 'border-amber-400 bg-amber-950/50 text-amber-100';
      case 'S3':
        return 'border-emerald-400 bg-emerald-950/50 text-emerald-100';
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* FSM State Monitor Card */}
      <section className="rounded-lg border border-[#1C2D47] bg-[#0B1424] p-4">
        <div className="mb-3 flex items-center justify-between border-b border-[#17263D] pb-2">
          <h2 className="font-display text-sm font-semibold tracking-wide text-slate-100">
            FSM State Monitor
          </h2>
          <span className="font-mono text-xs text-cyan-300">
            {activeMeta.code} · {activeMeta.name}
          </span>
        </div>

        {/* 4 State Cards */}
        <div className="grid grid-cols-2 gap-2">
          {ORDERED_STATES.map((id) => {
            const meta = FSM_STATES[id];
            const isActive = currentState === id;
            return (
              <div
                key={id}
                className={`rounded border px-2.5 py-2 transition-colors ${stateBorderAndBg(
                  id,
                  isActive
                )}`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold">{meta.code}</span>
                  <span className="font-mono text-[10px] uppercase">
                    {isActive ? 'ACTIVE' : 'IDLE'}
                  </span>
                </div>
                <div className="mt-0.5 truncate text-xs font-medium">{meta.name}</div>
              </div>
            );
          })}
        </div>

        {/* Active State Detail & Transition Telemetry */}
        <div className="mt-3 rounded border border-[#17263D] bg-[#070E1A] p-3 text-xs">
          <p className="text-slate-200 leading-relaxed">{activeMeta.summary}</p>
          <ul className="mt-2 space-y-1 text-[11px] text-slate-400">
            {activeMeta.details.map((line) => (
              <li key={line} className="flex items-start gap-1.5">
                <span className="text-cyan-400" aria-hidden="true">
                  ›
                </span>
                <span>{line}</span>
              </li>
            ))}
          </ul>

          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#17263D] pt-2.5 font-mono text-[11px]">
            <div>
              <div className="text-[10px] text-slate-500">PREVIOUS STATE</div>
              <div className="text-slate-200">{previousState ?? '— (Init)'}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">NEXT EXPECTED</div>
              <div className="text-emerald-300">
                {nextExpected.to} ({FSM_STATES[nextExpected.to].shortName})
              </div>
            </div>
            <div className="col-span-2">
              <div className="text-[10px] text-slate-500">ACTIVE GUARD CONDITION</div>
              <div className="text-cyan-300">
                {nextExpected.guardLabel} → {nextExpected.description}
              </div>
            </div>
            {lastGuardCondition && (
              <div className="col-span-2">
                <div className="text-[10px] text-slate-500">LAST FIRED GUARD</div>
                <div className="text-slate-300">{lastGuardCondition}</div>
              </div>
            )}
          </div>
        </div>

        {/* Scenario Sequence Brief */}
        {scenarioObj && (
          <div className="mt-3 rounded border border-cyan-500/25 bg-cyan-950/20 p-2.5 text-[11px]">
            <div className="flex items-center justify-between font-semibold text-cyan-200">
              <span>Scenario {scenarioObj.number}: {scenarioObj.title}</span>
            </div>
            <div className="mt-1 font-mono text-cyan-300">{scenarioObj.sequenceLabel}</div>
            <p className="mt-1 text-slate-300 leading-snug">{scenarioObj.explanation}</p>
          </div>
        )}
      </section>

      {/* Digital Input Controls & Operation Mode */}
      <section className="rounded-lg border border-[#1C2D47] bg-[#0B1424] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#17263D] pb-2">
          <h2 className="font-display text-sm font-semibold tracking-wide text-slate-100">
            Digital Input Controls
          </h2>

          {/* Manual vs Auto Mode Toggle */}
          <div
            role="group"
            aria-label="Simulation Mode"
            className="flex items-center gap-1 rounded border border-[#1C2D47] bg-[#060B14] p-0.5"
          >
            <button
              type="button"
              onClick={() => onChangeMode('MANUAL')}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors ${
                mode === 'MANUAL'
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              MANUAL MODE
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('AUTO')}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors ${
                mode === 'AUTO'
                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              AUTOMATIC MODE
            </button>
          </div>
        </div>

        <p className="mb-3 text-[11px] text-slate-400">
          {mode === 'MANUAL'
            ? 'Toggle P, E, R, C below and press Step (or Start) to observe guard evaluation.'
            : 'Automatic mode generates P, E, R, C dynamically from the maritime environment. Toggling any bit switches to Manual Mode.'}
        </p>

        {/* 4 Binary Input Controls */}
        <div className="space-y-2.5">
          {[
            {
              key: 'P' as const,
              label: 'P — Power / Radar Activation',
              zeroText: '0 (OFF)',
              oneText: '1 (ON)',
            },
            {
              key: 'E' as const,
              label: 'E — Echo Detection Signal',
              zeroText: '0 (No echo)',
              oneText: '1 (Echo)',
            },
            {
              key: 'R' as const,
              label: 'R — Echo Validation Signal',
              zeroText: '0 (Noise)',
              oneText: '1 (Valid)',
            },
            {
              key: 'C' as const,
              label: 'C — Scan Cycle Completion',
              zeroText: '0 (Scanning)',
              oneText: '1 (Complete)',
            },
          ].map((ctrl) => {
            const val = inputs[ctrl.key];
            return (
              <div
                key={ctrl.key}
                className="flex items-center justify-between gap-2 rounded border border-[#17263D] bg-[#070E1A] px-3 py-2"
              >
                <span className="text-xs font-medium text-slate-200">{ctrl.label}</span>
                <div className="flex items-center gap-1 rounded border border-[#1C2D47] bg-[#050A12] p-0.5 font-mono text-[11px] shrink-0">
                  <button
                    type="button"
                    onClick={() => onChangeInput(ctrl.key, 0)}
                    className={`px-2 py-1 rounded transition-colors ${
                      val === 0
                        ? 'bg-slate-700 text-white font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {ctrl.zeroText}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeInput(ctrl.key, 1)}
                    className={`px-2 py-1 rounded transition-colors ${
                      val === 1
                        ? 'bg-cyan-600 text-white font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {ctrl.oneText}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Simulation Speed Control */}
        <div className="mt-3 flex items-center justify-between border-t border-[#17263D] pt-3">
          <span className="text-xs font-medium text-slate-300">Simulation Clock Speed</span>
          <div className="flex items-center gap-1 rounded border border-[#1C2D47] bg-[#060B14] p-0.5 font-mono text-[11px]">
            {SPEED_OPTIONS.map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onChangeSpeed(spd)}
                className={`px-2 py-1 rounded transition-colors ${
                  simSpeed === spd
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
