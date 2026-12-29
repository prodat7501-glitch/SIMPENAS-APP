import type { ArsipSpj } from "./arsip-spj.schema";

export interface ArsipSpjRow {
  notaDinasId: string;
  nomorNotaDinas: string;
  nomorSpt: string[];
  nomorSppd: string[];
  tanggalSpt: string;
  namaKegiatan: string;
  lokasiPerjalanan: string;
  personil: string[];
  folderName: string;
  suggestedFileName: string;
  arsip?: ArsipSpj;
}

export interface UploadArsipSpjInput {
  notaDinasId: string;
  file: File;
  diunggahOleh: string;
  nomorSpt?: string;
  tanggalSpt?: string;
  namaKegiatan?: string;
  lokasiPerjalanan?: string;
  existingDriveFileId?: string;
  existingArchiveId?: string;
}
