const UPPER_ACRONYMS = new Set([
  "KPU",
  "RI",
  "PPK",
  "PPS",
  "KPPS",
  "ASN",
  "PNS",
  "PPPK",
  "NIP",
  "NIK",
  "SPJ",
  "SPT",
  "SPPD",
  "SPBY",
  "DIPA",
  "SBM",
  "KPA",
  "TI",
  "IT",
  "SDM",
  "PLT",
  "PLH",
  "APBN",
  "APBD",
  "SOP",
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
]);

const LOWER_CONJUNCTIONS = new Set([
  "dan",
  "atau",
  "di",
  "ke",
  "dari",
  "yang",
  "pada",
  "untuk",
]);

const formatWordProper = (word: string, isFirstWord: boolean): string => {
  if (!word) return "";

  // Pertahankan tanda hubung dan garis miring (contoh: Penata-I / IV/a)
  if (word.includes("/") || word.includes("-")) {
    const sep = word.includes("/") ? "/" : "-";
    return word
      .split(sep)
      .map((part, idx) => {
        if (!part) return "";
        const upperPart = part.toUpperCase();
        if (UPPER_ACRONYMS.has(upperPart)) return upperPart;
        if (sep === "/" && /^[a-e]$/i.test(part)) return part.toLowerCase();
        return formatWordProper(part, isFirstWord && idx === 0);
      })
      .join(sep);
  }

  // Ambil tanda baca pembungkus (misal kurung atau koma)
  const match = word.match(/^([^A-Za-z0-9]*)([A-Za-z0-9.]+)([^A-Za-z0-9]*)$/);
  if (!match) return word;
  const [, prefix, core, suffix] = match;

  const coreClean = core.replace(/\.+$/, "");
  const coreUpper = coreClean.toUpperCase();
  const coreLower = coreClean.toLowerCase();

  if (UPPER_ACRONYMS.has(coreUpper)) {
    return `${prefix}${coreUpper}${core.slice(coreClean.length)}${suffix}`;
  }

  if (!isFirstWord && LOWER_CONJUNCTIONS.has(coreLower)) {
    return `${prefix}${coreLower}${core.slice(coreClean.length)}${suffix}`;
  }

  const formatted =
    core.charAt(0).toUpperCase() + core.slice(1).toLowerCase();
  return `${prefix}${formatted}${suffix}`;
};

/**
 * Format Proper Case (Huruf Kapital di Depan Kata) untuk Jabatan, Pangkat, dll.
 * Mempertahankan singkatan resmi (KPU, PPK, ASN, PPPK, angka Romawi, dsb.).
 */
export const toProperCase = (value: string | null | undefined): string => {
  const cleaned = String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "";

  return cleaned
    .split(" ")
    .map((word, index) => formatWordProper(word, index === 0))
    .join(" ");
};

/**
 * Format UPPER TEXT (Huruf Besar Semua) khusus untuk Nama Lengkap.
 */
export const toUpperText = (value: string | null | undefined): string =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();

/**
 * Membersihkan input NIP menjadi hanya angka dan dibatasi maksimal 18 digit.
 */
export const sanitizeNip18 = (value: string | null | undefined): string =>
  String(value ?? "")
    .replace(/\D/g, "")
    .slice(0, 18);
