"use client";

import React, { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UnitKerja, unitKerjaSchema } from "../unit-kerja.schema";

interface UnitKerjaFormProps {
  initialValues?: UnitKerja | null;
  nextKode?: string;
  onSubmit: (data: Omit<UnitKerja, "id">) => void;
  onCancel: () => void;
}

export function UnitKerjaForm({
  initialValues,
  nextKode = "",
  onSubmit,
  onCancel,
}: UnitKerjaFormProps) {
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Pick<UnitKerja, "nama"> & { kode?: string }>({
    resolver: zodResolver(unitKerjaSchema),
    defaultValues: {
      kode: initialValues?.kode ?? nextKode,
      nama: initialValues?.nama ?? "",
    },
  });

  useEffect(() => {
    if (initialValues) {
      setValue("kode", initialValues.kode);
      setValue("nama", initialValues.nama);
    } else {
      setValue("kode", nextKode);
      setValue("nama", "");
    }
  }, [initialValues, nextKode, setValue]);

  const handleFormSubmit = (
    data: Pick<UnitKerja, "nama"> & { kode?: string },
  ) => {
    onSubmit({
      kode: initialValues ? initialValues.kode : (data.kode?.trim() || nextKode),
      nama: data.nama,
    });
  };

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4">
      <div>
        <label className="block text-xs font-bold text-muted-foreground uppercase mb-2">
          Kode Unit Kerja
        </label>
        <Input
          value={initialValues ? initialValues.kode : nextKode}
          readOnly
          disabled
          className="bg-muted font-mono font-bold text-foreground cursor-not-allowed"
        />
        {!initialValues && (
          <p className="text-[11px] text-muted-foreground mt-1">
            Dibuat otomatis oleh sistem sesuai urutan saat disimpan.
          </p>
        )}
      </div>

      <div>
        <label className="block text-xs font-bold text-muted-foreground uppercase mb-2">
          Nama Unit Kerja
        </label>
        <Input
          placeholder="Contoh: Sub Bagian Teknis"
          {...register("nama")}
          error={!!errors.nama}
        />
        {errors.nama && (
          <p className="text-[10px] text-danger font-bold mt-1">
            {errors.nama.message}
          </p>
        )}
      </div>

      <div className="flex justify-end gap-2 pt-4 border-t border-border">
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
          disabled={isSubmitting}
          className="cursor-pointer"
        >
          {initialValues ? "Simpan Perubahan" : "Tambah Unit Kerja"}
        </Button>
      </div>
    </form>
  );
}
