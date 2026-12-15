import * as THREE from 'three';

/**
 * Generates a procedural sky dome equirectangular canvas texture
 * transitioning from deep maritime zenith blue to warm horizon mist.
 */
export function createSkyTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0.0, '#071426');
  grad.addColorStop(0.35, '#123154');
  grad.addColorStop(0.5, '#2b5876');
  grad.addColorStop(0.56, '#5c859e');
  grad.addColorStop(0.65, '#1a354d');
  grad.addColorStop(1.0, '#07111e');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle horizon solar glow
  const sunGrad = ctx.createRadialGradient(360, 128, 4, 360, 128, 120);
  sunGrad.addColorStop(0, 'rgba(255, 224, 178, 0.45)');
  sunGrad.addColorStop(0.4, 'rgba(186, 220, 240, 0.16)');
  sunGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates a procedural corrugated shipping container texture.
 */
function createContainerTexture(baseHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 64);

  for (let x = 0; x < 128; x += 6) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.fillRect(x, 0, 2, 64);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(x + 2, 0, 1, 64);
  }

  // Border frame
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, 125, 61);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates a soft procedural wake foam texture behind vessels.
 */
function createWakeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, 'rgba(220, 245, 255, 0.65)');
  grad.addColorStop(0.35, 'rgba(186, 230, 253, 0.28)');
  grad.addColorStop(1.0, 'rgba(186, 230, 253, 0.0)');
  ctx.fillStyle = grad;

  // V-shaped Kelvin wake mask
  ctx.beginPath();
  ctx.moveTo(48, 0);
  ctx.lineTo(80, 0);
  ctx.lineTo(122, 256);
  ctx.lineTo(6, 256);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Creates a tapered ship hull ExtrudeGeometry centered at waterline Y=0,
 * pointing forward along -Z (bow at -Z, stern at +Z).
 */
function createHullGeometry(length: number, beam: number, depth: number): THREE.ExtrudeGeometry {
  const halfB = beam / 2;
  const halfL = length / 2;

  const shape = new THREE.Shape();
  // 2D shape in XY, will be extruded along Z then rotated so extrusion is vertical Y
  shape.moveTo(0, halfL); // Bow tip (+Y in 2D -> -Z after rotation)
  shape.quadraticCurveTo(halfB * 0.92, halfL * 0.45, halfB, halfL * 0.1);
  shape.lineTo(halfB, -halfL * 0.72);
  shape.quadraticCurveTo(halfB * 0.85, -halfL, halfB * 0.55, -halfL);
  shape.lineTo(-halfB * 0.55, -halfL);
  shape.quadraticCurveTo(-halfB * 0.85, -halfL, -halfB, -halfL * 0.72);
  shape.lineTo(-halfB, halfL * 0.1);
  shape.quadraticCurveTo(-halfB * 0.92, halfL * 0.45, 0, halfL);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 2,
    curveSegments: 14,
  });

  // Rotate so 2D Y -> -Z (bow), extrusion +Z -> +Y (vertical height)
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export interface MainShipHandle {
  group: THREE.Group;
  radarPivot: THREE.Group;
  radarEmitterMat: THREE.MeshStandardMaterial;
  scannerWorldPosOffset: THREE.Vector3;
  wakeMesh: THREE.Mesh;
}

/**
 * Builds the hero commercial container/cargo vessel as a composite 12-part THREE.Group.
 * Grounded at waterline Y = 0, facing forward along -Z (bearing 000°).
 */
