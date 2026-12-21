import { z } from "zod";

export const unitKerjaSchema = z.object({
  id: z.string().optional(),
  kode: z.string().trim().optional().default(""),
  nama: z.string().min(3, "Nama minimal 3 karakter"),
});

export type UnitKerja = z.infer<typeof unitKerjaSchema>;
