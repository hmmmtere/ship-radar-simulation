import { RadarState, TransitionResult } from '../types/radar';
import { FSM_STATES } from '../engine/fsm';

interface FsmDiagramProps {
  currentState: RadarState;
  nextExpected: TransitionResult;
  lastRuleId: string | null;
}

const STATE_POSITIONS: Record<RadarState, { x: number; y: number }> = {
  S0: { x: 105, y: 78 },
  S1: { x: 325, y: 78 },
  S2: { x: 325, y: 222 },
  S3: { x: 105, y: 222 },
};

export function FsmDiagram({
  currentState,
  nextExpected,
  lastRuleId,
}: FsmDiagramProps) {
  const isEdgeActive = (ruleId: string) => lastRuleId === ruleId;
  const isEdgeNext = (ruleId: string) => nextExpected.rule.id === ruleId;

  const edgeStroke = (ruleId: string) => {
    if (isEdgeActive(ruleId)) return '#22D3EE';
    if (isEdgeNext(ruleId)) return '#34D399';
    return '#334E73';
  };

  const edgeWidth = (ruleId: string) =>
    isEdgeActive(ruleId) ? 2.6 : isEdgeNext(ruleId) ? 2 : 1.3;

  const markerFor = (ruleId: string) => {
    if (isEdgeActive(ruleId)) return 'url(#arrow-active)';
    if (isEdgeNext(ruleId)) return 'url(#arrow-next)';
    return 'url(#arrow-muted)';
  };

  return (
    <section className="rounded-lg border border-[#1C2D47] bg-[#0B1424] p-4">
      <div className="mb-2 flex items-center justify-between border-b border-[#17263D] pb-2">
        <div>
          <h2 className="font-display text-sm font-semibold tracking-wide text-slate-100">
            Interactive FSM State Diagram
          </h2>
          <p className="text-[11px] text-slate-400">
            Cyan: last fired transition · Green: next matching guard
          </p>
        </div>
        <span className="font-mono text-[11px] text-cyan-300">
          Next: {nextExpected.from} → {nextExpected.to}
        </span>
      </div>

      <div className="rounded border border-[#142238] bg-[#060C17] p-1">
        <svg
          viewBox="0 0 430 300"
          className="h-auto w-full select-none"
          role="img"
          aria-label="Ship Radar Finite State Machine Diagram with states S0, S1, S2, S3"
        >
          <defs>
            <marker
              id="arrow-muted"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#476894" />
            </marker>
            <marker
              id="arrow-active"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#22D3EE" />
            </marker>
            <marker
              id="arrow-next"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#34D399" />
            </marker>
          </defs>

          {/* T1: S0 -> S0 (self-loop top-left) */}
          <path
            d="M 75 56 C 45 14, 118 14, 102 52"
            fill="none"
            stroke={edgeStroke('T1')}
            strokeWidth={edgeWidth('T1')}
            markerEnd={markerFor('T1')}
          />
          <text x="68" y="20" className="fill-slate-300 font-mono text-[9.5px]" textAnchor="middle">
            P=0
          </text>

          {/* T2: S0 -> S1 (top straight-curved) */}
          <path
            d="M 152 68 Q 215 44 276 68"
            fill="none"
            stroke={edgeStroke('T2')}
            strokeWidth={edgeWidth('T2')}
            markerEnd={markerFor('T2')}
          />
          <text x="215" y="48" className="fill-cyan-300 font-mono text-[9.5px]" textAnchor="middle">
            P=1
          </text>

          {/* T3: S1 -> S0 (power off return) */}
          <path
            d="M 276 88 Q 215 110 152 88"
            fill="none"
            stroke={edgeStroke('T3')}
            strokeWidth={edgeWidth('T3')}
            markerEnd={markerFor('T3')}
          />
          <text x="215" y="109" className="fill-slate-400 font-mono text-[9.5px]" textAnchor="middle">
            P=0
          </text>

          {/* T4: S1 -> S1 (self-loop top-right) */}
          <path
            d="M 332 52 C 325 14, 405 18, 365 60"
            fill="none"
            stroke={edgeStroke('T4')}
            strokeWidth={edgeWidth('T4')}
            markerEnd={markerFor('T4')}
          />
          <text x="366" y="19" className="fill-slate-300 font-mono text-[9px]" textAnchor="middle">
            P=1 &amp; E=0
          </text>

          {/* T5: S1 -> S2 (right downward) */}
          <path
            d="M 342 106 Q 366 150 342 194"
            fill="none"
            stroke={edgeStroke('T5')}
            strokeWidth={edgeWidth('T5')}
            markerEnd={markerFor('T5')}
          />
          <text x="387" y="153" className="fill-amber-300 font-mono text-[9.5px]" textAnchor="middle">
            P=1 &amp; E=1
          </text>

          {/* T8: S2 -> S1 (invalid echo/noise upward) */}
          <path
            d="M 308 194 Q 286 150 308 106"
            fill="none"
            stroke={edgeStroke('T8')}
            strokeWidth={edgeWidth('T8')}
            markerEnd={markerFor('T8')}
          />
          <text x="266" y="153" className="fill-slate-300 font-mono text-[9.5px]" textAnchor="middle">
            P=1 &amp; R=0
          </text>

          {/* T6: S2 -> S0 (diagonal power off) */}
          <path
            d="M 288 202 L 146 100"
            fill="none"
            stroke={edgeStroke('T6')}
            strokeWidth={edgeWidth('T6')}
            strokeDasharray="4 3"
            markerEnd={markerFor('T6')}
          />
          <text x="200" y="161" className="fill-slate-400 font-mono text-[9px]" textAnchor="middle">
            P=0
          </text>

          {/* T7: S2 -> S3 (bottom leftward) */}
          <path
            d="M 276 222 L 156 222"
            fill="none"
            stroke={edgeStroke('T7')}
            strokeWidth={edgeWidth('T7')}
            markerEnd={markerFor('T7')}
          />
          <text x="215" y="214" className="fill-emerald-300 font-mono text-[9.5px]" textAnchor="middle">
            P=1 &amp; R=1
          </text>

          {/* T9: S3 -> S0 (left upward) */}
          <path
            d="M 96 194 L 96 106"
            fill="none"
            stroke={edgeStroke('T9')}
            strokeWidth={edgeWidth('T9')}
            markerEnd={markerFor('T9')}
          />
          <text x="72" y="153" className="fill-slate-400 font-mono text-[9.5px]" textAnchor="middle">
            P=0
          </text>

          {/* T10: S3 -> S1 (diagonal scan cycle complete) */}
          <path
            d="M 142 198 L 290 100"
            fill="none"
            stroke={edgeStroke('T10')}
            strokeWidth={edgeWidth('T10')}
            markerEnd={markerFor('T10')}
          />
          <text x="234" y="132" className="fill-cyan-300 font-mono text-[9.5px]" textAnchor="middle">
            P=1 &amp; C=1
          </text>

          {/* T11: S3 -> S3 (self-loop bottom-left) */}
          <path
            d="M 75 245 C 42 288, 128 292, 112 250"
            fill="none"
            stroke={edgeStroke('T11')}
            strokeWidth={edgeWidth('T11')}
            markerEnd={markerFor('T11')}
          />
          <text x="78" y="291" className="fill-slate-300 font-mono text-[9px]" textAnchor="middle">
            P=1 &amp; C=0
          </text>

          {/* State Nodes */}
          {(['S0', 'S1', 'S2', 'S3'] as RadarState[]).map((stateId) => {
            const pos = STATE_POSITIONS[stateId];
            const isActive = currentState === stateId;
            const meta = FSM_STATES[stateId];
            const nodeColors: Record<RadarState, { fill: string; stroke: string; text: string }> = {
              S0: {
                fill: isActive ? '#17253B' : '#0B1322',
                stroke: isActive ? '#94A3B8' : '#263B59',
                text: isActive ? '#F8FAFC' : '#94A3B8',
              },
              S1: {
                fill: isActive ? '#0C3547' : '#0B1322',
                stroke: isActive ? '#22D3EE' : '#263B59',
                text: isActive ? '#CFFAFE' : '#94A3B8',
              },
              S2: {
                fill: isActive ? '#422B09' : '#0B1322',
                stroke: isActive ? '#F59E0B' : '#263B59',
                text: isActive ? '#FEF3C7' : '#94A3B8',
              },
              S3: {
                fill: isActive ? '#0B3A2C' : '#0B1322',
                stroke: isActive ? '#10B981' : '#263B59',
                text: isActive ? '#D1FAE5' : '#94A3B8',
              },
            };
            const c = nodeColors[stateId];

            return (
              <g key={stateId} transform={`translate(${pos.x}, ${pos.y})`}>
                <rect
                  x={-48}
                  y={-26}
                  width={96}
                  height={52}
                  rx={8}
                  fill={c.fill}
                  stroke={c.stroke}
                  strokeWidth={isActive ? 2.4 : 1.2}
                />
                <text
                  x={0}
                  y={-4}
                  textAnchor="middle"
                  className="font-mono text-[13px] font-bold"
                  fill={c.text}
                >
                  {stateId}
                </text>
                <text
                  x={0}
                  y={13}
                  textAnchor="middle"
                  className="font-sans text-[9.5px] font-medium"
                  fill={isActive ? c.text : '#64748B'}
                >
                  {meta.shortName}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
