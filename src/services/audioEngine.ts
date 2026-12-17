import { Howl, Howler } from "howler";
import type { AudioCue, AudioLayer, AudioTrack } from "../types";

export interface ActiveSound {
  id: string;
  trackPath: string;
  trackName: string;
  layer: AudioLayer;
  howl: Howl;
  volume: number;
  loop: boolean;
  /** Duration of the crossfade at the end of a looped track (ms) */
  loopFadeMs: number;
}

interface InternalSound extends ActiveSound {
  trackUrl: string;
  extension: string;
  loopTimer: ReturnType<typeof setTimeout> | null;
  stopped: boolean;
}

type Listener = () => void;

const DEFAULT_CROSSFADE_MS = 1200;
const DEFAULT_LOOP_FADE_MS = 2000;

class AudioEngine {
  private active = new Map<string, InternalSound>();
  private masterVolume = 0.85;
  private listeners = new Set<Listener>();

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    for (const listener of this.listeners) {
      listener();
    }
  }

  getMasterVolume(): number {
    return this.masterVolume;
  }

  setMasterVolume(vol: number) {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    Howler.volume(this.masterVolume);
    this.notify();
  }

  getActiveSounds(): ActiveSound[] {
    return Array.from(this.active.values());
  }

  isTrackPlaying(trackPath: string): boolean {
    for (const s of this.active.values()) {
      if (s.trackPath === trackPath && s.howl.playing()) return true;
    }
    return false;
  }

  /**
   * Schedule a seamless crossfade loop before the track ends.
   * When the track reaches (duration - loopFadeMs), the current Howl fades out
   * while a fresh Howl instance of the same track fades in from 0.
   */
  private scheduleCrossfadeLoop(entry: InternalSound) {
    if (!entry.loop || entry.stopped || entry.loopFadeMs <= 0) return;
    if (entry.loopTimer) {
      clearTimeout(entry.loopTimer);
      entry.loopTimer = null;
    }

    const durationSec = entry.howl.duration();
    if (!durationSec || !Number.isFinite(durationSec) || durationSec <= 0) return;

    const fadeMs = Math.min(entry.loopFadeMs, Math.floor((durationSec * 1000) / 3));
    if (fadeMs < 150) {
      // Track is too short for a crossfade loop; fall back to native loop
      entry.howl.loop(true);
      return;
    }

    const currentSeekSec =
      typeof entry.howl.seek() === "number" ? (entry.howl.seek() as number) : 0;
    const remainingMs = Math.max(
      100,
      (durationSec - currentSeekSec) * 1000 - fadeMs
    );

    entry.loopTimer = setTimeout(() => {
      if (entry.stopped || !this.active.has(entry.id)) return;

      const outgoingHowl = entry.howl;
      const targetVol = entry.volume;

      const nextHowl = new Howl({
        src: [entry.trackUrl],
        format: [entry.extension],
        loop: false,
        volume: 0,
        onload: () => {
          if (!entry.stopped && this.active.get(entry.id)?.howl === nextHowl) {
            this.scheduleCrossfadeLoop(entry);
          }
        },
        onloaderror: (_id, err) => {
          console.error("Audio loop reload error:", entry.trackName, err);
        },
      });

      entry.howl = nextHowl;
      nextHowl.play();
      nextHowl.fade(0, targetVol, fadeMs);

      if (nextHowl.state() === "loaded") {
        this.scheduleCrossfadeLoop(entry);
      }

      // Fade out and unload the outgoing instance
      if (outgoingHowl.playing()) {
        outgoingHowl.fade(outgoingHowl.volume(), 0, fadeMs);
      }
      setTimeout(() => {
        outgoingHowl.stop();
        outgoingHowl.unload();
      }, fadeMs + 60);

      this.notify();
    }, remainingMs);
  }

  playTrack(
    track: AudioTrack,
    options: {
      layer?: AudioLayer;
      loop?: boolean;
      volume?: number;
      fadeMs?: number;
      loopFadeMs?: number;
      /** Crossfade out any other track currently playing on the same layer */
      replaceLayer?: boolean;
    } = {}
  ): string {
    const layer = options.layer ?? "ambience";
    const loop = options.loop ?? false;
    const volume = options.volume ?? 0.8;
    const fadeMs = options.fadeMs ?? DEFAULT_CROSSFADE_MS;
    const loopFadeMs = options.loopFadeMs ?? (loop ? DEFAULT_LOOP_FADE_MS : 0);
    const replaceLayer = options.replaceLayer ?? layer !== "sfx";

    // Crossfade out any existing sound on the same layer
    if (replaceLayer) {
      for (const [existingId, existing] of this.active.entries()) {
        if (existing.layer === layer) {
          this.stopSound(existingId, fadeMs);
        }
      }
    }

    const id = `${layer}:${track.path}:${Date.now()}`;
    const useCrossfadeLoop = loop && loopFadeMs > 0;

    const howl = new Howl({
      src: [track.url],
      format: [track.extension],
      loop: loop && !useCrossfadeLoop,
      volume: fadeMs > 0 ? 0 : volume,
      onload: () => {
        const current = this.active.get(id);
        if (current && useCrossfadeLoop) {
          this.scheduleCrossfadeLoop(current);
        }
      },
      onend: () => {
        if (!loop) {
          this.active.delete(id);
          this.notify();
        }
      },
      onloaderror: (_id, err) => {
        console.error("Audio load error:", track.name, err);
        this.active.delete(id);
        this.notify();
      },
    });

    const entry: InternalSound = {
      id,
      trackPath: track.path,
      trackName: track.name,
      trackUrl: track.url,
      extension: track.extension,
      layer,
      howl,
      volume,
      loop,
      loopFadeMs,
      loopTimer: null,
      stopped: false,
    };

    this.active.set(id, entry);
    howl.play();
    if (fadeMs > 0) {
      howl.fade(0, volume, fadeMs);
    }
    if (useCrossfadeLoop && howl.state() === "loaded") {
      this.scheduleCrossfadeLoop(entry);
    }
    this.notify();
    return id;
  }

  togglePreview(track: AudioTrack) {
    for (const [id, s] of this.active.entries()) {
      if (s.trackPath === track.path) {
        this.stopSound(id, 300);
        return;
      }
    }
    this.playTrack(track, {
      layer: "sfx",
      loop: false,
      volume: 0.85,
      fadeMs: 150,
      replaceLayer: false,
    });
  }

  setSoundVolume(id: string, volume: number) {
    const entry = this.active.get(id);
    if (!entry) return;
    entry.volume = Math.max(0, Math.min(1, volume));
    entry.howl.volume(entry.volume);
    this.notify();
  }

  stopSound(id: string, fadeMs = 400) {
    const entry = this.active.get(id);
    if (!entry) return;
    entry.stopped = true;
    if (entry.loopTimer) {
      clearTimeout(entry.loopTimer);
      entry.loopTimer = null;
    }
    this.active.delete(id);
    if (fadeMs > 0 && entry.howl.playing()) {
      entry.howl.fade(entry.howl.volume(), 0, fadeMs);
      setTimeout(() => {
        entry.howl.stop();
        entry.howl.unload();
      }, fadeMs + 50);
    } else {
      entry.howl.stop();
      entry.howl.unload();
    }
    this.notify();
  }

  stopAll(fadeMs = 400) {
    const ids = Array.from(this.active.keys());
    for (const id of ids) {
      this.stopSound(id, fadeMs);
    }
  }

  /**
   * Crossfade from current ambience/ambience2/music layers to the target scene's cues.
   * Tracks that remain identical on the same layer keep playing smoothly.
   */
  transitionToScene(cues: AudioCue[], library: AudioTrack[]) {
    const trackByPath = new Map(library.map((t) => [t.path, t]));
    const desiredLoopKeys = new Set(
      cues
        .filter((c) => c.mode === "loop")
        .map((c) => `${c.layer}:${c.trackPath}`)
    );

    // Fade out active loop sounds that are not in the new scene
    for (const [id, s] of this.active.entries()) {
      if (s.loop && !desiredLoopKeys.has(`${s.layer}:${s.trackPath}`)) {
        this.stopSound(id, DEFAULT_CROSSFADE_MS);
      }
    }

    // Start new cues (or adjust volume of already-playing loops on the same layer)
    for (const cue of cues) {
      const track = trackByPath.get(cue.trackPath);
      if (!track) continue;

      if (cue.mode === "loop") {
        const existing = Array.from(this.active.values()).find(
          (s) => s.loop && s.layer === cue.layer && s.trackPath === cue.trackPath
        );
        if (existing) {
          existing.howl.fade(
            existing.howl.volume(),
            cue.volume,
            cue.fadeMs || 800
          );
          existing.volume = cue.volume;
          this.notify();
          continue;
        }
      }

      this.playTrack(track, {
        layer: cue.layer,
        loop: cue.mode === "loop",
        volume: cue.volume,
        fadeMs: cue.fadeMs || DEFAULT_CROSSFADE_MS,
        loopFadeMs: cue.mode === "loop" ? Math.max(cue.fadeMs || 0, DEFAULT_LOOP_FADE_MS) : 0,
        replaceLayer: false,
      });
    }
  }
}

export const audioEngine = new AudioEngine();
