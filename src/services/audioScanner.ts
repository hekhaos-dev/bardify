import type { AudioTrack } from "../types";
import { isTauriRuntime } from "./storage";

const AUDIO_EXTENSIONS = new Set(["mp3", "ogg", "wav", "flac", "m4a", "webm"]);

function getExtension(filename: string): string {
  const idx = filename.lastIndexOf(".");
  return idx >= 0 ? filename.slice(idx + 1).toLowerCase() : "";
}

function stripExtension(filename: string): string {
  const idx = filename.lastIndexOf(".");
  return idx >= 0 ? filename.slice(0, idx) : filename;
}

export async function pickAndScanAudioFolderTauri(): Promise<{
  folderPath: string;
  tracks: AudioTrack[];
} | null> {
  if (!isTauriRuntime()) return null;

  const { open } = await import("@tauri-apps/plugin-dialog");
  const selected = await open({
    directory: true,
    multiple: false,
    title: "Choisir le dossier audio de la campagne",
  });

  if (!selected || typeof selected !== "string") {
    return null;
  }

  const tracks = await scanAudioFolderTauri(selected);
  return { folderPath: selected, tracks };
}

export async function scanAudioFolderTauri(folderPath: string): Promise<AudioTrack[]> {
  if (!isTauriRuntime() || !folderPath) return [];

  const { readDir } = await import("@tauri-apps/plugin-fs");
  const { convertFileSrc } = await import("@tauri-apps/api/core");

  const results: AudioTrack[] = [];

  async function walk(currentDir: string, relativeTags: string[]) {
    const entries = await readDir(currentDir);
    for (const entry of entries) {
      const sep = currentDir.includes("\\") ? "\\" : "/";
      const fullPath = `${currentDir.replace(/[\\/]+$/, "")}${sep}${entry.name}`;
      if (entry.isDirectory) {
        await walk(fullPath, [...relativeTags, entry.name]);
      } else if (entry.isFile) {
        const ext = getExtension(entry.name);
        if (AUDIO_EXTENSIONS.has(ext)) {
          results.push({
            id: fullPath,
            name: stripExtension(entry.name),
            path: fullPath,
            url: convertFileSrc(fullPath),
            tags: relativeTags.length > 0 ? relativeTags : ["Racine"],
            extension: ext,
          });
        }
      }
    }
  }

  await walk(folderPath, []);
  return results.sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

export function scanAudioFilesFromBrowser(fileList: FileList): {
  folderName: string;
  tracks: AudioTrack[];
} {
  const tracks: AudioTrack[] = [];
  let folderName = "Dossier local";

  for (const file of Array.from(fileList)) {
    const ext = getExtension(file.name);
    if (!AUDIO_EXTENSIONS.has(ext)) continue;

    const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    const parts = relPath.split("/").filter(Boolean);
    if (parts.length > 1) {
      folderName = parts[0];
    }
    const subTags = parts.length > 2 ? parts.slice(1, -1) : ["Racine"];

    tracks.push({
      id: relPath,
      name: stripExtension(file.name),
      path: relPath,
      url: URL.createObjectURL(file),
      tags: subTags,
      extension: ext,
    });
  }

  tracks.sort((a, b) => a.name.localeCompare(b.name, "fr"));
  return { folderName, tracks };
}
