import { useActivityStore } from "@/stores/activity.store";
import {
  documentTypes,
  penomoranSchema,
  type DocumentType,
  type NumberHistory,
  type NumberStatus,
  type NumberingConfig,
} from "./penomoran.schema";
import { ApiError, apiClient, withApiFallback } from "@/services/api";

const CONFIG_KEY = "simpenas_numbering_config";
const HISTORY_KEY = "simpenas_numbering_history";
const LOCK_KEY = "simpenas_numbering_locks";

const CONFIG_IDS: Record<DocumentType, string> = {
  "Nota Dinas": "cfg-nd",
  SPT: "cfg-spt",
  SPPD: "cfg-sppd",
  SPBY: "cfg-spby",
  "Daftar Nominatif": "cfg-nom",
  "Tanda Terima": "cfg-tt",
  Kuitansi: "cfg-kui",
};

export const getLocalTodayIso = (date = new Date()): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const formatDateDisplay = (isoDate: string): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
};

const normalizeDateOnly = (value?: unknown): string | undefined => {
  if (value === undefined || value === null) return undefined;
  const raw = String(value).trim();
  if (!raw) return undefined;
  const exact = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (exact) {
    // Jika string tanggal murni YYYY-MM-DD, gunakan apa adanya agar bebas selisih zona waktu
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) return getLocalTodayIso(parsed);
    return `${exact[1]}-${exact[2]}-${exact[3]}`;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return getLocalTodayIso(parsed);
};

const parseSequenceFromNumber = (number?: unknown): number => {
  const parsed = Number(String(number ?? "").trim().split("/")[0]);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
};

const months = [
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
  "XII",
];
const defaults: NumberingConfig[] = [
  {
    documentType: "Nota Dinas",
    format: "{RUNNING}/{PREFIX}/{MONTH_ROMAN}/{YEAR}{SUFFIX}",
    prefix: "ND-KPU",
    suffix: "",
    year: 2026,
    runningNumber: 1,
    padding: 3,
  },
  {
    documentType: "SPT",
    format: "{RUNNING}/{PREFIX}/{MONTH_ROMAN}/{YEAR}{SUFFIX}",
    prefix: "ST.KPU-Kab.Gorontalo",
    suffix: "",
    year: 2026,
    runningNumber: 1,
    padding: 3,
  },
  {
    documentType: "SPPD",
    format: "{RUNNING}/{PREFIX}/{MONTH_ROMAN}/{YEAR}{SUFFIX}",
    prefix: "SPPD.KPU-Kab.Gorontalo",
    suffix: "",
    year: 2026,
    runningNumber: 1,
    padding: 3,
  },
  {
    documentType: "SPBY",
    format: "{RUNNING}/{PREFIX}/{YEAR}{SUFFIX}",
    prefix: "SPBY/KPU-KAB-GTLO",
    suffix: "",
    year: 2026,
    runningNumber: 1,
    padding: 3,
  },
  {
    documentType: "Daftar Nominatif",
    format: "{RUNNING}/{PREFIX}/{YEAR}{SUFFIX}",
    prefix: "DAFTAR-NOMINATIF/KPU-KAB-GTLO",
    suffix: "",
    year: 2026,
    runningNumber: 1,
    padding: 3,
  },
  {
    documentType: "Tanda Terima",
    format: "{RUNNING}/{PREFIX}/{YEAR}{SUFFIX}",
    prefix: "TANDA-TERIMA/KPU-KAB-GTLO",
    suffix: "",
    year: 2026,
    runningNumber: 1,
    padding: 3,
  },
  {
    documentType: "Kuitansi",
    format: "{RUNNING}/{PREFIX}/{YEAR}{SUFFIX}",
    prefix: "KUITANSI/KPU-KAB-GTLO",
    suffix: "",
    year: 2026,
    runningNumber: 1,
    padding: 3,
  },
];

const read = <T>(key: string, fallback: T): T =>
  typeof window === "undefined"
    ? fallback
    : JSON.parse(localStorage.getItem(key) ?? JSON.stringify(fallback));

const write = (key: string, value: unknown) => {
  if (typeof window !== "undefined") {
    localStorage.setItem(key, JSON.stringify(value));
  }
};

const render = (config: NumberingConfig, sequence: number, date: Date) =>
  config.format
    .replaceAll("{RUNNING}", String(sequence).padStart(config.padding, "0"))
    .replaceAll("{PREFIX}", config.prefix)
    .replaceAll("{SUFFIX}", config.suffix)
    .replaceAll("{MONTH_ROMAN}", months[date.getMonth()])
    .replaceAll("{YEAR}", String(date.getFullYear()));

const renderDecimalInsert = (
  config: NumberingConfig,
  baseSequence: number,
  subSequence: number,
  date: Date,
) =>
  config.format
    .replaceAll(
      "{RUNNING}",
      `${String(baseSequence).padStart(config.padding, "0")}.${subSequence}`,
    )
    .replaceAll("{PREFIX}", config.prefix)
    .replaceAll("{SUFFIX}", config.suffix)
    .replaceAll("{MONTH_ROMAN}", months[date.getMonth()])
    .replaceAll("{YEAR}", String(date.getFullYear()));

const parseSubSequenceFromNumber = (
  number?: unknown,
): { baseSequence: number; subSequence: number } | null => {
  const head = String(number ?? "").trim().split("/")[0];
  const match = /^(\d+)\.(\d+)$/.exec(head);
  if (!match) return null;
  const baseSequence = Number(match[1]);
  const subSequence = Number(match[2]);
  if (
    !Number.isInteger(baseSequence) ||
    baseSequence <= 0 ||
    !Number.isInteger(subSequence) ||
    subSequence <= 0
  ) {
    return null;
  }
  return { baseSequence, subSequence };
};

