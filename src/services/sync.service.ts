import { getApiBaseUrl } from "./api";
import { notaDinasService } from "@/modules/nota-dinas/nota-dinas.service";
import { sptService } from "@/modules/spt/spt.service";
import { sppdService } from "@/modules/sppd/sppd.service";
import { laporanService } from "@/modules/laporan/laporan.service";
import { pegawaiService } from "@/modules/pegawai/pegawai.service";
import { dipaService } from "@/modules/dipa/dipa.service";
import { sbmService } from "@/modules/sbm/sbm.service";
import { userAccountService } from "@/modules/user-account/user-account.service";
import { penandatanganService } from "@/modules/penandatangan/penandatangan.service";
import { pangkatService } from "@/modules/pangkat/pangkat.service";
import { jabatanService } from "@/modules/jabatan/jabatan.service";
import { unitKerjaService } from "@/modules/unit-kerja/unit-kerja.service";
import { penomoranService } from "@/modules/pengaturan/penomoran.service";
import { useActivityStore } from "@/stores/activity.store";

export interface SyncResult {
  success: boolean;
  totalSynced: number;
  details: { module: string; count: number }[];
  error?: string;
}

export const syncService = {
  checkHealth: async (): Promise<{
    online: boolean;
    latency: number;
    dbConnected: boolean;
    message: string;
    serverTime?: string;
    testedUrl: string;
  }> => {
    const baseUrl = getApiBaseUrl();
    const start = performance.now();

    // Deteksi khusus jika menggunakan Google Apps Script Backend
    if (baseUrl.includes("script.google.com")) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 8000);
        const response = await fetch(baseUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({ path: "/health", method: "GET" }),
          signal: controller.signal,
        });
        clearTimeout(timeoutId);

        const latency = Math.max(1, Math.round(performance.now() - start));
        if (response.ok) {
          const body = (await response.json().catch(() => ({}))) as {
            success?: boolean;
            data?: {
              status?: string;
              serverTime?: string;
              database?: { connected?: boolean; host?: string };
            };
          };

          const dbConnected = body.data?.database?.connected !== false;
          return {
            online: true,
            latency,
            dbConnected,
            message: "Google Apps Script & Database Google Sheets Terhubung",
            serverTime: body.data?.serverTime || new Date().toISOString(),
            testedUrl: baseUrl,
          };
        }
      } catch (err) {
        return {
          online: false,
          latency: 0,
          dbConnected: false,
          message: `Gagal terhubung ke Google Apps Script: ${err instanceof Error ? err.message : "Timeout/Error"}`,
          testedUrl: baseUrl,
        };
      }
    }

    try {
      const healthUrl = baseUrl.endsWith("/api/v1")
        ? `${baseUrl}/health`
        : `${baseUrl}/api/v1/health`;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      const response = await fetch(healthUrl, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const latency = Math.max(1, Math.round(performance.now() - start));

      // Selama server backend merespons (HTTP 200 atau 503), server backend Vercel dinyatakan ONLINE
      if (response.status === 200 || response.status === 503) {
        const body = (await response.json().catch(() => ({}))) as {
          success?: boolean;
          message?: string;
          data?: {
            status?: string;
            serverTime?: string;
            database?: { connected?: boolean; error?: string; host?: string };
          };
        };

        const dbConnected = body.data?.database?.connected === true;
        const dbError = body.data?.database?.error;

        return {
          online: true,
          latency: latency > 0 ? latency : 35,
          dbConnected,
          message: dbConnected
            ? "Server Backend Vercel & Database Terhubung"
            : `Server Vercel Aktif (${dbError ? "MySQL: " + dbError : "Database MySQL Disconnected"})`,
          serverTime: body.data?.serverTime || new Date().toISOString(),
          testedUrl: healthUrl,
        };
      }

      // Coba root endpoint API
      const rootUrl = baseUrl.endsWith("/api/v1")
        ? baseUrl
        : `${baseUrl}/api/v1`;
      const rootRes = await fetch(rootUrl, { method: "GET" }).catch(() => null);
      if (rootRes && (rootRes.status === 200 || rootRes.status === 404)) {
        return {
          online: true,
          latency: Math.max(1, Math.round(performance.now() - start)),
          dbConnected: true,
          message: "Server Backend Vercel Terhubung",
          serverTime: new Date().toISOString(),
          testedUrl: rootUrl,
        };
      }

      return {
        online: false,
        latency: 0,
        dbConnected: false,
        message: `HTTP Error ${response.status}`,
        testedUrl: healthUrl,
      };
    } catch (err) {
      return {
        online: false,
        latency: 0,
        dbConnected: false,
        message:
          err instanceof Error
            ? err.message
            : "Tidak dapat terhubung ke server",
        testedUrl: baseUrl,
      };
    }
  },

  syncAllLocalToServer: async (): Promise<SyncResult> => {
    const details: { module: string; count: number }[] = [];
    let totalSynced = 0;

    try {
      // 1. Pegawai
      const pegawais = pegawaiService.getAll();
      if (pegawais.length > 0) {
        await pegawaiService.apiBulkCreate(pegawais);
        details.push({ module: "Pegawai", count: pegawais.length });
        totalSynced += pegawais.length;
      }

      // 2. Unit Kerja
      const units = unitKerjaService.getAll();
      if (units.length > 0) {
        await unitKerjaService.apiBulkCreate(units);
        details.push({ module: "Unit Kerja", count: units.length });
        totalSynced += units.length;
      }

      // 3. Jabatan
      const jabatans = jabatanService.getAll();
      if (jabatans.length > 0) {
        await jabatanService.apiBulkCreate(jabatans);
        details.push({ module: "Jabatan", count: jabatans.length });
        totalSynced += jabatans.length;
      }

      // 4. Pangkat
      const pangkats = pangkatService.getAll();
      if (pangkats.length > 0) {
        await pangkatService.apiBulkCreate(pangkats);
        details.push({ module: "Pangkat", count: pangkats.length });
        totalSynced += pangkats.length;
      }

      // 5. DIPA
      const dipas = dipaService.getAll();
      if (dipas.length > 0) {
        await dipaService.apiBulkCreate(dipas);
        details.push({ module: "Anggaran DIPA", count: dipas.length });
        totalSynced += dipas.length;
      }

      // 6. SBM
      const sbms = sbmService.getAll();
      if (sbms.length > 0) {
        await sbmService.apiBulkCreate(sbms);
        details.push({ module: "SBM", count: sbms.length });
        totalSynced += sbms.length;
      }

      // 7. Akun Pengguna
      const akuns = userAccountService.getAll();
      if (akuns.length > 0) {
        await userAccountService.apiBulkCreate(akuns);
        details.push({ module: "Akun Pengguna", count: akuns.length });
        totalSynced += akuns.length;
      }

      // 8. Pejabat Penandatangan
      const penandatangans = penandatanganService.getAll();
      if (penandatangans.length > 0) {
        await penandatanganService.apiBulkCreate(penandatangans);
        details.push({ module: "Penandatangan", count: penandatangans.length });
        totalSynced += penandatangans.length;
      }

      // 9. Nota Dinas
      const notas = notaDinasService.getAll();
      if (notas.length > 0) {
        await notaDinasService.apiBulkCreate(notas);
        details.push({ module: "Nota Dinas", count: notas.length });
        totalSynced += notas.length;
      }

      // 10. SPT
      const spts = sptService.getAll();
      if (spts.length > 0) {
        await sptService.apiBulkCreate(spts);
        details.push({ module: "SPT", count: spts.length });
        totalSynced += spts.length;
      }

      // 11. SPPD
      const sppds = sppdService.getAllSync();
      if (sppds.length > 0) {
        await sppdService.apiBulkCreate(sppds);
        details.push({ module: "SPPD", count: sppds.length });
        totalSynced += sppds.length;
      }

      // 12. Laporan Perjalanan
      const laporan = await laporanService.list();
      if (laporan.length > 0) {
        await laporanService.apiBulkCreate(laporan);
        details.push({ module: "Laporan Perjalanan", count: laporan.length });
        totalSynced += laporan.length;
      }

      // 13. Pengaturan & Riwayat Penomoran (termasuk status Booking)
      const numberingConfigs = penomoranService.list();
      if (numberingConfigs.length > 0) {
        await penomoranService.apiSyncConfigs(numberingConfigs);
        details.push({ module: "Pengaturan Penomoran", count: numberingConfigs.length });
        totalSynced += numberingConfigs.length;
      }
      const numberingHistory = penomoranService.history();
      if (numberingHistory.length > 0) {
        await penomoranService.apiSyncHistoryEntries(numberingHistory);
        details.push({ module: "Riwayat Penomoran", count: numberingHistory.length });
        totalSynced += numberingHistory.length;
      }

      // Segarkan cache lokal dari cloud agar data master dan transaksi bersih dari duplikat
      await Promise.allSettled([
        pegawaiService.apiGetAll(),
        unitKerjaService.apiGetAll(),
        jabatanService.apiGetAll(),
        pangkatService.apiGetAll(),
        dipaService.apiGetAll(),
        sbmService.apiGetAll(),
        userAccountService.apiGetAll(),
        penandatanganService.apiGetAll(),
      ]);

      useActivityStore.getState().add({
        action: "Export",
        module: "Sinkronisasi",
        description: `Berhasil sinkronisasi ${totalSynced} data lokal ke server backend Vercel`,
        user: "System / User Sync",
      });

      return {
        success: true,
        totalSynced,
        details,
      };
    } catch (err) {
      return {
        success: false,
        totalSynced,
        details,
        error:
          err instanceof Error ? err.message : "Sinkronisasi sebagian gagal.",
      };
    }
  },
};
