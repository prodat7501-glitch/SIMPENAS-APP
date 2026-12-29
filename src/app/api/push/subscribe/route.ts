import { NextRequest, NextResponse } from "next/server";
import { upsertPushSubscription } from "@/lib/web-push-server";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      endpoint?: string;
      keys?: { p256dh?: string; auth?: string };
      pegawaiId?: string;
      userId?: string;
      userName?: string;
      deviceLabel?: string;
    };

    const endpoint = String(body.endpoint || "").trim();
    const p256dh = String(body.keys?.p256dh || "").trim();
    const auth = String(body.keys?.auth || "").trim();
    const pegawaiId = String(body.pegawaiId || "").trim();

    if (!endpoint || !p256dh || !auth || !pegawaiId) {
      return NextResponse.json(
        {
          success: false,
          message: "Data langganan notifikasi tidak lengkap.",
        },
        { status: 400 },
      );
    }

    await upsertPushSubscription({
      id: `push-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      endpoint,
      p256dh,
      auth,
      pegawaiId,
      userId: body.userId,
      userName: body.userName,
      deviceLabel: body.deviceLabel,
    });

    return NextResponse.json({
      success: true,
      message: "Notifikasi HP berhasil diaktifkan.",
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        message:
          err instanceof Error
            ? err.message
            : "Gagal menyimpan langganan notifikasi HP.",
      },
      { status: 500 },
    );
  }
}
