import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Camera, AlertTriangle } from 'lucide-react';
import {
  ArpaEvaluation,
  BinaryBit,
  FsmInputs,
  OperationMode,
  OwnShipState,
  RadarState,
  RadarTarget,
  TransitionResult,
} from '../types/radar';
import { FSM_STATES } from '../engine/fsm';
import {
  buildMainCargoShip,
  buildTargetObject,
  createSkyTexture,
  TargetObjectHandle,
} from '../three/shipModels';

interface OutsideShipViewProps {
  currentState: RadarState;
  nextExpected: TransitionResult;
  inputs: FsmInputs;
  mode: OperationMode;
  sweepAngleDeg: number;
  rangeNm: number;
  ownShip: OwnShipState;
  targets: RadarTarget[];
  arpaMap: Record<string, ArpaEvaluation>;
  collisionAlarmActive: boolean;
  onChangeMode: (mode: OperationMode) => void;
  onChangeInput: (key: keyof FsmInputs, value: BinaryBit) => void;
}

type CameraPresetId = 'overview' | 'mast' | 'topdown' | 'bow';

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: {
    label: '3/4 Maritime',
    pos: [26, 17, 29],
    target: [0, 2, 0],
  },
  mast: {
    label: 'Radar Mast',
    pos: [6.5, 8.2, 10.5],
    target: [0, 5.1, 4.2],
  },
  topdown: {
    label: 'Aerial Scope',
    pos: [0, 74, 10],
    target: [0, 0, 0],
  },
  bow: {
    label: 'Bow Chase',
    pos: [-14, 5.5, -18],
    target: [0, 2.5, 2],
  },
};

// Reusable module-scope math objects (zero per-frame GC allocation)
const _vTargetPos = new THREE.Vector3();
const _vEchoDir = new THREE.Vector3();
const _vProj = new THREE.Vector3();
const _vScannerWorld = new THREE.Vector3();
const _vDesiredCamPos = new THREE.Vector3();
const _vDesiredTarget = new THREE.Vector3();

interface TargetLabelScreen {
  id: string;
  name: string;
  x: number;
  y: number;
  statusText: string;
  tone: 'emerald' | 'amber' | 'rose' | 'slate';
}

function mapNmToSceneRadius(distanceNm: number, rangeNm: number): number {
  const safeRange = Math.max(1, rangeNm);
  return 11 + (distanceNm / safeRange) * 48;
}

