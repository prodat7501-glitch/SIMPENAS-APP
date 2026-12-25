"use client";

import { useMemo, useState } from "react";
import { CornerDownRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import type { DocumentType } from "@/modules/pengaturan/penomoran.schema";
import {
  formatDateDisplay,
  penomoranService,
} from "@/modules/pengaturan/penomoran.service";

interface InsertNumberPickerProps {
  documentType: DocumentType;
  persistedNumbers?: string[];
  currentNumber?: string;
  onSelect: (selectedNumber: string, bookingDate?: string) => void;
}

/**
 * Pemilih ringkas untuk mengklaim Nomor Sisipan Desimal (mis. 020.1/...)
 * yang telah diterbitkan Administrator untuk perjalanan dinas mendadak.
 * Otomatis disembunyikan bila tidak ada nomor sisipan yang tersedia.
 */
export function InsertNumberPicker({
  documentType,
  persistedNumbers = [],
  currentNumber,
  onSelect,
}: InsertNumberPickerProps) {
  const candidates = useMemo(
    () =>
      penomoranService.getAvailableInsertNumbers(
        documentType,
        persistedNumbers,
      ),
    [documentType, persistedNumbers],
  );
  const [selected, setSelected] = useState("");
  const activeValue =
    selected && candidates.some((c) => c.number === selected)
      ? selected
      : (candidates[0]?.number ?? "");

  if (candidates.length === 0) return null;

  const isClaimed =
    Boolean(currentNumber) &&
    candidates.some((c) => c.number === currentNumber?.trim());

  return (
    <div className="mt-2 rounded-lg border border-violet-300 bg-violet-50/90 p-2.5 text-[11px] text-violet-950">
      <div className="mb-1.5 flex items-center gap-1.5 font-bold">
        <CornerDownRight className="h-3.5 w-3.5 text-violet-700" />
        <span>
          Tersedia {candidates.length} Nomor Sisipan (Dinas Mendadak)
        </span>
      </div>
      <div className="flex flex-col gap-1.5 sm:flex-row">
        <Select
          value={activeValue}
          onChange={(e) => setSelected(e.target.value)}
          className="h-8 flex-1 border-violet-300 bg-white text-[11px]"
        >
          {candidates.map((item) => (
            <option key={item.id} value={item.number}>
              {item.number}
              {item.bookingDate
                ? ` — tgl ${formatDateDisplay(item.bookingDate)}`
                : ""}
              {item.bookedFor ? ` (${item.bookedFor})` : ""}
            </option>
          ))}
        </Select>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 border-violet-400 bg-white text-[11px] font-bold text-violet-800 hover:bg-violet-100"
          onClick={() => {
            const match = candidates.find((c) => c.number === activeValue);
            if (!match) return;
            onSelect(match.number, match.bookingDate);
          }}
        >
          {isClaimed && currentNumber === activeValue
            ? "Sisipan Dipakai"
            : "Pakai Sisipan"}
        </Button>
      </div>
      {activeValue && (
        <p className="mt-1 text-[10px] text-violet-800">
          Alasan:{" "}
          <b>
            {candidates.find((c) => c.number === activeValue)?.note || "-"}
          </b>
        </p>
      )}
    </div>
  );
}
