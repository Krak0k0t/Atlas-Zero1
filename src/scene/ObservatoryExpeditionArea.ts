import * as THREE from 'three';
import type { ResourceManager } from '../core/ResourceManager';
import type {
  PortCalderaDistrict,
  SolidObb,
  WalkableZone,
} from './PortCalderaDistrict';
import type { ProceduralTexturePack } from './ProceduralTextures';

export interface ObservatoryAnchors {
  cliffGate: THREE.Object3D;
  watchpostTablet: THREE.Object3D;
  coordinateTablet: THREE.Object3D;
  brokenInstrument: THREE.Object3D;
  starChart: THREE.Object3D;
  observationLog: THREE.Object3D;
  sealedBox: THREE.Object3D;
  astrolabe: THREE.Object3D;
  telescope: THREE.Object3D;
}

/**
 * Logical 3-Ring Mechanical Astrolabe Puzzle constants (Task 7 Section 6 — fixed, non-random).
 * Clues are distributed across:
 *   Ring 0 (Outer — Horizon/Azimuth): Coordinate Tablet & Broken Theodolite -> index 2 ("120° · ЮВ")
 *   Ring 1 (Middle — Constellation):  Zero Meridian Star Chart              -> index 3 ("IV · Корона")
 *   Ring 2 (Inner — Meridian Shift):  Old Observation Log & Meridian Compass -> index 2 ("+07°00′")
 */
export const ASTROLABE_RING_LABELS: readonly [readonly string[], readonly string[], readonly string[]] = [
  ['0° · С', '60° · СВ', '120° · ЮВ', '180° · Ю', '240° · ЮЗ', '300° · СЗ'],
  ['I · Якорь', 'II · Фонарь', 'III · Киль', 'IV · Корона', 'V · Маяк', 'VI · Компас'],
  ['00°00′', '+03°30′', '+07°00′', '+11°15′', '-04°00′', '-07°00′'],
];

export const ASTROLABE_INITIAL_RINGS: readonly [number, number, number] = [0, 1, 4];
export const ASTROLABE_SOLUTION: readonly [number, number, number] = [2, 3, 2];

export const SERAPHINA_OBSERVATORY_SPOT = { x: 75.4, y: 20.4, z: -333.6, yaw: 2.35 };

function addSegmentZone(
  list: WalkableZone[],
  id: string,
  label: string,
  p0: [number, number, number],
  p1: [number, number, number],
  halfW: number,
  surface: 'stone' | 'wood' = 'stone'
): { cx: number; cz: number; len: number; ry: number } {
  const dx = p1[0] - p0[0];
  const dz = p1[2] - p0[2];
  const len = Math.hypot(dx, dz);
  const ry = Math.atan2(-dx, -dz); // local -Z points from p0 -> p1
  const cx = (p0[0] + p1[0]) * 0.5;
  const cz = (p0[2] + p1[2]) * 0.5;
  list.push({
    id,
    label,
    cx,
    cz,
    halfW,
    halfD: len * 0.5 + 0.95, // Generous overlap into landing pads for snag-free transitions
    rotY: ry,
    yStart: p1[1], // at local -halfD (p1)
    yEnd: p0[1],   // at local +halfD (p0)
    slopeAxis: 'z',
    surface,
  });
  return { cx, cz, len, ry };
}

/**
 * Deterministic stratified coastal limestone cliff massif geometry builder.
 * Creates natural stepped strata, craggy promontory silhouettes, and height-graded
 * vertex colors (wet tidal rock -> warm ochre limestone -> coastal moss ledges).
 */
