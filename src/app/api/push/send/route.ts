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
          skipped: true,
          message: "Layanan notifikasi push belum dikonfigurasi.",
        },
        { status: 200 },
      );
    }

    const body = (await req.json()) as {
      pegawaiIds?: string[];
      broadcast?: boolean;
      title?: string;
      body?: string;
      url?: string;
      tag?: string;
    };

    const title = String(body.title || "ESPINAS").trim();
    const message = String(body.body || "").trim();
    if (!message) {
      return NextResponse.json(
        { success: false, message: "Isi pesan notifikasi wajib diisi." },
        { status: 400 },
      );
    }

    const allSubs = await fetchAllPushSubscriptions();
    const targetIds = new Set(
      (body.pegawaiIds || []).map((id) => String(id || "").trim()).filter(Boolean),
    );
    const targets = body.broadcast
      ? allSubs
      : allSubs.filter((sub) => targetIds.has(sub.pegawaiId));

    const result = await sendPushToSubscriptions(targets, {
      title,
      body: message,
      url: body.url,
      tag: body.tag,
    });

    return NextResponse.json({
      success: true,
      targets: targets.length,
      ...result,
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        message:
          err instanceof Error
            ? err.message
            : "Gagal mengirim notifikasi push.",
      },
      { status: 500 },
    );
  }
}
