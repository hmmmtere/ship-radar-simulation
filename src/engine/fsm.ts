import {
  FsmInputs,
  FsmStateMeta,
  HardwareComponentStatus,
  OperatingScenario,
  RadarState,
  TransitionResult,
  TransitionRule,
} from '../types/radar';

export const FSM_STATES: Record<RadarState, FsmStateMeta> = {
  S0: {
    id: 'S0',
    code: 'S0',
    name: 'OFF/STANDBY',
    shortName: 'Standby',
    summary: 'Initial standby state. Electrical power active; transmitter and antenna OFF.',
    details: [
      'Electrical power supply is active',
      'Transmitter is OFF (no RF pulses emitted)',
      'Antenna rotation is OFF',
      'System awaits operator activation (P = 1)',
    ],
  },
  S1: {
    id: 'S1',
    code: 'S1',
    name: 'TRANSMIT_SCAN',
    shortName: 'Transmit & Scan',
    summary: 'Transmitter emits RF pulses while antenna rotates 360° scanning for echoes.',
    details: [
      'Transmitter generates and emits RF pulses',
      'Radar antenna rotates continuously through 360°',
      'Scans surrounding maritime environment',
      'Monitors echo detection input (E)',
    ],
  },
  S2: {
    id: 'S2',
    code: 'S2',
    name: 'ECHO_PROCESSING',
    shortName: 'Echo Processing',
    summary: 'Receiver amplifies echoes; signal processor measures range/bearing and validates signal.',
    details: [
      'Antenna receives reflected radar echoes',
      'Receiver amplifies and filters signal',
      'Signal processor computes range & bearing',
      'Evaluates valid target vs clutter/noise (R)',
    ],
  },
  S3: {
    id: 'S3',
    code: 'S3',
    name: 'DISPLAY_UPDATE',
    shortName: 'Display Update',
    summary: 'Updates PPI target blips, computes ARPA CPA/TCPA, and triggers collision alarm.',
    details: [
      'Radar monitor plots validated target blips',
      'ARPA computes CPA and TCPA vectors',
      'Evaluates collision risk against thresholds',
      'Maintains display until scan cycle completes (C = 1)',
    ],
  },
};

/**
 * Exact 11-row Finite State Machine transition table from reference specification.
 * Order is deterministic and mutually exclusive per state.
 */
export const TRANSITION_TABLE: TransitionRule[] = [
  {
    id: 'T1',
    from: 'S0',
    guardLabel: 'P = 0',
    matches: (i) => i.P === 0,
    to: 'S0',
    description: 'Remain in standby',
  },
  {
    id: 'T2',
    from: 'S0',
    guardLabel: 'P = 1',
    matches: (i) => i.P === 1,
    to: 'S1',
    description: 'Radar activated',
  },
  {
    id: 'T3',
    from: 'S1',
    guardLabel: 'P = 0',
    matches: (i) => i.P === 0,
    to: 'S0',
    description: 'Radar turned off',
  },
  {
    id: 'T4',
    from: 'S1',
    guardLabel: 'P = 1 AND E = 0',
    matches: (i) => i.P === 1 && i.E === 0,
    to: 'S1',
    description: 'No echo detected, continue scanning',
  },
  {
    id: 'T5',
    from: 'S1',
    guardLabel: 'P = 1 AND E = 1',
    matches: (i) => i.P === 1 && i.E === 1,
    to: 'S2',
    description: 'Echo detected',
  },
  {
    id: 'T6',
    from: 'S2',
    guardLabel: 'P = 0',
    matches: (i) => i.P === 0,
    to: 'S0',
    description: 'Radar turned off',
  },
  {
    id: 'T7',
    from: 'S2',
    guardLabel: 'P = 1 AND R = 1',
    matches: (i) => i.P === 1 && i.R === 1,
    to: 'S3',
    description: 'Valid echo processed',
  },
  {
    id: 'T8',
    from: 'S2',
    guardLabel: 'P = 1 AND R = 0',
    matches: (i) => i.P === 1 && i.R === 0,
    to: 'S1',
    description: 'Invalid echo/noise, resume scanning',
  },
  {
    id: 'T9',
    from: 'S3',
    guardLabel: 'P = 0',
    matches: (i) => i.P === 0,
    to: 'S0',
    description: 'Radar turned off',
  },
  {
    id: 'T10',
    from: 'S3',
    guardLabel: 'P = 1 AND C = 1',
    matches: (i) => i.P === 1 && i.C === 1,
    to: 'S1',
    description: 'One antenna rotation completed',
  },
  {
    id: 'T11',
    from: 'S3',
    guardLabel: 'P = 1 AND C = 0',
    matches: (i) => i.P === 1 && i.C === 0,
    to: 'S3',
    description: 'Antenna rotation not completed, maintain display',
  },
];

export function validateInputs(inputs: FsmInputs): FsmInputs {
  const clampBit = (val: number): 0 | 1 => (val === 1 ? 1 : 0);
  return {
    P: clampBit(inputs.P),
    E: clampBit(inputs.E),
    R: clampBit(inputs.R),
    C: clampBit(inputs.C),
  };
}

/**
 * Pure deterministic FSM transition evaluator.
 * Evaluates the current state against the validated binary input vector (P, E, R, C).
 */
