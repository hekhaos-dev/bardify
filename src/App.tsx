import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  Keyboard,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import type {
  AudioCue,
  AudioTrack,
  Campaign,
  NodeKind,
  Npc,
  StoryNode,
} from "./types";
import {
  deleteCampaign,
  exportCampaignToJson,
  isTauriRuntime,
  loadCampaigns,
  parseImportedCampaign,
  saveCampaign,
} from "./services/storage";
import { scanAudioFolderTauri } from "./services/audioScanner";
import { audioEngine } from "./services/audioEngine";
import { AudioLibraryPanel } from "./components/AudioLibraryPanel";
import { SceneGraph, computeAutoLayout } from "./components/SceneGraph";
import { NodeInspector } from "./components/NodeInspector";

function createCampaignTemplate(name: string): Campaign {
  const nodeId = `node-${Date.now()}`;
  return {
    id: `campaign-${Date.now()}`,
    name,
    audioFolder: "",
    nodes: [
      {
        id: nodeId,
        type: "scene",
        title: "1. Ouverture",
        content: "## Début de la session\n\nDécrivez la scène d'introduction...",
        parentIds: [],
        position: { x: 100, y: 180 },
        audioCues: [],
        npcIds: [],
      },
    ],
    npcs: [],
    updatedAt: new Date().toISOString(),
  };
}

