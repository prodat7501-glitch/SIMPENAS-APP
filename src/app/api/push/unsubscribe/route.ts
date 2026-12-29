import { NextRequest, NextResponse } from "next/server";
import { deletePushSubscriptionByEndpoint } from "@/lib/web-push-server";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { endpoint?: string };
    const endpoint = String(body.endpoint || "").trim();
    if (!endpoint) {
      return NextResponse.json(
        { success: false, message: "Endpoint tidak ditemukan." },
        { status: 400 },
      );
    }

    const removed = await deletePushSubscriptionByEndpoint(endpoint);
    return NextResponse.json({
      success: true,
      removed,
      message: "Notifikasi HP berhasil dinonaktifkan.",
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        message:
          err instanceof Error
            ? err.message
            : "Gagal menonaktifkan notifikasi HP.",
      },
      { status: 500 },
    );
  }
}
