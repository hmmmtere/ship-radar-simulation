export type RadarState = 'S0' | 'S1' | 'S2' | 'S3';

export type BinaryBit = 0 | 1;

export interface FsmInputs {
  P: BinaryBit; // Power / Radar activation signal
  E: BinaryBit; // Echo detection signal
  R: BinaryBit; // Echo validation signal
  C: BinaryBit; // Antenna scanning cycle completion signal
}

export interface FsmStateMeta {
  id: RadarState;
  code: RadarState;
  name: string;
  shortName: string;
  summary: string;
  details: string[];
}

export interface TransitionRule {
  id: string;
  from: RadarState;
  guardLabel: string;
  matches: (inputs: FsmInputs) => boolean;
  to: RadarState;
  description: string;
}

export interface TransitionResult {
  rule: TransitionRule;
  from: RadarState;
  to: RadarState;
  inputs: FsmInputs;
  guardLabel: string;
  description: string;
  stateChanged: boolean;
}

export interface TransitionLogEntry {
  id: string;
  stepNumber: number;
  timestamp: string;
  prevState: RadarState;
  inputs: FsmInputs;
  guardCondition: string;
  nextState: RadarState;
  description: string;
}

export type ComponentPowerStatus = 'ON' | 'OFF' | 'ACTIVE' | 'INACTIVE';

export interface HardwareComponentStatus {
  id:
    | 'power_supply'
    | 'transmitter'
    | 'antenna'
    | 'receiver'
    | 'signal_processor'
    | 'display_unit'
    | 'arpa'
    | 'alarm';
  name: string;
  functionDesc: string;
  status: ComponentPowerStatus;
  kind: 'power' | 'subsystem';
}

export type TargetKind = 'moving' | 'stationary' | 'clutter';

export interface TargetTrailPoint {
  xNm: number;
  yNm: number;
}

export interface RadarTarget {
  id: string;
  name: string;
  kind: TargetKind;
  // Simulated ground truth coordinates relative to own ship
  distanceNm: number;
  bearingDeg: number;
  speedKnots: number;
  courseDeg: number;
  // Radar-processed / measured coordinates (updated after S2 -> S3)
  detectedInS2: boolean;
  plottedInS3: boolean;
  measuredDistanceNm: number | null;
  measuredBearingDeg: number | null;
  lastSweptAngle: number | null;
  lastEchoTimestamp: number | null;
  trail: TargetTrailPoint[];
}

export interface ArpaThresholds {
  minSafeCpaNm: number;
  warnTcpaMin: number;
}

export interface ArpaEvaluation {
  targetId: string;
  cpaNm: number;
  tcpaMin: number;
  isClosing: boolean;
  isCollisionRisk: boolean;
  closestApproachPoint: { xNm: number; yNm: number };
}

export interface OwnShipState {
  speedKnots: number;
  courseDeg: number;
}

export type OperationMode = 'MANUAL' | 'AUTO';

export type ScenarioId = 'scenario_1' | 'scenario_2' | 'scenario_3' | 'custom';

export interface OperatingScenario {
  id: Exclude<ScenarioId, 'custom'>;
  number: number;
  title: string;
  sequence: RadarState[];
  sequenceLabel: string;
  explanation: string;
  stepsSummary: string[];
}
