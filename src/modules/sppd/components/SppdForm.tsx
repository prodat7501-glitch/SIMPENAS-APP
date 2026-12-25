"use client";

import { useEffect } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  CalendarDays,
  FileCheck,
  MapPin,
  Route,
  UserRound,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { DIPA } from "@/modules/dipa/dipa.schema";
import type { NotaDinas } from "@/modules/nota-dinas/nota-dinas.schema";
import type { Pegawai } from "@/modules/pegawai/pegawai.schema";
import { sortByPegawaiOrder } from "@/modules/pegawai/pegawai-order";
import { penomoranService } from "@/modules/pengaturan/penomoran.service";
import { InsertNumberPicker } from "@/components/document/InsertNumberPicker";
import type { Penandatangan } from "@/modules/penandatangan/penandatangan.schema";
import { isPenandatanganAvailable } from "@/modules/penandatangan/penandatangan.service";
import type { Spt } from "@/modules/spt/spt.schema";
import { DEFAULT_INSTANSI, TRANSPORTASI_OPTIONS } from "../sppd.constants";
import { type Sppd, type SppdFormValues, sppdSchema } from "../sppd.schema";
import type { SppdMutationPayload } from "../sppd.types";

interface SppdFormProps {
  initialValues?: Sppd | null;
  approvedSpts: Spt[];
  existingSppds: Sppd[];
  pegawais: Pegawai[];
  dipas: DIPA[];
  notaDinasItems: NotaDinas[];
  penandatangans: Penandatangan[];
  isSaving: boolean;
  onSubmit: (data: SppdMutationPayload) => void;
  onCancel: () => void;
}

const today = new Date().toISOString().split("T")[0];

const calculateDuration = (start?: string, end?: string) => {
  if (!start || !end) return 1;

  const startDate = new Date(start);
  const endDate = new Date(end);

  if (
    Number.isNaN(startDate.getTime()) ||
    Number.isNaN(endDate.getTime()) ||
    endDate < startDate
  ) {
    return 1;
  }

  const diff = endDate.getTime() - startDate.getTime();
  return Math.floor(diff / 86_400_000) + 1;
};

type Page2Signer = NonNullable<Sppd["tandaTanganHalaman2"]>[number];

const normalizePage2Signer = (item?: Partial<Page2Signer>): Page2Signer => ({
  tibaDi: item?.tibaDi ?? "",
  tanggalTiba: item?.tanggalTiba ?? "",
  berangkatDari: item?.berangkatDari ?? "",
  ke: item?.ke ?? "",
  tanggalBerangkat: item?.tanggalBerangkat ?? "",
  jabatan: item?.jabatan ?? "",
  nama: item?.nama ?? "",
  nip: item?.nip ?? "",
});