const normalizeHistoryItem = (raw: unknown): NumberHistory | null => {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const docType = String(
    item.documentType ?? item.document_type ?? "",
  ).trim() as DocumentType;
  if (!documentTypes.includes(docType)) return null;
  const number = String(item.number ?? "").trim();
  if (!number) return null;
  const parsedDecimal = parseSubSequenceFromNumber(number);
  const seqRaw = Number(item.sequence);
  const sequence =
    Number.isInteger(seqRaw) && seqRaw > 0
      ? seqRaw
      : parsedDecimal?.baseSequence || parseSequenceFromNumber(number);
  const subRaw = Number(item.subSequence ?? item.sub_sequence);
  const subSequence =
    Number.isInteger(subRaw) && subRaw > 0
      ? subRaw
      : parsedDecimal?.subSequence;
  const yearRaw = Number(item.year);
  const dateSource =
    item.bookingDate ?? item.booking_date ?? item.date ?? undefined;
  const bookingDate = normalizeDateOnly(dateSource);
  const createdAt = String(
    item.createdAt ?? item.created_at ?? new Date().toISOString(),
  );
  const parsedYear =
    Number.isInteger(yearRaw) && yearRaw >= 2020
      ? yearRaw
      : bookingDate
        ? Number(bookingDate.slice(0, 4))
        : new Date(createdAt).getFullYear() || new Date().getFullYear();
  const rawStatus = String(item.status ?? "Terpakai").trim();
  const status: NumberStatus =
    rawStatus === "Booking"
      ? "Booking"
      : rawStatus === "Sisipan"
        ? "Sisipan"
        : rawStatus === "Dibatalkan"
          ? "Dibatalkan"
          : "Terpakai";
  const noteVal = String(item.note ?? item.notes ?? "").trim();
  const bookedForVal = String(item.bookedFor ?? item.booked_for ?? "").trim();
  return {
    id: String(
      item.id ??
        `hist-${docType}-${sequence}${subSequence ? `-${subSequence}` : ""}-${parsedYear}`,
    ),
    documentType: docType,
    number,
    sequence,
    subSequence,
    year: parsedYear,
    bookingDate:
      status === "Booking" ||
      status === "Sisipan" ||
      item.bookingDate ||
      item.booking_date
        ? bookingDate
        : undefined,
    createdAt,
    updatedAt: String(item.updatedAt ?? item.updated_at ?? createdAt),
    status,
    note: noteVal || undefined,
    bookedFor: bookedForVal || undefined,
  };
};

const normalizeHistory = (items: unknown[]): NumberHistory[] =>
  items
    .map((item) => normalizeHistoryItem(item))
    .filter((item): item is NumberHistory => item !== null);

const normalizeConfigItem = (raw: unknown): NumberingConfig | null => {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const docType = String(
    item.documentType ?? item.document_type ?? "",
  ).trim() as DocumentType;
  if (!documentTypes.includes(docType)) return null;
  const fallback = defaults.find((d) => d.documentType === docType)!;
  const rawUpdatedAt = String(
    item.updatedAt ?? item.updated_at ?? item.createdAt ?? item.created_at ?? "",
  ).trim();
  return {
    documentType: docType,
    format: String(item.format ?? fallback.format),
    prefix: String(item.prefix ?? fallback.prefix),
    suffix: String(item.suffix ?? fallback.suffix),
    year: Number(item.year ?? fallback.year) || fallback.year,
    runningNumber: Math.max(
      1,
      Number(item.runningNumber ?? item.running_number ?? fallback.runningNumber) || 1,
    ),
    padding: Math.max(1, Math.min(8, Number(item.padding ?? fallback.padding) || 3)),
    updatedAt: rawUpdatedAt || undefined,
  };
};

const toServerHistoryPayload = (entry: NumberHistory) => ({
  id: entry.id,
  documentType: entry.documentType,
  documentId: "",
  number: entry.number,
  sequence: entry.sequence,
  subSequence: entry.subSequence ?? 0,
  year: entry.year,
  bookingDate: entry.bookingDate ?? "",
  date: entry.bookingDate ?? entry.createdAt.slice(0, 10),
  status: entry.status ?? "Terpakai",
  bookedFor: entry.bookedFor ?? "",
  note: entry.note ?? "",
  notes: entry.note ?? "",
  createdAt: entry.createdAt,
  updatedAt: entry.updatedAt ?? new Date().toISOString(),
});

const toServerConfigPayload = (config: NumberingConfig) => ({
  id: CONFIG_IDS[config.documentType],
  documentType: config.documentType,
  format: config.format,
  prefix: config.prefix,
  suffix: config.suffix,
  year: config.year,
  runningNumber: config.runningNumber,
  padding: config.padding,
  updatedAt: config.updatedAt ?? new Date().toISOString(),
});

const getHistory = () =>
  normalizeHistory(read<unknown[]>(HISTORY_KEY, []));

const saveHistory = (items: NumberHistory[]) => {
  write(HISTORY_KEY, normalizeHistory(items));
};

const isActiveStatus = (status?: NumberStatus) =>
  status === "Terpakai" || status === "Booking" || status === "Sisipan";

const readRawConfigs = (): NumberingConfig[] => {
  const stored = read<NumberingConfig[]>(CONFIG_KEY, []);
  const storedByType = new Map(
    stored.map((config) => [config.documentType, config]),
  );
  return defaults.map((fallback) => {
    const config = storedByType.get(fallback.documentType) ?? fallback;
    return {
      ...config,
      runningNumber: Math.max(1, config.runningNumber),
    };
  });
};