export function evaluateFsmTransition(
  currentState: RadarState,
  rawInputs: FsmInputs
): TransitionResult {
  const inputs = validateInputs(rawInputs);
  const matchingRule = TRANSITION_TABLE.find(
    (rule) => rule.from === currentState && rule.matches(inputs)
  );

  if (!matchingRule) {
    // Fallback safety invariant: return to S0 if an impossible state is ever supplied
    const fallbackRule = TRANSITION_TABLE[0];
    return {
      rule: fallbackRule,
      from: currentState,
      to: 'S0',
      inputs,
      guardLabel: 'P = 0 (Safety Fallback)',
      description: 'Impossible state recovered to standby',
      stateChanged: currentState !== 'S0',
    };
  }

  return {
    rule: matchingRule,
    from: currentState,
    to: matchingRule.to,
    inputs,
    guardLabel: matchingRule.guardLabel,
    description: matchingRule.description,
    stateChanged: currentState !== matchingRule.to,
  };
}

/**
 * Derives the exact status of all 8 hardware subsystems from the current FSM state
 * and collision alarm condition.
 */
export function deriveHardwareStatuses(
  state: RadarState,
  collisionAlarmActive: boolean
): HardwareComponentStatus[] {
  const isPowerOn = true; // Electrical power is active even in S0 standby per spec
  const isTxOn = state === 'S1';
  const isAntennaActive = state === 'S1' || state === 'S2';
  const isReceiverActive = state === 'S2';
  const isProcessorActive = state === 'S2';
  const isDisplayActive = state === 'S3';
  const isArpaActive = state === 'S3';
  const isAlarmActive = state === 'S3' && collisionAlarmActive;

  return [
    {
      id: 'power_supply',
      name: 'Power Supply',
      functionDesc: 'Provides electrical power',
      status: isPowerOn ? 'ON' : 'OFF',
      kind: 'power',
    },
    {
      id: 'transmitter',
      name: 'Transmitter',
      functionDesc: 'Generates RF pulses',
      status: isTxOn ? 'ON' : 'OFF',
      kind: 'power',
    },
    {
      id: 'antenna',
      name: 'Antenna',
      functionDesc: 'Rotates and transmits/receives radar signals',
      status: isAntennaActive ? 'ACTIVE' : 'INACTIVE',
      kind: 'subsystem',
    },
    {
      id: 'receiver',
      name: 'Receiver',
      functionDesc: 'Receives and amplifies echo signals',
      status: isReceiverActive ? 'ACTIVE' : 'INACTIVE',
      kind: 'subsystem',
    },
    {
      id: 'signal_processor',
      name: 'Signal Processor',
      functionDesc: 'Filters signals and calculates target information',
      status: isProcessorActive ? 'ACTIVE' : 'INACTIVE',
      kind: 'subsystem',
    },
    {
      id: 'display_unit',
      name: 'Display Unit',
      functionDesc: 'Displays radar targets',
      status: isDisplayActive ? 'ACTIVE' : 'INACTIVE',
      kind: 'subsystem',
    },
    {
      id: 'arpa',
      name: 'ARPA',
      functionDesc: 'Calculates CPA and TCPA',
      status: isArpaActive ? 'ACTIVE' : 'INACTIVE',
      kind: 'subsystem',
    },
    {
      id: 'alarm',
      name: 'Alarm',
      functionDesc: 'Provides collision warnings',
      status: isAlarmActive ? 'ACTIVE' : 'INACTIVE',
      kind: 'subsystem',
    },
  ];
}

export const OPERATING_SCENARIOS: OperatingScenario[] = [
  {
    id: 'scenario_1',
    number: 1,
    title: 'Normal Operation – Target Detected',
    sequence: ['S0', 'S1', 'S2', 'S3', 'S1'],
    sequenceLabel: 'S0 → S1 → S2 → S3 → S1',
    explanation:
      'Radar activates from standby, transmits RF pulses while scanning, detects and validates a target echo, plots the blip with ARPA CPA/TCPA, then resumes scanning after rotation completes.',
    stepsSummary: [
      'S0 → S1: Operator sets P = 1 (Radar activated)',
      'S1 → S2: Sweep hits vessel echo, E = 1 (Echo detected)',
      'S2 → S3: Processor validates vessel return, R = 1 (Valid echo)',
      'S3 → S1: Antenna completes 360° cycle, C = 1 (Resume scan)',
    ],
  },
  {
    id: 'scenario_2',
    number: 2,
    title: 'Normal Operation – No Target Detected',
    sequence: ['S0', 'S1', 'S1', 'S1'],
    sequenceLabel: 'S0 → S1 → S1 → S1',
    explanation:
      'Radar activates into scanning mode over clear open water. With zero echo returns (E = 0), the system remains continuously in S1 – TRANSMIT_SCAN.',
    stepsSummary: [
      'S0 → S1: Operator sets P = 1 (Radar activated)',
      'S1 → S1: No echo detected, E = 0 (Continue scanning)',
      'S1 → S1: Continuous 360° sweep in clear maritime sector',
    ],
  },
  {
    id: 'scenario_3',
    number: 3,
    title: 'Invalid Echo / Noise Rejection',
    sequence: ['S0', 'S1', 'S2', 'S1'],
    sequenceLabel: 'S0 → S1 → S2 → S1',
    explanation:
      'Radar detects a sea-clutter or noise return (E = 1) and enters S2. The signal processor classifies it as invalid noise (R = 0) and returns directly to S1 without plotting a false blip.',
    stepsSummary: [
      'S0 → S1: Operator sets P = 1 (Radar activated)',
      'S1 → S2: Sweep encounters sea clutter, E = 1 (Echo detected)',
      'S2 → S1: Processor rejects noise, R = 0 (Resume scanning)',
    ],
  },
];