export const App: React.FC = () => {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [activeCampaignId, setActiveCampaignId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [audioTracks, setAudioTracks] = useState<AudioTrack[]>([]);
  const [autoCrossfade, setAutoCrossfade] = useState(true);
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving">("saved");
  const [showShortcuts, setShowShortcuts] = useState(false);

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const activeCampaign = useMemo(
    () => campaigns.find((c) => c.id === activeCampaignId) ?? null,
    [campaigns, activeCampaignId]
  );

  const selectedNode = useMemo(
    () => activeCampaign?.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [activeCampaign, selectedNodeId]
  );

  // Initial load from SQLite / localStorage
  useEffect(() => {
    loadCampaigns().then((loaded) => {
      setCampaigns(loaded);
      if (loaded.length > 0) {
        setActiveCampaignId(loaded[0].id);
        setSelectedNodeId(loaded[0].nodes[0]?.id ?? null);
        if (loaded[0].audioFolder && isTauriRuntime()) {
          scanAudioFolderTauri(loaded[0].audioFolder)
            .then(setAudioTracks)
            .catch(console.error);
        }
      }
    });
  }, []);

  // Debounced auto-save
  const mutateCampaign = useCallback(
    (updater: (c: Campaign) => Campaign) => {
      setCampaigns((prev) =>
        prev.map((c) => {
          if (c.id !== activeCampaignId) return c;
          const next = updater(c);
          setSaveStatus("saving");
          if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = window.setTimeout(() => {
            saveCampaign(next).then(() => setSaveStatus("saved"));
          }, 350);
          return next;
        })
      );
    },
    [activeCampaignId]
  );

  const handleSelectNode = useCallback(
    (nodeId: string) => {
      setSelectedNodeId(nodeId);
      if (!activeCampaign) return;
      const target = activeCampaign.nodes.find((n) => n.id === nodeId);
      if (target && autoCrossfade && target.audioCues.length > 0) {
        audioEngine.transitionToScene(target.audioCues, audioTracks);
      }
    },
    [activeCampaign, autoCrossfade, audioTracks]
  );

  // Global keyboard shortcuts (when not typing in an input/textarea)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      const isEditing = tag === "input" || tag === "textarea" || tag === "select";
      if (isEditing) return;

      if (e.key === "Escape") {
        e.preventDefault();
        audioEngine.stopAll(300);
        return;
      }

      if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        audioEngine.setMasterVolume(audioEngine.getMasterVolume() + 0.05);
        return;
      }

      if (e.key === "-") {
        e.preventDefault();
        audioEngine.setMasterVolume(audioEngine.getMasterVolume() - 0.05);
        return;
      }

      if (!activeCampaign || !selectedNodeId) return;
      const current = activeCampaign.nodes.find((n) => n.id === selectedNodeId);
      if (!current) return;

      if (e.key === "ArrowRight") {
        const child = activeCampaign.nodes.find((n) =>
          n.parentIds.includes(current.id)
        );
        if (child) {
          e.preventDefault();
          handleSelectNode(child.id);
        }
      } else if (e.key === "ArrowLeft") {
        const parentId = current.parentIds[0];
        if (parentId) {
          e.preventDefault();
          handleSelectNode(parentId);
        }
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const siblings = activeCampaign.nodes.filter(
          (n) =>
            n.id !== current.id &&
            n.parentIds.some((p) => current.parentIds.includes(p))
        );
        if (siblings.length > 0) {
          e.preventDefault();
          handleSelectNode(siblings[0].id);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeCampaign, selectedNodeId, handleSelectNode]);

  const handleFolderScanned = (folder: string, tracks: AudioTrack[]) => {
    setAudioTracks(tracks);
    mutateCampaign((c) => ({ ...c, audioFolder: folder }));
  };

  const handleAttachTrack = (track: AudioTrack) => {
    if (!selectedNodeId) return;
    const newCue: AudioCue = {
      id: `cue-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      trackPath: track.path,
      trackName: track.name,
      mode: "loop",
      layer: "ambience",
      volume: 0.75,
      fadeMs: 1000,
    };
    mutateCampaign((c) => ({
      ...c,
      nodes: c.nodes.map((n) =>
        n.id === selectedNodeId
          ? { ...n, audioCues: [...n.audioCues, newCue] }
          : n
      ),
    }));
  };

  const handleAddNode = (kind: NodeKind) => {
    const id = `node-${Date.now()}`;
    const parent = selectedNode;
    const newNode: StoryNode = {
      id,
      type: kind,
      title:
        kind === "scene"
          ? "Nouvelle scène"
          : kind === "note"
            ? "Nouvelle note"
            : "Nouveau nœud PNJ",
      content: "",
      parentIds: parent ? [parent.id] : [],
      position: parent
        ? { x: parent.position.x + 300, y: parent.position.y + 40 }
        : { x: 120, y: 160 },
      audioCues: [],
      npcIds: [],
    };
    mutateCampaign((c) => ({ ...c, nodes: [...c.nodes, newNode] }));
    setSelectedNodeId(id);
  };

  const handleUpdatePositions = useCallback(
    (updates: Record<string, { x: number; y: number }>) => {
      mutateCampaign((c) => ({
        ...c,
        nodes: c.nodes.map((n) =>
          updates[n.id] ? { ...n, position: updates[n.id] } : n
        ),
      }));
    },
    [mutateCampaign]
  );

  const handleConnectNodes = useCallback(
    (parentId: string, childId: string) => {
      mutateCampaign((c) => ({
        ...c,
        nodes: c.nodes.map((n) =>
          n.id === childId && !n.parentIds.includes(parentId)
            ? { ...n, parentIds: [...n.parentIds, parentId] }
            : n
        ),
      }));
    },
    [mutateCampaign]
  );

  const handleDisconnectNodes = useCallback(
    (parentId: string, childId: string) => {
      mutateCampaign((c) => ({
        ...c,
        nodes: c.nodes.map((n) =>
          n.id === childId
            ? { ...n, parentIds: n.parentIds.filter((id) => id !== parentId) }
            : n
        ),
      }));
    },
    [mutateCampaign]
  );

  const handleAutoLayout = (direction: "LR" | "TB") => {
    mutateCampaign((c) => ({
      ...c,
      nodes: computeAutoLayout(c.nodes, direction),
    }));
  };

  const handleUpdateNode = (updated: StoryNode) => {
    mutateCampaign((c) => ({
      ...c,
      nodes: c.nodes.map((n) => (n.id === updated.id ? updated : n)),
    }));
  };

  const handleDeleteNode = (nodeId: string) => {
    mutateCampaign((c) => ({
      ...c,
      nodes: c.nodes
        .filter((n) => n.id !== nodeId)
        .map((n) => ({
          ...n,
          parentIds: n.parentIds.filter((pid) => pid !== nodeId),
        })),
    }));
    if (selectedNodeId === nodeId) {
      setSelectedNodeId(null);
    }
  };

  const handleCreateNpc = (linkToNodeId: string) => {
    const newNpc: Npc = {
      id: `npc-${Date.now()}`,
      name: "Nouveau PNJ",
      race: "Humain",
      npcClass: "",
      motivation: "",
      secret: "",
      stats: "",
      notes: "",
    };
    mutateCampaign((c) => ({
      ...c,
      npcs: [...c.npcs, newNpc],
      nodes: c.nodes.map((n) =>
        n.id === linkToNodeId
          ? { ...n, npcIds: [...n.npcIds, newNpc.id] }
          : n
      ),
    }));
  };

  const handleUpdateNpc = (npc: Npc) => {
    mutateCampaign((c) => ({
      ...c,
      npcs: c.npcs.map((existing) => (existing.id === npc.id ? npc : existing)),
    }));
  };

  const handleDeleteNpc = (npcId: string) => {
    mutateCampaign((c) => ({
      ...c,
      npcs: c.npcs.filter((n) => n.id !== npcId),
      nodes: c.nodes.map((node) => ({
        ...node,
        npcIds: node.npcIds.filter((id) => id !== npcId),
      })),
    }));
  };

  const handleNewCampaign = async () => {
    const created = createCampaignTemplate(`Campagne ${campaigns.length + 1}`);
    await saveCampaign(created);
    setCampaigns((prev) => [created, ...prev]);
    setActiveCampaignId(created.id);
    setSelectedNodeId(created.nodes[0].id);
    setAudioTracks([]);
  };

  /** Load the audio library attached to a campaign (if any) and switch to it. */
  const switchToCampaign = async (campaign: Campaign) => {
    setActiveCampaignId(campaign.id);
    setSelectedNodeId(campaign.nodes[0]?.id ?? null);
    if (campaign.audioFolder && isTauriRuntime()) {
      try {
        setAudioTracks(await scanAudioFolderTauri(campaign.audioFolder));
      } catch (err) {
        console.error(err);
        setAudioTracks([]);
      }
    } else {
      setAudioTracks([]);
    }
  };

  const handleRenameCampaign = (name: string) => {
    mutateCampaign((c) => ({ ...c, name }));
  };

  const handleRenameCampaignBlur = () => {
    if (activeCampaign && !activeCampaign.name.trim()) {
      mutateCampaign((c) => ({ ...c, name: "Sans nom" }));
    }
  };

  const handleDeleteCampaign = async () => {
    if (!activeCampaign) return;
    const confirmed = window.confirm(
      `Supprimer la campagne « ${activeCampaign.name} » ?\nCette action est irréversible.`
    );
    if (!confirmed) return;

    // Cancel any pending auto-save so the deleted campaign is not re-written
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    audioEngine.stopAll(300);
    await deleteCampaign(activeCampaign.id);

    const remaining = campaigns.filter((c) => c.id !== activeCampaign.id);
    if (remaining.length === 0) {
      const fresh = createCampaignTemplate("Campagne 1");
      await saveCampaign(fresh);
      setCampaigns([fresh]);
      await switchToCampaign(fresh);
    } else {
      setCampaigns(remaining);
      await switchToCampaign(remaining[0]);
    }
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const imported = parseImportedCampaign(String(reader.result));
        await saveCampaign(imported);
        setCampaigns((prev) => {
          const exists = prev.some((c) => c.id === imported.id);
          return exists
            ? prev.map((c) => (c.id === imported.id ? imported : c))
            : [imported, ...prev];
        });
        setActiveCampaignId(imported.id);
        setSelectedNodeId(imported.nodes[0]?.id ?? null);
      } catch (err) {
        alert(err instanceof Error ? err.message : "Import impossible.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  if (!activeCampaign) {
    return <div className="loading-screen">Chargement de Bardify...</div>;
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <Sparkles size={18} className="brand-icon" />
          <strong>Bardify</strong>
          <select
            className="campaign-select"
            value={activeCampaign.id}
            onChange={(e) => {
              const next = campaigns.find((c) => c.id === e.target.value);
              if (next) {
                void switchToCampaign(next);
              }
            }}
          >
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            className="campaign-name-input"
            value={activeCampaign.name}
            onChange={(e) => handleRenameCampaign(e.target.value)}
            onBlur={handleRenameCampaignBlur}
            title="Renommer la campagne"
            placeholder="Nom de la campagne"
          />
          <button
            className="btn btn-xs"
            onClick={handleNewCampaign}
            title="Nouvelle campagne"
          >
            <Plus size={13} />
          </button>
          <button
            className="btn btn-xs btn-danger"
            onClick={handleDeleteCampaign}
            title="Supprimer la campagne"
          >
            <Trash2 size={13} />
          </button>
        </div>

        <div className="topbar-actions">
          <span className="save-indicator">
            <Save size={13} />
            <span>{saveStatus === "saving" ? "Sauvegarde..." : "Sauvegardé"}</span>
          </span>
          <button
            className="btn btn-xs"
            onClick={() => exportCampaignToJson(activeCampaign)}
            title="Exporter la campagne en JSON"
          >
            <Download size={13} />
            <span>Export JSON</span>
          </button>
          <button
            className="btn btn-xs"
            onClick={() => importInputRef.current?.click()}
            title="Importer une campagne JSON"
          >
            <Upload size={13} />
            <span>Import JSON</span>
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json"
            style={{ display: "none" }}
            onChange={handleImportJson}
          />
          <button
            className="btn btn-xs"
            onClick={() => setShowShortcuts((v) => !v)}
            title="Raccourcis clavier"
          >
            <Keyboard size={13} />
          </button>
        </div>
      </header>

      {showShortcuts && (
        <div className="shortcuts-banner">
          <span><strong>Échap</strong> : Stop général audio</span>
          <span><strong>+ / -</strong> : Volume principal</span>
          <span><strong>← / → / ↑ / ↓</strong> : Naviguer entre nœuds voisins</span>
          <span><strong>Suppr</strong> : Supprimer une liaison sélectionnée</span>
        </div>
      )}

      <div className="workspace">
        <AudioLibraryPanel
          audioFolder={activeCampaign.audioFolder}
          tracks={audioTracks}
          hasSelectedNode={Boolean(selectedNode)}
          onFolderScanned={handleFolderScanned}
          onAttachTrack={handleAttachTrack}
        />

        <SceneGraph
          nodes={activeCampaign.nodes}
          selectedNodeId={selectedNodeId}
          autoCrossfade={autoCrossfade}
          onToggleAutoCrossfade={() => setAutoCrossfade((v) => !v)}
          onSelectNode={handleSelectNode}
          onAddNode={handleAddNode}
          onUpdatePositions={handleUpdatePositions}
          onConnectNodes={handleConnectNodes}
          onDisconnectNodes={handleDisconnectNodes}
          onAutoLayout={handleAutoLayout}
        />

        <NodeInspector
          node={selectedNode}
          allNpcs={activeCampaign.npcs}
          audioLibrary={audioTracks}
          onUpdateNode={handleUpdateNode}
          onDeleteNode={handleDeleteNode}
          onPlaySceneAudio={(n) =>
            audioEngine.transitionToScene(n.audioCues, audioTracks)
          }
          onCreateNpc={handleCreateNpc}
          onUpdateNpc={handleUpdateNpc}
          onDeleteNpc={handleDeleteNpc}
        />
      </div>
    </div>
  );
};

export default App;
