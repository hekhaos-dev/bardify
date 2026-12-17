export type NodeKind = "scene" | "note" | "npc";

export type AudioLayer = "ambience" | "ambience2" | "music" | "sfx";
export type AudioMode = "loop" | "oneshot";

export interface AudioTrack {
  id: string;
  name: string;
  path: string;
  /** Playable URL (convertFileSrc in Tauri or object URL in browser) */
  url: string;
  /** Tags derived from subfolder names */
  tags: string[];
  extension: string;
}

export interface AudioCue {
  id: string;
  trackPath: string;
  trackName: string;
  mode: AudioMode;
  layer: AudioLayer;
  /** 0 to 1 */
  volume: number;
  /** Fade duration in milliseconds */
  fadeMs: number;
}

export interface StoryNode {
  id: string;
  type: NodeKind;
  title: string;
  content: string;
  parentIds: string[];
  position: { x: number; y: number };
  audioCues: AudioCue[];
  npcIds: string[];
}

export interface Npc {
  id: string;
  name: string;
  race: string;
  npcClass: string;
  motivation: string;
  secret: string;
  stats: string;
  notes: string;
}

export interface Campaign {
  id: string;
  name: string;
  audioFolder: string;
  nodes: StoryNode[];
  npcs: Npc[];
  updatedAt: string;
}
