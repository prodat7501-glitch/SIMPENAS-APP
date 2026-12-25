# AGENTS.md — Aturan Proyek ESPINAS

## Wajib: Perbarui Dokumentasi Presentasi Setiap Ada Perubahan Aplikasi

Setiap kali pengguna meminta pengembangan, penambahan fitur, perubahan alur kerja, perubahan hak akses/role, perubahan tampilan cetak, atau perbaikan penting pada aplikasi **ESPINAS**, agent **WAJIB** sekaligus memperbarui dokumen panduan/presentasi di folder `DOCS/` agar tetap sinkron dengan kondisi aplikasi terbaru:

1. `DOCS/workflow-simpenas.html` → lalu regenerate `DOCS/Workflow-Aplikasi-ESPINAS.pdf`
2. `DOCS/panduan-menu-dan-role-bisnis.html` → lalu regenerate `DOCS/Panduan-Menu-dan-Role-Bisnis-ESPINAS.pdf`
3. `DOCS/panduan-role-admin-dan-user.html` → lalu regenerate `DOCS/Panduan-Role-Admin-dan-User-ESPINAS.pdf`

### Cara Regenerate PDF

Gunakan Chrome headless dengan `--no-pdf-header-footer` dan `--print-to-pdf` (sertakan `--user-data-dir` unik di folder scratch/temp jika dijalankan dari agen):

- Pastikan logo `../public/images/logo-kpu.png` dan `../public/images/logo-espinas.png` tampil rapi.
- Perbarui tanggal pembaruan dan nomor commit/versi pada footer dokumen.
- Jangan biarkan nama aplikasi lama (**SIMPENAS**) muncul sebagai nama utama pada dokumen presentasi baru; gunakan **ESPINAS** (_Sarana Pemantauan Informasi dan Pengelolaan Perjalanan Dinas secara elektronik_).
