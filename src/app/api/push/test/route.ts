import { NextRequest, NextResponse } from "next/server";
import {
  fetchAllPushSubscriptions,
  isWebPushConfigured,
  sendPushToSubscriptions,
} from "@/lib/web-push-server";

export async function POST(req: NextRequest) {
  try {
    if (!isWebPushConfigured()) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Kunci notifikasi HP (VAPID) belum dipasang di pengaturan server.",
        },
        { status: 500 },
      );
    }

    const body = (await req.json()) as { pegawaiId?: string };
    const pegawaiId = String(body.pegawaiId || "").trim();
    if (!pegawaiId) {
      return NextResponse.json(
        { success: false, message: "Identitas pegawai tidak ditemukan." },
        { status: 400 },
      );
    }

    const allSubs = await fetchAllPushSubscriptions();
    const targets = allSubs.filter((sub) => sub.pegawaiId === pegawaiId);
    if (targets.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Belum ada perangkat terdaftar. Klik Aktifkan Notifikasi terlebih dahulu.",
        },
        { status: 404 },
      );
    }

    const result = await sendPushToSubscriptions(targets, {
      title: "Tes Notifikasi ESPINAS",
      body: "Notifikasi jadwal perjalanan dinas di perangkat ini sudah aktif.",
      url: "/notifikasi",
      tag: "espinas-test",
    });

    return NextResponse.json({
      success: result.sent > 0,
      message:
        result.sent > 0
          ? `Notifikasi uji coba terkirim ke ${result.sent} perangkat.`
          : "Gagal mengirim ke perangkat terdaftar.",
      ...result,
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        message:
          err instanceof Error
            ? err.message
            : "Gagal mengirim notifikasi uji coba.",
      },
      { status: 500 },
    );
  }
}