export function buildMainCargoShip(maxAnisotropy: number): MainShipHandle {
  const ship = new THREE.Group();

  // Materials with realistic roughness/metalness contrast
  const lowerHullMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d, // Anti-fouling oxide red boot-topping
    roughness: 0.65,
    metalness: 0.15,
  });
  const upperHullMat = new THREE.MeshStandardMaterial({
    color: 0x162438, // Deep naval steel blue
    roughness: 0.42,
    metalness: 0.35,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x2c3e50, // Non-slip marine deck slate
    roughness: 0.82,
    metalness: 0.1,
  });
  const superstructureMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0, // Painted marine white
    roughness: 0.48,
    metalness: 0.08,
  });
  const bridgeGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1c2e,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const steelMastMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.28,
    metalness: 0.78,
  });
  const funnelMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.45,
    metalness: 0.25,
  });
  const radarEmitterMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.0,
    roughness: 0.25,
    metalness: 0.65,
  });

  // 1. Lower hull (boot-topping around waterline)
  const lowerHullGeo = createHullGeometry(14.8, 2.75, 0.7);
  const lowerHull = new THREE.Mesh(lowerHullGeo, lowerHullMat);
  lowerHull.position.y = -0.38;
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;
  ship.add(lowerHull);

  // 2. Upper steel hull
  const upperHullGeo = createHullGeometry(15.2, 2.86, 1.05);
  const upperHull = new THREE.Mesh(upperHullGeo, upperHullMat);
  upperHull.position.y = 0.28;
  upperHull.castShadow = true;
  upperHull.receiveShadow = true;
  ship.add(upperHull);

  // 3. Main deck surface
  const deckGeo = createHullGeometry(14.5, 2.55, 0.12);
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.y = 1.38;
  deck.receiveShadow = true;
  ship.add(deck);

  // 4. Bow forecastle raised bulwark & anchor capstan
  const forecastle = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.35, 1.6),
    upperHullMat
  );
  forecastle.position.set(0, 1.56, -5.6);
  forecastle.castShadow = true;
  ship.add(forecastle);

  // 5. Cargo container stacks (forward bays)
  const containerColors = ['#0e7490', '#b45309', '#334155', '#047857', '#991b1b'];
  const containerMats = containerColors.map(
    (hex) =>
      new THREE.MeshStandardMaterial({
        map: createContainerTexture(hex, maxAnisotropy),
        roughness: 0.58,
        metalness: 0.22,
      })
  );
  const containerGeo = new THREE.BoxGeometry(0.68, 0.52, 1.65);

  const bayZPositions = [-3.9, -2.05, -0.2, 1.65];
  const colXPositions = [-0.74, 0, 0.74];
  bayZPositions.forEach((bz, bIdx) => {
    colXPositions.forEach((cx, cIdx) => {
      const stackHeight = (bIdx + cIdx) % 3 === 0 ? 2 : 1;
      for (let tier = 0; tier < stackHeight; tier++) {
        const mat = containerMats[(bIdx * 3 + cIdx + tier) % containerMats.length];
        const box = new THREE.Mesh(containerGeo, mat);
        box.position.set(cx, 1.76 + tier * 0.53, bz);
        box.castShadow = true;
        box.receiveShadow = true;
        ship.add(box);
      }
    });
  });

  // 6. Aft Accommodation Superstructure (3 stepped tiers)
  const tier1 = new THREE.Mesh(
    new THREE.BoxGeometry(2.35, 0.95, 2.3),
    superstructureMat
  );
  tier1.position.set(0, 1.95, 4.35);
  tier1.castShadow = true;
  tier1.receiveShadow = true;
  ship.add(tier1);

  const tier2 = new THREE.Mesh(
    new THREE.BoxGeometry(2.05, 0.85, 1.85),
    superstructureMat
  );
  tier2.position.set(0, 2.85, 4.4);
  tier2.castShadow = true;
  tier2.receiveShadow = true;
  ship.add(tier2);

  // 7. Navigation Bridge Deck with wide bridge wings
  const bridgeBody = new THREE.Mesh(
    new THREE.BoxGeometry(2.85, 0.72, 1.35),
    superstructureMat
  );
  bridgeBody.position.set(0, 3.63, 4.28);
  bridgeBody.castShadow = true;
  ship.add(bridgeBody);

  // 8. Wraparound tinted bridge observation windows
  const bridgeWindows = new THREE.Mesh(
    new THREE.BoxGeometry(2.88, 0.34, 1.38),
    bridgeGlassMat
  );
  bridgeWindows.position.set(0, 3.68, 4.25);
  ship.add(bridgeWindows);

  // 9. Smokestack / Funnel aft of the bridge
  const funnel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.42, 1.35, 14),
    funnelMat
  );
  funnel.position.set(0, 3.45, 5.65);
  funnel.castShadow = true;
  ship.add(funnel);

  const funnelCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.33, 0.22, 14),
    upperHullMat
  );
  funnelCap.position.set(0, 4.18, 5.65);
  ship.add(funnelCap);

  // 10. Port (Red) and Starboard (Green) navigation wing lights
  const portLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  portLight.position.set(-1.42, 3.85, 4.15);
  ship.add(portLight);

  const stbdLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0x22c55e })
  );
  stbdLight.position.set(1.42, 3.85, 4.15);
  ship.add(stbdLight);

  // 11. Radar Mast Pedestal above the bridge roof
  const mastBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.24, 1.15, 12),
    steelMastMat
  );
  mastBase.position.set(0, 4.56, 4.2);
  mastBase.castShadow = true;
  ship.add(mastBase);

  const mastCrossbar = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.08, 0.14),
    steelMastMat
  );
  mastCrossbar.position.set(0, 4.82, 4.2);
  ship.add(mastCrossbar);

  // 12. Rotating Marine Radar Antenna Scanner (Open-Array Waveguide)
  const radarPivot = new THREE.Group();
  radarPivot.position.set(0, 5.22, 4.2);

  const scannerGearbox = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.22, 0.22, 14),
    steelMastMat
  );
  radarPivot.add(scannerGearbox);

  // Open-array waveguide bar (oriented perpendicular to beam look direction so broadside sweeps!)
  const antennaBar = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.14, 0.18),
    superstructureMat
  );
  antennaBar.position.set(0, 0.14, 0);
  antennaBar.castShadow = true;
  radarPivot.add(antennaBar);

  // Front emitting waveguide strip (points toward -Z when radarPivot.rotation.y === 0)
  const emitterFace = new THREE.Mesh(
    new THREE.BoxGeometry(1.62, 0.08, 0.05),
    radarEmitterMat
  );
  emitterFace.position.set(0, 0.14, -0.095);
  radarPivot.add(emitterFace);

  ship.add(radarPivot);

  // Wake trail plane behind stern
  const wakeMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 12),
    new THREE.MeshBasicMaterial({
      map: createWakeTexture(maxAnisotropy),
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    })
  );
  wakeMesh.rotation.x = -Math.PI / 2;
  wakeMesh.position.set(0, 0.05, 12.5);
  ship.add(wakeMesh);

  return {
    group: ship,
    radarPivot,
    radarEmitterMat,
    scannerWorldPosOffset: new THREE.Vector3(0, 5.36, 4.2),
    wakeMesh,
  };
}

