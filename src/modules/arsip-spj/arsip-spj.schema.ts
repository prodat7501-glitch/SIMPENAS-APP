import { z } from "zod";

export const MAX_ARSIP_SPJ_SIZE_MB = 2;

export const arsipSpjSchema = z.object({
  id: z.string(),
  notaDinasId: z.string().min(1),
  namaFile: z.string().min(1),
  ukuranFile: z.number().nonnegative(),
  tipeFile: z.literal("application/pdf"),
  diunggahPada: z.string(),
  diunggahOleh: z.string().min(1),
  driveFileId: z.string().optional(),
  urlFile: z.string().optional(),
  downloadUrl: z.string().optional(),
  folderName: z.string().optional(),
  nomorSpt: z.string().optional(),
  tanggalSpt: z.string().optional(),
  namaKegiatan: z.string().optional(),
  lokasiPerjalanan: z.string().optional(),
});

export type ArsipSpj = z.infer<typeof arsipSpjSchema>;

export interface ArsipSpjRecord extends ArsipSpj {
  file: Blob;
}
