import type {
  AudioZone,
  CameraMode,
  DialogueViewState,
  GameSettings,
  InspectContent,
  InteractableObject,
  LocationMode,
  PerformanceTelemetry,
  TimeOfDayPreset,
} from './types';

export interface GameEventMap {
  'settings:changed': { settings: GameSettings; changedKey?: keyof GameSettings };
  'pause:changed': { paused: boolean };
  'pointerlock:changed': { locked: boolean };
  'camera:modeChanged': { mode: CameraMode };
  'spyglass:changed': { active: boolean; targetName?: string };
  'interaction:focus': { target: InteractableObject | null };
  'interaction:inspect': { content: InspectContent };
  'journal:updated': { unreadCount: number; newlyUnlockedTitle?: string };
  'world:timeOfDayChanged': { preset: TimeOfDayPreset };
  'world:resetPlayer': Record<string, never>;
  'toast:show': { title: string; message: string; kind?: 'info' | 'discovery' | 'warning' };
  'telemetry:updated': PerformanceTelemetry;
  'audio:sfx': {
    effect:
      | 'bell'
      | 'parchment'
      | 'click'
      | 'footstep'
      | 'stone_step'
      | 'spyglass'
      | 'creak'
      | 'gangway'
      | 'dialogue'
      | 'gear_click'
      | 'gear_fail'
      | 'dome_open';
  };
  'audio:zoneChanged': { zone: AudioZone };
  'story:letterOpen': { alreadyRead: boolean };
  'story:atlasOpen': {
    iliarRevealed: boolean;
    ownerRecordRevealed: boolean;
    letterRead: boolean;
    calderaRegistryRevealed: boolean;
    observatoryQuestStarted: boolean;
    observatoryCoordsRevealed: boolean;
  };
  'story:banner': { kicker: string; text: string; durationMs?: number; kind?: 'prologue' | 'finale' };
  'story:updated': { stage: string };
  'observatory:openAstrolabe': Record<string, never>;
  'observatory:solved': Record<string, never>;
  'helm:modeChanged': { active: boolean };
  'location:changed': { mode: LocationMode; zoneLabel: string };
  'dialogue:updated': { state: DialogueViewState | null };
  'voyage:waypointReached': { waypointId: string; title: string; index: number };
  'voyage:arrived': { portId: string; portName: string };
  'voyage:stateChanged': { reason: 'checkpoint' | 'helm_exit' | 'waypoint' | 'arrived' | 'reset' };
}

type Listener<T> = (payload: T) => void;

export class EventBus {
  private readonly listeners = new Map<keyof GameEventMap, Set<Listener<never>>>();

  public on<K extends keyof GameEventMap>(event: K, listener: Listener<GameEventMap[K]>): () => void {
    let bucket = this.listeners.get(event);
    if (!bucket) {
      bucket = new Set();
      this.listeners.set(event, bucket);
    }
    bucket.add(listener as Listener<never>);
    return () => this.off(event, listener);
  }

  public off<K extends keyof GameEventMap>(event: K, listener: Listener<GameEventMap[K]>): void {
    const bucket = this.listeners.get(event);
    if (bucket) {
      bucket.delete(listener as Listener<never>);
    }
  }

  public emit<K extends keyof GameEventMap>(event: K, payload: GameEventMap[K]): void {
    const bucket = this.listeners.get(event);
    if (!bucket) return;
    for (const listener of bucket) {
      try {
        (listener as Listener<GameEventMap[K]>)(payload);
      } catch (err) {
        console.error(`[EventBus] Listener failed for "${String(event)}":`, err);
      }
    }
  }

  public clear(): void {
    this.listeners.clear();
  }
}
