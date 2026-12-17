import type { Campaign } from "../types";

export function createDemoCampaign(): Campaign {
  return {
    id: "campaign-demo-1",
    name: "Les Ombres de Val-Brume",
    audioFolder: "",
    updatedAt: new Date().toISOString(),
    npcs: [
      {
        id: "npc-mira",
        name: "Mira Brasselune",
        race: "Halfeline",
        npcClass: "Aubergiste / Ancienne roublarde",
        motivation: "Protéger sa taverne et rembourser sa dette à la Guilde d'Ébène.",
        secret: "Elle cache une carte menant aux catacombes sous le cellier.",
        stats: "CA 13 | PV 22 | Discrétion +6, Persuasion +5, Perception +4",
        notes: "Parle vite, sert un hydromel épicé. Se méfie des gardes du Baron.",
      },
      {
        id: "npc-kaelen",
        name: "Kaelen le Veilleur",
        race: "Demi-Elfe",
        npcClass: "Rôdeur niv. 4",
        motivation: "Retrouver sa sœur disparue dans la forêt de Brume.",
        secret: "Il a conclu un pacte mineur avec une fée pour survivre.",
        stats: "CA 15 | PV 34 | Survie +6, Arc long +6 (1d8+3)",
        notes: "Silencieux, observe depuis le coin sombre près de la cheminée.",
      },
      {
        id: "npc-vorak",
        name: "Capitaine Vorak",
        race: "Demi-Orc",
        npcClass: "Garde du Baron",
        motivation: "Maintenir l'ordre et impressionner le Baron.",
        secret: "Il sait que le Baron cache un prisonnier dans la tour nord.",
        stats: "CA 16 | PV 45 | Intimidation +5, Hallebarde +6 (1d10+4)",
        notes: "Respecte la force et la franchise.",
      },
    ],
    nodes: [
      {
        id: "node-1",
        type: "scene",
        title: "1. La Taverne du Dragon Endormi",
        content:
          "## Mise en scène\n\nLa pluie bat contre les vitraux embués. L'odeur du feu de chêne et de l'hydromel chaud accueille les aventuriers.\n\n### Indices à placer\n- **Mira** remarque le médaillon du groupe.\n- **Kaelen** observe depuis la table du fond.\n- Une rumeur circule sur les disparitions dans la forêt.",
        parentIds: [],
        position: { x: 80, y: 200 },
        audioCues: [],
        npcIds: ["npc-mira", "npc-kaelen"],
      },
      {
        id: "node-2a",
        type: "scene",
        title: "2A. Piste de la Forêt de Brume",
        content:
          "## Embranchement : Enquête avec Kaelen\n\nLes joueurs suivent Kaelen hors du village. Le brouillard s'épaissit rapidement.\n\n- **Jet de Survie DD 13** : repérer des traces de bottes ferrées.\n- **Embuscade potentielle** : 3 gobelins éclaireurs.",
        parentIds: ["node-1"],
        position: { x: 420, y: 70 },
        audioCues: [],
        npcIds: ["npc-kaelen"],
      },
      {
        id: "node-2b",
        type: "scene",
        title: "2B. Interrogatoire de la Garde",
        content:
          "## Embranchement : Confrontation au poste\n\nLes joueurs décident de confronter le **Capitaine Vorak** au sujet du couvre-feu.\n\n- **Persuasion DD 14** : Vorak laisse échapper un indice sur la crypte.\n- **Échec** : il les fait suivre toute la nuit.",
        parentIds: ["node-1"],
        position: { x: 420, y: 330 },
        audioCues: [],
        npcIds: ["npc-vorak"],
      },
      {
        id: "node-note-1",
        type: "note",
        title: "Note : Secrets du Cellier",
        content:
          "Si les joueurs gagnent la confiance de Mira, elle ouvre la trappe derrière le tonneau de cidre.\n\nLe passage mène directement à l'entrée nord des catacombes, évitant les gardes.",
        parentIds: ["node-1"],
        position: { x: 420, y: 200 },
        audioCues: [],
        npcIds: ["npc-mira"],
      },
      {
        id: "node-3",
        type: "scene",
        title: "3. L'Entrée des Catacombes",
        content:
          "## Convergence\n\nQu'ils soient passés par la forêt, le cellier ou les informations de Vorak, les joueurs atteignent la grille rouillée des catacombes.\n\n> *Un grondement sourd résonne dans les profondeurs...*",
        parentIds: ["node-2a", "node-2b", "node-note-1"],
        position: { x: 780, y: 200 },
        audioCues: [],
        npcIds: [],
      },
    ],
  };
}
