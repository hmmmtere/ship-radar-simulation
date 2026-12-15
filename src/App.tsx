import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArpaEvaluation,
  ArpaThresholds,
  BinaryBit,
  FsmInputs,
  OperationMode,
  OwnShipState,
  RadarState,
  RadarTarget,
  ScenarioId,
  TransitionLogEntry,
} from './types/radar';
import {
  deriveHardwareStatuses,
  evaluateFsmTransition,
} from './engine/fsm';
import {
  advanceTargetsKinematics,
  createScenarioTargets,
  evaluateTargetArpa,
  measureTargetEcho,
  normalizeAngle,
} from './engine/arpa';
import { maritimeAudioAlarm } from './engine/audioAlarm';
import { TopControlBar, SimulatorView } from './components/TopControlBar';
import { FsmStateMonitor } from './components/FsmStateMonitor';
import { RadarDisplay } from './components/RadarDisplay';
import { FsmDiagram } from './components/FsmDiagram';
import { ComponentStatusPanel } from './components/ComponentStatusPanel';
import { TargetArpaPanel } from './components/TargetArpaPanel';
import { TruthTableAndLog } from './components/TruthTableAndLog';
import { OutsideShipView } from './components/OutsideShipView';

function formatTimeNow(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

function didSweepCrossAngle(prevDeg: number, nextDeg: number, targetDeg: number): boolean {
  const prev = normalizeAngle(prevDeg);
  const next = normalizeAngle(nextDeg);
  const tgt = normalizeAngle(targetDeg);
  if (prev === next) return false;
  if (prev < next) {
    return tgt >= prev && tgt < next;
  }
  // Wrapped past 360 -> 0
  return tgt >= prev || tgt < next;
}

export default function App() {
  const [activeView, setActiveView] = useState<SimulatorView>('INSIDE');
  const [currentState, setCurrentState] = useState<RadarState>('S0');
  const [previousState, setPreviousState] = useState<RadarState | null>(null);
  const [lastGuardCondition, setLastGuardCondition] = useState<string | null>(null);
  const [lastRuleId, setLastRuleId] = useState<string | null>(null);

  const [inputs, setInputs] = useState<FsmInputs>({ P: 0, E: 0, R: 0, C: 0 });
  const [mode, setMode] = useState<OperationMode>('AUTO');
  const [activeScenario, setActiveScenario] = useState<ScenarioId>('scenario_1');

  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [simSpeed, setSimSpeed] = useState(1);
  const [isMuted, setIsMuted] = useState(false);

  const [rangeNm, setRangeNm] = useState(12);
  const [sweepAngleDeg, setSweepAngleDeg] = useState(0);
  const [ownShip, setOwnShip] = useState<OwnShipState>({
    speedKnots: 12,
    courseDeg: 0,
  });

  const [targets, setTargets] = useState<RadarTarget[]>(() =>
    createScenarioTargets('scenario_1')
  );
  const [thresholds, setThresholds] = useState<ArpaThresholds>({
    minSafeCpaNm: 1.0,
    warnTcpaMin: 20,
  });

  const [logs, setLogs] = useState<TransitionLogEntry[]>([]);
  const [lastRejectedNoiseAt, setLastRejectedNoiseAt] = useState<number | null>(null);

  const stepCounterRef = useRef(0);
  const sweptDegreesSinceEchoRef = useRef(0);
  const nextAutoTargetIdxRef = useRef(0);
  const stateRef = useRef(currentState);
  stateRef.current = currentState;

  const targetsRef = useRef(targets);
  targetsRef.current = targets;
  const ownShipRef = useRef(ownShip);
  ownShipRef.current = ownShip;
  const simSpeedRef = useRef(simSpeed);
  simSpeedRef.current = simSpeed;
  const rangeNmRef = useRef(rangeNm);
  rangeNmRef.current = rangeNm;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  // Next expected transition preview based on current state + current inputs
  const nextExpected = useMemo(
    () => evaluateFsmTransition(currentState, inputs),
    [currentState, inputs]
  );

  // ARPA evaluation across all targets
  const arpaMap = useMemo(() => {
    const map: Record<string, ArpaEvaluation> = {};
    targets.forEach((t) => {
      map[t.id] = evaluateTargetArpa(ownShip, t, thresholds);
    });
    return map;
  }, [ownShip, targets, thresholds]);

  // Collision alarm is active if any plotted non-clutter target exceeds CPA/TCPA threshold
  const collisionAlarmActive = useMemo(() => {
    if (currentState === 'S0') return false;
    return targets.some(
      (t) =>
        t.kind !== 'clutter' &&
        t.plottedInS3 &&
        Boolean(arpaMap[t.id]?.isCollisionRisk)
    );
  }, [currentState, targets, arpaMap]);

  // Hardware components status matrix
  const hardwareComponents = useMemo(
    () => deriveHardwareStatuses(currentState, collisionAlarmActive),
    [currentState, collisionAlarmActive]
  );

  // Manage Web Audio API alarm playback
  useEffect(() => {
    maritimeAudioAlarm.setMuted(isMuted);
    if (collisionAlarmActive && !isMuted && currentState !== 'S0') {
      maritimeAudioAlarm.start();
    } else {
      maritimeAudioAlarm.stop();
    }
    return () => {
      maritimeAudioAlarm.stop();
    };
  }, [collisionAlarmActive, isMuted, currentState]);

  const appendLog = useCallback(
    (
      prev: RadarState,
      usedInputs: FsmInputs,
      guardCondition: string,
      next: RadarState,
      description: string
    ) => {
      stepCounterRef.current += 1;
      const entry: TransitionLogEntry = {
        id: `${Date.now()}-${stepCounterRef.current}`,
        stepNumber: stepCounterRef.current,
        timestamp: formatTimeNow(),
        prevState: prev,
        inputs: { ...usedInputs },
        guardCondition,
        nextState: next,
        description,
      };
      setLogs((prevLogs) => [entry, ...prevLogs].slice(0, 150));
    },
    []
  );

  // Executes a single FSM transition given a concrete input vector and optional detected target ID
  const commitTransition = useCallback(
    (evalInputs: FsmInputs, detectedTargetId?: string) => {
      const prev = stateRef.current;
      const res = evaluateFsmTransition(prev, evalInputs);

      setPreviousState(prev);
      setCurrentState(res.to);
      setLastGuardCondition(res.guardLabel);
      setLastRuleId(res.rule.id);
      setInputs(res.inputs);

      appendLog(prev, res.inputs, res.guardLabel, res.to, res.description);

      // Synchronize target detection & plotting pipeline with exact FSM transitions
      if (res.to === 'S0') {
        setTargets((prevTargets) =>
          prevTargets.map((t) => ({
            ...t,
            detectedInS2: false,
            plottedInS3: false,
            measuredDistanceNm: null,
            measuredBearingDeg: null,
            trail: [],
          }))
        );
        sweptDegreesSinceEchoRef.current = 0;
      } else if (prev === 'S1' && res.to === 'S2') {
        // Echo detected: mark target(s) as detected in S2
        setTargets((prevTargets) => {
          const inRange = prevTargets.filter((t) => t.distanceNm <= rangeNmRef.current);
          if (inRange.length === 0) return prevTargets;
          const targetToFlag = detectedTargetId
            ? inRange.find((t) => t.id === detectedTargetId)
            : inRange[nextAutoTargetIdxRef.current % inRange.length];

          return prevTargets.map((t) =>
            targetToFlag && t.id === targetToFlag.id
              ? { ...t, detectedInS2: true }
              : t
          );
        });
      } else if (prev === 'S2' && res.to === 'S3') {
        // Valid echo processed: promote detected target(s) to plotted blip in S3
        setTargets((prevTargets) =>
          prevTargets.map((t) => {
            if (t.detectedInS2 && t.kind !== 'clutter') {
              const meas = measureTargetEcho(t);
              return {
                ...t,
                detectedInS2: false,
                plottedInS3: true,
                measuredDistanceNm: meas.measuredDistanceNm,
                measuredBearingDeg: meas.measuredBearingDeg,
                lastEchoTimestamp: Date.now(),
              };
            }
            // In Manual Mode, if user forced R=1 without a specific detected target, plot all valid in-range targets
            if (
              !prevTargets.some((x) => x.detectedInS2) &&
              t.kind !== 'clutter' &&
              t.distanceNm <= rangeNmRef.current
            ) {
              const meas = measureTargetEcho(t);
              return {
                ...t,
                plottedInS3: true,
                measuredDistanceNm: meas.measuredDistanceNm,
                measuredBearingDeg: meas.measuredBearingDeg,
                lastEchoTimestamp: Date.now(),
              };
            }
            return { ...t, detectedInS2: false };
          })
        );
      } else if (prev === 'S2' && res.to === 'S1') {
        // Invalid echo / noise rejected (R = 0)
        setTargets((prevTargets) =>
          prevTargets.map((t) => ({ ...t, detectedInS2: false }))
        );
        setLastRejectedNoiseAt(Date.now());
      }

      return res;
    },
    [appendLog]
  );

  // Computes the automatic-mode next input vector for a manual STEP click or auto state dwell
  const computeNextAutoAction = useCallback(
    (state: RadarState): { nextInputs: FsmInputs; targetId?: string; jumpAngle?: number } => {
      const inRangeTargets = targets.filter((t) => t.distanceNm <= rangeNm);

      if (state === 'S0') {
        return { nextInputs: { P: 1, E: 0, R: 0, C: 0 } };
      }

      if (state === 'S1') {
        if (inRangeTargets.length > 0) {
          const idx = nextAutoTargetIdxRef.current % inRangeTargets.length;
          const tgt = inRangeTargets[idx];
          nextAutoTargetIdxRef.current = idx + 1;
          return {
            nextInputs: { P: 1, E: 1, R: 0, C: 0 },
            targetId: tgt.id,
            jumpAngle: tgt.bearingDeg,
          };
        }
        return {
          nextInputs: { P: 1, E: 0, R: 0, C: 0 },
          jumpAngle: normalizeAngle(sweepAngleDeg + 90),
        };
      }

      if (state === 'S2') {
        const activeEcho =
          targets.find((t) => t.detectedInS2) ??
          inRangeTargets[0];
        const isNoise = !activeEcho || activeEcho.kind === 'clutter';
        return {
          nextInputs: { P: 1, E: 1, R: isNoise ? 0 : 1, C: 0 },
        };
      }

      // state === 'S3'
      return {
        nextInputs: { P: 1, E: 0, R: 1, C: 1 },
      };
    },
    [targets, rangeNm, sweepAngleDeg]
  );

  // STEP button: execute exactly one FSM transition
  const handleStep = useCallback(() => {
    maritimeAudioAlarm.unlock();
    if (mode === 'MANUAL') {
      commitTransition(inputs);
    } else {
      const action = computeNextAutoAction(currentState);
      if (action.jumpAngle !== undefined) {
        setSweepAngleDeg(action.jumpAngle);
      }
      commitTransition(action.nextInputs, action.targetId);
    }
  }, [mode, commitTransition, inputs, computeNextAutoAction, currentState]);

  // START / RESUME button
  const handleStart = useCallback(() => {
    maritimeAudioAlarm.unlock();
    setIsRunning(true);
    setIsPaused(false);
    if (mode === 'AUTO' && currentState === 'S0') {
      commitTransition({ P: 1, E: 0, R: 0, C: 0 });
    }
  }, [mode, currentState, commitTransition]);

  // PAUSE button
  const handlePause = useCallback(() => {
    setIsPaused(true);
  }, []);

  // STOP button: set P = 0 and return to S0
  const handleStop = useCallback(() => {
    setIsRunning(false);
    setIsPaused(false);
    const stopInputs: FsmInputs = { ...inputs, P: 0 };
    commitTransition(stopInputs);
  }, [inputs, commitTransition]);

  // RESET button
  const handleReset = useCallback(() => {
    setIsRunning(false);
    setIsPaused(false);
    setCurrentState('S0');
    setPreviousState(null);
    setLastGuardCondition(null);
    setLastRuleId(null);
    setInputs({ P: 0, E: 0, R: 0, C: 0 });
    setSweepAngleDeg(0);
    setLogs([]);
    setLastRejectedNoiseAt(null);
    stepCounterRef.current = 0;
    sweptDegreesSinceEchoRef.current = 0;
    nextAutoTargetIdxRef.current = 0;
    setTargets((prev) =>
      prev.map((t) => ({
        ...t,
        detectedInS2: false,
        plottedInS3: false,
        measuredDistanceNm: null,
        measuredBearingDeg: null,
        trail: [],
      }))
    );
  }, []);

  // Scenario selection
  const handleSelectScenario = useCallback(
    (scenarioId: Exclude<ScenarioId, 'custom'>) => {
      maritimeAudioAlarm.unlock();
      setActiveScenario(scenarioId);
      setMode('AUTO');
      setIsRunning(false);
      setIsPaused(false);
      setCurrentState('S0');
      setPreviousState(null);
      setLastGuardCondition(null);
      setLastRuleId(null);
      setInputs({ P: 0, E: 0, R: 0, C: 0 });
      setSweepAngleDeg(0);
      setLogs([]);
      setLastRejectedNoiseAt(null);
      stepCounterRef.current = 0;
      sweptDegreesSinceEchoRef.current = 0;
      nextAutoTargetIdxRef.current = 0;
      setTargets(createScenarioTargets(scenarioId));
    },
    []
  );

  // Manual digital input toggle
  const handleChangeInput = useCallback(
    (key: keyof FsmInputs, value: BinaryBit) => {
      maritimeAudioAlarm.unlock();
      setMode('MANUAL');
      setInputs((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  // Continuous Radar Sweep + Target Kinematics Animation (60fps loop)
  // Sweep rotates ONLY in S1 when running and not paused!
  useEffect(() => {
    if (!isRunning || isPaused) return;

    let rafId: number;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dtSec = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const curSpeed = simSpeedRef.current;
      const curRange = rangeNmRef.current;

      // Advance moving vessels gently when radar is running
      if (stateRef.current !== 'S0') {
        setTargets((prevTargets) =>
          advanceTargetsKinematics(
            prevTargets,
            ownShipRef.current,
            dtSec * curSpeed,
            curRange
          )
        );
      }

      // Rotate antenna sweep strictly in S1 – TRANSMIT_SCAN
      if (stateRef.current === 'S1') {
        const degPerSec = 95 * curSpeed;
        setSweepAngleDeg((prevAngle) => {
          const nextAngle = normalizeAngle(prevAngle + degPerSec * dtSec);

          if (modeRef.current === 'AUTO') {
            sweptDegreesSinceEchoRef.current += degPerSec * dtSec;
            const crossedTarget = targetsRef.current.find(
              (t) =>
                t.distanceNm <= curRange &&
                didSweepCrossAngle(prevAngle, nextAngle, t.bearingDeg)
            );

            if (crossedTarget) {
              sweptDegreesSinceEchoRef.current = 0;
              queueMicrotask(() => {
                if (stateRef.current === 'S1') {
                  commitTransition(
                    { P: 1, E: 1, R: 0, C: 0 },
                    crossedTarget.id
                  );
                }
              });
            } else if (sweptDegreesSinceEchoRef.current >= 180) {
              sweptDegreesSinceEchoRef.current = 0;
              queueMicrotask(() => {
                if (stateRef.current === 'S1') {
                  commitTransition({ P: 1, E: 0, R: 0, C: 0 });
                }
              });
            }
          }

          return nextAngle;
        });
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isRunning, isPaused, currentState, commitTransition]);

  // Automatic Mode State Dwell Transitions for S2 -> S3 / S1 and S3 -> S1
  useEffect(() => {
    if (!isRunning || isPaused || mode !== 'AUTO') return;

    if (currentState === 'S2') {
      const delay = Math.max(250, 750 / simSpeed);
      const timer = window.setTimeout(() => {
        const activeEcho = targets.find((t) => t.detectedInS2);
        const isNoise = !activeEcho || activeEcho.kind === 'clutter';
        commitTransition({ P: 1, E: 1, R: isNoise ? 0 : 1, C: 0 });
      }, delay);
      return () => window.clearTimeout(timer);
    }

    if (currentState === 'S3') {
      const delay = Math.max(250, 800 / simSpeed);
      const timer = window.setTimeout(() => {
        commitTransition({ P: 1, E: 0, R: 1, C: 1 });
      }, delay);
      return () => window.clearTimeout(timer);
    }
  }, [isRunning, isPaused, mode, currentState, simSpeed, targets, commitTransition]);

  // Manual Mode Continuous Clock (if user presses Start while in MANUAL mode)
  useEffect(() => {
    if (!isRunning || isPaused || mode !== 'MANUAL') return;
    const intervalMs = Math.max(350, 1200 / simSpeed);
    const timer = window.setInterval(() => {
      commitTransition(inputs);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isRunning, isPaused, mode, simSpeed, inputs, commitTransition]);

  // Target management handlers
  const handleAddTarget = useCallback(
    (
      newTgt: Omit<
        RadarTarget,
        | 'detectedInS2'
        | 'plottedInS3'
        | 'measuredDistanceNm'
        | 'measuredBearingDeg'
        | 'lastSweptAngle'
        | 'lastEchoTimestamp'
        | 'trail'
      >
    ) => {
      setActiveScenario('custom');
      setTargets((prev) => [
        ...prev,
        {
          ...newTgt,
          detectedInS2: false,
          plottedInS3: false,
          measuredDistanceNm: null,
          measuredBearingDeg: null,
          lastSweptAngle: null,
          lastEchoTimestamp: null,
          trail: [],
        },
      ]);
    },
    []
  );

  const handleRemoveTarget = useCallback((id: string) => {
    setActiveScenario('custom');
    setTargets((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleClearTargets = useCallback(() => {
    setActiveScenario('custom');
    setTargets([]);
  }, []);

  const handleLoadPreset = useCallback((preset: 'single' | 'multi' | 'clutter') => {
    setActiveScenario('custom');
    if (preset === 'single') {
      setTargets([createScenarioTargets('scenario_1')[0]]);
    } else if (preset === 'multi') {
      setTargets(createScenarioTargets('scenario_1'));
    } else {
      setTargets(createScenarioTargets('scenario_3'));
    }
  }, []);

  return (
    <div className="min-h-screen bg-[#060B14] text-slate-100 flex flex-col">
      <TopControlBar
        activeView={activeView}
        onChangeView={setActiveView}
        currentState={currentState}
        mode={mode}
        isRunning={isRunning}
        isPaused={isPaused}
        isMuted={isMuted}
        collisionAlarmActive={collisionAlarmActive}
        activeScenario={activeScenario}
        onSelectScenario={handleSelectScenario}
        onStart={handleStart}
        onPause={handlePause}
        onStep={handleStep}
        onStop={handleStop}
        onReset={handleReset}
        onToggleMute={() => setIsMuted((m) => !m)}
      />

      {activeView === 'OUTSIDE' ? (
        <OutsideShipView
          currentState={currentState}
          nextExpected={nextExpected}
          inputs={inputs}
          mode={mode}
          sweepAngleDeg={sweepAngleDeg}
          rangeNm={rangeNm}
          ownShip={ownShip}
          targets={targets}
          arpaMap={arpaMap}
          collisionAlarmActive={collisionAlarmActive}
          onChangeMode={setMode}
          onChangeInput={handleChangeInput}
        />
      ) : (
        <main className="mx-auto w-full max-w-[1640px] flex-1 space-y-4 p-4 lg:p-5">
          {/* Upper 3-Column Engineering Workspace */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
            {/* Left Panel: FSM State Monitor & Digital Input Controls */}
            <div className="lg:col-span-3">
              <FsmStateMonitor
                currentState={currentState}
                previousState={previousState}
                lastGuardCondition={lastGuardCondition}
                nextExpected={nextExpected}
                inputs={inputs}
                mode={mode}
                simSpeed={simSpeed}
                activeScenario={activeScenario}
                onChangeMode={setMode}
                onChangeSpeed={setSimSpeed}
                onChangeInput={handleChangeInput}
              />
            </div>

            {/* Center Panel: Large Circular PPI Radar Display */}
            <div className="lg:col-span-5">
              <RadarDisplay
                currentState={currentState}
                sweepAngleDeg={sweepAngleDeg}
                rangeNm={rangeNm}
                onRangeChange={setRangeNm}
                ownShip={ownShip}
                onOwnShipChange={setOwnShip}
                targets={targets}
                arpaMap={arpaMap}
                collisionAlarmActive={collisionAlarmActive}
                lastRejectedNoiseAt={lastRejectedNoiseAt}
              />
            </div>

            {/* Right Panel: Interactive FSM Diagram, Components Status, and Target/ARPA Panel */}
            <div className="lg:col-span-4 flex flex-col gap-4">
              <FsmDiagram
                currentState={currentState}
                nextExpected={nextExpected}
                lastRuleId={lastRuleId}
              />
              <ComponentStatusPanel components={hardwareComponents} />
            </div>
          </div>

          {/* Target Simulation & ARPA Table */}
          <TargetArpaPanel
            currentState={currentState}
            targets={targets}
            arpaMap={arpaMap}
            thresholds={thresholds}
            onChangeThresholds={setThresholds}
            onAddTarget={handleAddTarget}
            onRemoveTarget={handleRemoveTarget}
            onClearTargets={handleClearTargets}
            onLoadPreset={handleLoadPreset}
          />

          {/* Bottom Panel: Live FSM Truth Table & Real-Time Transition Log */}
          <TruthTableAndLog
            currentState={currentState}
            nextExpected={nextExpected}
            lastRuleId={lastRuleId}
            logs={logs}
            onClearLogs={() => setLogs([])}
          />
        </main>
      )}
    </div>
  );
}