export function SppdForm({
  initialValues,
  approvedSpts,
  existingSppds,
  pegawais,
  dipas,
  notaDinasItems,
  penandatangans,
  isSaving,
  onSubmit,
  onCancel,
}: SppdFormProps) {
  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<SppdFormValues>({
    resolver: zodResolver(sppdSchema),
    defaultValues: {
      nomor: "",
      sptId: "",
      personil: [],
      maksud: "",
      transportasi: "",
      tempatBerangkat: "Limboto",
      tempatTujuan: "",
      tanggalBerangkat: today,
      tanggalKembali: today,
      lamaPerjalanan: 1,
      instansi: DEFAULT_INSTANSI,
      dipaId: "",
      penandatanganId: "",
      penandatanganSnapshot: null,
      jumlahKolomHalaman2: 6,
      spasiTtdHalaman2: 3,
      tandaTanganHalaman2: [],
      status: "Draft",
    },
  });

  const { fields: tandaTanganFields, replace: replaceTandaTangan } =
    useFieldArray({
      control,
      name: "tandaTanganHalaman2",
    });

  const selectedSptId = useWatch({ control, name: "sptId" });
  const watchNomor = useWatch({ control, name: "nomor" });
  const tanggalBerangkat = useWatch({ control, name: "tanggalBerangkat" });
  const tanggalKembali = useWatch({ control, name: "tanggalKembali" });
  const personil = useWatch({ control, name: "personil" }) ?? [];
  const selectedSpt = approvedSpts.find((item) => item.id === selectedSptId);
  const availablePersonil = (selectedSpt?.personil ?? []).filter((person) => {
    if (initialValues?.personil[0]?.pegawaiId === person.pegawaiId) return true;
    return !existingSppds.some(
      (item) =>
        item.sptId === selectedSptId &&
        item.personil.some(
          (existingPerson) => existingPerson.pegawaiId === person.pegawaiId,
        ),
    );
  });
  const sourceNota = notaDinasItems.find(
    (item) => item.id === selectedSpt?.notaDinasId,
  );
  const sourceDipa = dipas.find((item) => item.id === sourceNota?.dipaId);
  const availablePenandatangans = penandatangans.filter(
    (item) =>
      isPenandatanganAvailable(item, "SPPD", tanggalBerangkat) ||
      item.id === initialValues?.penandatanganId,
  );

  useEffect(() => {
    if (!initialValues) return;

    setValue("nomor", initialValues.nomor);
    setValue("sptId", initialValues.sptId);
    setValue("personil", initialValues.personil);
    setValue("maksud", initialValues.maksud);
    setValue("transportasi", initialValues.transportasi);
    setValue("tempatBerangkat", initialValues.tempatBerangkat);
    setValue("tempatTujuan", initialValues.tempatTujuan);
    setValue("tanggalBerangkat", initialValues.tanggalBerangkat);
    setValue("tanggalKembali", initialValues.tanggalKembali);
    setValue("lamaPerjalanan", initialValues.lamaPerjalanan);
    setValue("instansi", initialValues.instansi);
    setValue("dipaId", initialValues.dipaId);
    setValue("penandatanganId", initialValues.penandatanganId);
    setValue(
      "penandatanganSnapshot",
      initialValues.penandatanganSnapshot ?? null,
    );
    setValue("jumlahKolomHalaman2", initialValues.jumlahKolomHalaman2 ?? 6);
    setValue("spasiTtdHalaman2", initialValues.spasiTtdHalaman2 ?? 3);
    replaceTandaTangan(
      (initialValues.tandaTanganHalaman2 ?? []).map(normalizePage2Signer),
    );
  }, [initialValues, replaceTandaTangan, setValue]);

  useEffect(() => {
    const duration = calculateDuration(tanggalBerangkat, tanggalKembali);
    setValue("lamaPerjalanan", duration, { shouldValidate: true });
  }, [tanggalBerangkat, tanggalKembali, setValue]);

  useEffect(() => {
    if (initialValues || !selectedSptId || !tanggalBerangkat) return;

    const config = penomoranService
      .list()
      .find((item) => item.documentType === "SPPD");
    const date = new Date(tanggalBerangkat);
    if (!config || Number.isNaN(date.getTime())) return;

    const numbersInYear = existingSppds
      .filter(
        (item) =>
          new Date(item.tanggalBerangkat).getFullYear() === date.getFullYear(),
      )
      .map((item) => item.nomor);
    setValue("nomor", penomoranService.preview(config, date, numbersInYear), {
      shouldValidate: true,
    });
  }, [existingSppds, initialValues, selectedSptId, setValue, tanggalBerangkat]);

  const handleSptChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const sptId = event.target.value;
    const nextSpt = approvedSpts.find((item) => item.id === sptId);
    const existingSameSpt = existingSppds.find((item) => item.sptId === sptId);
    const sourceNota = notaDinasItems.find(
      (item) => item.id === nextSpt?.notaDinasId,
    );

    setValue("sptId", sptId, { shouldValidate: true });

    if (!nextSpt) {
      setValue("nomor", "", { shouldValidate: true });
      setValue("personil", [], { shouldValidate: true });
      return;
    }

    const tanggalBerangkat =
      existingSameSpt?.tanggalBerangkat ?? nextSpt.tanggalMulai;
    setValue("nomor", "", { shouldValidate: true });
    setValue("personil", [], { shouldValidate: true });
    setValue(
      "maksud",
      existingSameSpt?.maksud ?? nextSpt.untuk[0]?.text ?? "",
      {
        shouldValidate: true,
      },
    );
    setValue("transportasi", existingSameSpt?.transportasi ?? "", {
      shouldValidate: true,
    });
    setValue("tempatBerangkat", existingSameSpt?.tempatBerangkat ?? "Limboto", {
      shouldValidate: true,
    });
    setValue("tempatTujuan", existingSameSpt?.tempatTujuan ?? "", {
      shouldValidate: true,
    });
    setValue("tanggalBerangkat", tanggalBerangkat, {
      shouldValidate: true,
    });
    setValue(
      "tanggalKembali",
      existingSameSpt?.tanggalKembali ?? nextSpt.tanggalSelesai,
      {
        shouldValidate: true,
      },
    );
    setValue("instansi", existingSameSpt?.instansi ?? DEFAULT_INSTANSI, {
      shouldValidate: true,
    });
    setValue("dipaId", existingSameSpt?.dipaId ?? sourceNota?.dipaId ?? "", {
      shouldValidate: true,
    });
    setValue("penandatanganId", existingSameSpt?.penandatanganId ?? "", {
      shouldValidate: true,
    });
    setValue("jumlahKolomHalaman2", existingSameSpt?.jumlahKolomHalaman2 ?? 6, {
      shouldValidate: true,
    });
    setValue("spasiTtdHalaman2", existingSameSpt?.spasiTtdHalaman2 ?? 3, {
      shouldValidate: true,
    });
    replaceTandaTangan(
      (existingSameSpt?.tandaTanganHalaman2 ?? []).map(normalizePage2Signer),
    );
  };

  const handleJumlahTandaTanganChange = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const count = Math.max(Number(event.target.value), 1);
    const manualCount = Math.max(count - 1, 0);
    const currentTandaTangan = getValues("tandaTanganHalaman2") ?? [];
    replaceTandaTangan(
      Array.from({ length: manualCount }, (_, index) => ({
        ...normalizePage2Signer(currentTandaTangan[index]),
      })),
    );
    setValue("jumlahKolomHalaman2", count, { shouldValidate: true });
  };

  const handlePersonilChange = (
    event: React.ChangeEvent<HTMLSelectElement>,
  ) => {
    const pegawaiId = event.target.value;
    setValue("personil", pegawaiId ? [{ pegawaiId }] : [], {
      shouldValidate: true,
    });
  };

  const getPegawaiLabel = (pegawaiId: string) => {
    const pegawai = pegawais.find((item) => item.id === pegawaiId);
    return pegawai
      ? `${pegawai.nama} / NIP. ${pegawai.nip || "-"}`
      : "Personil tidak ditemukan";
  };

  return (
    <form
      onSubmit={handleSubmit((data) => {
        onSubmit({
          nomor: data.nomor,
          sptId: data.sptId,
          personil: data.personil.map((item) => ({
            pegawaiId: item.pegawaiId,
          })),
          maksud: data.maksud,
          transportasi: data.transportasi,
          tempatBerangkat: data.tempatBerangkat,
          tempatTujuan: data.tempatTujuan,
          tanggalBerangkat: data.tanggalBerangkat,
          tanggalKembali: data.tanggalKembali,
          lamaPerjalanan: Number(data.lamaPerjalanan),
          instansi: data.instansi || DEFAULT_INSTANSI,
          dipaId: data.dipaId,
          penandatanganId: data.penandatanganId,
          penandatanganSnapshot: initialValues?.penandatanganSnapshot ?? null,
          jumlahKolomHalaman2: Number(data.jumlahKolomHalaman2 ?? 6),
          spasiTtdHalaman2: Number(data.spasiTtdHalaman2 ?? 3),
          tandaTanganHalaman2: (data.tandaTanganHalaman2 ?? []).map((item) => ({
            tibaDi: item.tibaDi ?? "",
            tanggalTiba: item.tanggalTiba ?? "",
            berangkatDari: item.berangkatDari ?? "",
            ke: item.ke ?? "",
            tanggalBerangkat: item.tanggalBerangkat ?? "",
            jabatan: item.jabatan ?? "",
            nama: item.nama ?? "",
            nip: item.nip ?? "",
          })),
        });
      })}
      className="space-y-6"
    >
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-4 space-y-4 bg-card border border-border rounded-xl p-5">
          <h2 className="text-sm font-bold uppercase flex items-center gap-2 border-b border-border pb-2">
            <FileCheck className="w-4 h-4 text-primary" />
            Referensi Dokumen
          </h2>

          <div>
            <label className="block text-[10px] font-bold text-muted-foreground uppercase mb-1">
              SPT Disetujui
            </label>
            <Select
              value={selectedSptId}
              onChange={handleSptChange}
              error={!!errors.sptId}
            >
              <option value="">-- Pilih SPT --</option>
              {approvedSpts.map((spt) => (
                <option key={spt.id} value={spt.id}>
                  {spt.nomor} ({spt.personil.length} personil)
                </option>
              ))}
            </Select>
            {errors.sptId && (
              <p className="text-[10px] text-danger font-bold mt-1">
                {errors.sptId.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-[10px] font-bold text-muted-foreground uppercase mb-1">
              Nomor SPPD
            </label>
            <div className="flex gap-2">
              <Input
                {...register("nomor")}
                readOnly
                placeholder="Diterbitkan otomatis saat disimpan"
                error={!!errors.nomor}
                className="font-mono text-xs font-bold bg-muted"
              />
            </div>
            {!initialValues && (
              <InsertNumberPicker
                documentType="SPPD"
                currentNumber={watchNomor}
                onSelect={(num) => {
                  setValue("nomor", num, { shouldValidate: true });
                }}
              />
            )}
            <p className="text-[10px] text-muted-foreground font-semibold mt-1">
              Setiap personel memperoleh nomor SPPD unik. Nomor di atas adalah
              preview dan baru diterbitkan ketika SPPD berhasil disimpan.
            </p>
            {errors.nomor && (
              <p className="text-[10px] text-danger font-bold mt-1">
                {errors.nomor.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-[10px] font-bold text-muted-foreground uppercase mb-1">
              Akun DIPA
            </label>
            {sourceDipa ? (
              <>
                <input type="hidden" {...register("dipaId")} />
                <Input
                  readOnly
                  value={`${sourceDipa.kodeDipa} - ${sourceDipa.klasifikasiRincianOutput} - ${sourceDipa.akunPerjalananDinas}`}
                  className="bg-muted"
                />
                <p className="mt-1 text-[10px] text-muted-foreground">
                  Sumber anggaran diwarisi dari Nota Dinas referensi.
                </p>
              </>
            ) : (
              <Select {...register("dipaId")} error={!!errors.dipaId}>
                <option value="">-- Pilih Akun DIPA --</option>
                {dipas.map((dipa) => (
                  <option key={dipa.id} value={dipa.id}>
                    {dipa.kodeDipa} - {dipa.klasifikasiRincianOutput} -{" "}
                    {dipa.akunPerjalananDinas}
                  </option>
                ))}
              </Select>
            )}
            {errors.dipaId && (
              <p className="text-[10px] text-danger font-bold mt-1">
                {errors.dipaId.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-[10px] font-bold text-muted-foreground uppercase mb-1">
              Pejabat Penandatangan
            </label>
            <Select
              {...register("penandatanganId")}
              error={!!errors.penandatanganId}
            >
              <option value="">-- Pilih Pejabat --</option>
              {availablePenandatangans.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nama} ({item.peran})
                </option>
              ))}
            </Select>
            {errors.penandatanganId && (
              <p className="text-[10px] text-danger font-bold mt-1">
                {errors.penandatanganId.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-[10px] font-bold text-muted-foreground uppercase mb-1">
              Status Dokumen (Otomatis)
            </label>
            <Input value={initialValues?.status ?? "Draft"} readOnly />
            <p className="mt-1 text-[10px] font-semibold text-muted-foreground">
              Status diperbarui otomatis berdasarkan kelengkapan SPPD per
              personil dan pengarsipan SPJ.
            </p>
          </div>
        </div>

        <div className="xl:col-span-8 space-y-5 bg-card border border-border rounded-xl p-6">
          <h2 className="text-sm font-bold uppercase flex items-center gap-2 border-b border-border pb-2">
            <Route className="w-4 h-4 text-primary" />
            Data Perjalanan
          </h2>

          <div>
            <label className="flex items-center justify-between text-xs font-bold text-muted-foreground uppercase mb-1.5">
              <span>Maksud Perjalanan Dinas</span>
              <span className="text-[11px] font-normal normal-case text-muted-foreground">
                Otomatis dari butir &apos;Untuk&apos; pada SPT
              </span>
            </label>
            <textarea
              {...register("maksud")}
              rows={3}
              placeholder="Tuliskan maksud atau uraian perjalanan dinas secara lengkap..."
              className={cn(
                "w-full text-sm p-3.5 rounded-xl border bg-background text-foreground transition-all duration-200 resize-y leading-relaxed focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary",
                errors.maksud ? "border-danger ring-1 ring-danger" : "border-border",
              )}
            />
            {errors.maksud && (
              <p className="text-xs text-danger font-bold mt-1">
                {errors.maksud.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
            <div className="md:col-span-3">
              <label className="block text-xs font-bold text-muted-foreground uppercase mb-1">
                Transportasi
              </label>
              <Select
                {...register("transportasi")}
                error={!!errors.transportasi}
              >
                <option value="">-- Pilih Transportasi --</option>
                {TRANSPORTASI_OPTIONS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
              {errors.transportasi && (
                <p className="text-xs text-danger font-bold mt-1">
                  {errors.transportasi.message}
                </p>
              )}
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs font-bold text-muted-foreground uppercase mb-1">
                Tempat Berangkat
              </label>
              <Input
                {...register("tempatBerangkat")}
                error={!!errors.tempatBerangkat}
                leftIcon={<MapPin className="w-4 h-4" />}
                placeholder="Contoh: Limboto"
              />
              {errors.tempatBerangkat && (
                <p className="text-xs text-danger font-bold mt-1">
                  {errors.tempatBerangkat.message}
                </p>
              )}
            </div>
            <div className="md:col-span-5">
              <label className="block text-xs font-bold text-muted-foreground uppercase mb-1">
                Wilayah / Tempat Tujuan
              </label>
              <Input
                {...register("tempatTujuan")}
                error={!!errors.tempatTujuan}
                leftIcon={<MapPin className="w-4 h-4" />}
                placeholder="Contoh: Kantor KPU RI, Jakarta Pusat"
              />
              {errors.tempatTujuan && (
                <p className="text-xs text-danger font-bold mt-1">
                  {errors.tempatTujuan.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
            <div className="md:col-span-5">
              <label className="block text-xs font-bold text-muted-foreground uppercase mb-1">
                Tanggal Berangkat
              </label>
              <Input
                type="date"
                {...register("tanggalBerangkat")}
                error={!!errors.tanggalBerangkat}
              />
              {errors.tanggalBerangkat && (
                <p className="text-xs text-danger font-bold mt-1">
                  {errors.tanggalBerangkat.message}
                </p>
              )}
            </div>
            <div className="md:col-span-5">
              <label className="block text-xs font-bold text-muted-foreground uppercase mb-1">
                Tanggal Kembali
              </label>
              <Input
                type="date"
                {...register("tanggalKembali")}
                error={!!errors.tanggalKembali}
              />
              {errors.tanggalKembali && (
                <p className="text-xs text-danger font-bold mt-1">
                  {errors.tanggalKembali.message}
                </p>
              )}
            </div>
            <div className="md:col-span-2">
              <label
                className="block text-xs font-bold text-muted-foreground uppercase mb-1 truncate"
                title="Lama Perjalanan (Hari)"
              >
                Lama (Hari)
              </label>
              <Input
                type="number"
                {...register("lamaPerjalanan")}
                readOnly
                error={!!errors.lamaPerjalanan}
                rightIcon={<CalendarDays className="w-4 h-4" />}
                className="font-bold bg-muted text-center"
              />
              {errors.lamaPerjalanan && (
                <p className="text-xs text-danger font-bold mt-1">
                  {errors.lamaPerjalanan.message}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-muted-foreground uppercase mb-2">
              Personil dari SPT
            </label>
            <Select
              value={personil[0]?.pegawaiId ?? ""}
              onChange={handlePersonilChange}
              error={!!errors.personil}
              disabled={!selectedSpt}
            >
              <option value="">-- Pilih satu personil --</option>
              {sortByPegawaiOrder(
                availablePersonil,
                (item) => item.pegawaiId,
                pegawais,
              ).map((item) => (
                <option key={item.pegawaiId} value={item.pegawaiId}>
                  {getPegawaiLabel(item.pegawaiId)}
                </option>
              ))}
            </Select>
            <div className="mt-2 rounded-xl border border-dashed border-border p-3 text-[11px] text-muted-foreground">
              <UserRound className="mr-1 inline h-3.5 w-3.5 text-primary" />
              SPPD dibuat per orang. Jika satu SPT berisi beberapa personil,
              buat SPPD terpisah untuk masing-masing personil. Field perjalanan
              dari SPPD dengan SPT yang sama akan otomatis disamakan; operator
              cukup memilih nama/personil.
            </div>
            {errors.personil && (
              <p className="text-[10px] text-danger font-bold mt-1">
                {errors.personil.message}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Pengaturan Halaman Belakang SPPD (Romawi Riwayat Perjalanan & Visum) */}
      <div className="space-y-4 bg-card border border-border rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <Route className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold uppercase text-foreground">
                Riwayat Perjalanan &amp; Visum (Halaman Belakang / Halaman 2 SPPD)
              </h2>
              <p className="text-xs text-muted-foreground">
                Daftar rute kedatangan, keberangkatan, dan pejabat penandatangan di setiap lokasi tujuan
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            <div className="flex items-center gap-2 bg-muted/50 px-3 py-1.5 rounded-lg border border-border">
              <label className="text-xs font-bold text-muted-foreground uppercase whitespace-nowrap">
                Jumlah Romawi:
              </label>
              <Input
                type="number"
                min={1}
                max={10}
                {...register("jumlahKolomHalaman2")}
                onChange={handleJumlahTandaTanganChange}
                className="w-16 h-8 font-bold text-center bg-background"
              />
            </div>
            <div
              className="flex items-center gap-2 bg-muted/50 px-3 py-1.5 rounded-lg border border-border"
              title="Jarak spasi baris/enter tanda tangan (1 sampai 5 enter)"
            >
              <label className="text-xs font-bold text-muted-foreground uppercase whitespace-nowrap">
                Jarak TTD:
              </label>
              <Input
                type="number"
                min={1}
                max={5}
                {...register("spasiTtdHalaman2")}
                className="w-14 h-8 font-bold text-center bg-background"
              />
              <span className="text-xs text-muted-foreground font-semibold">Enter</span>
            </div>
          </div>
        </div>

        {tandaTanganFields.length === 0 ? (
          <p className="text-xs text-muted-foreground italic py-3 text-center">
            Tidak ada kolom Romawi manual. (Romawi I dan Romawi akhir diisi otomatis oleh PPK SPPD).
          </p>
        ) : (
          <div className="space-y-4">
            {tandaTanganFields.map((field, index) => (
              <div
                key={field.id}
                className="space-y-4 rounded-xl border border-border bg-background p-4 shadow-sm"
              >
                <div className="flex items-center justify-between border-b border-border pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-md text-xs font-black uppercase bg-primary text-primary-foreground tracking-wide">
                      Romawi {index + 2}
                    </span>
                    <span className="text-xs font-semibold text-foreground">
                      Riwayat &amp; Pengesahan di Tempat Tujuan
                    </span>
                  </div>
                </div>

                {/* Sub-card: Riwayat Perjalanan */}
                <div className="space-y-3 rounded-xl border border-dashed border-border p-4 bg-card/60">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-primary" />
                    Riwayat Perjalanan
                  </p>

                  {/* Baris 1: Tiba di & Tanggal Tiba */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
                    <div className="md:col-span-8">
                      <label className="block text-xs font-semibold text-muted-foreground mb-1">
                        Tiba di (Lokasi / Tempat Tujuan)
                      </label>
                      <Input
                        placeholder="Contoh: Kantor KPU RI, Jakarta Pusat"
                        {...register(`tandaTanganHalaman2.${index}.tibaDi`)}
                        leftIcon={<MapPin className="w-4 h-4 text-muted-foreground" />}
                      />
                    </div>
                    <div className="md:col-span-4">
                      <label className="block text-xs font-semibold text-muted-foreground mb-1">
                        Tanggal Tiba
                      </label>
                      <Input
                        type="date"
                        {...register(`tandaTanganHalaman2.${index}.tanggalTiba`)}
                      />
                    </div>
                  </div>

                  {/* Baris 2: Berangkat dari, Ke, & Tanggal Berangkat */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
                    <div className="md:col-span-4">
                      <label className="block text-xs font-semibold text-muted-foreground mb-1">
                        Berangkat dari
                      </label>
                      <Input
                        placeholder="Contoh: KPU RI, Jakarta Pusat"
                        {...register(`tandaTanganHalaman2.${index}.berangkatDari`)}
                        leftIcon={<MapPin className="w-4 h-4 text-muted-foreground" />}
                      />
                    </div>
                    <div className="md:col-span-5">
                      <label className="block text-xs font-semibold text-muted-foreground mb-1">
                        Ke (Tujuan Berikutnya / Kembali ke)
                      </label>
                      <Input
                        placeholder="Contoh: KPU Kabupaten Gorontalo"
                        {...register(`tandaTanganHalaman2.${index}.ke`)}
                        leftIcon={<MapPin className="w-4 h-4 text-muted-foreground" />}
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-xs font-semibold text-muted-foreground mb-1">
                        Tanggal Berangkat
                      </label>
                      <Input
                        type="date"
                        {...register(`tandaTanganHalaman2.${index}.tanggalBerangkat`)}
                      />
                    </div>
                  </div>

                  <p className="text-[11px] text-muted-foreground leading-normal">
                    * Jika field &ldquo;Tiba di&rdquo; dikosongkan, sistem cetak otomatis memakai tujuan utama atau nilai &ldquo;Ke&rdquo; dari Romawi sebelumnya.
                  </p>
                </div>

                {/* Sub-card: Penandatangan Tujuan */}
                <div className="space-y-3 rounded-xl border border-dashed border-border p-4 bg-card/60">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <UserRound className="w-3.5 h-3.5 text-primary" />
                    Pejabat Penandatangan di Tempat Tujuan (Visum)
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-muted-foreground mb-1">
                        Jabatan Penandatangan
                      </label>
                      <Input
                        placeholder="Contoh: Kepala Bagian Umum"
                        {...register(`tandaTanganHalaman2.${index}.jabatan`)}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-muted-foreground mb-1">
                        Nama Penandatangan
                      </label>
                      <Input
                        placeholder="Nama lengkap pejabat tujuan"
                        {...register(`tandaTanganHalaman2.${index}.nama`)}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-muted-foreground mb-1">
                        NIP Penandatangan
                      </label>
                      <Input
                        placeholder="NIP pejabat (jika ada)"
                        {...register(`tandaTanganHalaman2.${index}.nip`)}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="rounded-xl bg-muted/60 border border-border/80 p-3.5 text-xs text-muted-foreground leading-relaxed">
          <p className="font-bold text-foreground mb-1">Catatan Halaman Belakang (SPPD Halaman 2):</p>
          Romawi I dan Romawi akhir otomatis memakai Pejabat Pembuat Komitmen (PPK) SPPD. Romawi II dan seterusnya diisi manual untuk riwayat perjalanan &amp; pengesahan visum di lokasi tujuan; jika dikosongkan, kolom pada dokumen cetak tetap disediakan kosong untuk stempel basah manual di lapangan.
        </div>
      </div>

      <div className="sticky bottom-0 z-10 flex justify-end gap-2 pt-4 pb-1 border-t border-border bg-card">
        <Button
          type="button"
          variant="ghost"
          onClick={onCancel}
          disabled={isSaving}
        >
          Batal
        </Button>
        <Button type="submit" disabled={isSaving}>
          {isSaving
            ? "Menyimpan..."
            : initialValues
              ? "Simpan Perubahan"
              : "Simpan SPPD"}
        </Button>
      </div>
    </form>
  );
}
