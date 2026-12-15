import {
  Play,
  Pause,
  StepForward,
  Square,
  RotateCcw,
  Volume2,
  VolumeX,
  Radio,
} from 'lucide-react';
import { OperationMode, RadarState, ScenarioId } from '../types/radar';
import { FSM_STATES, OPERATING_SCENARIOS } from '../engine/fsm';

export type SimulatorView = 'INSIDE' | 'OUTSIDE';

interface TopControlBarProps {
  activeView: SimulatorView;
  onChangeView: (view: SimulatorView) => void;
  currentState: RadarState;
  mode: OperationMode;
  isRunning: boolean;
  isPaused: boolean;
  isMuted: boolean;
  collisionAlarmActive: boolean;
  activeScenario: ScenarioId;
  onSelectScenario: (id: Exclude<ScenarioId, 'custom'>) => void;
  onStart: () => void;
  onPause: () => void;
  onStep: () => void;
  onStop: () => void;
  onReset: () => void;
  onToggleMute: () => void;
}

export function TopControlBar({
  activeView,
  onChangeView,
  currentState,
  mode,
  isRunning,
  isPaused,
  isMuted,
  collisionAlarmActive,
  activeScenario,
  onSelectScenario,
  onStart,
  onPause,
  onStep,
  onStop,
  onReset,
  onToggleMute,
}: TopControlBarProps) {
  const stateMeta = FSM_STATES[currentState];

  return (
    <header className="border-b border-[#1C2D47] bg-[#0A1220] px-4 py-2.5 lg:px-6">
      <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-4 lg:gap-6">
        {/* Zone 1: Brand Title */}
        <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <Radio className="h-5 w-5 text-cyan-400" aria-hidden="true" />
          <span className="font-display text-lg font-bold tracking-tight text-slate-100">
            Marine Radar FSM Simulator
          </span>
          <span className="hidden xl:inline text-xs font-mono text-slate-400">
            · {stateMeta.code} {stateMeta.name} · {mode}
          </span>
        </div>

        {/* Zone 2: View Switcher + Scenario Quick Selectors */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Simulator Perspective"
            className="flex items-center gap-1 rounded-md border border-[#243B5E] bg-[#060B14] p-1"
          >
            <button
              type="button"
              onClick={() => onChangeView('INSIDE')}
              className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                activeView === 'INSIDE'
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              INSIDE VIEW
            </button>
            <button
              type="button"
              onClick={() => onChangeView('OUTSIDE')}
              className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                activeView === 'OUTSIDE'
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              OUTSIDE VIEW
            </button>
          </div>

          <nav
            aria-label="Operating Scenarios"
            className="flex items-center gap-1 rounded-md border border-[#1C2D47] bg-[#060B14] p-1"
          >
            {OPERATING_SCENARIOS.map((sc) => {
              const selected = activeScenario === sc.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => onSelectScenario(sc.id)}
                  title={`${sc.title}: ${sc.sequenceLabel}`}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                    selected
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent'
                  }`}
                >
                  Scenario {sc.number}: {sc.number === 1 ? 'Target' : sc.number === 2 ? 'No Echo' : 'Noise'}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Zone 3: Primary Simulation Master Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onStart}
            disabled={isRunning && !isPaused}
            className="inline-flex items-center gap-1.5 rounded bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isPaused ? 'Resume' : 'Start'}</span>
          </button>

          <button
            type="button"
            onClick={onPause}
            disabled={!isRunning || isPaused}
            className="inline-flex items-center gap-1.5 rounded border border-[#243B5E] bg-[#101C30] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-[#172844] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Pause</span>
          </button>

          <button
            type="button"
            onClick={onStep}
            title="Execute exactly one FSM transition"
            className="inline-flex items-center gap-1.5 rounded border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/25 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <StepForward className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Step</span>
          </button>

          <button
            type="button"
            onClick={onStop}
            title="Set P = 0 and return to S0 – OFF/STANDBY"
            className="inline-flex items-center gap-1.5 rounded border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-300 transition-colors hover:bg-rose-500/25 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
          >
            <Square className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Stop</span>
          </button>

          <button
            type="button"
            onClick={onReset}
            title="Reset simulator to initial S0 state and clear logs"
            className="inline-flex items-center gap-1.5 rounded border border-[#243B5E] bg-[#101C30] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-[#172844] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute collision alarm' : 'Mute collision alarm'}
            title={isMuted ? 'Unmute collision alarm' : 'Mute collision alarm'}
            className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
              collisionAlarmActive && !isMuted
                ? 'border-rose-500 bg-rose-500/25 text-rose-200'
                : 'border-[#243B5E] bg-[#101C30] text-slate-300 hover:bg-[#172844]'
            }`}
          >
            {isMuted ? (
              <VolumeX className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
            )}
            <span>{isMuted ? 'Muted' : 'Audio'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
