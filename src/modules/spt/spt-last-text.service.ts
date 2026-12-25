"use client";

import { apiClient } from "@/services/api";
import type { Spt } from "./spt.schema";

const STORAGE_KEY = "espinas_spt_last_text_v1";
const TEMPLATE_KEY_PREFIX = "spt_last_text:";
const TEMPLATE_ID_PREFIX = "tpl-spt-last-";

export const DEFAULT_SPT_MENIMBANG = [
  { text: "Bahwa untuk kelancaran pelaksanaan tugas-tugas dinas..." },
];

export const DEFAULT_SPT_DASAR = [
  { text: "Undang-Undang Nomor 7 Tahun 2017 tentang Pemilihan Umum." },
  {
    text: "DIPA Komisi Pemilihan Umum Kabupaten Gorontalo Tahun Anggaran 2026.",
  },
];

export interface SptLastTextPreset {
  key: string;
  pegawaiId?: string;
  userId?: string;
  sptNomor?: string;
  tanggal?: string;
  menimbang: { text: string }[];
  dasar: { text: string }[];
  updatedAt: string;
}

const cleanItems = (items?: { text?: string }[]): { text: string }[] =>
  (Array.isArray(items) ? items : [])
    .map((item) => ({ text: String(item?.text ?? "").trim() }))
    .filter((item) => item.text.length > 0);

const isSameAsDefault = (
  items: { text: string }[],
  defaults: { text: string }[],
) => {
  if (items.length !== defaults.length) return false;
  return items.every(
    (item, idx) =>
      item.text.trim().toLowerCase() === defaults[idx].text.trim().toLowerCase(),
  );
};

export const isMeaningfulSptText = (
  menimbang?: { text?: string }[],
  dasar?: { text?: string }[],
) => {
  const cleanMenimbang = cleanItems(menimbang);
  const cleanDasar = cleanItems(dasar);
  if (cleanMenimbang.length === 0 || cleanDasar.length === 0) return false;
  if (
    isSameAsDefault(cleanMenimbang, DEFAULT_SPT_MENIMBANG) &&
    isSameAsDefault(cleanDasar, DEFAULT_SPT_DASAR)
  ) {
    return false;
  }
  return true;
};

const safeIdSegment = (raw: string) =>
  raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "") || "user";

const readLocalMap = (): Record<string, SptLastTextPreset> => {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, SptLastTextPreset>)
      : {};
  } catch {
    return {};
  }
};

const writeLocalMap = (map: Record<string, SptLastTextPreset>) => {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
};

const getTimestamp = (value?: string) => {
  if (!value) return 0;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
};

const buildSptSortScore = (spt: Spt, index: number) => {
  const dateScore = getTimestamp(spt.tanggalSelesai || spt.tanggalMulai);
  const idMatch = /(\d{10,})/.exec(spt.id || "");
  const idScore = idMatch ? Number(idMatch[1]) : 0;
  return { dateScore, idScore, index };
};

