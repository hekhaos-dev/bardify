import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  FolderOpen,
  Music,
  Play,
  Plus,
  Search,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { AudioTrack } from "../types";
import { audioEngine, type ActiveSound } from "../services/audioEngine";
import {
  pickAndScanAudioFolderTauri,
  scanAudioFilesFromBrowser,
} from "../services/audioScanner";
import { isTauriRuntime } from "../services/storage";

interface AudioLibraryPanelProps {
  audioFolder: string;
  tracks: AudioTrack[];
  hasSelectedNode: boolean;
  onFolderScanned: (folder: string, tracks: AudioTrack[]) => void;
  onAttachTrack: (track: AudioTrack) => void;
}

export const AudioLibraryPanel: React.FC<AudioLibraryPanelProps> = ({
  audioFolder,
  tracks,
  hasSelectedNode,
  onFolderScanned,
  onAttachTrack,
}) => {
  const [search, setSearch] = useState("");
  const [selectedTag, setSelectedTag] = useState<string>("Tous");
  const [activeSounds, setActiveSounds] = useState<ActiveSound[]>([]);
  const [masterVolume, setMasterVolume] = useState(audioEngine.getMasterVolume());
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const sync = () => {
      setActiveSounds(audioEngine.getActiveSounds());
      setMasterVolume(audioEngine.getMasterVolume());
    };
    sync();
    return audioEngine.subscribe(sync);
  }, []);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const t of tracks) {
      for (const tag of t.tags) set.add(tag);
    }
    return ["Tous", ...Array.from(set).sort((a, b) => a.localeCompare(b, "fr"))];
  }, [tracks]);

  const filteredTracks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tracks.filter((t) => {
      const matchesTag = selectedTag === "Tous" || t.tags.includes(selectedTag);
      const matchesQuery =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q));
      return matchesTag && matchesQuery;
    });
  }, [tracks, search, selectedTag]);

  const handlePickFolder = async () => {
    if (isTauriRuntime()) {
      const result = await pickAndScanAudioFolderTauri();
      if (result) {
        onFolderScanned(result.folderPath, result.tracks);
      }
    } else {
      folderInputRef.current?.click();
    }
  };

  const handleBrowserFolderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const { folderName, tracks: scanned } = scanAudioFilesFromBrowser(files);
    onFolderScanned(folderName, scanned);
    e.target.value = "";
  };

  return (
    <aside className="panel panel-left">
      <div className="panel-header">
        <div className="panel-title">
          <Music size={16} />
          <span>Bibliothèque Audio</span>
        </div>
        <button className="btn btn-sm btn-primary" onClick={handlePickFolder}>
          <FolderOpen size={14} />
          <span>Dossier</span>
        </button>
        <input
          ref={folderInputRef}
          type="file"
          multiple
          webkitdirectory=""
          style={{ display: "none" }}
          onChange={handleBrowserFolderChange}
        />
      </div>

      {audioFolder && (
        <div className="folder-badge" title={audioFolder}>
          {audioFolder} ({tracks.length} fichiers)
        </div>
      )}

      <div className="search-box">
        <Search size={14} />
        <input
          type="text"
          placeholder="Filtrer les sons..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {allTags.length > 1 && (
        <div className="tag-list">
          {allTags.map((tag) => (
            <button
              key={tag}
              className={`tag-chip ${selectedTag === tag ? "active" : ""}`}
              onClick={() => setSelectedTag(tag)}
            >
              {tag}
            </button>
          ))}
        </div>
      )}

      <div className="track-list">
        {tracks.length === 0 ? (
          <div className="empty-state">
            <p>Aucun fichier audio chargé.</p>
            <p className="muted">
              Cliquez sur <strong>Dossier</strong> pour scanner votre répertoire
              audio (mp3, ogg, wav, flac). Les sous-dossiers deviennent des tags.
            </p>
          </div>
        ) : filteredTracks.length === 0 ? (
          <div className="empty-state">
            <p className="muted">Aucun son ne correspond au filtre.</p>
          </div>
        ) : (
          filteredTracks.map((track) => {
            const playing = audioEngine.isTrackPlaying(track.path);
            return (
              <div
                key={track.id}
                className={`track-item ${playing ? "playing" : ""}`}
              >
                <button
                  className="icon-btn"
                  title={playing ? "Arrêter" : "Préécouter"}
                  onClick={() => audioEngine.togglePreview(track)}
                >
                  {playing ? <Square size={13} /> : <Play size={13} />}
                </button>
                <div className="track-info">
                  <div className="track-name" title={track.name}>
                    {track.name}
                  </div>
                  <div className="track-tags">
                    {track.tags.join(" / ")} · {track.extension}
                  </div>
                </div>
                <div className="track-quick-layers">
                  <button
                    className="layer-btn layer-btn-ambience"
                    title="Lancer en Ambiance 1 (fondu + boucle fondue)"
                    onClick={() =>
                      audioEngine.playTrack(track, {
                        layer: "ambience",
                        loop: true,
                        volume: 0.75,
                        fadeMs: 1200,
                        replaceLayer: true,
                      })
                    }
                  >
                    A1
                  </button>
                  <button
                    className="layer-btn layer-btn-ambience2"
                    title="Lancer en Ambiance 2 (fondu + boucle fondue)"
                    onClick={() =>
                      audioEngine.playTrack(track, {
                        layer: "ambience2",
                        loop: true,
                        volume: 0.75,
                        fadeMs: 1200,
                        replaceLayer: true,
                      })
                    }
                  >
                    A2
                  </button>
                  <button
                    className="layer-btn layer-btn-music"
                    title="Lancer en Musique (fondu + boucle fondue)"
                    onClick={() =>
                      audioEngine.playTrack(track, {
                        layer: "music",
                        loop: true,
                        volume: 0.8,
                        fadeMs: 1500,
                        replaceLayer: true,
                      })
                    }
                  >
                    M
                  </button>
                </div>
                <button
                  className="icon-btn"
                  disabled={!hasSelectedNode}
                  title={
                    hasSelectedNode
                      ? "Associer à la scène sélectionnée"
                      : "Sélectionnez un nœud d'abord"
                  }
                  onClick={() => onAttachTrack(track)}
                >
                  <Plus size={14} />
                </button>
              </div>
            );
          })
        )}
      </div>

      <div className="mixer-panel">
        <div className="mixer-header">
          <span className="mixer-title">Mixeur en cours ({activeSounds.length})</span>
          <button
            className="btn btn-xs btn-danger"
            onClick={() => audioEngine.stopAll(300)}
            disabled={activeSounds.length === 0}
            title="Stop général (Échap)"
          >
            <VolumeX size={12} />
            <span>Stop</span>
          </button>
        </div>

        <div className="master-volume">
          <Volume2 size={14} />
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={masterVolume}
            onChange={(e) => audioEngine.setMasterVolume(parseFloat(e.target.value))}
          />
          <span className="vol-pct">{Math.round(masterVolume * 100)}%</span>
        </div>

        {activeSounds.length > 0 && (
          <div className="active-sounds">
            {activeSounds.map((s) => (
              <div key={s.id} className="active-sound-row">
                <span className={`layer-dot layer-${s.layer}`} title={s.layer} />
                <span className="active-sound-name" title={s.trackName}>
                  {s.trackName}
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={s.volume}
                  onChange={(e) =>
                    audioEngine.setSoundVolume(s.id, parseFloat(e.target.value))
                  }
                />
                <button
                  className="icon-btn"
                  title="Arrêter cette piste"
                  onClick={() => audioEngine.stopSound(s.id, 300)}
                >
                  <Square size={11} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
