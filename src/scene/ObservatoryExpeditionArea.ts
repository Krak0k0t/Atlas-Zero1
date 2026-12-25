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
 * Task 7 — Eastern Cliffs Expedition Road & Multi-Room Old Observatory of Caldera.
 * Connects seamlessly to the east end of Port Caldera's Main Quay (76.0, 3.92, -287.5)
 * and winds up to the Old Observatory promontory (70.0, 20.4..24.4, -343.5).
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
  private readonly sealedBoxLid: THREE.Mesh;
  private readonly sealedBoxGlow: THREE.Mesh;
  private readonly highlightMeshes = new Map<string, THREE.Mesh>();

  private gateUnlocked = false;
  private targetRings: [number, number, number] = [...ASTROLABE_INITIAL_RINGS];
  private currentRingAngles: [number, number, number] = [0, (1 / 6) * Math.PI * 2, (4 / 6) * Math.PI * 2];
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

    // Shared PBR materials registered in ResourceManager for clean GPU disposal
    const cliffRockMat = resources.registerMaterial(
      'obs_cliff_rock_mat',
      new THREE.MeshStandardMaterial({
        map: textures.cliffRock.map,
        bumpMap: textures.cliffRock.bumpMap,
        bumpScale: 0.32,
        color: '#6e685f',
        roughness: 0.93,
        metalness: 0.03,
      })
    );
    const weatheredStoneMat = resources.registerMaterial(
      'obs_weathered_stone_mat',
      new THREE.MeshStandardMaterial({
        map: textures.ancientStone.map,
        bumpMap: textures.ancientStone.bumpMap,
        bumpScale: 0.16,
        color: '#cfc3ae',
        roughness: 0.87,
        metalness: 0.05,
      })
    );
    const darkStoneMat = resources.registerMaterial(
      'obs_dark_stone_mat',
      new THREE.MeshStandardMaterial({
        map: textures.ancientStone.map,
        bumpMap: textures.ancientStone.bumpMap,
        bumpScale: 0.18,
        color: '#9c9282',
        roughness: 0.91,
        metalness: 0.04,
      })
    );
    const oakMat = resources.registerMaterial(
      'obs_oak_mat',
      new THREE.MeshStandardMaterial({
        map: textures.darkOak.map,
        bumpMap: textures.darkOak.bumpMap,
        bumpScale: 0.05,
        color: '#63462e',
        roughness: 0.84,
        metalness: 0.05,
      })
    );
    const plankMat = resources.registerMaterial(
      'obs_plank_mat',
      new THREE.MeshStandardMaterial({
        map: textures.deckPlanks.map,
        bumpMap: textures.deckPlanks.bumpMap,
        bumpScale: 0.04,
        color: '#a3825c',
        roughness: 0.86,
        metalness: 0.03,
      })
    );
    const brassMat = resources.registerMaterial(
      'obs_brass_mat',
      new THREE.MeshStandardMaterial({
        map: textures.brass,
        color: '#d4ab5a',
        roughness: 0.3,
        metalness: 0.86,
      })
    );
    const agedCopperMat = resources.registerMaterial(
      'obs_verdigris_dome_mat',
      new THREE.MeshStandardMaterial({
        color: '#3f6a63',
        roughness: 0.58,
        metalness: 0.42,
        side: THREE.DoubleSide,
      })
    );
    const ironMat = resources.registerMaterial(
      'obs_iron_mat',
      new THREE.MeshStandardMaterial({
        color: '#2c3138',
        roughness: 0.52,
        metalness: 0.78,
      })
    );
    const lampMat = resources.registerMaterial(
      'obs_lamp_glow_mat',
      new THREE.MeshStandardMaterial({
        color: '#ffe2a6',
        emissive: '#ff9c38',
        emissiveIntensity: 2.2,
        roughness: 0.25,
      })
    );
    const parchmentMat = resources.registerMaterial(
      'obs_parchment_mat',
      new THREE.MeshStandardMaterial({
        color: '#eadbb7',
        emissive: '#382914',
        emissiveIntensity: 0.32,
        roughness: 0.88,
      })
    );
    const beamMat = resources.registerMaterial(
      'obs_light_beam_mat',
      new THREE.MeshBasicMaterial({
        color: '#9cf5df',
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
      1.65,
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
      // Room 3: Upper Astronomical Platform under the Opening Slit Dome!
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

    // --- 2. BUILD VISUAL ROAD SEGMENTS, STAIRS, CHASM BRIDGE, CLIFF ROCKS & FORTIFICATIONS ---
    this.buildVisualRoadSegment(s1, P0[1], P1[1], 4.8, true, weatheredStoneMat, darkStoneMat, oakMat);
    this.buildVisualRoadSegment(s2, P1[1], P2[1], 4.4, false, darkStoneMat, weatheredStoneMat, oakMat);
    this.buildVisualRoadSegment(s3, P2[1], P3[1], 4.4, false, darkStoneMat, weatheredStoneMat, oakMat);
    this.buildChasmStoneBridge(s4, P3[1], P4[1], weatheredStoneMat, darkStoneMat);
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

    // Sculpted Cliff Promontory Rocks, Chasm Gorge & Windswept Pines supporting the road & Observatory
    this.buildCliffRocksAndFoliage(cliffRockMat);

    // --- 3. BUILD THE OLD OBSERVATORY COMPLEX (Courtyard, Ground Hall, Side Study, Stairs, Animated Dome, Astrolabe & Telescope) ---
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
      mat.emissive.set(active ? '#d8a244' : '#382914');
      mat.emissiveIntensity = active ? 0.95 : 0.28;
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

    // 2. Smooth dramatic Observatory solve sequence (dome shutter slides open, telescope slews, light beam ignites!)
    const targetProg = this.puzzleSolved ? 1 : 0;
    if (Math.abs(this.sequenceProgress - targetProg) > 0.001) {
      const step = dt * 0.38; // ~2.6 seconds dramatic mechanical opening!
      this.sequenceProgress =
        targetProg > this.sequenceProgress
          ? Math.min(1, this.sequenceProgress + step)
          : Math.max(0, this.sequenceProgress - step);
    }
    this.applySequenceVisuals(this.sequenceProgress, elapsed);
  }

  private applySequenceVisuals(p: number, elapsed: number): void {
    const smooth = p * p * (3 - 2 * p);
    // Slide dome shutter leaves smoothly apart
    this.domeLeftShutter.rotation.y = -smooth * 0.58;
    this.domeRightShutter.rotation.y = smooth * 0.58;
    // Slew main brass telescope smoothly upward toward the opened sky sector
    this.telescopeElevationPivot.rotation.x = THREE.MathUtils.lerp(-0.14, 0.56, smooth);
    // Open the sealed document chest lid & reveal its golden observation scroll glow
    this.sealedBoxLid.rotation.x = -smooth * 1.15;
    this.sealedBoxGlow.visible = smooth > 0.35;

    // Volumetric light beam ignites cleanly once dome opens past 45%
    const beamAlpha = THREE.MathUtils.smoothstep(smooth, 0.42, 0.96);
    this.lightBeamGroup.visible = beamAlpha > 0.01;
    if (this.lightBeamGroup.visible) {
      const pulse = 0.88 + Math.sin(elapsed * 2.1) * 0.12;
      this.lightBeamGroup.scale.set(0.75 + beamAlpha * 0.25, 1, 0.75 + beamAlpha * 0.25);
      this.lightBeamGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshBasicMaterial) {
          obj.material.opacity = 0.23 * beamAlpha * pulse;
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

    // Deep retaining stone foundation so road never floats above the rocky slope
    const foundation = new THREE.Mesh(new THREE.BoxGeometry(width + 0.5, 9.0, seg.len + 1.4), wallMat);
    foundation.position.set(0, midY - 4.7, 0);
    foundation.rotation.x = pitch;
    foundation.receiveShadow = true;
    grp.add(foundation);

    // Main sloped walkway deck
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

    // Low weathered stone edging curb + occasional timber cliff guideposts along sea side
    for (const sx of [-width * 0.5 - 0.14, width * 0.5 + 0.14]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.58, slopeLen + 0.5), wallMat);
      curb.position.set(sx, midY + 0.16, 0);
      curb.rotation.x = pitch;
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
    darkStoneMat: THREE.Material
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
    const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.55, slopeLen + 0.8), stoneMat);
    deck.position.set(0, midY - 0.28, 0);
    deck.rotation.x = pitch;
    deck.castShadow = true;
    deck.receiveShadow = true;
    bridge.add(deck);

    // Dramatic semicircular stone arch rib spanning the rock chasm below
    const arch = new THREE.Mesh(new THREE.TorusGeometry(seg.len * 0.42, 0.85, 7, 18, Math.PI), darkStoneMat);
    arch.rotation.y = Math.PI * 0.5;
    arch.position.set(0, midY - seg.len * 0.42 - 0.1, 0);
    bridge.add(arch);

    // End stone abutments descending into the chasm walls
    for (const [az, ay] of [
      [seg.len * 0.48, y0],
      [-seg.len * 0.48, y1],
    ] as const) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(width + 0.7, 14.0, 2.8), darkStoneMat);
      pier.position.set(0, ay - 7.1, az);
      bridge.add(pier);
    }

    // Weathered stone parapet railings on both sides of the chasm bridge
    for (const sx of [-width * 0.5 - 0.12, width * 0.5 + 0.12]) {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.05, slopeLen + 0.6), stoneMat);
      parapet.position.set(sx, midY + 0.45, 0);
      parapet.rotation.x = pitch;
      parapet.castShadow = true;
      bridge.add(parapet);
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
    gate.rotation.y = -1.678; // Faces straight along P0 -> P1!

    for (const sx of [-2.45, 2.45]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 4.4, 1.05), stoneMat);
      pillar.position.set(sx, 2.2, 0);
      pillar.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.32, 1.25), stoneMat);
      cap.position.set(sx, 4.5, 0);
      gate.add(pillar, cap);
      cameraColliders.push(pillar);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.9, 1.05), stoneMat);
    lintel.position.set(0, 4.75, 0);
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
    const base = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.3, radius + 1.2, 10.5, 10), wallMat);
    base.position.y = y - 5.25;
    base.receiveShadow = true;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius + 0.15, 0.34, 10), topMat);
    pad.position.y = y - 0.17;
    pad.receiveShadow = true;
    // Trail lantern post illuminating the overlook
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 2.75, 6), ironMat);
    post.position.set(radius * 0.72, y + 1.38, -radius * 0.42);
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

    // Stone bastion terrace + foundation
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(10.2, 12.5, 9.4), darkStoneMat);
    plinth.position.set(0, wy - 6.25, 0);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.24, 9.0), stoneMat);
    floor.position.set(0, wy - 0.12, 0);
    floor.receiveShadow = true;
    wp.add(plinth, floor);

    // Ruined fortification wall with crumbling stone merlons overlooking Port Caldera & Meridian!
    const lowWall = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.05, 6.4), stoneMat);
    lowWall.position.set(-4.55, wy + 0.52, -0.5);
    wp.add(lowWall);
    for (const mz of [-2.8, -0.6, 1.6]) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.65, 1.15), darkStoneMat);
      merlon.position.set(-4.55, wy + 1.32, mz);
      wp.add(merlon);
    }

    // Small half-ruined Watchpost Guard Shelter on the east edge (open front!)
    const backW = new THREE.Mesh(new THREE.BoxGeometry(0.6, 3.1, 4.2), darkStoneMat);
    backW.position.set(4.1, wy + 1.55, -0.4);
    const sideW = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 0.55), darkStoneMat);
    sideW.position.set(3.0, wy + 1.4, -2.3);
    const beamRoof = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.18, 4.5), oakMat);
    beamRoof.position.set(3.0, wy + 3.05, -0.4);
    beamRoof.rotation.z = 0.14;
    // Weathered oak bench & broken brass signal brazier inside watchpost
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 2.1), oakMat);
    bench.position.set(3.35, wy + 0.28, -0.3);
    const tripod = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.42, 1.15, 6), ironMat);
    tripod.position.set(-3.4, wy + 0.58, -1.6);
    const mirrorDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 12), brassMat);
    mirrorDisc.rotation.x = Math.PI * 0.4;
    mirrorDisc.position.set(-3.4, wy + 1.25, -1.6);

    wp.add(backW, sideW, beamRoof, bench, tripod, mirrorDisc);
    cameraColliders.push(backW, sideW);
    this.root.add(wp);

    obbs.push(
      { cx: wx + 3.8 * Math.cos(0.35), cz: wz - 3.8 * Math.sin(0.35), halfW: 0.75, halfD: 2.2, rotY: 0.35 },
      { cx: wx - 3.4 * Math.cos(0.35) - 1.6 * Math.sin(0.35), cz: wz + 3.4 * Math.sin(0.35) - 1.6 * Math.cos(0.35), halfW: 0.5, halfD: 0.5, rotY: 0.35 }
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

  private buildCliffRocksAndFoliage(cliffMat: THREE.Material): void {
    // Sculpted cliff rock buttresses strictly BELOW every walkable deck (ry + sy <= deckY - 1.2)
    // and scenic high crags ONLY on the inland east/north flank — preserving panoramic views down onto Port Caldera & Meridian!
    const rockSpecs: Array<[number, number, number, number, number, number]> = [
      // Seaward cliff foundation beneath Gate Stairs (y=3.9->7.6) & Lower Overlook (y=7.6)
      [84.5, -1.8, -283.0, 9.5, 4.6, 6.5],   // top y=2.8 < 3.92
      [94.5, 0.5, -284.0, 10.0, 5.8, 8.0],   // top y=6.3 < 7.60
      // Supporting rock shoulder beneath Bend 1 (y=11.4) & Watchpost (y=14.8)
      [104.0, 2.2, -295.0, 10.5, 7.6, 9.5],  // top y=9.8 < 11.4
      [101.0, 4.5, -310.5, 10.5, 8.8, 9.5],  // top y=13.3 < 14.8
      // Deep chasm gorge cheeks flanking BELOW the Arched Stone Bridge (bridge y=14.8->17.4)
      [97.0, 3.5, -321.0, 7.0, 8.5, 6.5],    // top y=12.0 (dramatic chasm wall below bridge!)
      [84.5, 4.5, -324.5, 7.5, 9.8, 7.0],    // top y=14.3 < 17.4
      // Massive Observatory Summit Promontory Cliff supporting Courtyard (y=20.4) — strictly capped <= 19.0!
      [71.0, 4.5, -342.0, 21.0, 14.3, 18.0], // top y=18.8 < 20.4! ZERO clipping into Courtyard or Dome!
      [56.5, 4.0, -340.5, 10.5, 13.5, 11.0], // top y=17.5 < 20.4
      [85.0, 4.5, -344.0, 11.0, 14.0, 11.5], // top y=18.5 < 20.4
      // Dramatic tall inland backdrop crags well EAST & NORTH of the trail & Observatory (never blocking sea vistas!)
      [118.0, 11.0, -294.0, 12.0, 17.0, 13.0],
      [118.0, 14.0, -314.0, 13.0, 19.0, 14.0],
      [72.0, 12.0, -372.0, 20.0, 18.0, 13.0],
    ];

    const rockGeo = new THREE.DodecahedronGeometry(1, 1);
    const rockInst = new THREE.InstancedMesh(rockGeo, cliffMat, rockSpecs.length);
    const d = new THREE.Object3D();
    rockSpecs.forEach(([rx, ry, rz, sx, sy, sz], i) => {
      d.position.set(rx, ry, rz);
      d.scale.set(sx, sy, sz);
      d.rotation.set(i * 0.14, i * 0.85, i * 0.09);
      d.updateMatrix();
      rockInst.setMatrixAt(i, d.matrix);
    });
    rockInst.instanceMatrix.needsUpdate = true;
    rockInst.receiveShadow = true;
    this.root.add(rockInst);

    // Windswept cliffside cypresses along trail rims (1 InstancedMesh = 1 draw call!)
    const pineSpecs: Array<[number, number, number, number]> = [
      [89, 5.2, -280, 0.95],
      [107, 9.2, -290, 1.15],
      [108, 12.2, -304, 1.0],
      [105, 14.4, -316, 1.15],
      [82, 16.5, -329, 0.9],
      [58, 19.0, -335, 1.1],
      [85, 19.2, -339, 1.05],
      [62, 19.6, -354, 1.2],
      [80, 19.8, -355, 1.05],
    ];
    const pineGeo = new THREE.ConeGeometry(1.15, 5.8, 7);
    pineGeo.translate(0, 2.9, 0);
    const pineMat = new THREE.MeshStandardMaterial({ color: '#293e32', roughness: 0.92 });
    const pineInst = new THREE.InstancedMesh(pineGeo, pineMat, pineSpecs.length);
    pineSpecs.forEach(([px, py, pz, sc], i) => {
      d.position.set(px, py, pz);
      d.scale.set(sc, sc * 1.1, sc);
      d.rotation.set(0.06, i * 1.1, -0.05);
      d.updateMatrix();
      pineInst.setMatrixAt(i, d.matrix);
    });
    pineInst.instanceMatrix.needsUpdate = true;
    this.root.add(pineInst);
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

    // 1. Wide Observatory Stone Courtyard Terrace
    const courtGroup = new THREE.Group();
    courtGroup.position.set(73.2, 0, -338.8);
    courtGroup.rotation.y = 0.2;
    const courtPlinth = new THREE.Mesh(new THREE.BoxGeometry(21.0, 9.0, 19.6), darkStoneMat);
    courtPlinth.position.set(0, baseY - 4.5, 0);
    const courtFloor = new THREE.Mesh(new THREE.BoxGeometry(20.4, 0.24, 19.0), stoneMat);
    courtFloor.position.set(0, baseY - 0.12, 0);
    courtFloor.receiveShadow = true;
    courtGroup.add(courtPlinth, courtFloor);

    // Cracked antique courtyard balustrade overlooking Port Caldera & Meridian on the south edge!
    const balColInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.18, 0.95, 7), stoneMat, 14);
    const d = new THREE.Object3D();
    for (let i = 0; i < 14; i++) {
      d.position.set(-9.2 + i * 1.4, baseY + 0.48, 9.15);
      d.rotation.set(0, 0, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      balColInst.setMatrixAt(i, d.matrix);
    }
    balColInst.instanceMatrix.needsUpdate = true;
    const balRail = new THREE.Mesh(new THREE.BoxGeometry(19.4, 0.18, 0.42), darkStoneMat);
    balRail.position.set(0, baseY + 1.0, 9.15);
    // Ruined entrance gate pillars greeting the player at the top of the approach stairs
    for (const gx of [4.2, 8.6]) {
      const gp = new THREE.Mesh(new THREE.BoxGeometry(1.05, 4.2, 1.05), darkStoneMat);
      gp.position.set(gx, baseY + 2.1, 7.6);
      courtGroup.add(gp);
    }
    // Fallen weathered column drum in the courtyard for atmospheric age
    const fallenCol = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 2.4, 10), darkStoneMat);
    fallenCol.rotation.z = Math.PI * 0.5;
    fallenCol.rotation.y = 0.5;
    fallenCol.position.set(-6.4, baseY + 0.42, 4.6);
    courtGroup.add(balColInst, balRail, fallenCol);
    this.root.add(courtGroup);

    // --- INTERACTIVE OBJECT 1: Каменная табличка с координатами (Courtyard Pedestal) ---
    const tabX = 72.2;
    const tabZ = -332.8;
    const tabGroup = new THREE.Group();
    tabGroup.position.set(tabX, baseY, tabZ);
    tabGroup.rotation.y = 0.25;
    const tabPed = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.15, 0.72), darkStoneMat);
    tabPed.position.y = 0.58;
    const tabSlabMat = (stoneMat as THREE.MeshStandardMaterial).clone();
    const tabSlab = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.78, 0.16), tabSlabMat);
    tabSlab.position.set(0, 1.32, 0);
    tabSlab.rotation.x = -0.35;
    const tabFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 0.2), brassMat);
    tabFrame.position.set(0, 1.66, -0.1);
    tabGroup.add(tabPed, tabSlab, tabFrame);
    this.root.add(tabGroup);
    this.highlightMeshes.set('obs_coordinate_tablet', tabSlab);
    obbs.push({ cx: tabX, cz: tabZ, halfW: 0.65, halfD: 0.55, rotY: 0.25 });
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
    const bRingMat = (brassMat as THREE.MeshStandardMaterial).clone();
    const bRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.045, 7, 16), bRingMat);
    bRing.position.set(0, 1.34, 0);
    bRing.rotation.set(0.45, 0.6, 0.35); // Noticeably bent/broken sighting ring!
    const bLens = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.65, 8), ironMat);
    bLens.position.set(0.12, 1.38, 0);
    bLens.rotation.set(0.45, 0.3, 1.15);
    brokGroup.add(bStand, bRing, bLens);
    this.root.add(brokGroup);
    this.highlightMeshes.set('obs_broken_instrument', bRing);
    obbs.push({ cx: brokX, cz: brokZ, halfW: 0.5, halfD: 0.5, rotY: 0 });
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

    // 8 octagonal stone walls (4.0m tall) — leaving Face 0 (South +Z) open to Courtyard AND Face 6 (West -X) open to Mechanic's Study!
    const wallR = 4.95;
    const wallW = 4.1;
    const wallH = 4.05;
    for (let side = 0; side < 8; side++) {
      // side 0 = +Z (south entrance), side 6 = -X (west annex doorway)
      const angle = (side * Math.PI) / 4;
      const wx = Math.sin(angle) * wallR;
      const wz = Math.cos(angle) * wallR;
      if (side === 0 || side === 6) {
        // Arched doorway lintel only!
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(wallW, 1.15, 0.65), darkStoneMat);
        lintel.position.set(wx, wallH - 0.55, wz);
        lintel.rotation.y = angle;
        tower.add(lintel);
        continue;
      }
      const wall = new THREE.Mesh(new THREE.BoxGeometry(wallW, wallH, 0.68), side % 2 === 0 ? stoneMat : darkStoneMat);
      wall.position.set(wx, wallH * 0.5, wz);
      wall.rotation.y = angle;
      wall.castShadow = true;
      wall.receiveShadow = true;
      tower.add(wall);
      cameraColliders.push(wall);
      obbs.push({ cx: tx + wx, cz: tz + wz, halfW: wallW * 0.5, halfD: 0.42, rotY: angle, yMin: 19.0, yMax: 23.2 });

      // Interior warm brass wall sconce lamp on alternating walls
      if (side % 2 === 1) {
        const sc = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), lampMat);
        sc.position.set(Math.sin(angle) * (wallR - 0.48), 2.45, Math.cos(angle) * (wallR - 0.48));
        tower.add(sc);
      }
    }

    // Upper floor slab forming the ceiling of Ground Hall AND floor of the Upper Astronomical Dome Platform (y = +4.02 -> world 24.42!)
    const upperSlab = new THREE.Mesh(new THREE.CylinderGeometry(5.55, 5.4, 0.36, 12), stoneMat);
    upperSlab.position.y = 4.02;
    upperSlab.receiveShadow = true;
    tower.add(upperSlab);
    const domeDeckFloor = new THREE.Mesh(new THREE.CylinderGeometry(4.9, 4.9, 0.08, 12), plankMat);
    domeDeckFloor.position.y = 4.22;
    domeDeckFloor.receiveShadow = true;
    tower.add(domeDeckFloor);

    // --- INTERACTIVE OBJECT 3: Звёздная карта (Ground Hall Center Oak Table) ---
    const chartTable = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.94, 1.35), oakMat);
    chartTable.position.set(0.35, 0.58, -0.35);
    const chartSheetMat = (parchmentMat as THREE.MeshStandardMaterial).clone();
    const chartSheet = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.05, 1.05), chartSheetMat);
    chartSheet.position.set(0.35, 1.08, -0.35);
    const chartLamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), lampMat);
    chartLamp.position.set(1.12, 1.24, -0.78);
    tower.add(chartTable, chartSheet, chartLamp);
    this.highlightMeshes.set('obs_star_chart', chartSheet);
    obbs.push({ cx: tx + 0.35, cz: tz - 0.35, halfW: 1.15, halfD: 0.78, rotY: 0, yMin: 19.0, yMax: 23.2 });
    const starChart = new THREE.Object3D();
    starChart.position.set(tx + 0.35, baseY + 1.25, tz - 0.35);
    this.root.add(starChart);

    // --- INTERACTIVE OBJECT 4: Старый журнал наблюдений (Ground Hall East Lectern) ---
    const lecStand = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.12, 0.65), oakMat);
    lecStand.position.set(2.95, 0.66, 0.65);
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

    // --- INTERACTIVE OBJECT 5: Запечатанный ящик с документами (Ground Hall North Alcove) ---
    const boxBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.62, 0.72), oakMat);
    boxBase.position.set(-0.2, 0.42, -3.25);
    const boxBand = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.14, 0.76), brassMat);
    boxBand.position.set(-0.2, 0.52, -3.25);
    const sealedBoxLidMat = (oakMat as THREE.MeshStandardMaterial).clone();
    const sealedBoxLid = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 0.75), sealedBoxLidMat);
    sealedBoxLid.position.set(-0.2, 0.78, -3.55);
    sealedBoxLid.geometry.translate(0, 0, 0.3);
    const sealedBoxGlow = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.09, 0.44), lampMat);
    sealedBoxGlow.position.set(-0.2, 0.74, -3.25);
    sealedBoxGlow.visible = false;
    tower.add(boxBase, boxBand, sealedBoxLid, sealedBoxGlow);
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
    const sNorth = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.6, 0.52), darkStoneMat);
    sNorth.position.set(0, 1.8, -2.55);
    const sWest = new THREE.Mesh(new THREE.BoxGeometry(0.52, 3.6, 5.2), darkStoneMat);
    sWest.position.set(-2.55, 1.8, 0);
    const sSouth = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.6, 0.52), stoneMat);
    sSouth.position.set(0, 1.8, 2.55);
    const sRoof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.28, 5.6), darkStoneMat);
    sRoof.position.set(0, 3.65, 0);
    // Mechanic's workbench with spare giant brass gearwheel & lamp
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.9, 0.85), oakMat);
    bench.position.set(-0.9, 0.55, -1.65);
    const spareGear = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.08, 6, 12), brassMat);
    spareGear.rotation.x = Math.PI * 0.5;
    spareGear.position.set(-0.85, 1.06, -1.65);
    const studyLamp = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), lampMat);
    studyLamp.position.set(0.2, 2.85, 0);
    study.add(sFloor, sNorth, sWest, sSouth, sRoof, bench, spareGear, studyLamp);
    cameraColliders.push(sNorth, sWest, sSouth);
    this.root.add(study);
    obbs.push(
      { cx: 63.2, cz: -345.75, halfW: 2.6, halfD: 0.35, rotY: 0 },
      { cx: 60.65, cz: -343.2, halfW: 0.35, halfD: 2.6, rotY: 0 },
      { cx: 63.2, cz: -340.65, halfW: 2.6, halfD: 0.35, rotY: 0 },
      { cx: 62.3, cz: -344.85, halfW: 1.05, halfD: 0.55, rotY: 0 }
    );

    // --- 4. EXTERIOR STONE STAIRCASE & UPPER BALCONY TO THE DOME PLATFORM ---
    this.buildVisualRoadSegment(stairUp, 20.4, 24.4, 3.2, true, stoneMat, darkStoneMat, oakMat);
    const upperBalcony = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.45, 4.4), stoneMat);
    upperBalcony.position.set(74.8, 24.2, -347.8);
    upperBalcony.receiveShadow = true;
    const balconySupport = new THREE.Mesh(new THREE.BoxGeometry(5.8, 4.2, 3.6), darkStoneMat);
    balconySupport.position.set(75.0, 22.1, -348.0);
    this.root.add(upperBalcony, balconySupport);

    // --- 5. ROOM 3: UPPER ASTRONOMICAL PLATFORM + OPENING SLIT DOME + 3-RING ASTROLABE + TELESCOPE ---
    const domeY = 4.24; // Local Y inside tower (= world 24.64, standing deck at 24.42)

    // Upper dwarf stone parapet ring around the dome deck (1 InstancedMesh = 1 draw call!)
    const parapetAngles: number[] = [];
    for (let i = 0; i < 12; i++) {
      if (i === 4 || i === 5) continue; // North-east entry opening toward upper balcony
      parapetAngles.push((i * Math.PI * 2) / 12);
    }
    const parapetInst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.7, 1.35, 0.48), stoneMat, parapetAngles.length);
    parapetAngles.forEach((ang, idx) => {
      d.position.set(Math.sin(ang) * 5.0, domeY + 0.65, Math.cos(ang) * 5.0);
      d.rotation.set(0, ang, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      parapetInst.setMatrixAt(idx, d.matrix);
    });
    parapetInst.instanceMatrix.needsUpdate = true;
    tower.add(parapetInst);

    // Hemispherical Verdigris Copper & Brass Dome with WIDE OPENING SLIT SECTOR facing south-southeast toward Iliar!
    const domePivot = new THREE.Group();
    domePivot.position.set(0, domeY + 1.25, 0);
    // Main fixed rear/side dome shell (285 deg wrap, leaving a 75 deg open sky viewing slit!)
    const mainDomeShell = new THREE.Mesh(
      new THREE.SphereGeometry(5.25, 20, 12, 0.68, Math.PI * 2 - 1.36, 0, Math.PI * 0.5),
      agedCopperMat
    );
    mainDomeShell.rotation.y = Math.PI * 0.15;
    domePivot.add(mainDomeShell);

    // Decorative brass meridian ribs along the dome exterior (1 InstancedMesh = 1 draw call!)
    const ribInst = new THREE.InstancedMesh(new THREE.TorusGeometry(5.28, 0.08, 6, 20, Math.PI * 0.5), brassMat, 6);
    for (let r = 0; r < 6; r++) {
      d.position.set(0, 0, 0);
      d.rotation.set(0, 0.7 + r * 0.92, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      ribInst.setMatrixAt(r, d.matrix);
    }
    ribInst.instanceMatrix.needsUpdate = true;
    domePivot.add(ribInst);

    // Animated Left & Right Dome Shutter Leaves (slide open smoothly when puzzle is solved!)
    const domeLeftShutter = new THREE.Group();
    const leftLeaf = new THREE.Mesh(
      new THREE.SphereGeometry(5.32, 10, 10, 0, 0.72, 0, Math.PI * 0.5),
      agedCopperMat
    );
    leftLeaf.rotation.y = Math.PI * 0.15 - 0.04;
    domeLeftShutter.add(leftLeaf);

    const domeRightShutter = new THREE.Group();
    const rightLeaf = new THREE.Mesh(
      new THREE.SphereGeometry(5.32, 10, 10, -0.72, 0.72, 0, Math.PI * 0.5),
      agedCopperMat
    );
    rightLeaf.rotation.y = Math.PI * 0.15 + 0.04;
    domeRightShutter.add(rightLeaf);

    domePivot.add(domeLeftShutter, domeRightShutter);
    tower.add(domePivot);

    // --- INTERACTIVE OBJECT 6: Большая механическая астролябия (Center of Dome Platform) ---
    const astroGroup = new THREE.Group();
    astroGroup.position.set(-0.35, domeY, 0.1);
    const astroPlinth = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.95, 10), darkStoneMat);
    astroPlinth.position.y = 0.48;
    const astroDial = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 0.08, 16), brassMat);
    astroDial.position.y = 0.98;
    const astroHub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.35, 8), ironMat);
    astroHub.position.y = 1.6;

    const ringCenterY = 2.25;
    const outerRingMesh = new THREE.Group();
    outerRingMesh.position.y = ringCenterY;
    const outerTorusMat = (brassMat as THREE.MeshStandardMaterial).clone();
    const outerTorus = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.075, 8, 28), outerTorusMat);
    const outerPtr = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.34, 6), lampMat);
    outerPtr.position.set(0, 1.48, 0);
    outerRingMesh.add(outerTorus, outerPtr);

    const middleRingMesh = new THREE.Group();
    middleRingMesh.position.y = ringCenterY;
    const midTorus = new THREE.Mesh(new THREE.TorusGeometry(1.04, 0.065, 8, 24), brassMat);
    const midPtr = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.28, 6), lampMat);
    midPtr.position.set(0, 1.12, 0);
    middleRingMesh.add(midTorus, midPtr);

    const innerRingMesh = new THREE.Group();
    innerRingMesh.position.y = ringCenterY;
    const inTorus = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.055, 8, 20), brassMat);
    const coreOrb = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), lampMat);
    innerRingMesh.add(inTorus, coreOrb);

    astroGroup.add(astroPlinth, astroDial, astroHub, outerRingMesh, middleRingMesh, innerRingMesh);
    tower.add(astroGroup);
    this.highlightMeshes.set('obs_astrolabe', outerTorus);
    obbs.push({ cx: tx - 0.35, cz: tz + 0.1, halfW: 1.25, halfD: 1.25, rotY: 0, yMin: 23.2, yMax: 28.0 });
    const astrolabe = new THREE.Object3D();
    astrolabe.position.set(tx - 0.35, baseY + domeY + 1.8, tz + 0.1);
    this.root.add(astrolabe);

    // --- INTERACTIVE OBJECT 7: Главный телескоп (Geared Brass Refractor aimed through Dome Slit) ---
    const teleGroup = new THREE.Group();
    teleGroup.position.set(1.85, domeY, 1.65);
    teleGroup.rotation.y = 0.52;
    const teleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 1.25, 8), ironMat);
    teleBase.position.y = 0.62;
    const teleFork = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.55, 0.24), brassMat);
    teleFork.position.y = 1.48;

    const telescopeElevationPivot = new THREE.Group();
    telescopeElevationPivot.position.set(0, 1.68, 0);
    telescopeElevationPivot.rotation.x = -0.14;
    const tubeMat = (brassMat as THREE.MeshStandardMaterial).clone();
    const mainTube = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 3.6, 12), tubeMat);
    mainTube.rotation.x = Math.PI * 0.5;
    mainTube.position.z = 0.45;
    const lensRing = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.22, 12), ironMat);
    lensRing.rotation.x = Math.PI * 0.5;
    lensRing.position.z = 2.25;
    const eyepiece = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.5, 8), ironMat);
    eyepiece.rotation.x = Math.PI * 0.5;
    eyepiece.position.z = -1.5;
    telescopeElevationPivot.add(mainTube, lensRing, eyepiece);
    teleGroup.add(teleBase, teleFork, telescopeElevationPivot);
    tower.add(teleGroup);
    this.highlightMeshes.set('obs_telescope', mainTube);
    obbs.push({ cx: tx + 1.85, cz: tz + 1.65, halfW: 0.8, halfD: 0.8, rotY: 0.52, yMin: 23.2, yMax: 28.0 });
    const telescope = new THREE.Object3D();
    telescope.position.set(tx + 1.85, baseY + domeY + 1.65, tz + 1.65);
    this.root.add(telescope);

    // --- DRAMATIC VOLUMETRIC LIGHT BEAM (ignites when the Astrolabe Puzzle is solved!) ---
    const lightBeamGroup = new THREE.Group();
    lightBeamGroup.position.set(-0.35, domeY + 2.25, 0.1);
    const skyRay = new THREE.Mesh(new THREE.ConeGeometry(1.45, 11.5, 16, 1, true), beamMat);
    skyRay.position.set(1.6, 4.4, 2.2);
    skyRay.rotation.set(0.42, 0, -0.3);
    const downRay = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.4, 14, 1, true), beamMat);
    downRay.position.set(0, -1.1, 0);
    lightBeamGroup.add(skyRay, downRay);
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