export const sptLastTextService = {
  getLocal: (keys: string[]): SptLastTextPreset | null => {
    const map = readLocalMap();
    const candidates = keys
      .map((key) => key.trim())
      .filter(Boolean)
      .map((key) => map[key])
      .filter((preset): preset is SptLastTextPreset => Boolean(preset));
    if (candidates.length === 0) return null;
    candidates.sort(
      (a, b) => getTimestamp(b.updatedAt) - getTimestamp(a.updatedAt),
    );
    return candidates[0];
  },

  saveLocal: (preset: SptLastTextPreset) => {
    const map = readLocalMap();
    const keys = [preset.key, preset.pegawaiId, preset.userId]
      .map((k) => String(k ?? "").trim())
      .filter(Boolean);
    keys.forEach((k) => {
      map[k] = preset;
    });
    writeLocalMap(map);
  },

  /**
   * Simpan preset Menimbang & Dasar terakhir milik akun ke Google Sheets
   * melalui tabel `pengaturan_template` agar tersedia di perangkat mana pun.
   */
  apiSave: async (preset: SptLastTextPreset): Promise<boolean> => {
    try {
      const id = `${TEMPLATE_ID_PREFIX}${safeIdSegment(preset.key)}`;
      const templateKey = `${TEMPLATE_KEY_PREFIX}${preset.key}`;
      await apiClient.bulkPost("/api/v1/pengaturan-template", [
        {
          id,
          templateKey,
          name: `Preset SPT Terakhir (${preset.key})`,
          htmlContent: JSON.stringify(preset),
          isDefault: false,
          updatedAt: preset.updatedAt,
        },
      ]);
      return true;
    } catch (err) {
      console.warn(
        "Gagal menyinkronkan preset Menimbang & Dasar SPT ke Google Sheet:",
        err,
      );
      return false;
    }
  },

  /**
   * Tarik preset Menimbang & Dasar terakhir dari Google Sheets
   * berdasarkan daftar kunci identitas akun (`pegawaiId`, `userId`).
   */
  apiLoad: async (keys: string[]): Promise<SptLastTextPreset | null> => {
    const cleanKeys = [...new Set(keys.map((k) => k.trim()).filter(Boolean))];
    if (cleanKeys.length === 0) return null;
    const expectedTemplateKeys = new Set(
      cleanKeys.map((k) => `${TEMPLATE_KEY_PREFIX}${k}`),
    );
    try {
      const res = await apiClient.get<
        | Record<string, unknown>[]
        | { data?: Record<string, unknown>[]; items?: Record<string, unknown>[] }
      >("/api/v1/pengaturan-template");
      const rows = Array.isArray(res) ? res : res.data || res.items || [];
      const parsedPresets: SptLastTextPreset[] = [];
      rows.forEach((row) => {
        const tKey = String(row.templateKey ?? row.template_key ?? "").trim();
        if (!expectedTemplateKeys.has(tKey)) return;
        const rawJson = String(row.htmlContent ?? row.html_content ?? "").trim();
        if (!rawJson) return;
        try {
          const parsed = JSON.parse(rawJson) as SptLastTextPreset;
          if (isMeaningfulSptText(parsed.menimbang, parsed.dasar)) {
            parsedPresets.push({
              ...parsed,
              menimbang: cleanItems(parsed.menimbang),
              dasar: cleanItems(parsed.dasar),
            });
          }
        } catch {
          // skip malformed rows
        }
      });
      if (parsedPresets.length === 0) {
        return sptLastTextService.getLocal(cleanKeys);
      }
      parsedPresets.sort(
        (a, b) => getTimestamp(b.updatedAt) - getTimestamp(a.updatedAt),
      );
      const newest = parsedPresets[0];
      sptLastTextService.saveLocal(newest);
      return newest;
    } catch {
      return sptLastTextService.getLocal(cleanKeys);
    }
  },

  /**
   * Gabungkan preset cloud/lokal dengan riwayat SPT aktual user agar user yang
   * sudah pernah menyelesaikan SPT sebelum fitur ini juga langsung mendapat isian terakhir.
   */
  resolveBestPreset: ({
    keys,
    existingSpts,
    cloudPreset,
  }: {
    keys: string[];
    existingSpts: Spt[];
    cloudPreset?: SptLastTextPreset | null;
  }): SptLastTextPreset | null => {
    const keySet = new Set(keys.map((k) => k.trim()).filter(Boolean));
    const localPreset = sptLastTextService.getLocal(keys);

    const pickNewestSpt = (list: Spt[]): Spt | null => {
      const valid = list
        .map((item, index) => ({ item, index }))
        .filter(
          ({ item }) =>
            item.status !== "Draft" &&
            isMeaningfulSptText(item.menimbang, item.dasar),
        );
      if (valid.length === 0) return null;
      valid.sort((a, b) => {
        const sa = buildSptSortScore(a.item, a.index);
        const sb = buildSptSortScore(b.item, b.index);
        if (sb.idScore !== sa.idScore) return sb.idScore - sa.idScore;
        if (sb.dateScore !== sa.dateScore) return sb.dateScore - sa.dateScore;
        return sb.index - sa.index;
      });
      return valid[0].item;
    };

    // Prioritas 1: SPT yang dibuat sendiri oleh akun ini
    const createdByMe = pickNewestSpt(
      existingSpts.filter(
        (item) =>
          item.createdByPegawaiId && keySet.has(item.createdByPegawaiId.trim()),
      ),
    );
    // Prioritas 2: SPT yang menugaskan pegawai ini (fallback)
    const assignedToMe =
      createdByMe ??
      pickNewestSpt(
        existingSpts.filter((item) =>
          (item.personil || []).some((p) => keySet.has(p.pegawaiId.trim())),
        ),
      );

    const candidates: SptLastTextPreset[] = [];
    if (cloudPreset && isMeaningfulSptText(cloudPreset.menimbang, cloudPreset.dasar)) {
      candidates.push(cloudPreset);
    }
    if (localPreset && isMeaningfulSptText(localPreset.menimbang, localPreset.dasar)) {
      candidates.push(localPreset);
    }
    if (assignedToMe) {
      const idMatch = /(\d{10,})/.exec(assignedToMe.id || "");
      const fallbackUpdatedAt = idMatch
        ? new Date(Number(idMatch[1])).toISOString()
        : assignedToMe.tanggalSelesai || assignedToMe.tanggalMulai || "";
      candidates.push({
        key: keys[0] || assignedToMe.createdByPegawaiId || "me",
        pegawaiId: assignedToMe.createdByPegawaiId || keys[0],
        sptNomor: assignedToMe.nomor,
        tanggal: assignedToMe.tanggalMulai,
        menimbang: cleanItems(assignedToMe.menimbang),
        dasar: cleanItems(assignedToMe.dasar),
        updatedAt: fallbackUpdatedAt,
      });
    }

    if (candidates.length === 0) return null;
    candidates.sort(
      (a, b) => getTimestamp(b.updatedAt) - getTimestamp(a.updatedAt),
    );
    return candidates[0];
  },

  recordFromSavedSpt: async ({
    spt,
    pegawaiId,
    userId,
  }: {
    spt: Spt;
    pegawaiId?: string;
    userId?: string;
  }) => {
    if (spt.status === "Draft") return null;
    if (!isMeaningfulSptText(spt.menimbang, spt.dasar)) return null;
    const primaryKey = (pegawaiId || spt.createdByPegawaiId || userId || "").trim();
    if (!primaryKey) return null;
    const preset: SptLastTextPreset = {
      key: primaryKey,
      pegawaiId: pegawaiId || spt.createdByPegawaiId || undefined,
      userId: userId || undefined,
      sptNomor: spt.nomor,
      tanggal: spt.tanggalMulai,
      menimbang: cleanItems(spt.menimbang),
      dasar: cleanItems(spt.dasar),
      updatedAt: new Date().toISOString(),
    };
    sptLastTextService.saveLocal(preset);
    await sptLastTextService.apiSave(preset);
    return preset;
  },
};
