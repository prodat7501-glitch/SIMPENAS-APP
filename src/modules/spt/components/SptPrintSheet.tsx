"use client";

import Image from "next/image";
import { TemplateFooter } from "@/components/document/DocumentTemplate";
import type { Jabatan } from "@/modules/jabatan/jabatan.schema";
import type { Pangkat } from "@/modules/pangkat/pangkat.schema";
import {
  isPegawaiKomisioner as checkIsPegawaiKomisioner,
  sortByPegawaiOrder,
} from "@/modules/pegawai/pegawai-order";
import type { Pegawai } from "@/modules/pegawai/pegawai.schema";
import type { Penandatangan } from "@/modules/penandatangan/penandatangan.schema";
import { snapshotToPenandatangan } from "@/modules/penandatangan/penandatangan.service";
import type { Spt } from "@/modules/spt/spt.schema";
import { useDocumentTemplate } from "@/providers/TemplateProvider";

const formatTanggalIndonesia = (dateStr: string) => {
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr || "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
};

export function SptTemplateHeader() {
  const template = useDocumentTemplate();
  return (
    <header
      className="pb-3 text-center"
      style={{ textAlign: template.alignment }}
    >
      <Image
        src={template.logo}
        alt="Logo instansi"
        width={56}
        height={56}
        className="mx-auto mb-2 h-14 w-14 object-contain"
      />
      <h1 className="spt-kop-title text-base tracking-wide uppercase">
        KOMISI PEMILIHAN UMUM
      </h1>
      <p className="spt-kop-title text-base tracking-wide uppercase">
        KABUPATEN GORONTALO
      </p>
      <p className="mt-1 text-[10px] italic text-gray-500">{template.alamat}</p>
    </header>
  );
}

