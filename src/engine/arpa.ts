import {
  ArpaEvaluation,
  ArpaThresholds,
  OwnShipState,
  RadarTarget,
  ScenarioId,
} from '../types/radar';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export function normalizeAngle(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export function polarToCartesianNm(distanceNm: number, bearingDeg: number): {
  xNm: number;
  yNm: number;
} {
  const rad = normalizeAngle(bearingDeg) * DEG_TO_RAD;
  return {
    xNm: distanceNm * Math.sin(rad),
    yNm: distanceNm * Math.cos(rad),
  };
}

export function cartesianToPolarNm(xNm: number, yNm: number): {
  distanceNm: number;
  bearingDeg: number;
} {
  const distanceNm = Math.hypot(xNm, yNm);
  const bearingDeg = normalizeAngle(Math.atan2(xNm, yNm) * RAD_TO_DEG);
  return { distanceNm, bearingDeg };
}

/**
 * Computes ARPA Closest Point of Approach (CPA) and Time to CPA (TCPA)
 * using relative position and relative velocity vectors of own ship and target.
 */
export function evaluateTargetArpa(
  ownShip: OwnShipState,
  target: RadarTarget,
  thresholds: ArpaThresholds
): ArpaEvaluation {
  // Use radar-measured position if available, else fall back to ground truth
  const dist = target.measuredDistanceNm ?? target.distanceNm;
  const brg = target.measuredBearingDeg ?? target.bearingDeg;

  const relPos = polarToCartesianNm(dist, brg);

  const ownCourseRad = normalizeAngle(ownShip.courseDeg) * DEG_TO_RAD;
  const vxOwn = ownShip.speedKnots * Math.sin(ownCourseRad);
  const vyOwn = ownShip.speedKnots * Math.cos(ownCourseRad);

  const tgtSpeed = target.kind === 'stationary' || target.kind === 'clutter' ? 0 : target.speedKnots;
  const tgtCourseRad = normalizeAngle(target.courseDeg) * DEG_TO_RAD;
  const vxTgt = tgtSpeed * Math.sin(tgtCourseRad);
  const vyTgt = tgtSpeed * Math.cos(tgtCourseRad);

  const dvx = vxTgt - vxOwn;
  const dvy = vyTgt - vyOwn;
  const vRelSq = dvx * dvx + dvy * dvy;

  if (target.kind === 'clutter') {
    return {
      targetId: target.id,
      cpaNm: dist,
      tcpaMin: 0,
      isClosing: false,
      isCollisionRisk: false,
      closestApproachPoint: relPos,
    };
  }

  if (vRelSq < 1e-6) {
    return {
      targetId: target.id,
      cpaNm: dist,
      tcpaMin: 0,
      isClosing: false,
      isCollisionRisk: dist <= thresholds.minSafeCpaNm,
      closestApproachPoint: relPos,
    };
  }

  const tcpaHours = -(relPos.xNm * dvx + relPos.yNm * dvy) / vRelSq;
  const tcpaMin = tcpaHours * 60;
  const isClosing = tcpaHours > 0;

  const effectiveHours = isClosing ? tcpaHours : 0;
  const cpaX = relPos.xNm + dvx * effectiveHours;
  const cpaY = relPos.yNm + dvy * effectiveHours;
  const cpaNm = Math.hypot(cpaX, cpaY);

  const isCollisionRisk =
    (isClosing && cpaNm <= thresholds.minSafeCpaNm && tcpaMin <= thresholds.warnTcpaMin) ||
    dist <= thresholds.minSafeCpaNm * 0.65;

  return {
    targetId: target.id,
    cpaNm,
    tcpaMin,
    isClosing,
    isCollisionRisk,
    closestApproachPoint: { xNm: cpaX, yNm: cpaY },
  };
}

/**
 * Advances ground-truth target positions by dtSeconds relative to own ship kinematics.
 */
export function advanceTargetsKinematics(
  targets: RadarTarget[],
  ownShip: OwnShipState,
  dtSeconds: number,
  maxRangeNm: number
): RadarTarget[] {
  if (dtSeconds <= 0) return targets;
  // Accelerate marine kinematics slightly (e.g. 20x real-time) so vessel motion & trails are clearly visible in class
  const simTimeMultiplier = 20;
  const dtHours = (dtSeconds * simTimeMultiplier) / 3600;

  const ownCourseRad = normalizeAngle(ownShip.courseDeg) * DEG_TO_RAD;
  const vxOwn = ownShip.speedKnots * Math.sin(ownCourseRad);
  const vyOwn = ownShip.speedKnots * Math.cos(ownCourseRad);

  return targets.map((t) => {
    if (t.kind === 'clutter') {
      // Sea clutter drifts slightly around its bearing/range
      const jitterDist = Math.max(0.4, Math.min(maxRangeNm * 0.92, t.distanceNm + (Math.random() - 0.5) * 0.03));
      const jitterBrg = normalizeAngle(t.bearingDeg + (Math.random() - 0.5) * 0.6);
      return {
        ...t,
        distanceNm: jitterDist,
        bearingDeg: jitterBrg,
      };
    }

    const pos = polarToCartesianNm(t.distanceNm, t.bearingDeg);
    const tgtSpeed = t.kind === 'stationary' ? 0 : t.speedKnots;
    const tgtCourseRad = normalizeAngle(t.courseDeg) * DEG_TO_RAD;
    const vxTgt = tgtSpeed * Math.sin(tgtCourseRad);
    const vyTgt = tgtSpeed * Math.cos(tgtCourseRad);

    let nextX = pos.xNm + (vxTgt - vxOwn) * dtHours;
    let nextY = pos.yNm + (vyTgt - vyOwn) * dtHours;
    let polar = cartesianToPolarNm(nextX, nextY);

    // Keep vessel within playable radar horizon by wrapping or gently bounding if it exits far outside
    if (polar.distanceNm > maxRangeNm * 1.15) {
      nextX = -nextX * 0.85;
      nextY = -nextY * 0.85;
      polar = cartesianToPolarNm(nextX, nextY);
    }

    const lastTrail = t.trail[t.trail.length - 1];
    const shouldAppendTrail =
      !lastTrail || Math.hypot(nextX - lastTrail.xNm, nextY - lastTrail.yNm) > 0.12;
    const nextTrail = shouldAppendTrail
      ? [...t.trail.slice(-18), { xNm: nextX, yNm: nextY }]
      : t.trail;

    return {
      ...t,
      distanceNm: Number(polar.distanceNm.toFixed(3)),
      bearingDeg: Number(polar.bearingDeg.toFixed(2)),
      trail: nextTrail,
    };
  });
}

/**
 * Generates simulated radar measurement (quantized range & bearing with subtle RF noise)
 * to clearly distinguish simulated ground truth from radar-processed output.
 */
export function measureTargetEcho(target: RadarTarget): {
  measuredDistanceNm: number;
  measuredBearingDeg: number;
} {
  const rangeQuant = Math.round((target.distanceNm + (Math.random() - 0.5) * 0.04) * 100) / 100;
  const brgQuant = normalizeAngle(
    Math.round((target.bearingDeg + (Math.random() - 0.5) * 0.4) * 10) / 10
  );
  return {
    measuredDistanceNm: Math.max(0.05, rangeQuant),
    measuredBearingDeg: brgQuant,
  };
}

export function createScenarioTargets(scenarioId: ScenarioId): RadarTarget[] {
  if (scenarioId === 'scenario_2') {
    // Open water: zero echoes
    return [];
  }

  if (scenarioId === 'scenario_3') {
    // Sea clutter / false noise echoes only
    return [
      {
        id: 'CLUTTER-01',
        name: 'Sea Clutter Wave Echo',
        kind: 'clutter',
        distanceNm: 3.4,
        bearingDeg: 68,
        speedKnots: 0,
        courseDeg: 0,
        detectedInS2: false,
        plottedInS3: false,
        measuredDistanceNm: null,
        measuredBearingDeg: null,
        lastSweptAngle: null,
        lastEchoTimestamp: null,
        trail: [],
      },
      {
        id: 'CLUTTER-02',
        name: 'Rain Interference Return',
        kind: 'clutter',
        distanceNm: 5.8,
        bearingDeg: 215,
        speedKnots: 0,
        courseDeg: 0,
        detectedInS2: false,
        plottedInS3: false,
        measuredDistanceNm: null,
        measuredBearingDeg: null,
        lastSweptAngle: null,
        lastEchoTimestamp: null,
        trail: [],
      },
    ];
  }

  // Scenario 1 (and default custom start): rich maritime traffic demonstrating detection & ARPA
  return [
    {
      id: 'TGT-01',
      name: 'MV Pacific Horizon',
      kind: 'moving',
      distanceNm: 4.8,
      bearingDeg: 45,
      speedKnots: 16,
      courseDeg: 255, // Crossing toward own ship bow -> triggers ARPA collision risk
      detectedInS2: false,
      plottedInS3: false,
      measuredDistanceNm: null,
      measuredBearingDeg: null,
      lastSweptAngle: null,
      lastEchoTimestamp: null,
      trail: [],
    },
    {
      id: 'TGT-02',
      name: 'MT Coral Star',
      kind: 'moving',
      distanceNm: 7.4,
      bearingDeg: 142,
      speedKnots: 11,
      courseDeg: 95,
      detectedInS2: false,
      plottedInS3: false,
      measuredDistanceNm: null,
      measuredBearingDeg: null,
      lastSweptAngle: null,
      lastEchoTimestamp: null,
      trail: [],
    },
    {
      id: 'BUOY-03',
      name: 'Channel Beacon Alpha',
      kind: 'stationary',
      distanceNm: 3.2,
      bearingDeg: 295,
      speedKnots: 0,
      courseDeg: 0,
      detectedInS2: false,
      plottedInS3: false,
      measuredDistanceNm: null,
      measuredBearingDeg: null,
      lastSweptAngle: null,
      lastEchoTimestamp: null,
      trail: [],
    },
  ];
}
