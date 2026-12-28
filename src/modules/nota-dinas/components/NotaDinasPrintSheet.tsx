"use client";

import {
  TemplateFooter,
  TemplateHeader,
} from "@/components/document/DocumentTemplate";
import type { DIPA } from "@/modules/dipa/dipa.schema";
import type { Jabatan } from "@/modules/jabatan/jabatan.schema";
import {
  getLampiranCostLines,
  type LampiranCostLine,
} from "@/modules/nota-dinas/nota-dinas-calculation";
import type { NotaDinas } from "@/modules/nota-dinas/nota-dinas.schema";
import { sortByPegawaiOrder } from "@/modules/pegawai/pegawai-order";
import type { Pegawai } from "@/modules/pegawai/pegawai.schema";
import type { Penandatangan } from "@/modules/penandatangan/penandatangan.schema";
import { snapshotToPenandatangan } from "@/modules/penandatangan/penandatangan.service";

const formatTanggal = (value: string) => {
  const parts = value.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  const date = parts
    ? new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]))
    : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
};

const formatRupiah = (val: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(val);

export const getNotaDinasPrintableCostColumns = (
  item: NotaDinas,
): LampiranCostLine[] => {
  const columns = new Map<LampiranCostLine["key"], LampiranCostLine>();
  const list = Array.isArray(item.lampiran) ? item.lampiran : [];
  list.forEach((row) => {
    if (row && typeof row === "object") {
      getLampiranCostLines(row, item.jenis).forEach((line) => {
        if (line && line.subtotal > 0 && !columns.has(line.key)) {
          columns.set(line.key, line);
        }
      });
    }
  });
  return Array.from(columns.values());
};

export function NotaDinasPrintSheet({
  item,
  pegawais,
  jabatans,
  dipas = [],
  penandatangans = [],
}: {
  item: NotaDinas;
  pegawais: Pegawai[];
  jabatans: Jabatan[];
  dipas?: DIPA[];
  penandatangans?: Penandatangan[];
}) {
  const previewCostColumns = getNotaDinasPrintableCostColumns(item);

  const getPegawaiNameAndNip = (id: string) => {
    const p = pegawais.find((x) => x.id === id);
    return p ? `${p.nama} / NIP. ${p.nip || "-"}` : "-";
  };

  const getPegawaiJabatan = (id: string) => {
    const p = pegawais.find((x) => x.id === id);
    if (!p) return "-";
    const j = jabatans.find((x) => x.id === p.jabatanId);
    return j ? j.nama : "-";
  };

  const signer = item.penandatanganSnapshot
    ? snapshotToPenandatangan(item.penandatanganSnapshot)
    : (penandatangans.find((x) => x.id === item.penandatanganId) ?? null);

  return (
    <div className="space-y-6 text-black">
      {/* Kop Surat Resmi */}
      <TemplateHeader />

      {/* Judul Nota Dinas */}
      <div className="text-center space-y-1">
        <h3 className="text-base font-bold underline tracking-wider uppercase">
          NOTA DINAS
        </h3>
        <p className="text-xs font-mono">Nomor: {item.nomor}</p>
      </div>

      {/* Memo Headers */}
      <div className="grid grid-cols-12 gap-x-2 gap-y-2 text-xs border-b border-black pb-4">
        <div className="col-span-2 font-bold">Kepada</div>
        <div className="col-span-10">: {item.kepada}</div>

        <div className="col-span-2 font-bold">Dari</div>
        <div className="col-span-10">: {item.dari}</div>

        <div className="col-span-2 font-bold">Tanggal</div>
        <div className="col-span-10">: {formatTanggal(item.tanggal)}</div>

        <div className="col-span-2 font-bold">Sifat</div>
        <div className="col-span-10">: {item.sifat}</div>

        <div className="col-span-2 font-bold">Perihal</div>
        <div className="col-span-10 font-bold uppercase">: {item.perihal}</div>

        {item.tembusan && (
          <>
            <div className="col-span-2 font-bold">Tembusan</div>
            <div className="col-span-10">: {item.tembusan}</div>
          </>
        )}
      </div>

      {/* Isi Ringkasan */}
      <div className="text-xs leading-relaxed space-y-4 min-h-[100px] text-justify whitespace-pre-line">
        {item.isi}
      </div>

      {/* Lampiran Personil & Anggaran (Tabel Resmi) */}
      <div className="space-y-2">
        <div className="text-xs font-bold uppercase">
          <h4>Lampiran Rincian Personil &amp; Anggaran</h4>
          <p className="normal-case">
            Sumber Anggaran :{" "}
            {dipas.find((dipa) => dipa.id === item.dipaId)?.kodeDipa ?? "-"}
          </p>
        </div>
        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full border-collapse border border-black text-[9px] nota-dinas-print-table">
            <thead>
              <tr className="bg-gray-100">
                <th className="border border-black p-1.5 text-center w-8">
                  No
                </th>
                <th className="border border-black p-1.5 text-center">
                  Nama / NIP
                </th>
                <th className="border border-black p-1.5 text-center">
                  Jabatan
                </th>
                {previewCostColumns.map((column) => (
                  <th
                    key={column.key}
                    className="border border-black p-1.5 text-center"
                  >
                    {column.label}
                  </th>
                ))}
                <th className="border border-black p-1.5 text-center w-28">
                  Total Biaya
                </th>
              </tr>
            </thead>
            <tbody>
              {sortByPegawaiOrder(
                item.lampiran || [],
                (row) => row.pegawaiId,
                pegawais,
              ).map((row, idx) => (
                <tr key={idx}>
                  <td className="border border-black p-1.5 text-center">
                    {idx + 1}
                  </td>
                  <td className="border border-black p-1.5 font-bold">
                    {getPegawaiNameAndNip(row.pegawaiId)}
                  </td>
                  <td className="border border-black p-1.5">
                    {getPegawaiJabatan(row.pegawaiId)}
                  </td>
                  {previewCostColumns.map((column) => {
                    const line = getLampiranCostLines(row, item.jenis).find(
                      (candidate) => candidate.key === column.key,
                    );
                    return (
                      <td
                        key={column.key}
                        className="border border-black p-1.5 text-right"
                      >
                        {line && line.subtotal > 0 ? (
                          <div className="space-y-0.5">
                            <div>{formatRupiah(line.rate)}</div>
                            <div>
                              × {line.quantity} {line.unit}
                            </div>
                            <div className="font-bold">
                              = {formatRupiah(line.subtotal)}
                            </div>
                          </div>
                        ) : null}
                      </td>
                    );
                  })}
                  <td className="border border-black p-1.5 text-right font-bold">
                    {formatRupiah(row.total)}
                  </td>
                </tr>
              ))}
              <tr className="bg-gray-50 font-bold">
                <td
                  colSpan={3 + previewCostColumns.length}
                  className="border border-black p-2 text-right uppercase"
                >
                  Total Anggaran:
                </td>
                <td className="border border-black p-2 text-right text-primary">
                  {formatRupiah(item.totalBiaya)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Paraf & Tanda Tangan */}
      <div className="pt-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <table className="w-80 border-collapse border border-black text-[9px] nota-dinas-paraf-table">
            <thead>
              <tr>
                <th className="border border-black p-1 text-center">Jabatan</th>
                <th className="border border-black p-1 text-center">Paraf</th>
                <th className="border border-black p-1 text-center">Tanggal</th>
                <th className="border border-black p-1 text-center">
                  Keterangan
                </th>
              </tr>
            </thead>
            <tbody>
              {["Sekretaris (KPA)", "PPK", "PPSPM"].map((jabatan) => (
                <tr key={jabatan}>
                  <td className="border border-black p-1 h-6">{jabatan}</td>
                  <td className="border border-black p-1 h-6" />
                  <td className="border border-black p-1 h-6" />
                  <td className="border border-black p-1 h-6" />
                </tr>
              ))}
            </tbody>
          </table>
          <div className="w-72 space-y-16 text-center text-xs">
            <div className="space-y-1">
              <p className="font-bold">
                {signer?.jabatanPenandatangan || item.dari || "-"}
              </p>
            </div>
            <div className="space-y-0.5">
              <p className="font-extrabold underline uppercase">
                {signer?.nama || "-"}
              </p>
              <p className="text-gray-500 font-mono text-[10px]">
                NIP. {signer?.nip || "-"}
              </p>
            </div>
          </div>
        </div>
      </div>
      <TemplateFooter />
    </div>
  );
}
