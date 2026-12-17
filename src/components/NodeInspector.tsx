import React, { useMemo, useState } from "react";
import { marked } from "marked";
import {
  BookOpen,
  Edit3,
  Eye,
  Music,
  Play,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import type {
  AudioCue,
  AudioLayer,
  AudioMode,
  AudioTrack,
  NodeKind,
  Npc,
  StoryNode,
} from "../types";

interface NodeInspectorProps {
  node: StoryNode | null;
  allNpcs: Npc[];
  audioLibrary: AudioTrack[];
  onUpdateNode: (updated: StoryNode) => void;
  onDeleteNode: (nodeId: string) => void;
  onPlaySceneAudio: (node: StoryNode) => void;
  onCreateNpc: (linkToNodeId: string) => void;
  onUpdateNpc: (npc: Npc) => void;
  onDeleteNpc: (npcId: string) => void;
}

export const NodeInspector: React.FC<NodeInspectorProps> = ({
  node,
  allNpcs,
  audioLibrary,
  onUpdateNode,
  onDeleteNode,
  onPlaySceneAudio,
  onCreateNpc,
  onUpdateNpc,
  onDeleteNpc,
}) => {
  const [tab, setTab] = useState<"notes" | "audio" | "npcs">("notes");
  const [previewMarkdown, setPreviewMarkdown] = useState(false);
  const [editingNpcId, setEditingNpcId] = useState<string | null>(null);

  const renderedHtml = useMemo(() => {
    if (!node) return "";
    return marked.parse(node.content || "", { async: false }) as string;
  }, [node]);

  if (!node) {
    return (
      <aside className="panel panel-right">
        <div className="empty-state">
          <p>Sélectionnez un nœud dans le graphe pour consulter ses notes, ses ambiances audio et ses fiches PNJ.</p>
        </div>
      </aside>
    );
  }

  const updateCue = (cueId: string, patch: Partial<AudioCue>) => {
    onUpdateNode({
      ...node,
      audioCues: node.audioCues.map((c) => (c.id === cueId ? { ...c, ...patch } : c)),
    });
  };

  const removeCue = (cueId: string) => {
    onUpdateNode({
      ...node,
      audioCues: node.audioCues.filter((c) => c.id !== cueId),
    });
  };

  const toggleNpcLink = (npcId: string) => {
    const exists = node.npcIds.includes(npcId);
    onUpdateNode({
      ...node,
      npcIds: exists
        ? node.npcIds.filter((id) => id !== npcId)
        : [...node.npcIds, npcId],
    });
  };

  const linkedNpcs = allNpcs.filter((n) => node.npcIds.includes(n.id));
  const unlinkedNpcs = allNpcs.filter((n) => !node.npcIds.includes(n.id));

  return (
    <aside className="panel panel-right">
      <div className="inspector-header">
        <input
          className="node-title-input"
          value={node.title}
          onChange={(e) => onUpdateNode({ ...node, title: e.target.value })}
          placeholder="Titre du nœud..."
        />
        <div className="inspector-meta">
          <select
            value={node.type}
            onChange={(e) =>
              onUpdateNode({ ...node, type: e.target.value as NodeKind })
            }
          >
            <option value="scene">Scène</option>
            <option value="note">Note</option>
            <option value="npc">Nœud PNJ</option>
          </select>
          <button
            className="btn btn-xs btn-danger"
            onClick={() => onDeleteNode(node.id)}
            title="Supprimer ce nœud"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      <div className="inspector-tabs">
        <button
          className={`tab-btn ${tab === "notes" ? "active" : ""}`}
          onClick={() => setTab("notes")}
        >
          <BookOpen size={14} />
          <span>Notes</span>
        </button>
        <button
          className={`tab-btn ${tab === "audio" ? "active" : ""}`}
          onClick={() => setTab("audio")}
        >
          <Music size={14} />
          <span>Audio ({node.audioCues.length})</span>
        </button>
        <button
          className={`tab-btn ${tab === "npcs" ? "active" : ""}`}
          onClick={() => setTab("npcs")}
        >
          <Users size={14} />
          <span>PNJ ({linkedNpcs.length})</span>
        </button>
      </div>

      <div className="inspector-body">
        {tab === "notes" && (
          <div className="notes-section">
            <div className="section-bar">
              <span className="muted">Markdown supporté</span>
              <button
                className="btn btn-xs"
                onClick={() => setPreviewMarkdown((v) => !v)}
              >
                {previewMarkdown ? <Edit3 size={12} /> : <Eye size={12} />}
                <span>{previewMarkdown ? "Éditer" : "Aperçu"}</span>
              </button>
            </div>
            {previewMarkdown ? (
              <div
                className="markdown-preview"
                dangerouslySetInnerHTML={{ __html: renderedHtml }}
              />
            ) : (
              <textarea
                className="markdown-editor"
                value={node.content}
                onChange={(e) =>
                  onUpdateNode({ ...node, content: e.target.value })
                }
                placeholder="Écrivez vos notes de scène, indices, jets de dés..."
              />
            )}
          </div>
        )}

        {tab === "audio" && (
          <div className="audio-cues-section">
            <div className="section-bar">
              <span className="muted">Ambiances & effets liés</span>
              <button
                className="btn btn-xs btn-primary"
                disabled={node.audioCues.length === 0}
                onClick={() => onPlaySceneAudio(node)}
              >
                <Play size={12} />
                <span>Lancer la scène</span>
              </button>
            </div>

            {node.audioCues.length === 0 ? (
              <div className="empty-state">
                <p className="muted">
                  Aucune piste associée. Utilisez le bouton <strong>+</strong> dans
                  la bibliothèque audio à gauche pour lier un fichier à cette scène.
                </p>
              </div>
            ) : (
              <div className="cue-list">
                {node.audioCues.map((cue) => {
                  const found = audioLibrary.some((t) => t.path === cue.trackPath);
                  return (
                    <div key={cue.id} className="cue-card">
                      <div className="cue-card-top">
                        <span className="cue-name" title={cue.trackPath}>
                          {cue.trackName}
                        </span>
                        <button
                          className="icon-btn"
                          onClick={() => removeCue(cue.id)}
                          title="Retirer"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                      {!found && (
                        <div className="cue-warning">
                          Fichier non chargé dans le dossier audio actuel
                        </div>
                      )}
                      <div className="cue-controls">
                        <select
                          value={cue.layer}
                          onChange={(e) =>
                            updateCue(cue.id, { layer: e.target.value as AudioLayer })
                          }
                        >
                          <option value="ambience">Ambiance 1</option>
                          <option value="ambience2">Ambiance 2</option>
                          <option value="music">Musique</option>
                          <option value="sfx">Effet (SFX)</option>
                        </select>
                        <select
                          value={cue.mode}
                          onChange={(e) =>
                            updateCue(cue.id, { mode: e.target.value as AudioMode })
                          }
                        >
                          <option value="loop">Boucle</option>
                          <option value="oneshot">One-shot</option>
                        </select>
                      </div>
                      <div className="cue-sliders">
                        <label>
                          Vol. {Math.round(cue.volume * 100)}%
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={cue.volume}
                            onChange={(e) =>
                              updateCue(cue.id, {
                                volume: parseFloat(e.target.value),
                              })
                            }
                          />
                        </label>
                        <label>
                          Fondu {cue.fadeMs}ms
                          <input
                            type="range"
                            min={0}
                            max={4000}
                            step={200}
                            value={cue.fadeMs}
                            onChange={(e) =>
                              updateCue(cue.id, {
                                fadeMs: parseInt(e.target.value, 10),
                              })
                            }
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === "npcs" && (
          <div className="npcs-section">
            <div className="section-bar">
              <span className="muted">Fiches PNJ de la scène</span>
              <button
                className="btn btn-xs btn-primary"
                onClick={() => onCreateNpc(node.id)}
              >
                <UserPlus size={12} />
                <span>Nouveau PNJ</span>
              </button>
            </div>

            {linkedNpcs.map((npc) => {
              const isEditing = editingNpcId === npc.id;
              return (
                <div key={npc.id} className="npc-card">
                  <div className="npc-card-header">
                    <div>
                      <strong>{npc.name}</strong>
                      <div className="muted">
                        {npc.race} {npc.npcClass ? `· ${npc.npcClass}` : ""}
                      </div>
                    </div>
                    <div className="npc-actions">
                      <button
                        className="icon-btn"
                        onClick={() =>
                          setEditingNpcId(isEditing ? null : npc.id)
                        }
                        title="Modifier"
                      >
                        <Edit3 size={13} />
                      </button>
                      <button
                        className="icon-btn"
                        onClick={() => toggleNpcLink(npc.id)}
                        title="Délier de cette scène"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="npc-form">
                      <input
                        placeholder="Nom"
                        value={npc.name}
                        onChange={(e) =>
                          onUpdateNpc({ ...npc, name: e.target.value })
                        }
                      />
                      <div className="npc-form-row">
                        <input
                          placeholder="Race"
                          value={npc.race}
                          onChange={(e) =>
                            onUpdateNpc({ ...npc, race: e.target.value })
                          }
                        />
                        <input
                          placeholder="Classe / Rôle"
                          value={npc.npcClass}
                          onChange={(e) =>
                            onUpdateNpc({ ...npc, npcClass: e.target.value })
                          }
                        />
                      </div>
                      <textarea
                        rows={2}
                        placeholder="Motivation"
                        value={npc.motivation}
                        onChange={(e) =>
                          onUpdateNpc({ ...npc, motivation: e.target.value })
                        }
                      />
                      <textarea
                        rows={2}
                        placeholder="Secret"
                        value={npc.secret}
                        onChange={(e) =>
                          onUpdateNpc({ ...npc, secret: e.target.value })
                        }
                      />
                      <input
                        placeholder="Stats libres (CA, PV, compétences...)"
                        value={npc.stats}
                        onChange={(e) =>
                          onUpdateNpc({ ...npc, stats: e.target.value })
                        }
                      />
                      <textarea
                        rows={2}
                        placeholder="Notes RP"
                        value={npc.notes}
                        onChange={(e) =>
                          onUpdateNpc({ ...npc, notes: e.target.value })
                        }
                      />
                      <button
                        className="btn btn-xs btn-danger"
                        onClick={() => {
                          onDeleteNpc(npc.id);
                          setEditingNpcId(null);
                        }}
                      >
                        Supprimer définitivement ce PNJ
                      </button>
                    </div>
                  ) : (
                    <div className="npc-details">
                      {npc.stats && (
                        <div className="npc-stats">{npc.stats}</div>
                      )}
                      {npc.motivation && (
                        <p>
                          <strong>Motivation :</strong> {npc.motivation}
                        </p>
                      )}
                      {npc.secret && (
                        <p className="npc-secret">
                          <strong>Secret :</strong> {npc.secret}
                        </p>
                      )}
                      {npc.notes && <p className="muted">{npc.notes}</p>}
                    </div>
                  )}
                </div>
              );
            })}

            {unlinkedNpcs.length > 0 && (
              <div className="unlinked-npcs">
                <div className="muted" style={{ marginBottom: 6 }}>
                  Lier un PNJ existant :
                </div>
                <div className="tag-list">
                  {unlinkedNpcs.map((npc) => (
                    <button
                      key={npc.id}
                      className="tag-chip"
                      onClick={() => toggleNpcLink(npc.id)}
                    >
                      <Plus size={11} /> {npc.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
