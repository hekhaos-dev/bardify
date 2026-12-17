import type { Campaign } from "../types";
import { createDemoCampaign } from "../data/demoCampaign";

const LOCAL_STORAGE_KEY = "bardify_campaigns_v1";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

async function getSqliteDb() {
  const { default: Database } = await import("@tauri-apps/plugin-sql");
  return Database.load("sqlite:bardify.db");
}

export async function loadCampaigns(): Promise<Campaign[]> {
  if (isTauriRuntime()) {
    try {
      const db = await getSqliteDb();
      const rows = await db.select<{ id: string; data_json: string }[]>(
        "SELECT id, data_json FROM campaigns ORDER BY updated_at DESC"
      );
      if (rows.length > 0) {
        return rows.map((row) => JSON.parse(row.data_json) as Campaign);
      }
      const demo = createDemoCampaign();
      await saveCampaign(demo);
      return [demo];
    } catch (err) {
      console.error("SQLite load error, falling back to localStorage:", err);
    }
  }

  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Campaign[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.error("localStorage load error:", err);
  }

  const demo = createDemoCampaign();
  await saveCampaign(demo);
  return [demo];
}

export async function saveCampaign(campaign: Campaign): Promise<void> {
  const updated: Campaign = {
    ...campaign,
    updatedAt: new Date().toISOString(),
  };

  if (isTauriRuntime()) {
    try {
      const db = await getSqliteDb();
      await db.execute(
        `INSERT INTO campaigns (id, name, audio_folder, data_json, updated_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           audio_folder = excluded.audio_folder,
           data_json = excluded.data_json,
           updated_at = excluded.updated_at`,
        [
          updated.id,
          updated.name,
          updated.audioFolder,
          JSON.stringify(updated),
          updated.updatedAt,
        ]
      );
      return;
    } catch (err) {
      console.error("SQLite save error, falling back to localStorage:", err);
    }
  }

  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    const list: Campaign[] = raw ? (JSON.parse(raw) as Campaign[]) : [];
    const idx = list.findIndex((c) => c.id === updated.id);
    if (idx >= 0) {
      list[idx] = updated;
    } else {
      list.unshift(updated);
    }
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));
  } catch (err) {
    console.error("localStorage save error:", err);
  }
}

export async function deleteCampaign(campaignId: string): Promise<void> {
  if (isTauriRuntime()) {
    try {
      const db = await getSqliteDb();
      await db.execute("DELETE FROM campaigns WHERE id = $1", [campaignId]);
      return;
    } catch (err) {
      console.error("SQLite delete error:", err);
    }
  }

  const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
  const list: Campaign[] = raw ? (JSON.parse(raw) as Campaign[]) : [];
  const filtered = list.filter((c) => c.id !== campaignId);
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(filtered));
}

export function exportCampaignToJson(campaign: Campaign): void {
  const blob = new Blob([JSON.stringify(campaign, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const safeName = campaign.name.replace(/[^a-zA-Z0-9_-]/g, "_").toLowerCase();
  a.href = url;
  a.download = `${safeName || "campagne"}-bardify.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseImportedCampaign(jsonText: string): Campaign {
  const parsed = JSON.parse(jsonText) as Partial<Campaign>;
  if (!parsed || typeof parsed.name !== "string" || !Array.isArray(parsed.nodes)) {
    throw new Error("Fichier JSON de campagne invalide.");
  }
  return {
    id: parsed.id || `campaign-${Date.now()}`,
    name: parsed.name,
    audioFolder: parsed.audioFolder || "",
    nodes: parsed.nodes,
    npcs: Array.isArray(parsed.npcs) ? parsed.npcs : [],
    updatedAt: new Date().toISOString(),
  };
}