const getConfigForType = (type: DocumentType) => {
  const configs = readRawConfigs();
  const index = configs.findIndex((x) => x.documentType === type);
  if (index < 0) throw new Error(`Pengaturan ${type} tidak ditemukan.`);
  return { configs, config: { ...configs[index] }, index };
};

const assertDocumentType = (type: DocumentType) => {
  if (!documentTypes.includes(type)) {
    throw new Error("Jenis dokumen tidak didukung.");
  }
};

const findNextSequence = (
  config: NumberingConfig,
  date: Date,
  history: NumberHistory[],
  minimumSequence = 0,
  persistedNumbers?: Set<string>,
) => {
  const activeSequencesFromDocs = new Set<number>();
  if (persistedNumbers && persistedNumbers.size > 0) {
    const yearToken = String(date.getFullYear());
    persistedNumbers.forEach((rawNumber) => {
      const trimmed = rawNumber.trim();
      if (!trimmed) return;
      if (trimmed.includes(yearToken) || !/20\d{2}/.test(trimmed)) {
        const seq = parseSequenceFromNumber(trimmed);
        if (seq > 0) activeSequencesFromDocs.add(seq);
      }
    });
  }
  let sequence = Math.max(config.runningNumber, minimumSequence + 1, 1);
  while (
    activeSequencesFromDocs.has(sequence) ||
    history.some(
      (item) =>
        item.documentType === config.documentType &&
        item.year === date.getFullYear() &&
        !item.subSequence &&
        item.sequence === sequence &&
        isActiveStatus(item.status),
    )
  ) {
    sequence += 1;
  }
  return sequence;
};

/**
 * Batalkan otomatis seluruh booking yang tanggal targetnya sudah terlewat (< hari ini lokal)
 * dan kembalikan runningNumber ke nomor kedaluwarsa terkecil agar tersedia berurutan.
 */
const runExpireOverdueBookings = (todayIso = getLocalTodayIso()): NumberHistory[] => {
  if (typeof window === "undefined") return [];
  const history = getHistory();
  const expired: NumberHistory[] = [];
  const earliestByKey = new Map<string, number>();
  const nowIso = new Date().toISOString();

  const updatedHistory = history.map((item) => {
    if (item.status !== "Booking" || !item.bookingDate) return item;
    if (item.bookingDate >= todayIso) return item;
    const expireNote = `Kedaluwarsa otomatis: booking tanggal ${formatDateDisplay(item.bookingDate)} tidak digunakan.`;
    const nextItem: NumberHistory = {
      ...item,
      status: "Dibatalkan",
      note: item.note ? `${item.note} (${expireNote})` : expireNote,
      updatedAt: nowIso,
    };
    expired.push(nextItem);
    const key = `${item.documentType}::${item.year}`;
    const prev = earliestByKey.get(key);
    if (prev === undefined || item.sequence < prev) {
      earliestByKey.set(key, item.sequence);
    }
    return nextItem;
  });

  if (expired.length === 0) return [];

  saveHistory(updatedHistory);

  const configs = readRawConfigs();
  let configChanged = false;
  const nextConfigs = configs.map((config) => {
    const key = `${config.documentType}::${config.year}`;
    const earliest = earliestByKey.get(key);
    if (earliest !== undefined && earliest < config.runningNumber) {
      configChanged = true;
      return { ...config, runningNumber: Math.max(1, earliest) };
    }
    return config;
  });
  if (configChanged) {
    write(CONFIG_KEY, nextConfigs);
  }

  useActivityStore.getState().add({
    action: "Update",
    module: "Pengaturan Penomoran",
    description: `${expired.length} nomor booking kedaluwarsa dibatalkan otomatis & tersedia kembali secara berurutan`,
    user: "Sistem",
  });

  return expired;
};

const updateOrCreateHistoryEntry = (
  history: NumberHistory[],
  entry: NumberHistory,
) => {
  const index = history.findIndex((item) => item.id === entry.id);
  if (index < 0) return [entry, ...history];
  const updated = [...history];
  updated[index] = entry;
  return updated;
};

