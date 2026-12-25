const AVATAR_STORAGE_KEY = "espinas_profile_avatars";

export const MAX_AVATAR_BYTES = 500 * 1024; // 500 KB
export const ALLOWED_AVATAR_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/pjpeg",
  "image/png",
  "image/webp",
]);

const ALLOWED_AVATAR_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "jfif",
  "png",
  "webp",
]);

type AvatarMap = Record<string, string>;

const readAvatarMap = (): AvatarMap => {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(AVATAR_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as AvatarMap) : {};
  } catch {
    return {};
  }
};

const writeAvatarMap = (map: AvatarMap) => {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(AVATAR_STORAGE_KEY, JSON.stringify(map));
  } catch (err) {
    console.warn("Gagal menyimpan foto profil ke penyimpanan lokal:", err);
  }
};

export const getStoredAvatar = (
  userId?: string,
  pegawaiId?: string,
): string | undefined => {
  const map = readAvatarMap();
  if (userId && map[userId]) return map[userId];
  if (pegawaiId && map[`peg:${pegawaiId}`]) return map[`peg:${pegawaiId}`];
  return undefined;
};

export const saveStoredAvatar = (
  userId: string,
  avatarDataUrl: string,
  pegawaiId?: string,
) => {
  const map = readAvatarMap();
  map[userId] = avatarDataUrl;
  if (pegawaiId) {
    map[`peg:${pegawaiId}`] = avatarDataUrl;
  }
  writeAvatarMap(map);
};

export const removeStoredAvatar = (userId: string, pegawaiId?: string) => {
  const map = readAvatarMap();
  delete map[userId];
  if (pegawaiId) {
    delete map[`peg:${pegawaiId}`];
  }
  writeAvatarMap(map);
};

export const validateAvatarFile = (file: File): string | null => {
  const mime = (file.type || "").toLowerCase().trim();
  const ext = (file.name.split(".").pop() || "").toLowerCase().trim();
  const isAllowedType =
    (mime && ALLOWED_AVATAR_TYPES.has(mime)) ||
    ALLOWED_AVATAR_EXTENSIONS.has(ext);
  if (!isAllowedType) {
    return "Format foto harus JPG, JPEG, PNG, atau WebP.";
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return "Ukuran foto maksimal 500 KB. Silakan kompres atau pilih foto lain.";
  }
  return null;
};

/**
 * Resize & center-crop gambar ke kotak 320x320 px agar tajam di avatar
 * dan tetap ringan di penyimpanan browser maupun API.
 */
export const processAvatarFile = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const validationError = validateAvatarFile(file);
    if (validationError) {
      reject(new Error(validationError));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca berkas foto."));
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const img = new Image();
      img.onerror = () =>
        reject(new Error("Berkas gambar tidak valid atau rusak."));
      img.onload = () => {
        try {
          const targetSize = 320;
          const canvas = document.createElement("canvas");
          canvas.width = targetSize;
          canvas.height = targetSize;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(dataUrl);
            return;
          }

          // Center-crop ke persegi
          const side = Math.min(img.naturalWidth, img.naturalHeight);
          const sx = Math.max(0, (img.naturalWidth - side) / 2);
          const sy = Math.max(0, (img.naturalHeight - side) / 2);

          ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);
          const optimized = canvas.toDataURL("image/jpeg", 0.85);
          resolve(optimized);
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
