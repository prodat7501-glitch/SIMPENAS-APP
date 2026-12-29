"use client";

import React, { useEffect } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AutoResizeTextarea } from "@/components/ui/auto-resize-textarea";
import { Select } from "@/components/ui/select";
import { Spt, sptSchema } from "../spt.schema";
import { Pegawai } from "@/modules/pegawai/pegawai.schema";
import {
  isPegawaiKomisioner as checkIsPegawaiKomisioner,
  sortByPegawaiOrder,
} from "@/modules/pegawai/pegawai-order";
import { InsertNumberPicker } from "@/components/document/InsertNumberPicker";
import { Penandatangan } from "@/modules/penandatangan/penandatangan.schema";
import { Trash2, FileText, User, Hash, PlusCircle, FileCheck, History, RotateCcw } from "lucide-react";
import {
  DEFAULT_SPT_DASAR,
  DEFAULT_SPT_MENIMBANG,
  type SptLastTextPreset,
} from "../spt-last-text.service";
import { z } from "zod";
import type { NotaDinas } from "@/modules/nota-dinas/nota-dinas.schema";
import {
  createPenandatanganSnapshot,
  isKetuaKpuSigner,
  isPenandatanganAvailable,
  isSekretarisSigner,
} from "@/modules/penandatangan/penandatangan.service";
import { useJabatan } from "@/modules/jabatan/useJabatan";
import { useConfirm } from "@/components/ui/confirm-dialog";

type JenisPersonilSpt = "Sekretariat" | "Komisioner";
type SubmitAction = "save" | "saveAndNextKomisioner";

interface SptFormProps {
  initialValues?: Spt | null;
  existingSpts: Spt[];
  notaDinasItems: NotaDinas[];
  pegawais: Pegawai[];
  penandatangans: Penandatangan[];
  lastTextPreset?: SptLastTextPreset | null;
  onSubmit: (data: Omit<Spt, "id">, options?: { keepOpen?: boolean }) => void;
  onCancel: () => void;
  onGenerateNomor: (date: string) => Promise<string>;
  onNumberReserved: (number: string) => void;
  resetNumberKey?: number;
}