export interface TargetObjectHandle {
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  beaconMesh: THREE.Mesh;
  beaconMat: THREE.MeshBasicMaterial;
}

/**
 * Builds a surrounding target vessel, stationary maritime buoy, or sea-clutter patch.
 */
export function buildTargetObject(
  kind: 'moving' | 'stationary' | 'clutter',
  maxAnisotropy: number
): TargetObjectHandle {
  const group = new THREE.Group();

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ringMesh = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 3.15, 36),
    ringMat
  );
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.08;
  group.add(ringMesh);

  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.0,
  });
  const beaconMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.45, 0),
    beaconMat
  );
  beaconMesh.position.y = 4.6;
  group.add(beaconMesh);

  if (kind === 'moving') {
    // Feeder vessel / coastal freighter (composite 6-part model)
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.45,
      metalness: 0.35,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x9a3412,
      roughness: 0.6,
      metalness: 0.15,
    });
    const cabinMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.5,
      metalness: 0.1,
    });

    const lower = new THREE.Mesh(createHullGeometry(7.2, 1.65, 0.45), trimMat);
    lower.position.y = -0.22;
    lower.castShadow = true;
    group.add(lower);

    const upper = new THREE.Mesh(createHullGeometry(7.5, 1.72, 0.65), hullMat);
    upper.position.y = 0.2;
    upper.castShadow = true;
    group.add(upper);

    const cargoHold = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.48, 3.1),
      new THREE.MeshStandardMaterial({
        map: createContainerTexture('#0369a1', maxAnisotropy),
        roughness: 0.58,
        metalness: 0.2,
      })
    );
    cargoHold.position.set(0, 1.05, -0.45);
    cargoHold.castShadow = true;
    group.add(cargoHold);

    const bridge = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 1.05, 1.25),
      cabinMat
    );
    bridge.position.set(0, 1.35, 2.05);
    bridge.castShadow = true;
    group.add(bridge);

    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.09, 0.85, 8),
      cabinMat
    );
    mast.position.set(0, 2.28, 2.05);
    group.add(mast);

    const wake = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 6.5),
      new THREE.MeshBasicMaterial({
        map: createWakeTexture(maxAnisotropy),
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      })
    );
    wake.rotation.x = -Math.PI / 2;
    wake.position.set(0, 0.04, 6.6);
    group.add(wake);
  } else if (kind === 'stationary') {
    // Maritime Navigation Channel Buoy
    const buoyMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.42,
      metalness: 0.25,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.35,
      metalness: 0.7,
    });

    const floatBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 0.95, 0.65, 16),
      buoyMat
    );
    floatBase.position.y = 0.2;
    floatBase.castShadow = true;
    group.add(floatBase);

    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.65, 1.5, 8),
      steelMat
    );
    tower.position.y = 1.2;
    tower.castShadow = true;
    group.add(tower);

    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    lamp.position.y = 2.05;
    group.add(lamp);

    ringMesh.scale.set(0.75, 0.75, 0.75);
    beaconMesh.position.y = 3.0;
  } else {
    // Clutter / Sea Squall / Noise Patch
    const clutterMat = new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (let i = 0; i < 4; i++) {
      const puff = new THREE.Mesh(
        new THREE.CircleGeometry(0.95 + i * 0.28, 16),
        clutterMat
      );
      puff.rotation.x = -Math.PI / 2;
      puff.position.set(
        (i - 1.5) * 0.85,
        0.07 + i * 0.01,
        ((i % 2) - 0.5) * 0.9
      );
      group.add(puff);
    }
    ringMesh.scale.set(0.85, 0.85, 0.85);
    beaconMesh.position.y = 2.2;
  }

  return { group, ringMesh, ringMat, beaconMesh, beaconMat };
}