export function SptPrintSheet({
  item,
  pegawais,
  jabatans,
  pangkats = [],
  penandatangans = [],
}: {
  item: Spt;
  pegawais: Pegawai[];
  jabatans: Jabatan[];
  pangkats?: Pangkat[];
  penandatangans?: Penandatangan[];
}) {
  const isPegawaiKomisioner = (id: string) => {
    const pegawai = pegawais.find((p) => p.id === id);
    return checkIsPegawaiKomisioner(pegawai, jabatans);
  };

  const getPegawaiNameAndNip = (id: string) => {
    const p = pegawais.find((x) => x.id === id);
    return p ? `${p.nama} / NIP. ${p.nip || "-"}` : "-";
  };

  const getPegawaiPangkatGol = (id: string) => {
    const p = pegawais.find((x) => x.id === id);
    if (!p) return "-";
    const pk = pangkats.find((x) => x.id === p.pangkatId);
    return pk ? `${pk.namaPangkat} (${pk.golongan})` : "-";
  };

  const getPegawaiJabatan = (id: string) => {
    const p = pegawais.find((x) => x.id === id);
    if (!p) return "-";
    const j = jabatans.find((x) => x.id === p.jabatanId);
    return j ? j.nama : "-";
  };

  const getSptSigningOfficial = (): Penandatangan | null => {
    if (item.penandatanganSnapshot) {
      return snapshotToPenandatangan(item.penandatanganSnapshot);
    }
    const signer =
      penandatangans.find((x) => x.id === item.penandatanganId) ?? null;
    const signerText =
      `${signer?.jabatanPenandatangan ?? ""} ${signer?.peran ?? ""}`.toLowerCase();
    if (!signerText.includes("ketua")) return signer;
    const ketuaPegawai = pegawais.find(
      (pegawai) =>
        checkIsPegawaiKomisioner(pegawai, jabatans) &&
        (pegawai.kategoriPegawai === "Ketua KPU" ||
          (jabatans.find((j) => j.id === pegawai.jabatanId)?.nama || "")
            .toLowerCase()
            .includes("ketua")),
    );
    return ketuaPegawai
      ? {
          id: signer?.id,
          nama: ketuaPegawai.nama,
          nip: ketuaPegawai.nip || "-",
          jabatanPenandatangan:
            signer?.jabatanPenandatangan || "Ketua KPU Kabupaten Gorontalo",
          peran: signer?.peran || "Ketua KPU",
          berlakuMulai: signer?.berlakuMulai || "",
          berlakuSampai: signer?.berlakuSampai || "",
          jenisDokumen: signer?.jenisDokumen || ["SPT"],
          status: signer?.status || "Aktif",
        }
      : signer;
  };

  const signer = getSptSigningOfficial();
  const signerText =
    `${signer?.jabatanPenandatangan ?? ""} ${signer?.peran ?? ""}`.toLowerCase();
  const isKomisioner =
    signerText.includes("ketua") ||
    (item.personil.length > 0 &&
      item.personil.some((person) => isPegawaiKomisioner(person.pegawaiId)));

  const signatureTitleLines =
    isKomisioner || signerText.includes("ketua")
      ? ["Ketua Komisi Pemilihan Umum", "Kabupaten Gorontalo"]
      : signerText.includes("sekretaris")
        ? ["Sekretaris Komisi Pemilihan Umum", "Kabupaten Gorontalo"]
        : [signer?.jabatanPenandatangan || "Kuasa Pengguna Anggaran (KPA)"];

  return (
    <div className="space-y-6 text-black">
      {/* Kop Surat Resmi */}
      <SptTemplateHeader />

      {/* Judul SPT */}
      <div className="text-center space-y-1">
        <h3 className="text-[14pt] font-normal underline tracking-wider uppercase">
          SURAT TUGAS
        </h3>
        <p className="text-[12pt]">Nomor: {item.nomor}</p>
      </div>

      {/* Menimbang */}
      <div className="grid grid-cols-[92px_12px_1fr] gap-x-1 text-[12pt] leading-relaxed">
        <div className="font-normal">Menimbang</div>
        <div>:</div>
        <div className="space-y-1.5 text-justify">
          {item.menimbang.map((m, idx) => (
            <div
              key={idx}
              className="grid grid-cols-[18px_1fr] gap-x-1.5 align-top"
            >
              <span className="font-normal text-right">
                {String.fromCharCode(97 + idx)}.
              </span>
              <p>{m.text}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Dasar */}
      <div className="grid grid-cols-[92px_12px_1fr] gap-x-1 text-[12pt] leading-relaxed pt-2">
        <div className="font-normal">Dasar</div>
        <div>:</div>
        <div className="space-y-1.5 text-justify">
          {item.dasar.map((d, idx) => (
            <div
              key={idx}
              className="grid grid-cols-[18px_1fr] gap-x-1.5 align-top"
            >
              <span className="font-normal text-right">{idx + 1}.</span>
              <p>{d.text}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Perintah Tengah */}
      <div className="text-center pt-2">
        <h4 className="text-[12pt] font-normal tracking-widest uppercase">
          Memberi Tugas :
        </h4>
      </div>

      {/* Kepada */}
      <div className="grid grid-cols-[92px_12px_1fr] gap-x-1 text-[12pt] leading-relaxed pt-2">
        <div className="font-normal">Kepada</div>
        <div>:</div>
        <div className="overflow-x-auto print:overflow-visible">
          {isKomisioner ? (
            <table className="w-full table-fixed border-collapse text-[12pt] leading-normal">
              <colgroup>
                <col className="w-[6%]" />
                <col className="w-[47%]" />
                <col className="w-[47%]" />
              </colgroup>
              <thead>
                <tr className="font-normal">
                  <th className="border-0 px-1 py-0.5 text-center font-normal">
                    No
                  </th>
                  <th className="border-0 px-2 py-0.5 text-left font-normal">
                    Nama
                  </th>
                  <th className="border-0 pl-6 pr-2 py-0.5 text-left font-normal">
                    Jabatan
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortByPegawaiOrder(
                  item.personil,
                  (person) => person.pegawaiId,
                  pegawais,
                ).map((p, idx) => {
                  const [nama] = getPegawaiNameAndNip(p.pegawaiId).split(
                    " / NIP. ",
                  );
                  return (
                    <tr key={idx}>
                      <td className="border-0 px-1 py-0.5 text-center align-top">
                        {idx + 1}
                      </td>
                      <td className="border-0 px-2 py-0.5 text-left align-top font-normal">
                        {nama}
                      </td>
                      <td className="border-0 pl-6 pr-2 py-0.5 text-left align-top">
                        {getPegawaiJabatan(p.pegawaiId)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <table className="w-full table-fixed border-collapse text-[12pt] leading-normal">
              <colgroup>
                <col className="w-[6%]" />
                <col className="w-[34%]" />
                <col className="w-[30%]" />
                <col className="w-[30%]" />
              </colgroup>
              <thead>
                <tr className="font-normal">
                  <th className="border-0 px-1 py-0.5 text-center font-normal">
                    No
                  </th>
                  <th className="border-0 px-2 py-0.5 text-left font-normal">
                    Nama
                  </th>
                  <th className="border-0 px-2 py-0.5 text-center font-normal">
                    NIP
                  </th>
                  <th className="border-0 pl-6 pr-2 py-0.5 text-left font-normal">
                    Pangkat
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortByPegawaiOrder(
                  item.personil,
                  (person) => person.pegawaiId,
                  pegawais,
                ).map((p, idx) => {
                  const [nama, nip = "-"] = getPegawaiNameAndNip(
                    p.pegawaiId,
                  ).split(" / NIP. ");
                  return (
                    <tr key={idx}>
                      <td className="border-0 px-1 py-0.5 text-center align-top">
                        {idx + 1}
                      </td>
                      <td className="border-0 px-2 py-0.5 text-left align-top font-normal">
                        {nama}
                      </td>
                      <td className="border-0 px-2 py-0.5 text-center align-top whitespace-nowrap">
                        {nip}
                      </td>
                      <td className="border-0 pl-6 pr-2 py-0.5 text-left align-top">
                        {getPegawaiPangkatGol(p.pegawaiId)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Untuk */}
      <div className="grid grid-cols-[92px_12px_1fr] gap-x-1 text-[12pt] leading-relaxed pt-2">
        <div className="font-normal">Untuk</div>
        <div>:</div>
        <div className="space-y-1.5 text-justify">
          {item.untuk.map((u, idx) => (
            <div
              key={idx}
              className="grid grid-cols-[18px_1fr] gap-x-1.5 align-top"
            >
              <span className="font-normal text-right">{idx + 1}.</span>
              <p>{u.text}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Penandatanganan & Tanggal Terbit */}
      <div className="pt-8">
        <div className="flex justify-between text-[12pt]">
          <div className="w-1/3"></div>
          <div className="w-80 space-y-16 text-center">
            <div className="space-y-1 text-center">
              <p>Limboto, {formatTanggalIndonesia(item.tanggalMulai)}</p>
              <div className="font-normal text-center mt-2">
                {signatureTitleLines.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            </div>
            <div className="space-y-0.5">
              <p className="font-normal underline uppercase">
                {signer?.nama || "-"}
              </p>
              {!isKomisioner && (
                <p className="text-gray-700 text-[12pt]">
                  NIP. {signer?.nip || "-"}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
      <TemplateFooter />
    </div>
  );
}