export function SptForm({
  initialValues,
  existingSpts,
  notaDinasItems,
  pegawais,
  penandatangans,
  lastTextPreset,
  onSubmit,
  onCancel,
  onGenerateNomor,
  onNumberReserved,
  resetNumberKey,
}: SptFormProps) {
  const { items: jabatans } = useJabatan();
  const { alert: showAlert } = useConfirm();
  const [jenisPersonilSpt, setJenisPersonilSpt] =
    React.useState<JenisPersonilSpt>("Sekretariat");
  const [submitAction, setSubmitAction] = React.useState<SubmitAction>("save");
  const [numberError, setNumberError] = React.useState("");
  const [isTakingNumber, setIsTakingNumber] = React.useState(false);
  const [appliedPresetSource, setAppliedPresetSource] = React.useState<
    string | null
  >(() =>
    !initialValues && lastTextPreset
      ? lastTextPreset.sptNomor || lastTextPreset.tanggal || "SPT terakhir"
      : null,
  );
  const autoAppliedPresetRef = React.useRef<boolean>(
    Boolean(!initialValues && lastTextPreset),
  );
  const {
    register,
    handleSubmit,
    control,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof sptSchema>>({
    resolver: zodResolver(sptSchema),
    defaultValues: {
      notaDinasId: "",
      nomor: "",
      tanggalMulai: new Date().toISOString().split("T")[0],
      tanggalSelesai: new Date().toISOString().split("T")[0],
      penandatanganId: "",
      penandatanganSnapshot: null,
      status: "Draft",
      menimbang:
        !initialValues && lastTextPreset?.menimbang?.length
          ? lastTextPreset.menimbang
          : DEFAULT_SPT_MENIMBANG,
      dasar:
        !initialValues && lastTextPreset?.dasar?.length
          ? lastTextPreset.dasar
          : DEFAULT_SPT_DASAR,
      untuk: [{ text: "Melaksanakan perjalanan dinas dalam rangka..." }],
      personil: [],
    },
  });

  const {
    fields: fieldsMenimbang,
    append: appendMenimbang,
    remove: removeMenimbang,
  } = useFieldArray({
    control,
    name: "menimbang",
  });

  const {
    fields: fieldsDasar,
    append: appendDasar,
    remove: removeDasar,
  } = useFieldArray({
    control,
    name: "dasar",
  });

  const {
    fields: fieldsUntuk,
    append: appendUntuk,
    remove: removeUntuk,
  } = useFieldArray({
    control,
    name: "untuk",
  });

  const watchTanggalMulai = watch("tanggalMulai");
  const watchNotaDinasId = watch("notaDinasId");
  const watchPersonil = watch("personil") ?? [];
  const watchNomor = watch("nomor");
  const selectedNotaDinas = notaDinasItems.find(
    (item) => item.id === watchNotaDinasId,
  );
  const getSignerText = (id: string) => {
    const signer = penandatangans.find((item) => item.id === id);
    return signer ? `${signer.jabatanPenandatangan} ${signer.peran}` : "";
  };
  const isPegawaiKomisioner = (pegawaiId: string) => {
    const pegawai = pegawais.find((item) => item.id === pegawaiId);
    return checkIsPegawaiKomisioner(pegawai, jabatans);
  };
  const filterPersonilByJenis = (nota: NotaDinas, jenis: JenisPersonilSpt) =>
    sortByPegawaiOrder(
      nota.lampiran.filter((lampiran) =>
        jenis === "Komisioner"
          ? isPegawaiKomisioner(lampiran.pegawaiId)
          : !isPegawaiKomisioner(lampiran.pegawaiId),
      ),
      (lampiran) => lampiran.pegawaiId,
      pegawais,
    ).map((lampiran) => ({ pegawaiId: lampiran.pegawaiId }));
  const notaHasKomisioner =
    selectedNotaDinas?.lampiran.some((lampiran) =>
      isPegawaiKomisioner(lampiran.pegawaiId),
    ) ?? false;
  const notaHasSekretariat =
    selectedNotaDinas?.lampiran.some(
      (lampiran) => !isPegawaiKomisioner(lampiran.pegawaiId),
    ) ?? false;
  const notaIsMixed = Boolean(
    selectedNotaDinas && notaHasKomisioner && notaHasSekretariat,
  );
  const isKomisionerSpt = jenisPersonilSpt === "Komisioner";
  const hasExistingSptForJenis = (
    notaDinasId: string,
    jenis: JenisPersonilSpt,
  ) =>
    existingSpts.some((item) => {
      if (item.notaDinasId !== notaDinasId || item.id === initialValues?.id) {
        return false;
      }
      const itemIsKomisioner =
        item.personil.length > 0 &&
        item.personil.some((person) => isPegawaiKomisioner(person.pegawaiId));
      return jenis === "Komisioner" ? itemIsKomisioner : !itemIsKomisioner;
    });
  const penandatanganOptions = penandatangans.filter((item) => {
    const signerText = `${item.jabatanPenandatangan} ${item.peran}`;
    const roleMatches = isKomisionerSpt
      ? isKetuaKpuSigner(signerText)
      : isSekretarisSigner(signerText);
    return (
      (roleMatches &&
        isPenandatanganAvailable(item, "SPT", watchTanggalMulai)) ||
      item.id === initialValues?.penandatanganId
    );
  });
  const canContinueToKomisionerSpt =
    !initialValues &&
    notaIsMixed &&
    jenisPersonilSpt === "Sekretariat" &&
    notaHasKomisioner &&
    Boolean(
      selectedNotaDinas?.id &&
      !hasExistingSptForJenis(selectedNotaDinas.id, "Komisioner"),
    );
  const findReusableSptText = (notaDinasId: string) =>
    existingSpts.find(
      (item) =>
        item.notaDinasId === notaDinasId &&
        item.id !== initialValues?.id &&
        item.status !== "Draft" &&
        item.menimbang.length > 0 &&
        item.dasar.length > 0 &&
        item.untuk.length > 0,
    );
  const applyReusableSptText = (notaDinasId: string) => {
    if (initialValues) return false;
    const reusable = findReusableSptText(notaDinasId);
    if (!reusable) return false;
    setValue("menimbang", reusable.menimbang, { shouldValidate: true });
    setValue("dasar", reusable.dasar, { shouldValidate: true });
    setValue("untuk", reusable.untuk, { shouldValidate: true });
    return true;
  };

  // Terapkan otomatis preset Menimbang & Dasar dari Google Sheets jika tiba setelah modal terbuka
  useEffect(() => {
    if (initialValues || !lastTextPreset || autoAppliedPresetRef.current) return;
    autoAppliedPresetRef.current = true;
    setValue("menimbang", lastTextPreset.menimbang, { shouldValidate: true });
    setValue("dasar", lastTextPreset.dasar, { shouldValidate: true });
    setAppliedPresetSource(
      lastTextPreset.sptNomor || lastTextPreset.tanggal || "SPT terakhir",
    );
  }, [initialValues, lastTextPreset, setValue]);

  // Sync initial values
  useEffect(() => {
    if (initialValues) {
      setValue("notaDinasId", initialValues.notaDinasId);
      setValue("nomor", initialValues.nomor);
      setValue("tanggalMulai", initialValues.tanggalMulai);
      setValue("tanggalSelesai", initialValues.tanggalSelesai);
      setValue("penandatanganId", initialValues.penandatanganId);
      setValue(
        "penandatanganSnapshot",
        initialValues.penandatanganSnapshot ?? null,
      );
      setValue("status", initialValues.status);
      setValue("menimbang", initialValues.menimbang);
      setValue("dasar", initialValues.dasar);
      setValue("untuk", initialValues.untuk);
      const nota = notaDinasItems.find(
        (item) => item.id === initialValues.notaDinasId,
      );
      const initialIsKomisioner =
        initialValues.personil.length > 0 &&
        initialValues.personil.some((person) =>
          isPegawaiKomisioner(person.pegawaiId),
        );
      const signerIsKetua = isKetuaKpuSigner(
        getSignerText(initialValues.penandatanganId),
      );
      const nextJenis: JenisPersonilSpt =
        initialIsKomisioner || signerIsKetua ? "Komisioner" : "Sekretariat";
      setJenisPersonilSpt(nextJenis);
      setValue(
        "personil",
        nota
          ? filterPersonilByJenis(nota, nextJenis)
          : sortByPegawaiOrder(
              initialValues.personil.filter((person) =>
                nextJenis === "Komisioner"
                  ? isPegawaiKomisioner(person.pegawaiId)
                  : !isPegawaiKomisioner(person.pegawaiId),
              ),
              (person) => person.pegawaiId,
              pegawais,
            ),
      );
    }
  }, [initialValues, notaDinasItems, setValue]);

  // Reset nomor otomatis bila server menolak karena nomor baru saja diambil operator lain
  useEffect(() => {
    if (!resetNumberKey) return;
    setValue("nomor", "", { shouldValidate: false });
    setValue("status", "Draft", { shouldValidate: false });
    setNumberError(
      "Nomor sebelumnya telah diambil oleh operator lain. Silakan klik tombol Ambil untuk mendapatkan nomor baru.",
    );
  }, [resetNumberKey, setValue]);

  // Handle Ambil Nomor (terkunci atomik di server)
  const handleAmbilNomor = async () => {
    if (watchNomor || isTakingNumber) return;
    setIsTakingNumber(true);
    setNumberError("");
    try {
      const generated = await onGenerateNomor(watchTanggalMulai);
      setValue("nomor", generated, { shouldValidate: true });
      setValue("status", "Nomor Diambil", { shouldValidate: true });
      setNumberError("");
      onNumberReserved(generated);
    } catch (error) {
      setNumberError(
        error instanceof Error
          ? error.message
          : "Nomor SPT belum dapat diambil.",
      );
    } finally {
      setIsTakingNumber(false);
    }
  };

  const handleNotaDinasChange = (notaDinasId: string) => {
    const nota = notaDinasItems.find((item) => item.id === notaDinasId);
    if (!nota) {
      setValue("notaDinasId", "", { shouldValidate: true });
      setValue("personil", [], { shouldValidate: true });
      if (!initialValues) {
        setValue("nomor", "", { shouldValidate: true });
        setValue("status", "Draft", { shouldValidate: true });
        setNumberError("");
      }
      return;
    }

    if (!initialValues) {
      setValue("nomor", "", { shouldValidate: true });
      setValue("status", "Draft", { shouldValidate: true });
      setNumberError("");
    }

    const hasSekretariat =
      nota.lampiran.some((item) => !isPegawaiKomisioner(item.pegawaiId)) ??
      false;
    const hasKomisioner =
      nota.lampiran.some((item) => isPegawaiKomisioner(item.pegawaiId)) ??
      false;

    let nextJenis: JenisPersonilSpt = "Sekretariat";
    if (!hasSekretariat && hasKomisioner) {
      nextJenis = "Komisioner";
    } else if (
      hasSekretariat &&
      hasExistingSptForJenis(notaDinasId, "Sekretariat") &&
      hasKomisioner
    ) {
      nextJenis = "Komisioner";
    } else if (hasSekretariat) {
      nextJenis = "Sekretariat";
    } else {
      nextJenis = "Komisioner";
    }

    setJenisPersonilSpt(nextJenis);
    setValue("notaDinasId", notaDinasId, { shouldValidate: true });
    setValue("personil", filterPersonilByJenis(nota, nextJenis), {
      shouldValidate: true,
    });

    const matchingSigners = penandatangans.filter((item) => {
      const signerText = `${item.jabatanPenandatangan} ${item.peran}`;
      const roleMatches =
        nextJenis === "Komisioner"
          ? isKetuaKpuSigner(signerText)
          : isSekretarisSigner(signerText);
      return (
        roleMatches && isPenandatanganAvailable(item, "SPT", watchTanggalMulai)
      );
    });

    if (matchingSigners.length > 0) {
      setValue("penandatanganId", matchingSigners[0].id || "", {
        shouldValidate: true,
      });
    }

    if (!initialValues) {
      const copiedFromExistingSpt = applyReusableSptText(notaDinasId);
      if (!copiedFromExistingSpt) {
        setValue("untuk", [{ text: nota.isi }]);
      }
    }
  };
  const handleJenisPersonilChange = (jenis: JenisPersonilSpt) => {
    if (
      !initialValues &&
      selectedNotaDinas?.id &&
      hasExistingSptForJenis(selectedNotaDinas.id, jenis)
    ) {
      return;
    }
    setJenisPersonilSpt(jenis);

    // Saat berpindah kelompok SPT baru, nomor wajib di-reset agar diambil bergantian
    if (!initialValues) {
      setValue("nomor", "", { shouldValidate: true });
      setValue("status", "Draft", { shouldValidate: true });
      setNumberError("");
    }

    if (!selectedNotaDinas) return;

    setValue("personil", filterPersonilByJenis(selectedNotaDinas, jenis), {
      shouldValidate: true,
    });
    if (selectedNotaDinas.id) {
      applyReusableSptText(selectedNotaDinas.id);
    }

    const matchingSigners = penandatangans.filter((item) => {
      const signerText = `${item.jabatanPenandatangan} ${item.peran}`;
      const roleMatches =
        jenis === "Komisioner"
          ? isKetuaKpuSigner(signerText)
          : isSekretarisSigner(signerText);
      return (
        roleMatches && isPenandatanganAvailable(item, "SPT", watchTanggalMulai)
      );
    });

    if (matchingSigners.length > 0) {
      setValue("penandatanganId", matchingSigners[0].id || "", {
        shouldValidate: true,
      });
    } else {
      setValue("penandatanganId", "", { shouldValidate: true });
    }
  };

  return (
    <form
      onSubmit={handleSubmit((data) => {
        const rest = data;
        const signerText = getSignerText(rest.penandatanganId);
        if (isKomisionerSpt && !isKetuaKpuSigner(signerText)) {
          void showAlert({
            title: "Pejabat Penandatangan Tidak Sesuai",
            message: "SPT yang memuat personel Komisioner KPU wajib ditandatangani oleh Ketua KPU.",
            variant: "warning",
            confirmText: "Mengerti",
          });
          return;
        }
        if (!isKomisionerSpt && !isSekretarisSigner(signerText)) {
          void showAlert({
            title: "Pejabat Penandatangan Tidak Sesuai",
            message: "SPT Sekretariat wajib ditandatangani oleh Sekretaris / PLT Sekretaris / PLH Sekretaris KPU.",
            variant: "warning",
            confirmText: "Mengerti",
          });
          return;
        }
        const strictlyFilteredPersonil = (rest.personil || [])
          .map((p) => ({ pegawaiId: p.pegawaiId || "" }))
          .filter((p) =>
            isKomisionerSpt
              ? isPegawaiKomisioner(p.pegawaiId)
              : !isPegawaiKomisioner(p.pegawaiId),
          );

        if (strictlyFilteredPersonil.length === 0) {
          void showAlert({
            title: "Personil Tidak Ditemukan",
            message: `Tidak ada personil ${jenisPersonilSpt} dalam Nota Dinas ini.`,
            variant: "warning",
            confirmText: "Mengerti",
          });
          return;
        }

        if (!rest.nomor || !rest.nomor.trim()) {
          void showAlert({
            title: "Nomor SPT Belum Diambil",
            message: "Nomor SPT wajib diambil terlebih dahulu. Silakan klik tombol 'Ambil' di samping kolom Nomor SPT.",
            variant: "warning",
            confirmText: "Mengerti",
          });
          return;
        }

        const isDuplicateNomor = existingSpts.some(
          (item) =>
            item.id !== initialValues?.id &&
            item.nomor.trim().toLowerCase() === rest.nomor.trim().toLowerCase(),
        );
        if (isDuplicateNomor) {
          void showAlert({
            title: "Nomor SPT Sudah Terpakai",
            message: `Nomor SPT "${rest.nomor}" sudah digunakan pada dokumen lain. Pengambilan nomor SPT Komisioner dan SPT Sekretariat wajib dilakukan masing-masing secara bergantian (tidak boleh 1 nomor bersama). Silakan klik tombol Ambil untuk mendapatkan nomor baru.`,
            variant: "warning",
            confirmText: "Mengerti",
          });
          return;
        }

        const chosenSigner = penandatangans.find(
          (p) => p.id === rest.penandatanganId,
        );
        const snapshot =
          initialValues?.penandatanganSnapshot ??
          (chosenSigner
            ? createPenandatanganSnapshot(
                chosenSigner,
                "SPT",
                rest.tanggalMulai,
                true,
              )
            : null);

        onSubmit(
          {
            ...rest,
            penandatanganSnapshot: snapshot,
            status: rest.status || "Draft",
            menimbang: (rest.menimbang || []).map((m) => ({
              text: m.text || "",
            })),
            dasar: (rest.dasar || []).map((d) => ({ text: d.text || "" })),
            untuk: (rest.untuk || []).map((u) => ({ text: u.text || "" })),
            personil: strictlyFilteredPersonil,
          },
          { keepOpen: submitAction === "saveAndNextKomisioner" },
        );
        if (submitAction === "saveAndNextKomisioner" && selectedNotaDinas) {
          handleJenisPersonilChange("Komisioner");
          setValue("nomor", "", { shouldValidate: true });
          setValue("status", "Draft", { shouldValidate: true });
          const ketuaSigners = penandatangans.filter((item) => {
            const signerText = `${item.jabatanPenandatangan} ${item.peran}`;
            return (
              isKetuaKpuSigner(signerText) &&
              isPenandatanganAvailable(item, "SPT", rest.tanggalMulai)
            );
          });
          if (ketuaSigners.length > 0) {
            setValue("penandatanganId", ketuaSigners[0].id || "", {
              shouldValidate: true,
            });
          }
          setSubmitAction("save");
        }
      })}
      className="space-y-6"
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Header Information */}
        <div className="lg:col-span-1 space-y-4 bg-card p-5 border border-border rounded-xl">
          <h2 className="text-sm font-bold text-foreground uppercase border-b border-border pb-2 flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-primary" /> Informasi Header
          </h2>

          <div>
            <label className="block text-[10px] font-bold text-muted-foreground uppercase mb-1">
              Referensi Nota Dinas
            </label>
            <Select
              value={watchNotaDinasId}
              onChange={(event) => handleNotaDinasChange(event.target.value)}
              error={!!errors.notaDinasId}
              disabled={initialValues?.status === "Disetujui"}
            >
              <option value="">-- Pilih Nota Dinas Disetujui --</option>
              {notaDinasItems.map((nota) => (
                <option key={nota.id} value={nota.id}>
                  {nota.nomor} — {nota.perihal}
                </option>
              ))}
            </Select>
            {errors.notaDinasId && (
              <p className="text-[10px] text-danger font-bold mt-1">
                {errors.notaDinasId.message}
              </p>
            )}
          </div>

          {/* Pemisah Kelompok SPT: Komisioner vs Sekretariat */}
          <div className="p-3 rounded-xl border border-primary/20 bg-primary/5 space-y-2">
            <label className="block text-[10px] font-bold text-primary uppercase">
              Kelompok SPT Terpisah <span className="text-danger">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleJenisPersonilChange("Sekretariat")}
                disabled={Boolean(
                  !initialValues &&
                    selectedNotaDinas?.id &&
                    hasExistingSptForJenis(selectedNotaDinas.id, "Sekretariat"),
                )}
                className={`py-2 px-2.5 rounded-lg text-xs font-bold transition-all text-center border cursor-pointer ${
                  jenisPersonilSpt === "Sekretariat"
                    ? "bg-primary text-primary-foreground border-primary shadow-xs"
                    : "bg-card text-muted-foreground border-border hover:bg-muted/50 disabled:opacity-40 disabled:cursor-not-allowed"
                }`}
              >
                SPT Sekretariat
                <span className="block text-[9px] font-normal opacity-80">
                  (TTD: Sekretaris KPU)
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleJenisPersonilChange("Komisioner")}
                disabled={Boolean(
                  !initialValues &&
                    selectedNotaDinas?.id &&
                    hasExistingSptForJenis(selectedNotaDinas.id, "Komisioner"),
                )}
                className={`py-2 px-2.5 rounded-lg text-xs font-bold transition-all text-center border cursor-pointer ${
                  jenisPersonilSpt === "Komisioner"
                    ? "bg-primary text-primary-foreground border-primary shadow-xs"
                    : "bg-card text-muted-foreground border-border hover:bg-muted/50 disabled:opacity-40 disabled:cursor-not-allowed"
                }`}
              >
                SPT Komisioner
                <span className="block text-[9px] font-normal opacity-80">
                  (TTD: Ketua KPU)
                </span>
              </button>
            </div>
            <div className="rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 p-2.5 text-[11px] text-blue-900 dark:text-blue-200 space-y-1">
              <p className="font-bold flex items-center gap-1.5 text-xs text-blue-950 dark:text-blue-100">
                <FileCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                Pemisahan Dokumen & Pengambilan Nomor Mandiri
              </p>
              <p className="text-[10.5px] leading-relaxed text-blue-800 dark:text-blue-300">
                SPT Komisioner dan SPT Sekretariat diproses terpisah. Pengambilan nomor <strong>wajib dilakukan masing-masing</strong> secara bergantian menggunakan tombol <strong>Ambil</strong> (tidak dapat menggunakan 1 nomor untuk kedua dokumen).
              </p>
            </div>
            {notaIsMixed && (
              <p className="text-[10px] text-amber-600 font-medium leading-tight">
                Nota Dinas ini memuat Komisioner & Sekretariat. Sistem memisahkan SPT dan penandatangan sesuai regulasi (Ketua KPU untuk Komisioner, Sekretaris untuk Sekretariat).
              </p>
            )}
          </div>

          <div>
            <label className="block text-[10px] font-bold text-muted-foreground uppercase mb-1">
              Nomor SPT
            </label>
            <div className="flex gap-1.5">
              <Input
                {...register("nomor")}
                placeholder="Klik Ambil Nomor ->"
                error={!!errors.nomor}
                readOnly
                className="bg-muted text-xs font-mono font-bold"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleAmbilNomor()}
                disabled={Boolean(watchNomor) || isTakingNumber}
                className="px-2.5 flex items-center gap-1 cursor-pointer whitespace-nowrap text-xs"
                title="Ambil nomor SPT"
              >
                <Hash className="w-3.5 h-3.5" />{" "}
                {isTakingNumber ? "Mengambil..." : "Ambil"}
              </Button>
            </div>
            {!initialValues && (
              <InsertNumberPicker
                documentType="SPT"
                currentNumber={watchNomor}
                onSelect={(num, bookingDate) => {
                  setValue("nomor", num, { shouldValidate: true });
                  setValue("status", "Nomor Diambil");
                  if (bookingDate) {
                    setValue("tanggalMulai", bookingDate, {
                      shouldValidate: true,
                    });
                  }
                  setNumberError("");
                }}
              />
            )}
            {!watchNomor && (
              <p className="text-[10px] text-muted-foreground mt-1 font-medium">
                Setiap SPT wajib memiliki nomor unik. Klik tombol <strong>Ambil</strong> untuk mendapatkan nomor berurutan.
              </p>
            )}
            {errors.nomor && (
              <p className="text-[10px] text-danger font-bold mt-1">
                {errors.nomor.message}
              </p>
            )}
            {numberError && (
              <p className="mt-1 text-[10px] font-bold text-danger">
                {numberError}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-muted-foreground uppercase mb-1">
                Tanggal Mulai
              </label>
              <Input
                type="date"
                {...register("tanggalMulai")}
                error={!!errors.tanggalMulai}
              />
              {errors.tanggalMulai && (
                <p className="text-[10px] text-danger font-bold mt-1">
                  {errors.tanggalMulai.message}
                </p>
              )}
            </div>
            <div>
              <label className="block text-[10px] font-bold text-muted-foreground uppercase mb-1">
                Tanggal Selesai
              </label>
              <Input
                type="date"
                {...register("tanggalSelesai")}
                error={!!errors.tanggalSelesai}
              />
              {errors.tanggalSelesai && (
                <p className="text-[10px] text-danger font-bold mt-1">
                  {errors.tanggalSelesai.message}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-muted-foreground uppercase mb-1">
              Pejabat Penandatangan {isKomisionerSpt ? "(Wajib Ketua KPU)" : "(Wajib Sekretaris KPU)"}{" "}
              <span className="text-danger">*</span>
            </label>
            <Select
              {...register("penandatanganId")}
              error={!!errors.penandatanganId}
            >
              <option value="">
                {isKomisionerSpt
                  ? "-- Pilih Ketua KPU --"
                  : "-- Pilih Sekretaris / PLT / PLH Sekretaris --"}
              </option>
              {penandatanganOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nama} ({p.jabatanPenandatangan || p.peran})
                </option>
              ))}
            </Select>
            {penandatanganOptions.length === 0 && (
              <p className="text-[10px] text-warning font-bold mt-1">
                Belum ada pejabat penandatangan yang sesuai aturan. Tambahkan di
                Master Pejabat Penandatangan.
              </p>
            )}
            {errors.penandatanganId && (
              <p className="text-[10px] text-danger font-bold mt-1">
                {errors.penandatanganId.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-[10px] font-bold text-muted-foreground uppercase mb-1">
              Status
            </label>
            <Select {...register("status")}>
              <option value="Draft">Draft</option>
              <option value="Nomor Diambil">Nomor Diambil</option>
              <option value="Menunggu Approval">Kirim untuk Approval</option>
              {initialValues?.status === "Perlu Revisi" && (
                <option value="Perlu Revisi">Perlu Revisi</option>
              )}
              {initialValues?.status === "Disetujui" && (
                <option value="Disetujui">Disetujui</option>
              )}
            </Select>
            <p className="text-[10px] text-muted-foreground mt-1 font-medium">
              Approval SPT (baik Komisioner maupun Sekretariat) diproses oleh Kasubbag pembuat Nota Dinas.
            </p>
          </div>
        </div>

        {/* Right Column: Dynamic Lists (Menimbang, Dasar, Untuk, Personil) */}
        <div className="lg:col-span-2 space-y-6">
          {!initialValues && lastTextPreset && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-2.5 text-[11px] text-emerald-950">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  {appliedPresetSource ? (
                    <>
                      <b>Menimbang &amp; Dasar</b> otomatis diisi dari SPT
                      terakhir Anda (<b>{appliedPresetSource}</b>). Tetap bisa
                      diubah sesuai kebutuhan kegiatan ini.
                    </>
                  ) : (
                    <>
                      Tersedia kalimat <b>Menimbang &amp; Dasar</b> dari SPT
                      terakhir Anda.
                    </>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setValue("menimbang", lastTextPreset.menimbang, {
                      shouldValidate: true,
                    });
                    setValue("dasar", lastTextPreset.dasar, {
                      shouldValidate: true,
                    });
                    setAppliedPresetSource(
                      lastTextPreset.sptNomor ||
                        lastTextPreset.tanggal ||
                        "SPT terakhir",
                    );
                  }}
                  className="h-7 border-emerald-300 bg-white px-2 text-[10px] font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  <History className="mr-1 h-3 w-3" /> Pakai Terakhir
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setValue("menimbang", DEFAULT_SPT_MENIMBANG, {
                      shouldValidate: true,
                    });
                    setValue("dasar", DEFAULT_SPT_DASAR, {
                      shouldValidate: true,
                    });
                    setAppliedPresetSource(null);
                  }}
                  className="h-7 bg-white px-2 text-[10px] font-semibold text-muted-foreground"
                >
                  <RotateCcw className="mr-1 h-3 w-3" /> Default
                </Button>
              </div>
            </div>
          )}

          {/* Section: Menimbang */}
          <div className="bg-card p-5 border border-border rounded-xl space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-1.5">
              <h2 className="text-xs font-bold text-foreground uppercase">
                I. Menimbang (Pertimbangan)
              </h2>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => appendMenimbang({ text: "" })}
                className="h-7 px-2 flex items-center gap-1 cursor-pointer text-[10px]"
              >
                <PlusCircle className="w-3 h-3" /> Tambah Butir
              </Button>
            </div>
            {errors.menimbang && (
              <p className="text-[10px] text-danger font-bold">
                {errors.menimbang.message}
              </p>
            )}
            <div className="space-y-2">
              {fieldsMenimbang.map((field, idx) => (
                <div key={field.id} className="flex items-start gap-2">
                  <span className="pt-3 text-xs font-bold text-muted-foreground">
                    {idx + 1}.
                  </span>
                  <AutoResizeTextarea
                    placeholder="Butir Pertimbangan..."
                    {...register(`menimbang.${idx}.text` as const)}
                    error={!!errors.menimbang?.[idx]?.text}
                    className="flex-1 text-xs"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeMenimbang(idx)}
                    className="mt-1.5 h-8 w-8 text-danger hover:bg-danger/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          {/* Section: Dasar */}
          <div className="bg-card p-5 border border-border rounded-xl space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-1.5">
              <h2 className="text-xs font-bold text-foreground uppercase">
                II. Dasar (Landasan Hukum)
              </h2>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => appendDasar({ text: "" })}
                className="h-7 px-2 flex items-center gap-1 cursor-pointer text-[10px]"
              >
                <PlusCircle className="w-3 h-3" /> Tambah Butir
              </Button>
            </div>
            {errors.dasar && (
              <p className="text-[10px] text-danger font-bold">
                {errors.dasar.message}
              </p>
            )}
            <div className="space-y-2">
              {fieldsDasar.map((field, idx) => (
                <div key={field.id} className="flex items-start gap-2">
                  <span className="pt-3 text-xs font-bold text-muted-foreground">
                    {idx + 1}.
                  </span>
                  <AutoResizeTextarea
                    placeholder="Butir Landasan Hukum..."
                    {...register(`dasar.${idx}.text` as const)}
                    error={!!errors.dasar?.[idx]?.text}
                    className="flex-1 text-xs"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeDasar(idx)}
                    className="mt-1.5 h-8 w-8 text-danger hover:bg-danger/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          {/* Section: Untuk */}
          <div className="bg-card p-5 border border-border rounded-xl space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-1.5">
              <h2 className="text-xs font-bold text-foreground uppercase">
                III. Untuk (Tugas / Kegiatan)
              </h2>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => appendUntuk({ text: "" })}
                className="h-7 px-2 flex items-center gap-1 cursor-pointer text-[10px]"
              >
                <PlusCircle className="w-3 h-3" /> Tambah Butir
              </Button>
            </div>
            {errors.untuk && (
              <p className="text-[10px] text-danger font-bold">
                {errors.untuk.message}
              </p>
            )}
            <div className="space-y-2">
              {fieldsUntuk.map((field, idx) => (
                <div key={field.id} className="flex items-start gap-2">
                  <span className="pt-3 text-xs font-bold text-muted-foreground">
                    {idx + 1}.
                  </span>
                  <AutoResizeTextarea
                    placeholder="Butir Tugas/Kegiatan..."
                    {...register(`untuk.${idx}.text` as const)}
                    error={!!errors.untuk?.[idx]?.text}
                    className="flex-1 text-xs"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeUntuk(idx)}
                    className="mt-1.5 h-8 w-8 text-danger hover:bg-danger/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          {/* Section: Personil */}
          <div className="bg-card p-5 border border-border rounded-xl space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-1.5">
              <h2 className="text-xs font-bold text-foreground uppercase flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-primary" /> IV. Personil yang
                Ditugaskan
              </h2>
              <span className="text-[10px] text-muted-foreground">
                Otomatis dari lampiran Nota Dinas
              </span>
            </div>
            {errors.personil && (
              <p className="text-[10px] text-danger font-bold">
                {errors.personil.message}
              </p>
            )}
            {selectedNotaDinas && (notaHasKomisioner || notaHasSekretariat) && (
              <div className="rounded-xl border border-border bg-muted/40 p-3 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold text-foreground">
                      Pilih Personil untuk SPT
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      Nota Dinas boleh memuat Komisioner dan Sekretariat, namun
                      SPT dibuat terpisah berdasarkan kelompok personil.
                    </p>
                  </div>
                  <Select
                    value={jenisPersonilSpt}
                    onChange={(event) =>
                      handleJenisPersonilChange(
                        event.target.value as JenisPersonilSpt,
                      )
                    }
                    className="sm:w-56"
                  >
                    {notaHasSekretariat && (
                      <option
                        value="Sekretariat"
                        disabled={
                          !initialValues &&
                          Boolean(
                            selectedNotaDinas.id &&
                            hasExistingSptForJenis(
                              selectedNotaDinas.id,
                              "Sekretariat",
                            ),
                          )
                        }
                      >
                        SPT Sekretariat
                      </option>
                    )}
                    {notaHasKomisioner && (
                      <option
                        value="Komisioner"
                        disabled={
                          !initialValues &&
                          Boolean(
                            selectedNotaDinas.id &&
                            hasExistingSptForJenis(
                              selectedNotaDinas.id,
                              "Komisioner",
                            ),
                          )
                        }
                      >
                        SPT Komisioner
                      </option>
                    )}
                  </Select>
                </div>
                {notaIsMixed && (
                  <p className="text-[10px] font-semibold text-warning">
                    Nota Dinas ini berisi campuran personil. Sistem hanya memuat
                    personil {jenisPersonilSpt} untuk SPT ini.
                  </p>
                )}
              </div>
            )}
            {watchPersonil.length > 0 && (
              <div className="rounded-xl border border-info/30 bg-info/10 p-3 text-[11px] font-semibold text-info">
                Jenis SPT:{" "}
                {isKomisionerSpt
                  ? "SPT Komisioner — ditandatangani Ketua KPU (Approval di sistem oleh Kasubbag pembuat Nota Dinas)."
                  : "SPT Sekretariat — ditandatangani Sekretaris/PLT/PLH Sekretaris (Approval di sistem oleh Kasubbag pembuat Nota Dinas)."}
              </div>
            )}
            <div className="space-y-2">
              {watchPersonil.map((person, idx) => {
                const pegawai = pegawais.find(
                  (item) => item.id === person.pegawaiId,
                );
                const lampiran = selectedNotaDinas?.lampiran.find(
                  (item) => item.pegawaiId === person.pegawaiId,
                );
                return (
                  <div
                    key={`${person.pegawaiId}-${idx}`}
                    className="flex gap-2 items-start rounded-lg border border-border p-3"
                  >
                    <span className="text-xs font-bold text-muted-foreground">
                      {idx + 1}.
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-foreground">
                        {pegawai?.nama ?? person.pegawaiId}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        NIP. {pegawai?.nip || "-"}
                      </p>
                      <p className="text-[10px] font-bold text-muted-foreground">
                        Kategori: {pegawai?.kategoriPegawai ?? "-"}
                      </p>
                      {lampiran && (
                        <p className="text-[10px] text-muted-foreground mt-1">
                          {lampiran.uraian}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="sticky bottom-0 z-10 -mx-1 flex justify-end gap-2 border-t border-border bg-card/95 px-1 pt-4 pb-1 backdrop-blur">
        <Button
          type="button"
          variant="ghost"
          onClick={onCancel}
          disabled={isSubmitting}
          className="cursor-pointer"
        >
          Batal
        </Button>
        <Button
          type="submit"
          onClick={() => setSubmitAction("save")}
          disabled={isSubmitting}
          className="cursor-pointer"
        >
          {initialValues ? "Simpan Perubahan" : "Simpan SPT"}
        </Button>
        {canContinueToKomisionerSpt && (
          <Button
            type="submit"
            variant="outline"
            onClick={() => setSubmitAction("saveAndNextKomisioner")}
            disabled={isSubmitting}
            className="cursor-pointer"
          >
            Simpan & Next Buat SPT Komisioner
          </Button>
        )}
      </div>
    </form>
  );
}