function buildSculptedCliffMassif(
  x: number,
  z: number,
  rx: number,
  rz: number,
  topY: number,
  seed: number,
  cliffMat: THREE.Material
): THREE.Mesh {
  const baseY = -4.0;
  const totalH = topY - baseY;
  const segR = 22;
  const segH = 12;
  const geo = new THREE.CylinderGeometry(1, 1.38, totalH, segR, segH, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const wetRock = new THREE.Color('#394044');
  const dryCliff = new THREE.Color('#807566');
  const warmLimestone = new THREE.Color('#978a76');
  const mossyTop = new THREE.Color('#5a634b');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i); // in [-totalH/2, +totalH/2]
    const vz = pos.getZ(i);

    const hNorm = THREE.MathUtils.clamp((vy + totalH * 0.5) / Math.max(0.1, totalH), 0, 1);
    const ang = Math.atan2(vz, vx);
    const rad = Math.hypot(vx, vz);

    // Organic craggy rock flutes + horizontal sedimentary ledges
    const flute =
      1.0 +
      Math.sin(ang * 3 + seed) * 0.14 +
      Math.cos(ang * 5 - seed * 1.7) * 0.09 +
      Math.sin(ang * 7 + hNorm * 5.2 + seed * 0.6) * 0.055;
    const strataStep = Math.sin(hNorm * Math.PI * 5.5 + seed) * 0.05 * (1 - hNorm * 0.45);
    // Taper slightly near summit plateau so upper faces meet masonry retaining walls naturally
    const profile = THREE.MathUtils.lerp(1.06, 0.86, Math.pow(hNorm, 1.35)) + strataStep;

    const nx = vx * rx * flute * profile;
    const nz = vz * rz * flute * profile;
    let ny = vy;
    // Slight rocky undulation on cap, capped strictly <= topY so it never pokes through walkable slabs
    if (hNorm > 0.96 && rad < 0.98) {
      ny -= (0.28 + Math.sin(ang * 4 + seed) * 0.18) * (1 - rad * 0.5);
    }

    pos.setXYZ(i, nx, ny, nz);

    const worldY = baseY + totalH * 0.5 + ny;
    if (worldY < 2.2) {
      tmp.lerpColors(wetRock, dryCliff, THREE.MathUtils.clamp((worldY + 2.5) / 4.7, 0, 1));
    } else if (hNorm < 0.78) {
      const band = 0.5 + 0.5 * Math.sin(worldY * 0.9 + ang * 2 + seed);
      tmp.lerpColors(dryCliff, warmLimestone, band * 0.75);
    } else {
      tmp.lerpColors(warmLimestone, mossyTop, THREE.MathUtils.clamp((hNorm - 0.74) / 0.26, 0, 0.82));
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, cliffMat);
  mesh.position.set(x, baseY + totalH * 0.5, z);
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Task 7 — Eastern Cliffs Expedition Road & Multi-Room Old Observatory of Caldera.
 * Connects seamlessly to the east end of Port Caldera's Main Quay (76.0, 3.92, -287.5)
 * and winds up across sculpted coastal cliffs, ruined fortifications, an abandoned watchpost,
 * and an arched stone chasm bridge to the Old Observatory promontory (70.0, 20.4..24.42, -343.5).
 */
export class ObservatoryExpeditionArea {
  public readonly root: THREE.Group;
  public readonly anchors: ObservatoryAnchors;

  private readonly district: PortCalderaDistrict;
  private readonly gateBarPivot: THREE.Group;
  private readonly outerRingMesh: THREE.Group;
  private readonly middleRingMesh: THREE.Group;
  private readonly innerRingMesh: THREE.Group;
  private readonly domeLeftShutter: THREE.Group;
  private readonly domeRightShutter: THREE.Group;
  private readonly telescopeElevationPivot: THREE.Group;
  private readonly lightBeamGroup: THREE.Group;
  private readonly astrolabeSolveLight: THREE.PointLight;
  private readonly sealedBoxLid: THREE.Mesh;
  private readonly sealedBoxGlow: THREE.Mesh;
  private readonly highlightMeshes = new Map<string, THREE.Mesh>();

  private gateUnlocked = false;
  private targetRings: [number, number, number] = [...ASTROLABE_INITIAL_RINGS];
  private currentRingAngles: [number, number, number] = [
    0,
    (1 / 6) * Math.PI * 2,
    (4 / 6) * Math.PI * 2,
  ];
  private puzzleSolved = false;
  private sequenceProgress = 0; // 0 = closed/locked, 1 = dome open + telescope aligned + beam lit

  constructor(
    resources: ResourceManager,
    textures: ProceduralTexturePack,
    district: PortCalderaDistrict
  ) {
    this.district = district;
    this.root = new THREE.Group();
    this.root.name = 'EasternCliffsAndOldObservatory';

    // Shared PBR materials registered in ResourceManager for leak-free GPU disposal
    const cliffRockMat = resources.registerMaterial(
      'obs_cliff_rock_mat',
      new THREE.MeshStandardMaterial({
        map: textures.cliffRock.map,
        bumpMap: textures.cliffRock.bumpMap,
        bumpScale: 0.34,
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.02,
      })
    );
    const weatheredStoneMat = resources.registerMaterial(
      'obs_weathered_stone_mat',
      new THREE.MeshStandardMaterial({
        map: textures.weatheredObservatoryStone.map,
        bumpMap: textures.weatheredObservatoryStone.bumpMap,
        bumpScale: 0.24,
        color: '#d4c6ae',
        roughness: 0.89,
        metalness: 0.04,
      })
    );
    const darkStoneMat = resources.registerMaterial(
      'obs_dark_stone_mat',
      new THREE.MeshStandardMaterial({
        map: textures.weatheredObservatoryStone.map,
        bumpMap: textures.weatheredObservatoryStone.bumpMap,
        bumpScale: 0.26,
        color: '#9c907d',
        roughness: 0.92,
        metalness: 0.04,
      })
    );
    const oakMat = resources.registerMaterial(
      'obs_oak_mat',
      new THREE.MeshStandardMaterial({
        map: textures.darkOak.map,
        bumpMap: textures.darkOak.bumpMap,
        bumpScale: 0.06,
        color: '#5f432b',
        roughness: 0.85,
        metalness: 0.05,
      })
    );
    const plankMat = resources.registerMaterial(
      'obs_plank_mat',
      new THREE.MeshStandardMaterial({
        map: textures.deckPlanks.map,
        bumpMap: textures.deckPlanks.bumpMap,
        bumpScale: 0.05,
        color: '#9a7a56',
        roughness: 0.87,
        metalness: 0.03,
      })
    );
    const brassMat = resources.registerMaterial(
      'obs_brass_mat',
      new THREE.MeshStandardMaterial({
        map: textures.brass,
        color: '#d8ae5c',
        roughness: 0.28,
        metalness: 0.86,
      })
    );
    const agedCopperMat = resources.registerMaterial(
      'obs_verdigris_dome_mat',
      new THREE.MeshStandardMaterial({
        color: '#3b6860',
        roughness: 0.56,
        metalness: 0.44,
        side: THREE.DoubleSide,
      })
    );
    const ironMat = resources.registerMaterial(
      'obs_iron_mat',
      new THREE.MeshStandardMaterial({
        map: textures.weatheredIron.map,
        bumpMap: textures.weatheredIron.bumpMap,
        bumpScale: 0.05,
        color: '#31373f',
        roughness: 0.54,
        metalness: 0.78,
      })
    );
    const lampMat = resources.registerMaterial(
      'obs_lamp_glow_mat',
      new THREE.MeshStandardMaterial({
        color: '#ffe2a6',
        emissive: '#ff9c38',
        emissiveIntensity: 2.2,
        roughness: 0.24,
      })
    );
    const parchmentMat = resources.registerMaterial(
      'obs_parchment_mat',
      new THREE.MeshStandardMaterial({
        color: '#eadbb7',
        emissive: '#382914',
        emissiveIntensity: 0.3,
        roughness: 0.88,
      })
    );
    const starChartMat = resources.registerMaterial(
      'obs_star_chart_mat',
      new THREE.MeshStandardMaterial({
        map: textures.observatoryStarChart,
        emissive: '#2c2314',
        emissiveIntensity: 0.26,
        roughness: 0.82,
      })
    );
    const trunkMat = resources.registerMaterial(
      'obs_cypress_trunk_mat',
      new THREE.MeshStandardMaterial({
        map: textures.darkOak.map,
        color: '#4b3828',
        roughness: 0.94,
      })
    );
    const foliageMat = resources.registerMaterial(
      'obs_cypress_foliage_mat',
      new THREE.MeshStandardMaterial({
        color: '#2e4433',
        roughness: 0.92,
        metalness: 0.02,
      })
    );
    const beamMat = resources.registerMaterial(
      'obs_light_beam_mat',
      new THREE.MeshBasicMaterial({
        color: '#8cf5df',
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );

    const extraZones: WalkableZone[] = [];
    const extraObbs: SolidObb[] = [];
    const extraCameraColliders: THREE.Object3D[] = [];

    // --- 1. CONTINUOUS WINDING ROAD THROUGH THE EASTERN CLIFFS ---
    const P0: [number, number, number] = [76.0, 3.92, -287.5];   // Connects straight into Main Quay East
    const P1: [number, number, number] = [90.0, 7.60, -286.0];   // Lower Harbor Overlook
    const P2: [number, number, number] = [102.0, 11.40, -295.5]; // Mid Cliff Switchback
    const P3: [number, number, number] = [98.0, 14.80, -310.5];  // Ruined Fortifications & Abandoned Watchpost
    const P4: [number, number, number] = [86.5, 17.40, -322.5];  // North Chasm Bridge Abutment
    const P5: [number, number, number] = [78.5, 20.40, -332.0];  // Observatory Courtyard Gate

    const s1 = addSegmentZone(extraZones, 'cliff_gate_stairs', 'Восточный подъём · Каменная лестница', P0, P1, 2.35);
    const s2 = addSegmentZone(extraZones, 'cliff_trail_bend1', 'Скальная тропа над гаванью', P1, P2, 2.15);
    const s3 = addSegmentZone(extraZones, 'cliff_trail_bend2', 'Тропа вдоль старых укреплений', P2, P3, 2.15);
    const s4 = addSegmentZone(extraZones, 'chasm_stone_bridge', 'Каменный мост через расщелину', P3, P4, 1.85);
    const s5 = addSegmentZone(extraZones, 'observatory_approach_stairs', 'Ступени к Старой Обсерватории', P4, P5, 2.25);

    // Generous flat landing terraces & overlooks along the ascent (preventing any bend snag!)
    extraZones.push(
      {
        id: 'overlook_harbor_low',
        label: 'Нижняя смотровая площадка',
        cx: 91.2,
        cz: -285.8,
        halfW: 3.8,
        halfD: 3.6,
        rotY: -0.25,
        yStart: 7.6,
        yEnd: 7.6,
        surface: 'stone',
      },
      {
        id: 'cliff_bend1_landing',
        label: 'Поворот восточного утёса',
        cx: 102.0,
        cz: -295.5,
        halfW: 3.4,
        halfD: 3.4,
        rotY: 0.4,
        yStart: 11.4,
        yEnd: 11.4,
        surface: 'stone',
      },
      {
        id: 'abandoned_watchpost',
        label: 'Заброшенный пост наблюдения',
        cx: 97.6,
        cz: -310.4,
        halfW: 4.8,
        halfD: 4.4,
        rotY: 0.35,
        yStart: 14.8,
        yEnd: 14.8,
        surface: 'stone',
      },
      {
        id: 'bridge_north_landing',
        label: 'Уступ за каменным мостом',
        cx: 86.5,
        cz: -322.5,
        halfW: 3.2,
        halfD: 3.2,
        rotY: 0.7,
        yStart: 17.4,
        yEnd: 17.4,
        surface: 'stone',
      },
      // --- OLD OBSERVATORY TERRITORY ---
      {
        id: 'observatory_courtyard',
        label: 'Двор Старой Обсерватории',
        cx: 73.2,
        cz: -338.8,
        halfW: 9.8,
        halfD: 9.2,
        rotY: 0.2,
        yStart: 20.4,
        yEnd: 20.4,
        surface: 'stone',
      },
      // Room 1: Enterable Ground Star-Chart Hall inside the Observatory Tower
      {
        id: 'observatory_ground_hall',
        label: 'Старая Обсерватория · Зал звёздных карт',
        cx: 70.0,
        cz: -343.5,
        halfW: 4.35,
        halfD: 4.35,
        rotY: 0,
        yStart: 20.52,
        yEnd: 20.52,
        surface: 'wood',
      },
      // Room 2: Enterable West Mechanic's Study Annex
      {
        id: 'observatory_side_study',
        label: 'Старая Обсерватория · Комната механика',
        cx: 63.2,
        cz: -343.2,
        halfW: 2.35,
        halfD: 2.35,
        rotY: 0,
        yStart: 20.52,
        yEnd: 20.52,
        surface: 'wood',
      },
      // Connector threshold between Ground Hall & Side Study
      {
        id: 'observatory_study_door',
        label: 'Старая Обсерватория · Переход в мастерскую',
        cx: 65.6,
        cz: -343.2,
        halfW: 1.4,
        halfD: 1.35,
        rotY: 0,
        yStart: 20.52,
        yEnd: 20.52,
        surface: 'stone',
      }
    );

    // Exterior grand stone staircase climbing around the east side of the Observatory Tower (y=20.4 -> 24.4)
    const stairUp = addSegmentZone(
      extraZones,
      'observatory_tower_stairs',
      'Лестница на купольную площадку',
      [76.4, 20.4, -338.8],
      [76.4, 24.4, -347.8],
      1.55,
      'stone'
    );
    extraZones.push(
      {
        id: 'observatory_upper_balcony',
        label: 'Верхний балкон Обсерватории',
        cx: 75.0,
        cz: -347.8,
        halfW: 3.1,
        halfD: 2.0,
        rotY: 0,
        yStart: 24.4,
        yEnd: 24.4,
        surface: 'stone',
      },
      // Bridge walkway into Upper Dome Platform
      {
        id: 'observatory_dome_entry',
        label: 'Вход под купол Обсерватории',
        cx: 72.6,
        cz: -346.2,
        halfW: 2.2,
        halfD: 2.2,
        rotY: 0,
        yStart: 24.42,
        yEnd: 24.42,
        surface: 'stone',
      },
      // Room 3: Upper Astronomical Platform under the High Colonnaded Opening Slit Dome
      {
        id: 'observatory_dome_deck',
        label: 'Старая Обсерватория · Купольный зал',
        cx: 70.0,
        cz: -343.5,
        halfW: 4.45,
        halfD: 4.45,
        rotY: 0,
        yStart: 24.42,
        yEnd: 24.42,
        surface: 'wood',
      }
    );

    // --- 2. BUILD VISUAL ROAD SEGMENTS, STAIRS, CHASM BRIDGE, SCULPTED CLIFFS & FORTIFICATIONS ---
    this.buildVisualRoadSegment(s1, P0[1], P1[1], 4.8, true, weatheredStoneMat, darkStoneMat, oakMat);
    this.buildVisualRoadSegment(s2, P1[1], P2[1], 4.4, false, darkStoneMat, weatheredStoneMat, oakMat);
    this.buildVisualRoadSegment(s3, P2[1], P3[1], 4.4, false, darkStoneMat, weatheredStoneMat, oakMat);
    this.buildChasmStoneBridge(s4, P3[1], P4[1], weatheredStoneMat, darkStoneMat, extraCameraColliders);
    this.buildVisualRoadSegment(s5, P4[1], P5[1], 4.6, true, weatheredStoneMat, darkStoneMat, oakMat);

    // Eastern Port Gate Archway (quest-gated until "Чужая запись" is completed!)
    const { gateBarPivot, gateAnchor } = this.buildEasternPortGate(
      weatheredStoneMat,
      oakMat,
      ironMat,
      lampMat,
      extraCameraColliders
    );
    this.gateBarPivot = gateBarPivot;

    // Lower Harbor Overlook & Mid-Cliff Bend Terraces
    this.buildOverlookTerrace(91.2, 7.6, -285.8, 4.0, -0.25, weatheredStoneMat, darkStoneMat, ironMat, lampMat);
    this.buildOverlookTerrace(102.0, 11.4, -295.5, 3.6, 0.4, darkStoneMat, weatheredStoneMat, ironMat, lampMat);
    this.buildOverlookTerrace(86.5, 17.4, -322.5, 3.4, 0.7, weatheredStoneMat, darkStoneMat, ironMat, lampMat);

    // Ruined Fortifications & Abandoned Watchpost (P3)
    const watchpostTablet = this.buildAbandonedWatchpost(
      weatheredStoneMat,
      darkStoneMat,
      oakMat,
      ironMat,
      brassMat,
      extraObbs,
      extraCameraColliders
    );

    // Sculpted Stratified Coastal Limestone Cliff Promontories, Chasm Gorge & Wind-Bent Coastal Cypresses
    this.buildCliffRocksAndFoliage(cliffRockMat, trunkMat, foliageMat);

    // --- 3. BUILD THE OLD OBSERVATORY COMPLEX ---
    const obsBuilt = this.buildOldObservatoryComplex(
      stairUp,
      weatheredStoneMat,
      darkStoneMat,
      oakMat,
      plankMat,
      brassMat,
      agedCopperMat,
      ironMat,
      lampMat,
      parchmentMat,
      starChartMat,
      beamMat,
      extraObbs,
      extraCameraColliders
    );

    this.outerRingMesh = obsBuilt.outerRingMesh;
    this.middleRingMesh = obsBuilt.middleRingMesh;
    this.innerRingMesh = obsBuilt.innerRingMesh;
    this.domeLeftShutter = obsBuilt.domeLeftShutter;
    this.domeRightShutter = obsBuilt.domeRightShutter;
    this.telescopeElevationPivot = obsBuilt.telescopeElevationPivot;
    this.lightBeamGroup = obsBuilt.lightBeamGroup;
    this.astrolabeSolveLight = obsBuilt.astrolabeSolveLight;
    this.sealedBoxLid = obsBuilt.sealedBoxLid;
    this.sealedBoxGlow = obsBuilt.sealedBoxGlow;

    this.anchors = {
      cliffGate: gateAnchor,
      watchpostTablet,
      coordinateTablet: obsBuilt.coordinateTablet,
      brokenInstrument: obsBuilt.brokenInstrument,
      starChart: obsBuilt.starChart,
      observationLog: obsBuilt.observationLog,
      sealedBox: obsBuilt.sealedBox,
      astrolabe: obsBuilt.astrolabe,
      telescope: obsBuilt.telescope,
    };

    // Register all new zones, obstacles & camera colliders directly into PortCalderaDistrict
    this.district.registerExtraGeometry(extraZones, extraObbs, extraCameraColliders);
    this.setGateUnlocked(false);
    this.applyRingStateImmediate(ASTROLABE_INITIAL_RINGS);
  }

  public setGateUnlocked(unlocked: boolean): void {
    this.gateUnlocked = unlocked;
    this.district.setZoneLocked('cliff_gate_stairs', !unlocked);
    this.gateBarPivot.rotation.y = unlocked ? -1.42 : 0;
  }

  public isGateUnlocked(): boolean {
    return this.gateUnlocked;
  }

  public setAstrolabeRings(rings: readonly [number, number, number]): void {
    this.targetRings = [rings[0] % 6, rings[1] % 6, rings[2] % 6];
  }

  public applyRingStateImmediate(rings: readonly [number, number, number]): void {
    this.setAstrolabeRings(rings);
    for (let i = 0; i < 3; i++) {
      this.currentRingAngles[i] = (this.targetRings[i]! / 6) * Math.PI * 2;
    }
    this.outerRingMesh.rotation.z = this.currentRingAngles[0];
    this.middleRingMesh.rotation.x = this.currentRingAngles[1];
    this.innerRingMesh.rotation.y = this.currentRingAngles[2];
  }

  public setPuzzleSolved(solved: boolean, immediate = false): void {
    this.puzzleSolved = solved;
    if (solved) {
      this.setAstrolabeRings(ASTROLABE_SOLUTION);
    }
    if (immediate) {
      this.sequenceProgress = solved ? 1 : 0;
      this.applySequenceVisuals(this.sequenceProgress, 0);
    }
  }

  public setHighlight(key: string, active: boolean): void {
    const mesh = this.highlightMeshes.get(key);
    if (!mesh) return;
    const mat = mesh.material;
    if (mat instanceof THREE.MeshStandardMaterial) {
      mat.emissive.set(active ? '#d8a244' : '#302414');
      mat.emissiveIntensity = active ? 0.92 : 0.26;
    }
  }

  public update(elapsed: number, dt: number): void {
    // 1. Smoothly rotate the 3 concentric 3D brass astrolabe rings toward player-chosen settings
    const ringBlend = 1 - Math.exp(-7.5 * dt);
    for (let i = 0; i < 3; i++) {
      const target = (this.targetRings[i]! / 6) * Math.PI * 2;
      let delta = target - this.currentRingAngles[i]!;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      this.currentRingAngles[i]! += delta * ringBlend;
    }

    const harmonicSpin = this.puzzleSolved ? Math.sin(elapsed * 0.45) * 0.08 : 0;
    this.outerRingMesh.rotation.z = this.currentRingAngles[0] + harmonicSpin * 0.5;
    this.middleRingMesh.rotation.x = this.currentRingAngles[1] - harmonicSpin * 0.7;
    this.innerRingMesh.rotation.y = this.currentRingAngles[2] + (this.puzzleSolved ? elapsed * 0.35 : 0);

    // 2. Smooth dramatic Observatory solve sequence (dome shutters slide apart, telescope elevates skyward, beam ignites!)
    const targetProg = this.puzzleSolved ? 1 : 0;
    if (Math.abs(this.sequenceProgress - targetProg) > 0.001) {
      const step = dt * 0.38; // ~2.6 seconds dramatic mechanical opening
      this.sequenceProgress =
        targetProg > this.sequenceProgress
          ? Math.min(1, this.sequenceProgress + step)
          : Math.max(0, this.sequenceProgress - step);
    }
    this.applySequenceVisuals(this.sequenceProgress, elapsed);
  }

  private applySequenceVisuals(p: number, elapsed: number): void {
    const smooth = p * p * (3 - 2 * p);
    // Slide dome shutter leaves smoothly apart into the fixed copper dome shell around phi = 5pi/6 (120 deg SE)
    this.domeLeftShutter.rotation.y = smooth * 0.66;
    this.domeRightShutter.rotation.y = -smooth * 0.66;
    // Elevate main brass telescope UPWARD toward the opened 120 deg SE sky sector (negative X tilts +Z upward!)
    this.telescopeElevationPivot.rotation.x = THREE.MathUtils.lerp(0.16, -0.52, smooth);
    // Open the sealed document chest lid & reveal its golden observation scroll glow
    this.sealedBoxLid.rotation.x = -smooth * 1.15;
    this.sealedBoxGlow.visible = smooth > 0.35;

    // Ethereal turquoise-gold point light inside the astrolabe core fades up smoothly
    const pulse = 0.9 + Math.sin(elapsed * 2.1) * 0.1;
    this.astrolabeSolveLight.intensity = 4.2 * smooth * pulse;

    // Volumetric light beam ignites cleanly once dome opens past 40%
    const beamAlpha = THREE.MathUtils.smoothstep(smooth, 0.38, 0.95);
    this.lightBeamGroup.visible = beamAlpha > 0.01;
    if (this.lightBeamGroup.visible) {
      this.lightBeamGroup.scale.set(0.8 + beamAlpha * 0.2, 1, 0.8 + beamAlpha * 0.2);
      this.lightBeamGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshBasicMaterial) {
          obj.material.opacity = 0.24 * beamAlpha * pulse;
        }
      });
    }
  }

  private buildVisualRoadSegment(
    seg: { cx: number; cz: number; len: number; ry: number },
    y0: number,
    y1: number,
    width: number,
    withSteps: boolean,
    topMat: THREE.Material,
    wallMat: THREE.Material,
    oakMat: THREE.Material
  ): void {
    const grp = new THREE.Group();
    grp.position.set(seg.cx, 0, seg.cz);
    grp.rotation.y = seg.ry;

    const dy = y1 - y0;
    const slopeLen = Math.hypot(seg.len, dy);
    const pitch = Math.atan2(dy, seg.len); // positive dy lifts -Z end up
    const midY = (y0 + y1) * 0.5;

    // Tapered retaining masonry foundation embedded firmly into the sculpted cliffside
    const foundation = new THREE.Mesh(new THREE.BoxGeometry(width + 0.35, 6.2, seg.len + 1.2), wallMat);
    foundation.position.set(0, midY - 3.25, 0);
    foundation.rotation.x = pitch;
    foundation.receiveShadow = true;
    foundation.castShadow = true;
    grp.add(foundation);

    // Main sloped stone walkway deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.32, slopeLen + 0.6), topMat);
    deck.position.set(0, midY - 0.16, 0);
    deck.rotation.x = pitch;
    deck.receiveShadow = true;
    grp.add(deck);

    // Optional instanced carved stone stair treads for crisp visual climbing rhythm
    if (withSteps) {
      const stepCount = Math.max(8, Math.round(seg.len / 0.85));
      const treadInst = new THREE.InstancedMesh(new THREE.BoxGeometry(width - 0.35, 0.22, 0.72), topMat, stepCount);
      const d = new THREE.Object3D();
      for (let i = 0; i < stepCount; i++) {
        const t = i / (stepCount - 1);
        d.position.set(0, THREE.MathUtils.lerp(y0, y1, t) - 0.08, seg.len * 0.5 - t * seg.len);
        d.rotation.set(0, 0, 0);
        d.updateMatrix();
        treadInst.setMatrixAt(i, d.matrix);
      }
      treadInst.instanceMatrix.needsUpdate = true;
      treadInst.receiveShadow = true;
      grp.add(treadInst);
    }

    // Low weathered stone edging curbs + occasional timber cliff guideposts along sea side
    for (const sx of [-width * 0.5 - 0.14, width * 0.5 + 0.14]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, slopeLen + 0.5), wallMat);
      curb.position.set(sx, midY + 0.15, 0);
      curb.rotation.x = pitch;
      curb.castShadow = true;
      grp.add(curb);
    }
    const postInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.1, 1.05, 6), oakMat, 4);
    const pd = new THREE.Object3D();
    for (let i = 0; i < 4; i++) {
      const t = (i + 0.5) / 4;
      const py = THREE.MathUtils.lerp(y0, y1, t);
      const pz = seg.len * 0.5 - t * seg.len;
      pd.position.set(-width * 0.5 - 0.08, py + 0.52, pz);
      pd.rotation.set(0, 0, 0);
      pd.updateMatrix();
      postInst.setMatrixAt(i, pd.matrix);
    }
    postInst.instanceMatrix.needsUpdate = true;
    grp.add(postInst);

    this.root.add(grp);
  }

  private buildChasmStoneBridge(
    seg: { cx: number; cz: number; len: number; ry: number },
    y0: number,
    y1: number,
    stoneMat: THREE.Material,
    darkStoneMat: THREE.Material,
    cameraColliders: THREE.Object3D[]
  ): void {
    const bridge = new THREE.Group();
    bridge.name = 'ChasmStoneBridge';
    bridge.position.set(seg.cx, 0, seg.cz);
    bridge.rotation.y = seg.ry;

    const dy = y1 - y0;
    const slopeLen = Math.hypot(seg.len, dy);
    const pitch = Math.atan2(dy, seg.len);
    const midY = (y0 + y1) * 0.5;
    const width = 4.0;

    // Bridge deck slab
    const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.58, slopeLen + 0.8), stoneMat);
    deck.position.set(0, midY - 0.29, 0);
    deck.rotation.x = pitch;
    deck.castShadow = true;
    deck.receiveShadow = true;
    bridge.add(deck);

    // Dramatic semicircular weathered stone arch tucked cleanly underneath the bridge deck
    const arch = new THREE.Mesh(new THREE.TorusGeometry(seg.len * 0.42, 0.85, 8, 20, Math.PI), darkStoneMat);
    arch.rotation.y = Math.PI * 0.5;
    arch.position.set(0, midY - seg.len * 0.42 - 1.18, 0);
    arch.castShadow = true;
    bridge.add(arch);

    // Twin stone arch abutments rooted deep into the gorge walls
    for (const [az, ay] of [
      [seg.len * 0.48, y0],
      [-seg.len * 0.48, y1],
    ] as const) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(width + 0.8, 15.0, 2.9), darkStoneMat);
      pier.position.set(0, ay - 7.6, az);
      pier.receiveShadow = true;
      bridge.add(pier);
    }

    // Weathered stone parapet railings with carved coping stones on both sides of the bridge
    for (const sx of [-width * 0.5 - 0.14, width * 0.5 + 0.14]) {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.05, slopeLen + 0.6), stoneMat);
      parapet.position.set(sx, midY + 0.45, 0);
      parapet.rotation.x = pitch;
      parapet.castShadow = true;
      parapet.receiveShadow = true;
      bridge.add(parapet);
      cameraColliders.push(parapet);
    }

    this.root.add(bridge);
  }

  private buildEasternPortGate(
    stoneMat: THREE.Material,
    oakMat: THREE.Material,
    ironMat: THREE.Material,
    lampMat: THREE.Material,
    cameraColliders: THREE.Object3D[]
  ): { gateBarPivot: THREE.Group; gateAnchor: THREE.Object3D } {
    const gate = new THREE.Group();
    gate.position.set(76.8, 3.92, -287.4);
    gate.rotation.y = -1.678; // Faces straight along P0 -> P1

    for (const sx of [-2.45, 2.45]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 4.4, 1.05), stoneMat);
      pillar.position.set(sx, 2.2, 0);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.32, 1.25), stoneMat);
      cap.position.set(sx, 4.5, 0);
      gate.add(pillar, cap);
      cameraColliders.push(pillar);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.9, 1.05), stoneMat);
    lintel.position.set(0, 4.75, 0);
    lintel.castShadow = true;
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), lampMat);
    lantern.position.set(0, 4.1, 0);

    // Wooden signpost pointing up the cliffs
    const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 2.4, 6), oakMat);
    signPost.position.set(-2.95, 1.2, 1.1);
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.32, 0.08), oakMat);
    signBoard.position.set(-2.5, 2.1, 1.1);
    signBoard.rotation.y = 0.25;
    gate.add(lintel, lantern, signPost, signBoard);

    // Hinged timber & iron barrier bar (swings open automatically once "Чужая запись" is completed!)
    const gateBarPivot = new THREE.Group();
    gateBarPivot.position.set(-1.95, 1.15, 0);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.16, 0.14), oakMat);
    bar.position.set(1.92, 0, 0);
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.4, 6), ironMat);
    gateBarPivot.add(bar, hinge);
    gate.add(gateBarPivot);

    this.root.add(gate);

    const gateAnchor = new THREE.Object3D();
    gateAnchor.position.set(76.2, 5.2, -287.5);
    this.root.add(gateAnchor);
    return { gateBarPivot, gateAnchor };
  }

  private buildOverlookTerrace(
    cx: number,
    y: number,
    cz: number,
    radius: number,
    rotY: number,
    topMat: THREE.Material,
    wallMat: THREE.Material,
    ironMat: THREE.Material,
    lampMat: THREE.Material
  ): void {
    const t = new THREE.Group();
    t.position.set(cx, 0, cz);
    t.rotation.y = rotY;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.25, radius + 1.15, 8.2, 10), wallMat);
    base.position.y = y - 4.1;
    base.receiveShadow = true;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius + 0.15, 0.34, 10), topMat);
    pad.position.y = y - 0.17;
    pad.receiveShadow = true;
    // Trail lantern post illuminating the overlook
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 2.75, 6), ironMat);
    post.position.set(radius * 0.72, y + 1.38, -radius * 0.42);
    post.castShadow = true;
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), lampMat);
    globe.position.set(radius * 0.72, y + 2.82, -radius * 0.42);
    t.add(base, pad, post, globe);
    this.root.add(t);
  }

  private buildAbandonedWatchpost(
    stoneMat: THREE.Material,
    darkStoneMat: THREE.Material,
    oakMat: THREE.Material,
    ironMat: THREE.Material,
    brassMat: THREE.Material,
    obbs: SolidObb[],
    cameraColliders: THREE.Object3D[]
  ): THREE.Object3D {
    const wx = 97.6;
    const wy = 14.8;
    const wz = -310.4;
    const wp = new THREE.Group();
    wp.name = 'AbandonedWatchpost';
    wp.position.set(wx, 0, wz);
    wp.rotation.y = 0.35;

    // Tapered weathered stone bastion terrace + foundation
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(10.0, 9.5, 9.2), darkStoneMat);
    plinth.position.set(0, wy - 4.75, 0);
    plinth.receiveShadow = true;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.26, 9.0), stoneMat);
    floor.position.set(0, wy - 0.13, 0);
    floor.receiveShadow = true;
    wp.add(plinth, floor);

    // Ruined fortification parapet with crenellated stone merlons overlooking Port Caldera & Meridian
    const lowWall = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.05, 6.4), stoneMat);
    lowWall.position.set(-4.55, wy + 0.52, -0.5);
    lowWall.castShadow = true;
    lowWall.receiveShadow = true;
    wp.add(lowWall);
    for (const mz of [-2.8, -0.6, 1.6]) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.65, 1.15), darkStoneMat);
      merlon.position.set(-4.55, wy + 1.32, mz);
      merlon.castShadow = true;
      wp.add(merlon);
    }

    // Half-ruined Watchpost Guard Shelter on the east edge (open front!)
    const backW = new THREE.Mesh(new THREE.BoxGeometry(0.6, 3.1, 4.2), darkStoneMat);
    backW.position.set(4.1, wy + 1.55, -0.4);
    backW.castShadow = true;
    const sideW = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 0.55), darkStoneMat);
    sideW.position.set(3.0, wy + 1.4, -2.3);
    sideW.castShadow = true;
    const beamRoof = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.18, 4.5), oakMat);
    beamRoof.position.set(3.0, wy + 3.05, -0.4);
    beamRoof.rotation.z = 0.14;
    beamRoof.castShadow = true;

    // Weathered oak bench & cracked brass heliograph signal mirror overlooking the harbor
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 2.1), oakMat);
    bench.position.set(3.35, wy + 0.28, -0.3);
    const tripod = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.42, 1.15, 6), ironMat);
    tripod.position.set(-3.4, wy + 0.58, -1.6);
    const mirrorDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 12), brassMat);
    mirrorDisc.rotation.x = Math.PI * 0.4;
    mirrorDisc.position.set(-3.4, wy + 1.25, -1.6);
    // Rusted iron signal brazier bowl beside the ruined battlements
    const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.22, 0.46, 8), ironMat);
    brazier.position.set(-3.5, wy + 0.72, 1.9);
    const brazierLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.26, 0.6, 6), ironMat);
    brazierLeg.position.set(-3.5, wy + 0.3, 1.9);

    wp.add(backW, sideW, beamRoof, bench, tripod, mirrorDisc, brazier, brazierLeg);
    cameraColliders.push(backW, sideW);
    this.root.add(wp);

    obbs.push(
      { cx: wx + 3.8 * Math.cos(0.35), cz: wz - 3.8 * Math.sin(0.35), halfW: 0.75, halfD: 2.2, rotY: 0.35 },
      {
        cx: wx - 3.4 * Math.cos(0.35) - 1.6 * Math.sin(0.35),
        cz: wz + 3.4 * Math.sin(0.35) - 1.6 * Math.cos(0.35),
        halfW: 0.5,
        halfD: 0.5,
        rotY: 0.35,
      }
    );

    const anchor = new THREE.Object3D();
    anchor.position.set(
      wx - 3.4 * Math.cos(0.35) - 1.6 * Math.sin(0.35),
      wy + 1.35,
      wz + 3.4 * Math.sin(0.35) - 1.6 * Math.cos(0.35)
    );
    this.root.add(anchor);
    return anchor;
  }

  private buildCliffRocksAndFoliage(
    cliffMat: THREE.Material,
    trunkMat: THREE.Material,
    foliageMat: THREE.Material
  ): void {
    // Natural stratified coastal limestone promontory massifs rooted deep beneath sea level
    // and rising right up to support every terrace/road cleanly (capped strictly below walkable decks!).
    // Center gorge under ChasmStoneBridge (~92.2, -316.5) is kept deeply recessed for dramatic chasm drop!
    const massifSpecs: Array<[number, number, number, number, number, number]> = [
      // [x, z, rx, rz, topY, seed]
      // Eastern harbor stair shoulder & Lower Harbor Overlook massif (deck y=3.9->7.6)
      [85.5, -284.5, 11.5, 8.5, 3.2, 1.3],
      [93.0, -286.5, 12.0, 10.5, 6.9, 2.7],
      // Mid Cliff Switchback massif (deck y=11.4)
      [104.5, -296.5, 13.5, 12.5, 10.6, 4.1],
      // Abandoned Watchpost Bastion Cliff (south cheek of the rocky chasm, deck y=14.8)
      [99.5, -310.5, 13.0, 11.0, 14.0, 5.8],
      // North Chasm Bridge Abutment Cliff (north cheek of the rocky chasm, deck y=17.4)
      [85.5, -323.5, 10.5, 9.5, 16.5, 7.2],
      // Grand Old Observatory Summit Promontory (broad coastal limestone headland, courtyard y=20.4)
      [71.5, -341.0, 23.5, 19.5, 19.5, 9.4],
      [56.0, -342.5, 12.5, 13.0, 18.6, 11.1],
      [84.5, -344.5, 12.0, 13.5, 19.0, 12.6],
      // Towering inland limestone backdrop crags strictly EAST & NORTH (never obstructing harbor vistas!)
      [119.5, -294.0, 16.0, 17.5, 29.5, 14.3],
      [118.0, -315.5, 17.0, 18.5, 33.0, 16.8],
      [72.5, -372.5, 24.0, 15.5, 31.5, 18.9],
    ];

    for (const [mx, mz, rx, rz, topY, seed] of massifSpecs) {
      this.root.add(buildSculptedCliffMassif(mx, mz, rx, rz, topY, seed, cliffMat));
    }

    // Multi-tiered wind-bent coastal Mediterranean cypresses & cliff pines (2 InstancedMeshes = 2 draw calls!)
    const treeSpecs: Array<[number, number, number, number, number]> = [
      // [x, baseY, z, scale, leanSeed] — tucked onto outer rock shelves, clear of paths & stairs
      [89.5, 6.2, -279.8, 0.92, 0.3],
      [108.5, 10.2, -290.5, 1.1, 0.8],
      [108.8, 12.4, -304.5, 1.0, 1.4],
      [106.2, 13.8, -315.5, 1.12, 2.1],
      [80.8, 16.0, -327.8, 0.88, 2.7],
      [56.8, 18.5, -335.5, 1.08, 3.2],
      [86.5, 18.8, -340.5, 1.02, 3.9],
      [60.5, 18.9, -354.5, 1.18, 4.5],
      [81.5, 19.0, -356.2, 1.06, 5.1],
    ];

    const trunkGeo = new THREE.CylinderGeometry(0.09, 0.17, 2.4, 6);
    trunkGeo.translate(0, 1.2, 0);
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpecs.length);

    // 3 stacked irregular organic canopy tufts per coastal pine (3 * N instances in 1 draw call!)
    const tuftGeo = new THREE.DodecahedronGeometry(1.0, 1);
    const tuftInst = new THREE.InstancedMesh(tuftGeo, foliageMat, treeSpecs.length * 3);

    const d = new THREE.Object3D();
    treeSpecs.forEach(([px, py, pz, sc, lean], i) => {
      const leanX = 0.09 + Math.sin(lean) * 0.04;
      const leanZ = -0.06 + Math.cos(lean) * 0.04;

      d.position.set(px, py, pz);
      d.scale.set(sc, sc * 1.15, sc);
      d.rotation.set(leanX, lean * 1.7, leanZ);
      d.updateMatrix();
      trunkInst.setMatrixAt(i, d.matrix);

      const tiers: Array<[number, number, number, number]> = [
        [2.35, 1.15, 0.95, 1.05],
        [3.55, 0.92, 1.05, 0.86],
        [4.65, 0.62, 0.95, 0.6],
      ];
      tiers.forEach(([ty, sx, sy, sz], tIdx) => {
        d.position.set(
          px + Math.sin(lean + tIdx) * 0.22 * sc,
          py + ty * sc,
          pz + Math.cos(lean + tIdx) * 0.16 * sc
        );
        d.scale.set(sx * sc, sy * sc, sz * sc);
        d.rotation.set(leanX, lean * 1.3 + tIdx * 1.1, leanZ);
        d.updateMatrix();
        tuftInst.setMatrixAt(i * 3 + tIdx, d.matrix);
      });
    });

    trunkInst.instanceMatrix.needsUpdate = true;
    tuftInst.instanceMatrix.needsUpdate = true;
    trunkInst.castShadow = true;
    tuftInst.castShadow = true;
    this.root.add(trunkInst, tuftInst);
  }

  private buildOldObservatoryComplex(
    stairUp: { cx: number; cz: number; len: number; ry: number },
    stoneMat: THREE.Material,
    darkStoneMat: THREE.Material,
    oakMat: THREE.Material,
    plankMat: THREE.Material,
    brassMat: THREE.Material,
    agedCopperMat: THREE.Material,
    ironMat: THREE.Material,
    lampMat: THREE.Material,
    parchmentMat: THREE.Material,
    starChartMat: THREE.Material,
    beamMat: THREE.Material,
    obbs: SolidObb[],
    cameraColliders: THREE.Object3D[]
  ): {
    outerRingMesh: THREE.Group;
    middleRingMesh: THREE.Group;
    innerRingMesh: THREE.Group;
    domeLeftShutter: THREE.Group;
    domeRightShutter: THREE.Group;
    telescopeElevationPivot: THREE.Group;
    lightBeamGroup: THREE.Group;
    astrolabeSolveLight: THREE.PointLight;
    sealedBoxLid: THREE.Mesh;
    sealedBoxGlow: THREE.Mesh;
    coordinateTablet: THREE.Object3D;
    brokenInstrument: THREE.Object3D;
    starChart: THREE.Object3D;
    observationLog: THREE.Object3D;
    sealedBox: THREE.Object3D;
    astrolabe: THREE.Object3D;
    telescope: THREE.Object3D;
  } {
    const baseY = 20.4;
    const tx = 70.0;
    const tz = -343.5;

    // 1. Wide Observatory Weathered Stone Courtyard Terrace
    const courtGroup = new THREE.Group();
    courtGroup.position.set(73.2, 0, -338.8);
    courtGroup.rotation.y = 0.2;
    const courtPlinth = new THREE.Mesh(new THREE.BoxGeometry(20.6, 6.2, 19.2), darkStoneMat);
    courtPlinth.position.set(0, baseY - 3.1, 0);
    courtPlinth.receiveShadow = true;
    const courtFloor = new THREE.Mesh(new THREE.BoxGeometry(20.4, 0.24, 19.0), stoneMat);
    courtFloor.position.set(0, baseY - 0.12, 0);
    courtFloor.receiveShadow = true;
    courtGroup.add(courtPlinth, courtFloor);

    // Cracked antique courtyard balustrade overlooking Port Caldera & Meridian on the south edge
    // Leaves a clean 4.4m open entrance gap right in front of the arched entrance pillars (gx = 4.2..8.6)!
    const balColInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.18, 0.95, 7), stoneMat, 10);
    const d = new THREE.Object3D();
    for (let i = 0; i < 10; i++) {
      d.position.set(-9.2 + i * 1.4, baseY + 0.48, 9.15);
      d.rotation.set(0, 0, i === 5 ? 0.08 : 0); // Subtle weathered tilt on one baluster
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      balColInst.setMatrixAt(i, d.matrix);
    }
    balColInst.instanceMatrix.needsUpdate = true;
    balColInst.castShadow = true;
    const balRail = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.18, 0.42), darkStoneMat);
    balRail.position.set(-2.9, baseY + 1.0, 9.15);
    balRail.castShadow = true;

    // Ruined stone entrance archway greeting the player at the top of the approach stairs
    for (const gx of [4.2, 8.6]) {
      const gp = new THREE.Mesh(new THREE.BoxGeometry(1.05, 4.35, 1.05), darkStoneMat);
      gp.position.set(gx, baseY + 2.18, 7.6);
      gp.castShadow = true;
      gp.receiveShadow = true;
      const gCap = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.3, 1.26), stoneMat);
      gCap.position.set(gx, baseY + 4.45, 7.6);
      const gLamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), lampMat);
      gLamp.position.set(gx, baseY + 3.45, 6.95);
      courtGroup.add(gp, gCap, gLamp);
      cameraColliders.push(gp);
    }
    const gateArchLintel = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.68, 1.02), stoneMat);
    gateArchLintel.position.set(6.4, baseY + 4.72, 7.6);
    gateArchLintel.castShadow = true;

    // Fallen fluted ancient column drum & weathered rubble stones in the courtyard
    const fallenCol = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 2.4, 10), darkStoneMat);
    fallenCol.rotation.z = Math.PI * 0.5;
    fallenCol.rotation.y = 0.5;
    fallenCol.position.set(-6.4, baseY + 0.42, 4.6);
    fallenCol.castShadow = true;
    courtGroup.add(balColInst, balRail, gateArchLintel, fallenCol);
    this.root.add(courtGroup);

    // --- INTERACTIVE OBJECT 1: Каменная табличка с координатами (Courtyard Pedestal) ---
    const tabX = 72.2;
    const tabZ = -332.8;
    const tabGroup = new THREE.Group();
    tabGroup.position.set(tabX, baseY, tabZ);
    tabGroup.rotation.y = 0.25;
    const tabPed = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.15, 0.72), darkStoneMat);
    tabPed.position.y = 0.58;
    tabPed.castShadow = true;
    const tabSlabMat = (stoneMat as THREE.MeshStandardMaterial).clone();
    const tabSlab = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.78, 0.16), tabSlabMat);
    tabSlab.position.set(0, 1.32, 0);
    tabSlab.rotation.x = -0.35;
    tabSlab.castShadow = true;
    const tabRose = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 6, 16), brassMat);
    tabRose.position.set(0, 1.32, 0.09);
    tabRose.rotation.x = -0.35;
    const tabFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 0.2), brassMat);
    tabFrame.position.set(0, 1.66, -0.1);
    tabGroup.add(tabPed, tabSlab, tabRose, tabFrame);
    this.root.add(tabGroup);
    this.highlightMeshes.set('obs_coordinate_tablet', tabSlab);
    obbs.push({ cx: tabX, cz: tabZ, halfW: 0.65, halfD: 0.55, rotY: 0.25, yMin: 19.0, yMax: 23.0 });
    const coordinateTablet = new THREE.Object3D();
    coordinateTablet.position.set(tabX, baseY + 1.35, tabZ);
    this.root.add(coordinateTablet);

    // --- INTERACTIVE OBJECT 2: Сломанный измерительный прибор (Courtyard Sea-Edge Theodolite) ---
    const brokX = 66.2;
    const brokZ = -334.6;
    const brokGroup = new THREE.Group();
    brokGroup.position.set(brokX, baseY, brokZ);
    const bStand = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.45, 1.18, 7), ironMat);
    bStand.position.y = 0.59;
    bStand.castShadow = true;
    const bRingMat = (brassMat as THREE.MeshStandardMaterial).clone();
    const bRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.045, 7, 16), bRingMat);
    bRing.position.set(0, 1.34, 0);
    bRing.rotation.set(0.45, 0.6, 0.35); // Noticeably bent/broken sighting ring
    const bLens = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.65, 8), ironMat);
    bLens.position.set(0.12, 1.38, 0);
    bLens.rotation.set(0.45, 0.3, 1.15);
    brokGroup.add(bStand, bRing, bLens);
    this.root.add(brokGroup);
    this.highlightMeshes.set('obs_broken_instrument', bRing);
    obbs.push({ cx: brokX, cz: brokZ, halfW: 0.5, halfD: 0.5, rotY: 0, yMin: 19.0, yMax: 23.0 });
    const brokenInstrument = new THREE.Object3D();
    brokenInstrument.position.set(brokX, baseY + 1.35, brokZ);
    this.root.add(brokenInstrument);

    // --- 2. ROOM 1: ENTERABLE OBSERVATORY GROUND HALL (Octagonal Stone Tower Base) ---
    const tower = new THREE.Group();
    tower.name = 'OldObservatoryTower';
    tower.position.set(tx, baseY, tz);

    const hallFloor = new THREE.Mesh(new THREE.CylinderGeometry(5.1, 5.2, 0.24, 8), plankMat);
    hallFloor.position.y = 0.12;
    hallFloor.receiveShadow = true;
    tower.add(hallFloor);

    // Engraved brass floor meridian ring & compass rose inlaid into the oak floorboards
    const floorBrassRing = new THREE.Mesh(new THREE.TorusGeometry(2.65, 0.04, 6, 32), brassMat);
    floorBrassRing.rotation.x = Math.PI * 0.5;
    floorBrassRing.position.y = 0.25;
    tower.add(floorBrassRing);

    // Warm interior hall lantern point light for rich atmospheric depth inside the ground room
    const hallLight = new THREE.PointLight('#ffbf70', 1.65, 11.5, 2.0);
    hallLight.position.set(0, 3.25, 0);
    tower.add(hallLight);

    // 8 octagonal stone walls (4.05m tall) — leaving Face 0 (South +Z) open to Courtyard & Face 6 (West -X) open to Study!
    const wallR = 4.95;
    const wallW = 4.1;
    const wallH = 4.05;
    for (let side = 0; side < 8; side++) {
      const angle = (side * Math.PI) / 4;
      const wx = Math.sin(angle) * wallR;
      const wz = Math.cos(angle) * wallR;
      if (side === 0 || side === 6) {
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(wallW, 1.15, 0.72), darkStoneMat);
        lintel.position.set(wx, wallH - 0.55, wz);
        lintel.rotation.y = angle;
        lintel.castShadow = true;
        tower.add(lintel);
        continue;
      }
      const wall = new THREE.Mesh(new THREE.BoxGeometry(wallW, wallH, 0.72), side % 2 === 0 ? stoneMat : darkStoneMat);
      wall.position.set(wx, wallH * 0.5, wz);
      wall.rotation.y = angle;
      wall.castShadow = true;
      wall.receiveShadow = true;
      tower.add(wall);
      cameraColliders.push(wall);
      obbs.push({ cx: tx + wx, cz: tz + wz, halfW: wallW * 0.5, halfD: 0.44, rotY: angle, yMin: 19.0, yMax: 23.2 });

      // Interior warm brass wall sconce lamp on alternating walls
      if (side % 2 === 1) {
        const sc = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), lampMat);
        sc.position.set(Math.sin(angle) * (wallR - 0.5), 2.45, Math.cos(angle) * (wallR - 0.5));
        tower.add(sc);
      }

      // Framed antique astronomical star maps & star tables hung on the NE (side=3) & NW (side=5) walls
      if (side === 3 || side === 5) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.55, 0.08), oakMat);
        frame.position.set(Math.sin(angle) * (wallR - 0.42), 2.15, Math.cos(angle) * (wallR - 0.42));
        frame.rotation.y = angle;
        const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 1.36), starChartMat);
        plaque.position.set(Math.sin(angle) * (wallR - 0.47), 2.15, Math.cos(angle) * (wallR - 0.47));
        plaque.rotation.y = angle + Math.PI;
        tower.add(frame, plaque);
      }
    }

    // Exposed oak ceiling joists beneath the upper dome deck slab
    for (const bx of [-2.4, 0, 2.4]) {
      const joist = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 8.8), oakMat);
      joist.position.set(bx, 3.74, 0);
      tower.add(joist);
    }

    // Upper floor slab forming the ceiling of Ground Hall AND floor of Upper Astronomical Dome Hall (world y=24.42)
    const upperSlab = new THREE.Mesh(new THREE.CylinderGeometry(5.55, 5.4, 0.36, 12), stoneMat);
    upperSlab.position.y = 4.02;
    upperSlab.receiveShadow = true;
    upperSlab.castShadow = true;
    tower.add(upperSlab);
    cameraColliders.push(upperSlab);
    const domeDeckFloor = new THREE.Mesh(new THREE.CylinderGeometry(4.95, 4.95, 0.08, 12), plankMat);
    domeDeckFloor.position.y = 4.22;
    domeDeckFloor.receiveShadow = true;
    tower.add(domeDeckFloor);

    // --- INTERACTIVE OBJECT 3: Звёздная карта (Ground Hall Center Oak Table with High-Res Star Chart!) ---
    const chartTable = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.94, 1.35), oakMat);
    chartTable.position.set(0.35, 0.58, -0.35);
    chartTable.castShadow = true;
    chartTable.receiveShadow = true;
    const chartSheetMat = (starChartMat as THREE.MeshStandardMaterial).clone();
    const chartSheet = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.04, 1.12), chartSheetMat);
    chartSheet.position.set(0.35, 1.07, -0.35);
    const chartLamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), lampMat);
    chartLamp.position.set(1.12, 1.24, -0.78);
    // Brass compass weights holding down the star chart corners
    for (const [wxOff, wzOff] of [
      [-0.42, -0.82],
      [1.08, 0.1],
    ] as const) {
      const weight = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.08, 8), brassMat);
      weight.position.set(wxOff, 1.13, wzOff);
      tower.add(weight);
    }
    tower.add(chartTable, chartSheet, chartLamp);
    this.highlightMeshes.set('obs_star_chart', chartSheet);
    obbs.push({ cx: tx + 0.35, cz: tz - 0.35, halfW: 1.15, halfD: 0.78, rotY: 0, yMin: 19.0, yMax: 23.2 });
    const starChart = new THREE.Object3D();
    starChart.position.set(tx + 0.35, baseY + 1.25, tz - 0.35);
    this.root.add(starChart);

    // --- INTERACTIVE OBJECT 4: Старый журнал наблюдений (Ground Hall East Lectern) ---
    const lecStand = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.12, 0.65), oakMat);
    lecStand.position.set(2.95, 0.66, 0.65);
    lecStand.castShadow = true;
    const logBookMat = (parchmentMat as THREE.MeshStandardMaterial).clone();
    const logBook = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.07, 0.42), logBookMat);
    logBook.position.set(2.95, 1.26, 0.65);
    logBook.rotation.x = 0.22;
    tower.add(lecStand, logBook);
    this.highlightMeshes.set('obs_observation_log', logBook);
    obbs.push({ cx: tx + 2.95, cz: tz + 0.65, halfW: 0.48, halfD: 0.45, rotY: 0, yMin: 19.0, yMax: 23.2 });
    const observationLog = new THREE.Object3D();
    observationLog.position.set(tx + 2.95, baseY + 1.35, tz + 0.65);
    this.root.add(observationLog);

    // --- INTERACTIVE OBJECT 5: Запечатанный ящик с документами (Ground Hall North Alcove + Copper Drive Rod!) ---
    const boxBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.62, 0.72), oakMat);
    boxBase.position.set(-0.2, 0.42, -3.25);
    boxBase.castShadow = true;
    const boxBand = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.14, 0.76), brassMat);
    boxBand.position.set(-0.2, 0.52, -3.25);
    const sealedBoxLidMat = (oakMat as THREE.MeshStandardMaterial).clone();
    const sealedBoxLid = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 0.75), sealedBoxLidMat);
    sealedBoxLid.position.set(-0.2, 0.78, -3.55);
    sealedBoxLid.geometry.translate(0, 0, 0.3);
    const sealedBoxGlow = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.09, 0.44), lampMat);
    sealedBoxGlow.position.set(-0.2, 0.74, -3.25);
    sealedBoxGlow.visible = false;
    // Visible copper linkage rod climbing from chest lock straight up into the astrolabe drive above
    const driveConduit = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.25, 8), brassMat);
    driveConduit.position.set(-0.2, 2.25, -3.75);
    const driveCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.22, 8), ironMat);
    driveCollar.position.set(-0.2, 3.82, -3.75);
    tower.add(boxBase, boxBand, sealedBoxLid, sealedBoxGlow, driveConduit, driveCollar);
    this.highlightMeshes.set('obs_sealed_box', sealedBoxLid);
    obbs.push({ cx: tx - 0.2, cz: tz - 3.25, halfW: 0.68, halfD: 0.48, rotY: 0, yMin: 19.0, yMax: 23.2 });
    const sealedBox = new THREE.Object3D();
    sealedBox.position.set(tx - 0.2, baseY + 1.05, tz - 3.25);
    this.root.add(sealedBox);

    // --- 3. ROOM 2: ENTERABLE MECHANIC'S SIDE STUDY ANNEX (West Flank) ---
    const study = new THREE.Group();
    study.position.set(63.2, baseY, -343.2);
    const sFloor = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.22, 5.2), plankMat);
    sFloor.position.y = 0.1;
    sFloor.receiveShadow = true;
    const sNorth = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.6, 0.52), darkStoneMat);
    sNorth.position.set(0, 1.8, -2.55);
    sNorth.castShadow = true;
    sNorth.receiveShadow = true;
    const sWest = new THREE.Mesh(new THREE.BoxGeometry(0.52, 3.6, 5.2), darkStoneMat);
    sWest.position.set(-2.55, 1.8, 0);
    sWest.castShadow = true;
    sWest.receiveShadow = true;
    const sSouth = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.6, 0.52), stoneMat);
    sSouth.position.set(0, 1.8, 2.55);
    sSouth.castShadow = true;
    sSouth.receiveShadow = true;
    const sRoof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.28, 5.6), darkStoneMat);
    sRoof.position.set(0, 3.65, 0);
    sRoof.castShadow = true;

    // Mechanic's workbench with spare brass astrolabe rings, gearwheel, wall chart & warm lantern
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.9, 0.85), oakMat);
    bench.position.set(-0.9, 0.55, -1.65);
    bench.castShadow = true;
    const spareGear = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.075, 6, 14), brassMat);
    spareGear.rotation.x = Math.PI * 0.5;
    spareGear.position.set(-0.95, 1.06, -1.65);
    const spareRing = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.04, 6, 14), brassMat);
    spareRing.position.set(-0.22, 1.24, -1.7);
    spareRing.rotation.y = 0.4;
    const studyChart = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.35), starChartMat);
    studyChart.position.set(-2.26, 2.0, 0.15);
    studyChart.rotation.y = Math.PI * 0.5;
    const studyLamp = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), lampMat);
    studyLamp.position.set(0.2, 2.85, 0);
    const studyBeam = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.26, 0.28), oakMat);
    studyBeam.position.set(0, 3.38, 0);
    study.add(sFloor, sNorth, sWest, sSouth, sRoof, bench, spareGear, spareRing, studyChart, studyLamp, studyBeam);
    cameraColliders.push(sNorth, sWest, sSouth, sRoof);
    this.root.add(study);
    obbs.push(
      { cx: 63.2, cz: -345.75, halfW: 2.6, halfD: 0.35, rotY: 0, yMin: 19.0, yMax: 24.0 },
      { cx: 60.65, cz: -343.2, halfW: 0.35, halfD: 2.6, rotY: 0, yMin: 19.0, yMax: 24.0 },
      { cx: 63.2, cz: -340.65, halfW: 2.6, halfD: 0.35, rotY: 0, yMin: 19.0, yMax: 24.0 },
      { cx: 62.3, cz: -344.85, halfW: 1.05, halfD: 0.55, rotY: 0, yMin: 19.0, yMax: 24.0 }
    );

    // --- 4. EXTERIOR STONE STAIRCASE & PANORAMIC UPPER BALCONY ---
    this.buildVisualRoadSegment(stairUp, 20.4, 24.4, 3.1, true, stoneMat, darkStoneMat, oakMat);
    const upperBalcony = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.45, 4.4), stoneMat);
    upperBalcony.position.set(74.8, 24.2, -347.8);
    upperBalcony.receiveShadow = true;
    upperBalcony.castShadow = true;
    const balconySupport = new THREE.Mesh(new THREE.BoxGeometry(5.8, 4.2, 3.6), darkStoneMat);
    balconySupport.position.set(75.0, 22.1, -348.0);
    balconySupport.castShadow = true;
    balconySupport.receiveShadow = true;
    const balNorthWall = new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.02, 0.38), stoneMat);
    balNorthWall.position.set(74.8, 24.92, -349.85);
    const balEastWall = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.02, 4.4), stoneMat);
    balEastWall.position.set(77.95, 24.92, -347.8);
    this.root.add(upperBalcony, balconySupport, balNorthWall, balEastWall);
    cameraColliders.push(balconySupport, balNorthWall, balEastWall);

    // Courtyard-level solid OBBs beneath the upper half of exterior staircase & balcony support:
    // yMax=20.95 blocks courtyard pedestrians (y=20.4) from clipping under the stair masonry,
    // while stair climbers cross z=-342.05 at y=21.84 > 20.95 with zero obstruction!
    obbs.push(
      { cx: 76.4, cz: -345.0, halfW: 1.72, halfD: 2.95, rotY: 0, yMin: 19.0, yMax: 20.95 },
      { cx: 75.0, cz: -348.0, halfW: 3.05, halfD: 1.95, rotY: 0, yMin: 19.0, yMax: 22.6 }
    );

    // --- 5. ROOM 3: SOARING UPPER ASTRONOMICAL DOME ROTUNDA (3.15m COLONNADED DRUM + OPENING SLIT DOME) ---
    const domeY = 4.24; // Local Y inside tower (= world 24.64, standing deck at 24.42)
    const drumH = 3.15; // Tall panoramic arched gallery drum for full unobstructed interior headroom!

    // Waist-high weathered stone parapet segments + exact circular OBB colliders around the 10 closed faces
    // (Leaving faces 4 & 5 open on the NE side as the grand archway from the upper balcony!)
    const parapetAngles: number[] = [];
    for (let i = 0; i < 12; i++) {
      if (i === 4 || i === 5) continue;
      parapetAngles.push((i * Math.PI * 2) / 12);
    }
    const parapetInst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.72, 1.15, 0.48), stoneMat, parapetAngles.length);
    parapetAngles.forEach((ang, idx) => {
      const px = Math.sin(ang) * 5.0;
      const pz = Math.cos(ang) * 5.0;
      d.position.set(px, domeY + 0.56, pz);
      d.rotation.set(0, ang, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      parapetInst.setMatrixAt(idx, d.matrix);

      // Exact upper-floor OBB collider extending cleanly past deck square corners
      // so the hero can never walk past the circular stone parapet into open air!
      obbs.push({
        cx: tx + Math.sin(ang) * 5.38,
        cz: tz + Math.cos(ang) * 5.38,
        halfW: 1.42,
        halfD: 0.95,
        rotY: ang,
        yMin: 23.2,
        yMax: 29.0,
      });
    });
    parapetInst.instanceMatrix.needsUpdate = true;
    parapetInst.castShadow = true;
    parapetInst.receiveShadow = true;
    tower.add(parapetInst);

    // 12 carved stone drum piers supporting the dome track cornice (1 InstancedMesh = 1 draw call!)
    const pierInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, drumH, 0.54), darkStoneMat, 12);
    for (let i = 0; i < 12; i++) {
      const ang = ((i + 0.5) * Math.PI * 2) / 12;
      d.position.set(Math.sin(ang) * 5.02, domeY + drumH * 0.5, Math.cos(ang) * 5.02);
      d.rotation.set(0, ang, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      pierInst.setMatrixAt(i, d.matrix);
    }
    pierInst.instanceMatrix.needsUpdate = true;
    pierInst.castShadow = true;
    tower.add(pierInst);

    // Molded stone ring cornice & brass rotational gear track crowning the colonnaded drum
    const corniceRing = new THREE.Mesh(new THREE.TorusGeometry(5.16, 0.28, 8, 28), stoneMat);
    corniceRing.rotation.x = Math.PI * 0.5;
    corniceRing.position.y = domeY + drumH;
    corniceRing.castShadow = true;
    const brassTrackRing = new THREE.Mesh(new THREE.TorusGeometry(5.05, 0.09, 6, 28), brassMat);
    brassTrackRing.rotation.x = Math.PI * 0.5;
    brassTrackRing.position.y = domeY + drumH + 0.16;
    tower.add(corniceRing, brassTrackRing);

    // Hemispherical Verdigris Copper & Brass Dome mounted ABOVE the colonnaded drum (y = domeY + 3.15!)
    // Slit centered precisely at phi = 5*PI/6 = world direction (+0.866, 0, +0.50) = 120° ЮВ!
    const slitCenterPhi = (5 * Math.PI) / 6;
    const slitHalfArc = 0.2 * Math.PI; // 72-degree wide open sky viewing slit
    const domePivot = new THREE.Group();
    domePivot.position.set(0, domeY + drumH + 0.08, 0);

    const mainDomeShell = new THREE.Mesh(
      new THREE.SphereGeometry(
        5.32,
        24,
        14,
        slitCenterPhi + slitHalfArc,
        Math.PI * 2 - slitHalfArc * 2,
        0,
        Math.PI * 0.5
      ),
      agedCopperMat
    );
    mainDomeShell.castShadow = true;
    domePivot.add(mainDomeShell);

    // Decorative brass meridian ribs along the dome exterior (1 InstancedMesh = 1 draw call!)
    const ribInst = new THREE.InstancedMesh(new THREE.TorusGeometry(5.36, 0.085, 6, 20, Math.PI * 0.5), brassMat, 7);
    for (let r = 0; r < 7; r++) {
      d.position.set(0, 0, 0);
      d.rotation.set(0, 0.55 + r * 0.85, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      ribInst.setMatrixAt(r, d.matrix);
    }
    ribInst.instanceMatrix.needsUpdate = true;
    domePivot.add(ribInst);

    // Animated Left & Right Copper Dome Shutter Leaves (meet seamlessly at slitCenterPhi when closed, slide apart on solve!)
    const domeLeftShutter = new THREE.Group();
    const leftLeaf = new THREE.Mesh(
      new THREE.SphereGeometry(5.38, 10, 10, slitCenterPhi - 0.02, slitHalfArc + 0.06, 0, Math.PI * 0.5),
      agedCopperMat
    );
    domeLeftShutter.add(leftLeaf);

    const domeRightShutter = new THREE.Group();
    const rightLeaf = new THREE.Mesh(
      new THREE.SphereGeometry(5.38, 10, 10, slitCenterPhi - slitHalfArc - 0.04, slitHalfArc + 0.06, 0, Math.PI * 0.5),
      agedCopperMat
    );
    domeRightShutter.add(rightLeaf);

    domePivot.add(domeLeftShutter, domeRightShutter);
    tower.add(domePivot);

    // --- INTERACTIVE OBJECT 6: Большая механическая астролябия (Center of Dome Platform) ---
    const astroGroup = new THREE.Group();
    astroGroup.position.set(-0.45, domeY, -0.05);
    const astroPlinth = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.32, 0.92, 10), darkStoneMat);
    astroPlinth.position.y = 0.46;
    astroPlinth.castShadow = true;
    astroPlinth.receiveShadow = true;
    const astroDial = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 1.04, 0.08, 20), brassMat);
    astroDial.position.y = 0.96;
    const astroHub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.35, 8), ironMat);
    astroHub.position.y = 1.62;

    const ringCenterY = 2.28;
    const outerRingMesh = new THREE.Group();
    outerRingMesh.position.y = ringCenterY;
    const outerTorusMat = (brassMat as THREE.MeshStandardMaterial).clone();
    const outerTorus = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.075, 8, 32), outerTorusMat);
    outerTorus.castShadow = true;
    const outerPtr = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.34, 6), lampMat);
    outerPtr.position.set(0, 1.48, 0);
    outerRingMesh.add(outerTorus, outerPtr);

    const middleRingMesh = new THREE.Group();
    middleRingMesh.position.y = ringCenterY;
    const midTorus = new THREE.Mesh(new THREE.TorusGeometry(1.04, 0.065, 8, 28), brassMat);
    const midPtr = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.28, 6), lampMat);
    midPtr.position.set(0, 1.12, 0);
    middleRingMesh.add(midTorus, midPtr);

    const innerRingMesh = new THREE.Group();
    innerRingMesh.position.y = ringCenterY;
    const inTorus = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.055, 8, 24), brassMat);
    const coreOrb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), lampMat);
    innerRingMesh.add(inTorus, coreOrb);

    const astrolabeSolveLight = new THREE.PointLight('#7cf2da', 0.0, 16.0, 1.7);
    astrolabeSolveLight.position.set(0, ringCenterY, 0);

    astroGroup.add(astroPlinth, astroDial, astroHub, outerRingMesh, middleRingMesh, innerRingMesh, astrolabeSolveLight);
    tower.add(astroGroup);
    this.highlightMeshes.set('obs_astrolabe', outerTorus);
    obbs.push({ cx: tx - 0.45, cz: tz - 0.05, halfW: 1.25, halfD: 1.25, rotY: 0, yMin: 23.2, yMax: 28.0 });
    const astrolabe = new THREE.Object3D();
    astrolabe.position.set(tx - 0.45, baseY + domeY + 1.85, tz - 0.05);
    this.root.add(astrolabe);

    // --- INTERACTIVE OBJECT 7: Главный телескоп (Geared Brass Refractor aimed strictly at 120° ЮВ Dome Slit!) ---
    const teleGroup = new THREE.Group();
    teleGroup.position.set(1.65, domeY, 1.05);
    teleGroup.rotation.y = Math.PI / 3; // Local +Z = (+sin 60°, 0, +cos 60°) = (+0.866, 0, +0.50) = 120° ЮВ!
    const teleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 1.25, 8), ironMat);
    teleBase.position.y = 0.62;
    teleBase.castShadow = true;
    const teleFork = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.55, 0.24), brassMat);
    teleFork.position.y = 1.48;
    // Geared brass elevation quadrant arc beside the fork
    const quadrantArc = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.045, 6, 16, Math.PI * 0.5), brassMat);
    quadrantArc.rotation.y = Math.PI * 0.5;
    quadrantArc.position.set(0.38, 1.65, 0);

    const telescopeElevationPivot = new THREE.Group();
    telescopeElevationPivot.position.set(0, 1.72, 0);
    telescopeElevationPivot.rotation.x = 0.16; // Locked downward slightly; elevates to -0.52 (skyward) on solve!
    const tubeMat = (brassMat as THREE.MeshStandardMaterial).clone();
    const mainTube = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 3.6, 14), tubeMat);
    mainTube.rotation.x = Math.PI * 0.5;
    mainTube.position.z = 0.5;
    mainTube.castShadow = true;
    const lensRing = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.24, 14), ironMat);
    lensRing.rotation.x = Math.PI * 0.5;
    lensRing.position.z = 2.3;
    const eyepiece = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.52, 8), ironMat);
    eyepiece.rotation.x = Math.PI * 0.5;
    eyepiece.position.z = -1.45;
    telescopeElevationPivot.add(mainTube, lensRing, eyepiece);
    teleGroup.add(teleBase, teleFork, quadrantArc, telescopeElevationPivot);
    tower.add(teleGroup);
    this.highlightMeshes.set('obs_telescope', mainTube);
    obbs.push({ cx: tx + 1.65, cz: tz + 1.05, halfW: 0.82, halfD: 0.82, rotY: Math.PI / 3, yMin: 23.2, yMax: 28.0 });
    const telescope = new THREE.Object3D();
    telescope.position.set(tx + 1.65, baseY + domeY + 1.65, tz + 1.05);
    this.root.add(telescope);

    // --- DRAMATIC VOLUMETRIC LIGHT BEAM (shines straight through the 120° ЮВ dome slit on solve!) ---
    const lightBeamGroup = new THREE.Group();
    lightBeamGroup.position.set(-0.45, domeY + ringCenterY, -0.05);

    const beamDir = new THREE.Vector3(0.866, 0.56, 0.5).normalize();
    const beamLen = 15.0;
    const skyRayGeo = new THREE.CylinderGeometry(1.55, 0.22, beamLen, 18, 1, true);
    const skyRay = new THREE.Mesh(skyRayGeo, beamMat);
    skyRay.position.copy(beamDir).multiplyScalar(beamLen * 0.5);
    skyRay.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), beamDir);

    const innerRayGeo = new THREE.CylinderGeometry(0.55, 0.1, beamLen * 0.9, 12, 1, true);
    const innerRay = new THREE.Mesh(innerRayGeo, beamMat);
    innerRay.position.copy(beamDir).multiplyScalar(beamLen * 0.45);
    innerRay.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), beamDir);

    const downRay = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.25, 14, 1, true), beamMat);
    downRay.position.set(0, -1.12, 0);
    lightBeamGroup.add(skyRay, innerRay, downRay);
    lightBeamGroup.visible = false;
    tower.add(lightBeamGroup);

    this.root.add(tower);

    return {
      outerRingMesh,
      middleRingMesh,
      innerRingMesh,
      domeLeftShutter,
      domeRightShutter,
      telescopeElevationPivot,
      lightBeamGroup,
      astrolabeSolveLight,
      sealedBoxLid,
      sealedBoxGlow,
      coordinateTablet,
      brokenInstrument,
      starChart,
      observationLog,
      sealedBox,
      astrolabe,
      telescope,
    };
  }

  public dispose(resources: ResourceManager): void {
    resources.disposeObject3D(this.root);
    this.highlightMeshes.clear();
  }
}