export function OutsideShipView({
  currentState,
  nextExpected,
  inputs,
  mode,
  sweepAngleDeg,
  rangeNm,
  ownShip,
  targets,
  arpaMap,
  collisionAlarmActive,
  onChangeMode,
  onChangeInput,
}: OutsideShipViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activePreset, setActivePreset] = useState<CameraPresetId>('overview');
  const [contextLost, setContextLost] = useState(false);
  const [screenLabels, setScreenLabels] = useState<TargetLabelScreen[]>([]);

  // Refs synced to live React props so WebGL canvas mounts once and never resets
  const simRef = useRef({
    currentState,
    sweepAngleDeg,
    rangeNm,
    ownShip,
    targets,
    arpaMap,
  });
  simRef.current = {
    currentState,
    sweepAngleDeg,
    rangeNm,
    ownShip,
    targets,
    arpaMap,
  };

  const cameraTransitionRef = useRef<{
    active: boolean;
    preset: CameraPresetId;
  }>({ active: false, preset: 'overview' });

  const handleSelectCameraPreset = (preset: CameraPresetId) => {
    setActivePreset(preset);
    cameraTransitionRef.current = { active: true, preset };
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Software WebGL probe (used strictly for render cost tuning, never changes scene content)
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = container.clientWidth || 1280;
    const height = container.clientHeight || 680;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener(
      'webglcontextrestored',
      handleContextRestored
    );

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    const skyTex = createSkyTexture(maxAniso);
    scene.background = skyTex;
    scene.fog = new THREE.FogExp2(0x193752, 0.0042);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.5, 450);
    camera.position.set(...CAMERA_PRESETS.overview.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 7;
    controls.maxDistance = 135;
    controls.minPolarAngle = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.035;
    controls.target.set(...CAMERA_PRESETS.overview.target);

    const onControlsStart = () => {
      cameraTransitionRef.current.active = false;
    };
    controls.addEventListener('start', onControlsStart);

    // 3-Point Maritime Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0b253d, 0.75);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.1);
    sunLight.position.set(42, 54, -28);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 5;
      sunLight.shadow.camera.far = 160;
      const d = 32;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.normalBias = 0.02;
    }
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rimLight.position.set(-35, 18, 40);
    scene.add(rimLight);

    // Animated Ocean Surface with PBR Lighting + GLSL Wave Displacement
    const oceanGeo = new THREE.PlaneGeometry(460, 460, 88, 88);
    oceanGeo.rotateX(-Math.PI / 2);
    const waveUniform = { uTime: { value: 0 } };
    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x09243b,
      roughness: 0.24,
      metalness: 0.62,
      envMapIntensity: 1.15,
    });
    oceanMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = waveUniform.uTime;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uTime;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float w1 = sin(transformed.x * 0.14 + uTime * 1.4) * 0.16;
           float w2 = cos(transformed.z * 0.11 + uTime * 1.15) * 0.16;
           float w3 = sin((transformed.x + transformed.z) * 0.07 - uTime * 0.85) * 0.12;
           transformed.y += w1 + w2 + w3;`
        );
    };
    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.receiveShadow = true;
    scene.add(oceanMesh);

    // Calibrated concentric range rings on sea surface matching 25/50/75/100% of radar rangeNm
    const seaRangeGroup = new THREE.Group();
    const seaRingMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    [0.25, 0.5, 0.75, 1.0].forEach((frac) => {
      const r = 11 + frac * 48;
      const ringGeo = new THREE.RingGeometry(r - 0.14, r + 0.14, 72);
      ringGeo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(ringGeo, seaRingMat);
      mesh.position.y = 0.09;
      seaRangeGroup.add(mesh);
    });
    scene.add(seaRangeGroup);

    // Hero Cargo Ship
    const mainShip = buildMainCargoShip(maxAniso);
    scene.add(mainShip.group);

    // S1 Directional Radar Beam Wedge (originates from radar mast height)
    const beamGroup = new THREE.Group();
    const beamRadius = 60;
    const beamSectorGeo = new THREE.CircleGeometry(
      beamRadius,
      20,
      Math.PI / 2 - 0.14,
      0.28
    );
    beamSectorGeo.rotateX(-Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beamMesh = new THREE.Mesh(beamSectorGeo, beamMat);
    beamMesh.position.y = 0.15;
    beamGroup.add(beamMesh);

    // Center ray line from antenna downward/outward
    const rayGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 5.36, 0),
      new THREE.Vector3(0, 0.2, -beamRadius),
    ]);
    const rayMat = new THREE.LineBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.75,
    });
    const rayLine = new THREE.Line(rayGeo, rayMat);
    beamGroup.add(rayLine);
    scene.add(beamGroup);

    // S1 Expanding Circular RF Pulse Waves (pooled 3 rings)
    const rfPulseRings: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }[] = [];
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const geo = new THREE.RingGeometry(0.85, 1.0, 56);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = 5.3;
      scene.add(mesh);
      rfPulseRings.push({ mesh, mat, phase: i / 3 });
    }

    // S2 Reflected Echo Wave Visuals (amber pulse traveling from target back to ship antenna)
    const echoGroup = new THREE.Group();
    const echoPulseMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0,
    });
    const echoPulseSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.65, 16, 16),
      echoPulseMat
    );
    echoGroup.add(echoPulseSphere);

    const echoWaveRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const echoWaveRingGeo = new THREE.RingGeometry(0.9, 1.15, 32);
    echoWaveRingGeo.rotateX(-Math.PI / 2);
    const echoWaveRing = new THREE.Mesh(echoWaveRingGeo, echoWaveRingMat);
    echoGroup.add(echoWaveRing);

    const echoLinkPoints = [new THREE.Vector3(), new THREE.Vector3()];
    const echoLinkGeo = new THREE.BufferGeometry().setFromPoints(echoLinkPoints);
    const echoLinkMat = new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0,
    });
    const echoLinkLine = new THREE.Line(echoLinkGeo, echoLinkMat);
    echoGroup.add(echoLinkLine);
    scene.add(echoGroup);

    // Dynamic surrounding target handles
    const targetHandles = new Map<
      string,
      TargetObjectHandle & { kind: RadarTarget['kind'] }
    >();

    // Pre-warm shaders once on GPU devices
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 1280;
      const h = container.clientHeight || 680;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let labelUpdateAccum = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function syncTargetHandles(currentTargets: RadarTarget[]) {
      const activeIds = new Set(currentTargets.map((t) => t.id));
      // Remove stale targets
      for (const [id, handle] of targetHandles.entries()) {
        if (!activeIds.has(id)) {
          scene.remove(handle.group);
          targetHandles.delete(id);
        }
      }

      // Add or replace changed-kind targets
      currentTargets.forEach((t) => {
        const existing = targetHandles.get(t.id);
        if (existing && existing.kind !== t.kind) {
          scene.remove(existing.group);
          targetHandles.delete(t.id);
        }
        if (!targetHandles.has(t.id)) {
          const built = buildTargetObject(t.kind, maxAniso);
          scene.add(built.group);
          targetHandles.set(t.id, { ...built, kind: t.kind });
        }
      });
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(0.1, clock.getDelta());
      const elapsed = clock.elapsedTime;
      waveUniform.uTime.value = elapsed;

      const {
        currentState: st,
        sweepAngleDeg: sweepDeg,
        rangeNm: rNm,
        ownShip: shipKin,
        targets: curTargets,
        arpaMap: curArpa,
      } = simRef.current;

      // 1. Update Main Ship heading, gentle ocean pitch/roll, and wake visibility
      const shipHeadingRad = -THREE.MathUtils.degToRad(shipKin.courseDeg);
      mainShip.group.rotation.y = shipHeadingRad;
      mainShip.group.rotation.z = Math.sin(elapsed * 1.1) * 0.015;
      mainShip.group.rotation.x = Math.cos(elapsed * 0.85) * 0.01;
      mainShip.group.position.y = Math.sin(elapsed * 1.3) * 0.06;
      mainShip.wakeMesh.visible = shipKin.speedKnots > 0;

      // Compute world position of radar antenna on top of bridge mast
      _vScannerWorld
        .copy(mainShip.scannerWorldPosOffset)
        .applyAxisAngle(THREE.Object3D.DEFAULT_UP, shipHeadingRad)
        .add(mainShip.group.position);

      // 2. Synchronize Physical Radar Antenna Rotation with FSM!
      // Sweeps continuously in S1; stationary in S0 (and holds angle in S2/S3)
      const worldSweepRad = -THREE.MathUtils.degToRad(sweepDeg);
      // radarPivot is a child of mainShip.group, so subtract shipHeadingRad to align with world bearing
      mainShip.radarPivot.rotation.y = worldSweepRad - shipHeadingRad;
      mainShip.radarEmitterMat.emissiveIntensity =
        st === 'S1' ? 1.8 : st === 'S2' ? 0.9 : st === 'S3' ? 0.45 : 0.0;

      // 3. Synchronize RF Pulse Visualization (S1)
      if (st === 'S1') {
        beamGroup.visible = true;
        beamGroup.position.set(_vScannerWorld.x, 0, _vScannerWorld.z);
        beamGroup.rotation.y = worldSweepRad;
        beamMat.opacity = 0.22;
        rayMat.opacity = 0.8;

        rfPulseRings.forEach((ring) => {
          ring.phase = (ring.phase + delta * 0.55) % 1;
          const s = 1 + ring.phase * 58;
          ring.mesh.visible = true;
          ring.mesh.position.set(_vScannerWorld.x, 5.2 - ring.phase * 4.8, _vScannerWorld.z);
          ring.mesh.scale.set(s, 1, s);
          ring.mat.opacity = (1 - ring.phase) * 0.45;
        });
      } else {
        beamGroup.visible = false;
        rfPulseRings.forEach((ring) => {
          ring.mesh.visible = false;
        });
      }

      // 4. Synchronize Surrounding Vessels & Target Highlighting
      syncTargetHandles(curTargets);
      let s2Target: RadarTarget | undefined;

      curTargets.forEach((t, idx) => {
        const handle = targetHandles.get(t.id);
        if (!handle) return;

        const brgRad = THREE.MathUtils.degToRad(t.bearingDeg);
        const sceneDist = mapNmToSceneRadius(t.distanceNm, rNm);
        const tx = sceneDist * Math.sin(brgRad);
        const tz = -sceneDist * Math.cos(brgRad);

        handle.group.position.set(
          tx,
          Math.sin(elapsed * 1.4 + idx) * 0.05,
          tz
        );
        if (t.kind === 'moving') {
          handle.group.rotation.y = -THREE.MathUtils.degToRad(t.courseDeg);
          handle.group.rotation.z = Math.sin(elapsed * 1.2 + idx) * 0.02;
        }

        const isDetectedInS2 = st === 'S2' && t.detectedInS2;
        if (isDetectedInS2) s2Target = t;

        const isPlotted = st !== 'S0' && t.plottedInS3 && t.kind !== 'clutter';
        const isDanger = Boolean(curArpa[t.id]?.isCollisionRisk);

        if (isDetectedInS2) {
          handle.ringMat.color.setHex(0xf59e0b);
          handle.ringMat.opacity = 0.85;
          handle.beaconMat.color.setHex(0xf59e0b);
          handle.beaconMat.opacity = 0.9;
          handle.beaconMesh.rotation.y += delta * 2.4;
        } else if (isPlotted) {
          const hex = isDanger ? 0xef4444 : 0x10b981;
          handle.ringMat.color.setHex(hex);
          handle.ringMat.opacity = isDanger ? 0.92 : 0.72;
          handle.beaconMat.color.setHex(hex);
          handle.beaconMat.opacity = 0.92;
          handle.beaconMesh.rotation.y += delta * 1.6;
        } else {
          handle.ringMat.opacity = 0;
          handle.beaconMat.opacity = 0;
        }
      });

      // Fallback in Manual Mode if user stepped into S2 without an auto-flagged target
      if (st === 'S2' && !s2Target && curTargets.length > 0) {
        s2Target = curTargets[0];
      }

      // 5. S2 Reflected Echo Wave Traveling Back Toward Radar Antenna
      if (st === 'S2' && s2Target) {
        echoGroup.visible = true;
        const brgRad = THREE.MathUtils.degToRad(s2Target.bearingDeg);
        const sceneDist = mapNmToSceneRadius(s2Target.distanceNm, rNm);
        _vTargetPos.set(
          sceneDist * Math.sin(brgRad),
          1.4,
          -sceneDist * Math.cos(brgRad)
        );

        const echoT = (elapsed * 1.35) % 1; // 0 = at target, 1 = arrives at radar antenna
        _vEchoDir.lerpVectors(_vTargetPos, _vScannerWorld, echoT);
        echoPulseSphere.position.copy(_vEchoDir);
        echoPulseMat.opacity = Math.sin(echoT * Math.PI) * 0.95;

        const waveScale = 1.2 + echoT * 6;
        echoWaveRing.position.set(_vEchoDir.x, 0.25, _vEchoDir.z);
        echoWaveRing.scale.set(waveScale, 1, waveScale);
        echoWaveRingMat.opacity = (1 - echoT) * 0.65;

        const posAttr = echoLinkGeo.getAttribute('position') as THREE.BufferAttribute;
        posAttr.setXYZ(0, _vTargetPos.x, _vTargetPos.y, _vTargetPos.z);
        posAttr.setXYZ(1, _vScannerWorld.x, _vScannerWorld.y, _vScannerWorld.z);
        posAttr.needsUpdate = true;
        echoLinkMat.opacity = 0.55;
      } else {
        echoGroup.visible = false;
      }

      // 6. Smooth Camera Preset Interpolation
      if (cameraTransitionRef.current.active) {
        const preset = CAMERA_PRESETS[cameraTransitionRef.current.preset];
        _vDesiredCamPos.set(...preset.pos);
        _vDesiredTarget.set(...preset.target);

        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          _vDesiredCamPos.x,
          5.5,
          delta
        );
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          _vDesiredCamPos.y,
          5.5,
          delta
        );
        camera.position.z = THREE.MathUtils.damp(
          camera.position.z,
          _vDesiredCamPos.z,
          5.5,
          delta
        );

        controls.target.x = THREE.MathUtils.damp(
          controls.target.x,
          _vDesiredTarget.x,
          5.5,
          delta
        );
        controls.target.y = THREE.MathUtils.damp(
          controls.target.y,
          _vDesiredTarget.y,
          5.5,
          delta
        );
        controls.target.z = THREE.MathUtils.damp(
          controls.target.z,
          _vDesiredTarget.z,
          5.5,
          delta
        );

        if (camera.position.distanceTo(_vDesiredCamPos) < 0.15) {
          cameraTransitionRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      // Update projected 2D HTML target tags at ~15fps for crisp readability without React churn
      labelUpdateAccum += delta;
      if (labelUpdateAccum >= 0.07) {
        labelUpdateAccum = 0;
        const w = renderer.domElement.clientWidth || width;
        const h = renderer.domElement.clientHeight || height;
        const nextLabels: TargetLabelScreen[] = [];

        curTargets.forEach((t) => {
          const handle = targetHandles.get(t.id);
          if (!handle) return;
          _vProj.copy(handle.group.position);
          _vProj.y += t.kind === 'stationary' ? 3.8 : 5.4;
          _vProj.project(camera);

          if (_vProj.z > 1) return; // Behind camera
          const sx = ((_vProj.x + 1) / 2) * w;
          const sy = ((-_vProj.y + 1) / 2) * h;
          if (sx < 20 || sx > w - 20 || sy < 20 || sy > h - 20) return;

          const isS2 = st === 'S2' && t.detectedInS2;
          const isPlotted = st !== 'S0' && t.plottedInS3 && t.kind !== 'clutter';
          const arpa = curArpa[t.id];
          const isDanger = Boolean(isPlotted && arpa?.isCollisionRisk);

          let statusText = `${t.distanceNm.toFixed(1)} NM`;
          let tone: TargetLabelScreen['tone'] = 'slate';

          if (st === 'S0') {
            statusText = `${t.distanceNm.toFixed(1)} NM`;
            tone = 'slate';
          } else if (isS2) {
            statusText =
              t.kind === 'clutter'
                ? 'ECHO RX · NOISE'
                : 'ECHO RX · PROCESSING';
            tone = 'amber';
          } else if (isDanger) {
            statusText = `WARNING · CPA ${arpa.cpaNm.toFixed(2)} NM`;
            tone = 'rose';
          } else if (isPlotted) {
            statusText = `DETECTED · ${t.distanceNm.toFixed(1)} NM`;
            tone = 'emerald';
          }

          nextLabels.push({
            id: t.id,
            name: t.name,
            x: sx,
            y: sy,
            statusText,
            tone,
          });
        });

        setScreenLabels(nextLabels);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('start', onControlsStart);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        handleContextRestored
      );
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
      skyTex.dispose();
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const stateMeta = FSM_STATES[currentState];

  return (
    <div className="relative h-[calc(100vh-66px)] min-h-[620px] w-full overflow-hidden bg-[#060E1A]">
      {/* Isolated WebGL Mount Container */}
      <div ref={mountRef} className="h-full w-full" />

      {/* WebGL Context Lost Fallback */}
      {contextLost && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#060E1A]/90 text-sm text-slate-200">
          3D WebGL context interrupted. Restoring maritime viewport...
        </div>
      )}

      {/* Top-Left Minimal Telemetry Spec Readout (Non-occluding) */}
      <div className="pointer-events-none absolute top-4 left-4 z-10 rounded border border-[#1E3A5F] bg-[#07101E]/88 px-3.5 py-2.5 text-xs">
        <div className="flex items-center gap-2 font-display font-semibold text-slate-100">
          <span>OUTSIDE SHIP VIEW · 3D MARITIME ENVIRONMENT</span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-slate-300">
          <span>
            STATE: <strong className="text-cyan-300">{stateMeta.code} {stateMeta.name}</strong>
          </span>
          <span>·</span>
          <span>
            ANTENNA:{' '}
            <strong className={currentState === 'S1' ? 'text-emerald-300' : 'text-slate-400'}>
              {currentState === 'S1'
                ? `ROTATING ${sweepAngleDeg.toFixed(0).padStart(3, '0')}°`
                : 'STOPPED'}
            </strong>
          </span>
          <span>·</span>
          <span>
            RF:{' '}
            <strong
              className={
                currentState === 'S1'
                  ? 'text-cyan-300'
                  : currentState === 'S2'
                    ? 'text-amber-300'
                    : currentState === 'S3'
                      ? 'text-emerald-300'
                      : 'text-slate-400'
              }
            >
              {currentState === 'S0'
                ? 'OFF'
                : currentState === 'S1'
                  ? 'TX PULSES'
                  : currentState === 'S2'
                    ? 'ECHO RX'
                    : 'ARPA UPDATE'}
            </strong>
          </span>
        </div>
      </div>

      {/* Collision Alarm Banner in Outside View */}
      {collisionAlarmActive && currentState !== 'S0' && (
        <div
          role="alert"
          className="pointer-events-none absolute top-4 right-4 z-10 flex items-center gap-2 rounded border border-rose-500/70 bg-rose-950/90 px-3 py-2 text-xs font-semibold text-rose-100"
        >
          <AlertTriangle className="h-4 w-4 text-rose-400" aria-hidden="true" />
          <span>ARPA COLLISION WARNING ACTIVE</span>
        </div>
      )}

      {/* Projected 3D Target Status Callout Labels */}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {screenLabels.map((lbl) => {
          const toneClasses =
            lbl.tone === 'rose'
              ? 'border-rose-500/70 bg-rose-950/90 text-rose-100'
              : lbl.tone === 'amber'
                ? 'border-amber-500/70 bg-amber-950/90 text-amber-100'
                : lbl.tone === 'emerald'
                  ? 'border-emerald-500/70 bg-emerald-950/90 text-emerald-100'
                  : 'border-[#253D61] bg-[#07101E]/85 text-slate-300';

          return (
            <div
              key={lbl.id}
              style={{
                transform: `translate3d(${lbl.x}px, ${lbl.y}px, 0) translate(-50%, -100%)`,
              }}
              className={`absolute top-0 left-0 rounded border px-2 py-1 font-mono text-[10px] leading-tight whitespace-nowrap ${toneClasses}`}
            >
              <div className="font-semibold">{lbl.id} · {lbl.name}</div>
              <div>{lbl.statusText}</div>
            </div>
          );
        })}
      </div>

      {/* Unified Collapsible Bottom Control Dock (Zero Mid-Screen Occlusion) */}
      <div className="pointer-events-none absolute bottom-4 left-1/2 z-20 flex w-[min(940px,95vw)] -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded border border-[#243B5E] bg-[#081120]/95 px-3 py-1 text-[11px] font-medium text-slate-200 hover:bg-[#10203A]"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              <span>Show Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto w-full rounded-lg border border-[#1E3A5F] bg-[#081120]/95 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Camera Angle Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 mr-1">
                  <Camera className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                  <span>Camera:</span>
                </span>
                {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((presetKey) => (
                  <button
                    key={presetKey}
                    type="button"
                    onClick={() => handleSelectCameraPreset(presetKey)}
                    className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      activePreset === presetKey
                        ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                        : 'border border-[#1D314F] bg-[#0B1628] text-slate-300 hover:bg-[#132542]'
                    }`}
                  >
                    {CAMERA_PRESETS[presetKey].label}
                  </button>
                ))}
              </div>

              {/* Quick Mode & Digital Input Toggles synced with FSM */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-0.5 rounded border border-[#1C2D47] bg-[#060B14] p-0.5">
                  <button
                    type="button"
                    onClick={() => onChangeMode('MANUAL')}
                    className={`px-2 py-1 text-[10px] font-semibold rounded ${
                      mode === 'MANUAL'
                        ? 'bg-cyan-500/20 text-cyan-200'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    MANUAL
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeMode('AUTO')}
                    className={`px-2 py-1 text-[10px] font-semibold rounded ${
                      mode === 'AUTO'
                        ? 'bg-emerald-500/20 text-emerald-200'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    AUTO
                  </button>
                </div>

                <div className="flex items-center gap-1 font-mono text-[11px]">
                  {(['P', 'E', 'R', 'C'] as const).map((bit) => (
                    <button
                      key={bit}
                      type="button"
                      onClick={() =>
                        onChangeInput(bit, inputs[bit] === 1 ? 0 : 1)
                      }
                      title={`Toggle ${bit} input (switches to Manual Mode)`}
                      className={`rounded border px-2 py-1 transition-colors ${
                        inputs[bit] === 1
                          ? 'border-cyan-500/60 bg-cyan-600/30 text-cyan-100'
                          : 'border-[#1E3250] bg-[#0B1424] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {bit}={inputs[bit]}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#15243B] pt-2 text-[11px] text-slate-400">
              <span>
                Drag to orbit · Scroll to zoom · Right-drag to pan · Next Guard:{' '}
                <strong className="font-mono text-cyan-300">
                  {nextExpected.from} → {nextExpected.to} ({nextExpected.guardLabel})
                </strong>
              </span>
              <span className="font-mono text-[10px] text-slate-400">
                Cyan: RF Pulse · Amber: Echo Return · Emerald/Red: S3 Target
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
