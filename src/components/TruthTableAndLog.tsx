import { Download, Trash2 } from 'lucide-react';
import {
  RadarState,
  TransitionLogEntry,
  TransitionResult,
} from '../types/radar';
import { TRANSITION_TABLE } from '../engine/fsm';

interface TruthTableAndLogProps {
  currentState: RadarState;
  nextExpected: TransitionResult;
  lastRuleId: string | null;
  logs: TransitionLogEntry[];
  onClearLogs: () => void;
}

export function TruthTableAndLog({
  currentState,
  nextExpected,
  lastRuleId,
  logs,
  onClearLogs,
}: TruthTableAndLogProps) {
  const handleExportCsv = () => {
    if (logs.length === 0) return;
    const header = [
      'Step',
      'Timestamp',
      'Prev State',
      'P',
      'E',
      'R',
      'C',
      'Guard Condition',
      'Next State',
      'Description',
    ].join(',');
    const rows = logs.map((l) =>
      [
        l.stepNumber,
        l.timestamp,
        l.prevState,
        l.inputs.P,
        l.inputs.E,
        l.inputs.R,
        l.inputs.C,
        `"${l.guardCondition}"`,
        l.nextState,
        `"${l.description}"`,
      ].join(',')
    );
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `radar-fsm-transition-log.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* Live FSM Transition Truth Table */}
      <section className="xl:col-span-6 rounded-lg border border-[#1C2D47] bg-[#0B1424] p-4">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#17263D] pb-2">
          <div>
            <h2 className="font-display text-sm font-semibold tracking-wide text-slate-100">
              Live FSM Transition Truth Table
            </h2>
            <p className="text-[11px] text-slate-400">
              Highlights active state rows and exact matching guard condition
            </p>
          </div>
          <span className="font-mono text-[11px] text-emerald-300">
            Active Rule: {nextExpected.rule.id} ({nextExpected.from} → {nextExpected.to})
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#17263D] font-mono text-[10px] uppercase tracking-wider text-slate-400">
                <th className="py-1.5 pr-2">Rule</th>
                <th className="py-1.5 px-2">Current</th>
                <th className="py-1.5 px-2">Guard Condition</th>
                <th className="py-1.5 px-2">Next</th>
                <th className="py-1.5 pl-2">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#132036]">
              {TRANSITION_TABLE.map((rule) => {
                const isSameCurrentState = rule.from === currentState;
                const isActiveGuard = nextExpected.rule.id === rule.id;
                const wasLastFired = lastRuleId === rule.id;

                return (
                  <tr
                    key={rule.id}
                    className={
                      isActiveGuard
                        ? 'bg-emerald-950/45 text-emerald-100'
                        : isSameCurrentState
                          ? 'bg-cyan-950/20 text-slate-200'
                          : 'text-slate-400'
                    }
                  >
                    <td className="py-1.5 pr-2 font-mono text-[11px] whitespace-nowrap">
                      <span className="font-semibold">{rule.id}</span>
                      {isActiveGuard && (
                        <span className="ml-1.5 text-[10px] text-emerald-400">● MATCH</span>
                      )}
                      {!isActiveGuard && wasLastFired && (
                        <span className="ml-1.5 text-[10px] text-cyan-400">↺ LAST</span>
                      )}
                    </td>
                    <td className="py-1.5 px-2 font-mono font-semibold whitespace-nowrap">
                      {rule.from}
                    </td>
                    <td className="py-1.5 px-2 font-mono text-[11px] whitespace-nowrap">
                      {rule.guardLabel}
                    </td>
                    <td className="py-1.5 px-2 font-mono font-semibold whitespace-nowrap">
                      {rule.to}
                    </td>
                    <td className="py-1.5 pl-2 text-[11px]">{rule.description}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Real-Time FSM Transition Log */}
      <section className="xl:col-span-6 flex flex-col rounded-lg border border-[#1C2D47] bg-[#0B1424] p-4">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#17263D] pb-2">
          <div>
            <h2 className="font-display text-sm font-semibold tracking-wide text-slate-100">
              Real-Time FSM Transition Log
            </h2>
            <p className="text-[11px] text-slate-400">
              Chronological audit of evaluated inputs (P, E, R, C) and state transitions
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={logs.length === 0}
              className="inline-flex items-center gap-1 rounded border border-[#243B5E] bg-[#070E1A] px-2.5 py-1 text-[11px] text-slate-300 hover:bg-[#112038] disabled:opacity-40"
            >
              <Download className="h-3 w-3" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={onClearLogs}
              disabled={logs.length === 0}
              className="inline-flex items-center gap-1 rounded border border-[#243B5E] bg-[#070E1A] px-2.5 py-1 text-[11px] text-slate-300 hover:bg-[#112038] disabled:opacity-40"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        <div className="max-h-[340px] flex-1 overflow-auto rounded border border-[#142238] bg-[#060C17]">
          {logs.length === 0 ? (
            <div className="flex h-40 items-center justify-center text-xs text-slate-500">
              No transitions recorded yet. Press Step or Start to evaluate the FSM.
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-[11px]">
              <thead className="sticky top-0 bg-[#0A1322] font-mono text-[10px] uppercase text-slate-400">
                <tr className="border-b border-[#17263D]">
                  <th className="py-2 px-2">#</th>
                  <th className="py-2 px-2">Time</th>
                  <th className="py-2 px-2">Prev</th>
                  <th className="py-2 px-2">P E R C</th>
                  <th className="py-2 px-2">Guard</th>
                  <th className="py-2 px-2">Next</th>
                  <th className="py-2 px-2">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#111D31] font-mono">
                {logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#0D182B]">
                    <td className="py-1.5 px-2 text-slate-500">{entry.stepNumber}</td>
                    <td className="py-1.5 px-2 text-slate-400 whitespace-nowrap">
                      {entry.timestamp}
                    </td>
                    <td className="py-1.5 px-2 font-semibold text-slate-200">
                      {entry.prevState}
                    </td>
                    <td className="py-1.5 px-2 text-cyan-300 whitespace-nowrap">
                      {entry.inputs.P} {entry.inputs.E} {entry.inputs.R} {entry.inputs.C}
                    </td>
                    <td className="py-1.5 px-2 text-slate-300 whitespace-nowrap">
                      {entry.guardCondition}
                    </td>
                    <td className="py-1.5 px-2 font-semibold text-emerald-300">
                      {entry.nextState}
                    </td>
                    <td className="py-1.5 px-2 font-sans text-slate-300">
                      {entry.description}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