export const penomoranService = {
  list: () => {
    runExpireOverdueBookings();
    return readRawConfigs();
  },

  expireOverdueBookings: () => runExpireOverdueBookings(),

  apiListConfigs: async (): Promise<NumberingConfig[]> => {
    return withApiFallback(
      async () => {
        const res = await apiClient.get<NumberingConfig[] | { data?: NumberingConfig[]; items?: NumberingConfig[] }>("/api/pengaturan_penomoran");
        return Array.isArray(res) ? res : res.data || res.items || [];
      },
      () => penomoranService.list()
    );
  },

  history: () => {
    runExpireOverdueBookings();
    return getHistory();
  },

  snapshotLocalState: () => ({
    configs: readRawConfigs(),
    history: getHistory(),
  }),

  restoreLocalState: (snapshot: {
    configs: NumberingConfig[];
    history: NumberHistory[];
  }) => {
    write(CONFIG_KEY, snapshot.configs);
    saveHistory(snapshot.history);
  },

  apiListHistory: async (): Promise<NumberHistory[]> => {
    return withApiFallback(
      async () => {
        const res = await apiClient.get<NumberHistory[] | { data?: NumberHistory[]; items?: NumberHistory[] }>("/api/riwayat_penomoran");
        const list = Array.isArray(res) ? res : res.data || res.items || [];
        return normalizeHistory(list);
      },
      () => penomoranService.history()
    );
  },

  preview: (
    config: NumberingConfig,
    date = new Date(),
    persistedNumbers?: string[],
  ) => {
    runExpireOverdueBookings(getLocalTodayIso(date));
    const persisted = persistedNumbers
      ? new Set(persistedNumbers.map((number) => number.trim()).filter(Boolean))
      : undefined;
    const history = getHistory().filter(
      (item) =>
        !persisted ||
        item.documentType !== config.documentType ||
        item.status !== "Terpakai" ||
        persisted.has(item.number),
    );
    // Isi celah nomor kosong secara berurutan (tidak melompati nomor 4,5,6 jika ada no. 7)
    const sequence = findNextSequence(config, date, history, 0, persisted);
    return render(config, sequence, date);
  },
  configuredNumber: (config: NumberingConfig, date = new Date()) =>
    render(config, Math.max(1, config.runningNumber), date),
  formatNumber: (type: DocumentType, sequence: number, dateStr?: string) => {
    const config = penomoranService.list().find((x) => x.documentType === type);
    if (!config) throw new Error(`Pengaturan ${type} tidak ditemukan.`);
    const date = new Date(dateStr || Date.now());
    if (Number.isNaN(date.getTime()))
      throw new Error("Tanggal dokumen tidak valid.");
    return render(config, sequence, date);
  },
  update: (input: NumberingConfig) => {
    const parsed: NumberingConfig = {
      ...penomoranSchema.parse(input),
      updatedAt: new Date().toISOString(),
    };
    const configs = penomoranService
      .list()
      .map((item) =>
        item.documentType === parsed.documentType ? parsed : item,
      );
    write(CONFIG_KEY, configs);
    useActivityStore.getState().add({
      action: "Update",
      module: "Pengaturan Penomoran",
      description: `Format ${parsed.documentType} diperbarui`,
      user: "Administrator",
    });
    return parsed;
  },
  reconcileUsedNumbers: (
    type: DocumentType,
    persistedNumbers: string[],
    note = "Riwayat Terpakai direkonsiliasi karena dokumen sumber tidak tersedia.",
  ) => {
    assertDocumentType(type);
    const persisted = new Set(
      persistedNumbers.map((number) => number.trim()).filter(Boolean),
    );
    const history = getHistory();
    const orphaned = history.filter(
      (item) =>
        item.documentType === type &&
        item.status === "Terpakai" &&
        !persisted.has(item.number),
    );
    if (!orphaned.length) return [];

    const orphanedIds = new Set(orphaned.map((item) => item.id));
    const updatedAt = new Date().toISOString();
    saveHistory(
      history.map((item) =>
        orphanedIds.has(item.id)
          ? { ...item, status: "Dibatalkan", note, updatedAt }
          : item,
      ),
    );

    const { configs, config, index } = getConfigForType(type);
    const firstReusable = Math.min(...orphaned.map((item) => item.sequence));
    config.runningNumber = Math.min(config.runningNumber, firstReusable);
    configs[index] = config;
    write(CONFIG_KEY, configs);

    useActivityStore.getState().add({
      action: "Update",
      module: "Pengaturan Penomoran",
      description: `${orphaned.length} riwayat Terpakai ${type} tanpa dokumen direkonsiliasi`,
      user: "Sistem",
    });
    return orphaned;
  },
  requestNumber: (
    type: DocumentType,
    dateStr?: string,
    minimumSequence = 0,
    persistedNumbers?: string[],
  ) => {
    if (typeof window === "undefined") {
      return render(
        defaults.find((x) => x.documentType === type)!,
        1,
        new Date(dateStr || Date.now()),
      );
    }

    assertDocumentType(type);
    const locks = read<Record<string, number>>(LOCK_KEY, {});
    const now = Date.now();
    if (locks[type] && now - locks[type] < 5000)
      throw new Error(
        `Penomoran ${type} sedang diproses. Silakan coba kembali.`,
      );
    write(LOCK_KEY, { ...locks, [type]: now });

    try {
      const date = new Date(dateStr || Date.now());
      if (Number.isNaN(date.getTime()))
        throw new Error("Tanggal dokumen tidak valid.");

      // Batalkan otomatis booking yang tanggalnya sudah lewat agar nomor tersedia berurutan
      runExpireOverdueBookings();

      const { configs, config, index } = getConfigForType(type);
      if (config.year !== date.getFullYear()) {
        config.year = date.getFullYear();
        config.runningNumber = 1;
      }

      const history = getHistory();
      const activeSet = persistedNumbers
        ? new Set(persistedNumbers.map((num) => num.trim()).filter(Boolean))
        : undefined;
      const sequence = findNextSequence(
        config,
        date,
        history,
        minimumSequence,
        activeSet,
      );
      const number = render(config, sequence, date);
      config.runningNumber = sequence + 1;
      configs[index] = config;

      const reusable = history.find(
        (item) =>
          item.documentType === type &&
          item.year === date.getFullYear() &&
          item.sequence === sequence &&
          item.status === "Dibatalkan",
      );
      const entry: NumberHistory = {
        id: reusable?.id ?? `nomor-${now}-${sequence}`,
        documentType: type,
        number,
        sequence,
        year: date.getFullYear(),
        createdAt: reusable?.createdAt ?? new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        status: "Terpakai",
        note: reusable?.note,
        bookedFor: reusable?.bookedFor,
      };

      write(CONFIG_KEY, configs);
      saveHistory(updateOrCreateHistoryEntry(history, entry));
      useActivityStore.getState().add({
        action: "Generate",
        module: "Pengaturan Penomoran",
        description: `${type}: ${number}`,
        user: "Pengguna Ambil Nomor",
      });
      return number;
    } finally {
      const current = read<Record<string, number>>(LOCK_KEY, {});
      delete current[type];
      write(LOCK_KEY, current);
    }
  },
  bookNumber: (input: {
    documentType: DocumentType;
    date: string;
    sequence?: number;
    bookedFor?: string;
    note?: string;
  }) => {
    assertDocumentType(input.documentType);
    const todayIso = getLocalTodayIso();
    const bookingDate = normalizeDateOnly(input.date);
    if (!bookingDate)
      throw new Error("Tanggal booking nomor tidak valid.");
    if (bookingDate < todayIso) {
      throw new Error(
        `Booking nomor tidak diperbolehkan untuk tanggal sebelum hari ini (${formatDateDisplay(todayIso)}). Pilih hari ini atau tanggal berikutnya.`,
      );
    }
    const [yearPart, monthPart, dayPart] = bookingDate.split("-").map(Number);
    const date = new Date(yearPart, monthPart - 1, dayPart);
    if (Number.isNaN(date.getTime()))
      throw new Error("Tanggal booking nomor tidak valid.");

    runExpireOverdueBookings(todayIso);

    const { config } = getConfigForType(input.documentType);
    if (config.year !== date.getFullYear()) {
      config.year = date.getFullYear();
      config.runningNumber = 1;
    }

    const history = getHistory();
    const sequence =
      input.sequence && input.sequence > 0
        ? input.sequence
        : findNextSequence(config, date, history);
    const number = render(config, sequence, date);
    const activeConflict = history.find(
      (item) =>
        item.documentType === input.documentType &&
        item.year === date.getFullYear() &&
        item.sequence === sequence &&
        isActiveStatus(item.status),
    );
    if (activeConflict)
      throw new Error(`Nomor ${number} sudah ${activeConflict.status}.`);

    const reusable = history.find(
      (item) =>
        item.documentType === input.documentType &&
        item.year === date.getFullYear() &&
        item.sequence === sequence &&
        item.status === "Dibatalkan",
    );
    const entry: NumberHistory = {
      id: reusable?.id ?? `booking-${Date.now()}-${sequence}`,
      documentType: input.documentType,
      number,
      sequence,
      year: date.getFullYear(),
      bookingDate,
      createdAt: reusable?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: "Booking",
      bookedFor: input.bookedFor?.trim() || undefined,
      note: input.note?.trim() || undefined,
    };
    saveHistory(updateOrCreateHistoryEntry(history, entry));
    useActivityStore.getState().add({
      action: "Create",
      module: "Pengaturan Penomoran",
      description: `Booking ${input.documentType}: ${number} (tgl ${formatDateDisplay(bookingDate)})`,
      user: "Administrator",
    });
    return entry;
  },
  cancelBooking: (id: string, note?: string) => {
    const history = getHistory();
    const target = history.find((item) => item.id === id);
    if (!target) throw new Error("Data nomor tidak ditemukan.");
    if (target.status !== "Booking" && target.status !== "Sisipan")
      throw new Error("Hanya nomor booking atau sisipan yang dapat dibatalkan.");

    const updated: NumberHistory = {
      ...target,
      status: "Dibatalkan",
      note: note?.trim() || target.note,
      updatedAt: new Date().toISOString(),
    };
    saveHistory(updateOrCreateHistoryEntry(history, updated));
    useActivityStore.getState().add({
      action: "Update",
      module: "Pengaturan Penomoran",
      description: `${target.status} dibatalkan: ${target.number}`,
      user: "Administrator",
    });
    return updated;
  },
  previewInsertNumber: (input: {
    documentType: DocumentType;
    date: string;
    baseSequence: number;
    persistedNumbers?: string[];
  }) => {
    assertDocumentType(input.documentType);
    const baseSequence = Math.floor(Number(input.baseSequence));
    if (!Number.isInteger(baseSequence) || baseSequence <= 0) return null;
    const docDate = normalizeDateOnly(input.date) ?? getLocalTodayIso();
    const [yearPart, monthPart, dayPart] = docDate.split("-").map(Number);
    const date = new Date(yearPart, monthPart - 1, dayPart);
    if (Number.isNaN(date.getTime())) return null;
    const { config } = getConfigForType(input.documentType);
    const history = getHistory();
    const usedSubs = new Set<number>();
    history.forEach((item) => {
      if (
        item.documentType === input.documentType &&
        item.year === date.getFullYear() &&
        item.sequence === baseSequence &&
        item.subSequence &&
        item.subSequence > 0 &&
        isActiveStatus(item.status)
      ) {
        usedSubs.add(item.subSequence);
      }
    });
    if (input.persistedNumbers) {
      const yearToken = String(date.getFullYear());
      input.persistedNumbers.forEach((raw) => {
        if (!raw.includes(yearToken) && /20\d{2}/.test(raw)) return;
        const parsed = parseSubSequenceFromNumber(raw);
        if (parsed && parsed.baseSequence === baseSequence) {
          usedSubs.add(parsed.subSequence);
        }
      });
    }
    let subSequence = 1;
    while (usedSubs.has(subSequence)) {
      subSequence += 1;
    }
    return {
      number: renderDecimalInsert(config, baseSequence, subSequence, date),
      subSequence,
      bookingDate: docDate,
      year: date.getFullYear(),
    };
  },
  insertDecimalNumber: (input: {
    documentType: DocumentType;
    date: string;
    baseSequence: number;
    bookedFor?: string;
    note: string;
    isAdmin: boolean;
    persistedNumbers?: string[];
  }) => {
    if (!input.isAdmin) {
      throw new Error(
        "Hanya Administrator yang berwenang menerbitkan Nomor Sisipan.",
      );
    }
    assertDocumentType(input.documentType);
    const baseSequence = Math.floor(Number(input.baseSequence));
    if (!Number.isInteger(baseSequence) || baseSequence <= 0) {
      throw new Error("Nomor induk (dasar) harus berupa angka bulat minimal 1.");
    }
    const reason = input.note.trim();
    if (reason.length < 5) {
      throw new Error(
        "Alasan sisipan wajib diisi minimal 5 karakter (contoh: Perjalanan dinas mendadak).",
      );
    }
    const docDate = normalizeDateOnly(input.date);
    if (!docDate) {
      throw new Error("Tanggal dokumen sisipan tidak valid.");
    }
    const preview = penomoranService.previewInsertNumber({
      documentType: input.documentType,
      date: docDate,
      baseSequence,
      persistedNumbers: input.persistedNumbers,
    });
    if (!preview) {
      throw new Error("Gagal menghitung nomor sisipan desimal berikutnya.");
    }
    const history = getHistory();
    const reusable = history.find(
      (item) =>
        item.documentType === input.documentType &&
        item.year === preview.year &&
        item.sequence === baseSequence &&
        item.subSequence === preview.subSequence &&
        item.status === "Dibatalkan",
    );
    const nowIso = new Date().toISOString();
    const entry: NumberHistory = {
      id: reusable?.id ?? `sisipan-${Date.now()}-${baseSequence}-${preview.subSequence}`,
      documentType: input.documentType,
      number: preview.number,
      sequence: baseSequence,
      subSequence: preview.subSequence,
      year: preview.year,
      bookingDate: docDate,
      createdAt: reusable?.createdAt ?? nowIso,
      updatedAt: nowIso,
      status: "Sisipan",
      bookedFor: input.bookedFor?.trim() || undefined,
      note: reason,
    };
    saveHistory(updateOrCreateHistoryEntry(history, entry));
    useActivityStore.getState().add({
      action: "Create",
      module: "Pengaturan Penomoran",
      description: `Nomor Sisipan ${input.documentType}: ${entry.number} (tgl ${formatDateDisplay(docDate)}) — ${reason}`,
      user: "Administrator",
    });
    return entry;
  },
  getAvailableInsertNumbers: (
    type: DocumentType,
    persistedNumbers: string[] = [],
  ): NumberHistory[] => {
    const usedSet = new Set(
      persistedNumbers.map((n) => n.trim()).filter(Boolean),
    );
    return getHistory()
      .filter(
        (item) =>
          item.documentType === type &&
          item.status === "Sisipan" &&
          !usedSet.has(item.number.trim()),
      )
      .sort((a, b) => {
        if (a.sequence !== b.sequence) return a.sequence - b.sequence;
        return (a.subSequence ?? 0) - (b.subSequence ?? 0);
      });
  },
  markInsertNumberUsed: (
    type: DocumentType,
    number: string,
  ): NumberHistory | null => {
    const trimmed = number.trim();
    if (!trimmed) return null;
    const history = getHistory();
    const target = history.find(
      (item) =>
        item.documentType === type &&
        item.number.trim() === trimmed &&
        item.status === "Sisipan",
    );
    if (!target) return null;
    const updated: NumberHistory = {
      ...target,
      status: "Terpakai",
      updatedAt: new Date().toISOString(),
    };
    saveHistory(updateOrCreateHistoryEntry(history, updated));
    useActivityStore.getState().add({
      action: "Update",
      module: "Pengaturan Penomoran",
      description: `Nomor Sisipan ${type} digunakan: ${target.number}`,
      user: "Pengguna aktif",
    });
    return updated;
  },
  releaseNumber: (
    type: DocumentType,
    number: string,
    note = "Dokumen dibatalkan atau dihapus sebelum selesai.",
  ) => {
    const history = getHistory();
    const target = history.find(
      (item) =>
        item.documentType === type &&
        item.number === number &&
        item.status === "Terpakai",
    );
    if (!target) return null;

    const updated: NumberHistory = {
      ...target,
      status: "Dibatalkan",
      note,
      updatedAt: new Date().toISOString(),
    };
    saveHistory(updateOrCreateHistoryEntry(history, updated));
    const { configs, config, index } = getConfigForType(type);
    if (
      config.year === target.year &&
      target.sequence === config.runningNumber - 1
    ) {
      config.runningNumber = target.sequence;
      configs[index] = config;
      write(CONFIG_KEY, configs);
    }
    useActivityStore.getState().add({
      action: "Update",
      module: "Pengaturan Penomoran",
      description: `Nomor ${type} dikembalikan: ${number}`,
      user: "Sistem",
    });
    return updated;
  },

  apiAmbilNomor: async (
    type: DocumentType,
    dateStr?: string,
    notes?: string,
  ): Promise<string> => {
    assertDocumentType(type);
    const date = new Date(dateStr || Date.now());
    if (Number.isNaN(date.getTime())) {
      throw new Error("Tanggal dokumen tidak valid.");
    }

    const res = await apiClient.post<{
      nomor?: string;
      number?: string;
      documentType?: string;
      runningNumber?: number;
      sequence?: number;
      historyId?: string;
    }>("/api/v1/pengaturan-penomoran/ambil-nomor", {
      documentType: type,
      date: dateStr || getLocalTodayIso(date),
      notes: notes || `Nomor ${type} diambil via aplikasi ESPINAS`,
    });

    const nomor = String(res?.nomor || res?.number || "").trim();
    if (!nomor) {
      throw new Error(
        `Server belum mengembalikan nomor ${type}. Silakan coba klik Ambil Nomor lagi.`,
      );
    }

    // Sinkronkan cache tampilan lokal agar pratinjau/riwayat langsung mutakhir
    const seq =
      Number(res?.runningNumber || res?.sequence || 0) ||
      parseSequenceFromNumber(nomor);
    if (typeof window !== "undefined" && seq > 0) {
      const { configs, config, index } = getConfigForType(type);
      const docYear = date.getFullYear();
      if (config.year === docYear) {
        config.runningNumber = Math.max(config.runningNumber, seq + 1);
      } else {
        config.year = docYear;
        config.runningNumber = seq + 1;
      }
      configs[index] = config;
      write(CONFIG_KEY, configs);

      const history = getHistory();
      const nowIso = new Date().toISOString();
      const entry: NumberHistory = {
        id: String(res?.historyId || `nomor-${Date.now()}-${seq}`),
        documentType: type,
        number: nomor,
        sequence: seq,
        year: docYear,
        createdAt: nowIso,
        updatedAt: nowIso,
        status: "Terpakai",
        note: notes || `Nomor ${type} diambil via aplikasi ESPINAS`,
      };
      saveHistory(updateOrCreateHistoryEntry(history, entry));
    }

    useActivityStore.getState().add({
      action: "Generate",
      module: "Pengaturan Penomoran",
      description: `${type}: ${nomor}`,
      user: "Pengguna Ambil Nomor",
    });

    return nomor;
  },

  apiLepasNomor: async (
    type: DocumentType,
    number: string,
    note = "Nomor dilepas karena form dibatalkan sebelum disimpan.",
  ): Promise<boolean> => {
    if (!number.trim()) return false;
    try {
      await apiClient.post("/api/v1/pengaturan-penomoran/lepas-nomor", {
        documentType: type,
        number: number.trim(),
        note,
      });
      penomoranService.releaseNumber(type, number.trim(), note);
      return true;
    } catch {
      // Tetap lepas di cache lokal tanpa memblokir penutupan form
      penomoranService.releaseNumber(type, number.trim(), note);
      return false;
    }
  },

  isDuplicateNumberError: (
    error: unknown,
  ): {
    isDuplicate: boolean;
    conflictNumber?: string;
    documentType?: string;
    message?: string;
  } => {
    if (error instanceof ApiError && error.data && typeof error.data === "object") {
      const payload = error.data as {
        code?: string;
        conflictNumber?: string;
        conflict_number?: string;
        documentType?: string;
        document_type?: string;
        message?: string;
      };
      if (payload.code === "DUPLICATE_NUMBER") {
        return {
          isDuplicate: true,
          conflictNumber: payload.conflictNumber || payload.conflict_number,
          documentType: payload.documentType || payload.document_type,
          message: payload.message || error.message,
        };
      }
    }
    const msg = error instanceof Error ? error.message : "";
    const lower = msg.toLowerCase();
    if (
      lower.includes("telah diambil oleh operator lain") ||
      lower.includes("sudah digunakan pada dokumen lain") ||
      lower.includes("duplicate_number")
    ) {
      return { isDuplicate: true, message: msg };
    }
    return { isDuplicate: false };
  },

  // REST API Integration (/api/v1/pengaturan-penomoran & /api/v1/riwayat-penomoran)
  apiGetConfigs: async (): Promise<NumberingConfig[]> => {
    return withApiFallback(
      async () => {
        const res = await apiClient.get<NumberingConfig[] | { data?: NumberingConfig[]; items?: NumberingConfig[] }>("/api/v1/pengaturan-penomoran");
        const list = Array.isArray(res) ? res : res.data || res.items || [];
        return list.length > 0 ? list : penomoranService.list();
      },
      () => penomoranService.list()
    );
  },

  apiSaveConfig: async (config: NumberingConfig): Promise<NumberingConfig> => {
    return withApiFallback(
      async () => {
        const res = await apiClient.put<NumberingConfig | { data?: NumberingConfig }>(`/api/v1/pengaturan-penomoran/${config.documentType.toLowerCase().replace(/\s+/g, "-")}`, config);
        const unwrapped = (res as { data?: NumberingConfig }).data || (res as NumberingConfig);
        return unwrapped;
      },
      () => penomoranService.update(config)
    );
  },

  apiGetHistories: async (params?: { page?: number; limit?: number; search?: string; sortBy?: string; sortOrder?: string }): Promise<NumberHistory[]> => {
    return withApiFallback(
      async () => {
        const res = await apiClient.get<NumberHistory[] | { data?: NumberHistory[]; items?: NumberHistory[] }>("/api/v1/riwayat-penomoran", params);
        return Array.isArray(res) ? res : res.data || res.items || [];
      },
      () => getHistory()
    );
  },

  apiCreateHistory: async (data: Partial<NumberHistory>): Promise<NumberHistory> => {
    return withApiFallback(
      async () => {
        const payload = { id: data.id || `rh-${Date.now()}`, ...data };
        const res = await apiClient.post<NumberHistory | { data?: NumberHistory }>("/api/v1/riwayat-penomoran", payload);
        const unwrapped = (res as { data?: NumberHistory }).data || (res as NumberHistory);
        return unwrapped;
      },
      () => {
        const history = getHistory();
        const newItem = { ...data, id: data.id || `rh-${Date.now()}` } as NumberHistory;
        saveHistory(updateOrCreateHistoryEntry(history, newItem));
        return newItem;
      }
    );
  },

  apiUpdateHistory: async (id: string, data: Partial<NumberHistory>): Promise<NumberHistory> => {
    return withApiFallback(
      async () => {
        const res = await apiClient.put<NumberHistory | { data?: NumberHistory }>(`/api/v1/riwayat-penomoran/${id}`, data);
        const unwrapped = (res as { data?: NumberHistory }).data || (res as NumberHistory);
        return unwrapped;
      },
      () => {
        const history = getHistory();
        const updated = history.map((item: NumberHistory) => (item.id === id ? { ...item, ...data } : item));
        saveHistory(updated);
        return updated.find((i: NumberHistory) => i.id === id)!;
      }
    );
  },

  apiSyncHistoryEntries: async (
    entries: NumberHistory[],
  ): Promise<{ synced: boolean; error?: string }> => {
    if (!entries.length) return { synced: true };
    try {
      const payloads = entries.map(toServerHistoryPayload);
      await apiClient.bulkPost("/api/v1/riwayat-penomoran", payloads);
      return { synced: true };
    } catch (err) {
      return {
        synced: false,
        error:
          err instanceof Error
            ? err.message
            : "Gagal menyinkronkan riwayat penomoran ke server.",
      };
    }
  },

  apiSyncConfigs: async (
    configs: NumberingConfig[],
  ): Promise<{ synced: boolean; error?: string }> => {
    if (!configs.length) return { synced: true };
    try {
      const payloads = configs.map(toServerConfigPayload);
      await apiClient.bulkPost("/api/v1/pengaturan-penomoran", payloads);
      return { synced: true };
    } catch (err) {
      return {
        synced: false,
        error:
          err instanceof Error
            ? err.message
            : "Gagal menyinkronkan pengaturan penomoran ke server.",
      };
    }
  },

  /**
   * Tarik data penomoran & riwayat booking terbaru dari Google Sheets,
   * gabungkan dengan cache lokal berdasarkan waktu pembaruan terbaru,
   * lalu batalkan otomatis booking yang sudah kedaluwarsa.
   */
  apiPullAndMerge: async (): Promise<{
    synced: boolean;
    expiredCount: number;
    error?: string;
  }> => {
    try {
      const [cfgRes, histRes] = await Promise.all([
        apiClient.get<unknown[] | { data?: unknown[]; items?: unknown[] }>(
          "/api/v1/pengaturan-penomoran",
        ),
        apiClient.get<unknown[] | { data?: unknown[]; items?: unknown[] }>(
          "/api/v1/riwayat-penomoran",
        ),
      ]);

      const rawConfigs = Array.isArray(cfgRes)
        ? cfgRes
        : cfgRes.data || cfgRes.items || [];
      const remoteConfigs = rawConfigs
        .map(normalizeConfigItem)
        .filter((c): c is NumberingConfig => c !== null);

      if (remoteConfigs.length > 0) {
        const isDefaultSignature = (cfg: NumberingConfig) => {
          const def = defaults.find((d) => d.documentType === cfg.documentType);
          return Boolean(
            def &&
              cfg.format === def.format &&
              cfg.prefix === def.prefix &&
              cfg.suffix === def.suffix,
          );
        };
        const toTime = (iso?: string) => {
          if (!iso) return 0;
          const t = new Date(iso).getTime();
          return Number.isFinite(t) ? t : 0;
        };

        const localConfigs = readRawConfigs();
        const localByType = new Map(
          localConfigs.map((c) => [c.documentType, c]),
        );
        const configsToPushUp: NumberingConfig[] = [];

        remoteConfigs.forEach((rc) => {
          const local = localByType.get(rc.documentType);
          if (!local) {
            localByType.set(rc.documentType, rc);
            return;
          }
          const localTime = toTime(local.updatedAt);
          const remoteTime = toTime(rc.updatedAt);
          const localIsCustom = !isDefaultSignature(local);
          const remoteIsDefault = isDefaultSignature(rc);

          // Jangan pernah menimpa format kustom lokal dengan baris default lama dari Google Sheet
          if (localIsCustom && remoteIsDefault && localTime >= remoteTime) {
            configsToPushUp.push({
              ...local,
              updatedAt: local.updatedAt ?? new Date().toISOString(),
            });
            return;
          }
          if (localTime > remoteTime) {
            configsToPushUp.push(local);
            return;
          }
          if (remoteTime >= localTime) {
            localByType.set(rc.documentType, rc);
          }
        });

        write(
          CONFIG_KEY,
          defaults.map((d) => localByType.get(d.documentType) ?? d),
        );

        if (configsToPushUp.length > 0) {
          void penomoranService.apiSyncConfigs(configsToPushUp);
        }
      }

      const rawHistory = Array.isArray(histRes)
        ? histRes
        : histRes.data || histRes.items || [];
      const remoteHistory = normalizeHistory(rawHistory);
      const localHistory = getHistory();

      // Gabungkan berdasarkan ID dan pilih versi dengan updatedAt paling baru
      const mergedById = new Map<string, NumberHistory>();
      const pushMerged = (item: NumberHistory) => {
        const existing = mergedById.get(item.id);
        if (!existing) {
          mergedById.set(item.id, item);
          return;
        }
        const existingTime = new Date(
          existing.updatedAt ?? existing.createdAt,
        ).getTime();
        const incomingTime = new Date(item.updatedAt ?? item.createdAt).getTime();
        if (incomingTime >= existingTime) {
          mergedById.set(item.id, item);
        }
      };
      localHistory.forEach(pushMerged);
      remoteHistory.forEach(pushMerged);

      const mergedList = Array.from(mergedById.values()).sort((a, b) => {
        const ta = new Date(a.updatedAt ?? a.createdAt).getTime();
        const tb = new Date(b.updatedAt ?? b.createdAt).getTime();
        return tb - ta;
      });
      saveHistory(mergedList);

      const expired = runExpireOverdueBookings();
      if (expired.length > 0) {
        await penomoranService.apiSyncHistoryEntries(expired);
        await penomoranService.apiSyncConfigs(readRawConfigs());
      }

      return { synced: true, expiredCount: expired.length };
    } catch (err) {
      return {
        synced: false,
        expiredCount: 0,
        error:
          err instanceof Error
            ? err.message
            : "Tidak dapat terhubung ke server.",
      };
    }
  },

  apiDeleteHistory: async (id: string): Promise<boolean> => {
    return withApiFallback(
      async () => {
        await apiClient.delete(`/api/v1/riwayat-penomoran/${id}`);
        return true;
      },
      () => {
        const history = getHistory();
        saveHistory(history.filter((item: NumberHistory) => item.id !== id));
        return true;
      }
    );
  },
};

