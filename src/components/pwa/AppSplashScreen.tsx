"use client";

import { useEffect, useState } from "react";

const SPLASH_DURATION_MS = 2000;
const SPLASH_FADE_MS = 450;

export function AppSplashScreen() {
  const [phase, setPhase] = useState<"idle" | "fading" | "gone">("idle");

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (document.documentElement.getAttribute("data-espinas-splash") !== "show") {
      return;
    }

    let fadeTimer = 0;
    const holdTimer = window.setTimeout(() => {
      setPhase("fading");
      fadeTimer = window.setTimeout(() => {
        document.documentElement.removeAttribute("data-espinas-splash");
        setPhase("gone");
      }, SPLASH_FADE_MS);
    }, SPLASH_DURATION_MS);

    return () => {
      window.clearTimeout(holdTimer);
      window.clearTimeout(fadeTimer);
    };
  }, []);

  const dismissNow = () => {
    if (phase !== "idle") return;
    setPhase("fading");
    window.setTimeout(() => {
      document.documentElement.removeAttribute("data-espinas-splash");
      setPhase("gone");
    }, SPLASH_FADE_MS);
  };

  if (phase === "gone") return null;

  return (
    <div
      role="dialog"
      aria-label="Selamat Datang di ESPINAS"
      onClick={dismissNow}
      className={`espinas-splash-overlay fixed inset-0 z-[9999] cursor-pointer select-none flex-col items-center justify-between bg-white px-7 py-12 text-center transition-opacity duration-[450ms] ease-out ${
        phase === "fading" ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      {/* Dekorasi cahaya lembut agar tampilan ringan dan modern */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-orange-100/55 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-amber-50/80 blur-3xl"
      />

      <div className="h-4" aria-hidden="true" />

      {/* Konten Utama */}
      <div className="relative z-10 flex max-w-xs flex-col items-center">
        <div className="mb-6 flex items-center justify-center gap-3.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/logo-kpu.png"
            alt="Logo KPU"
            className="h-11 w-auto object-contain"
          />
          <span className="h-8 w-px bg-slate-200" aria-hidden="true" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/logo-espinas.png"
            alt="Logo ESPINAS"
            className="h-11 w-auto object-contain"
          />
        </div>

        <p className="text-xs font-semibold tracking-[0.14em] text-orange-600 uppercase">
          Selamat Datang
        </p>

        <h1 className="mt-1.5 text-3xl font-extrabold tracking-tight text-slate-900">
          ESP<span className="text-orange-600">INAS</span>
        </h1>

        <p className="mt-2.5 text-xs leading-relaxed text-slate-500">
          Sarana Pemantauan Informasi dan Pengelolaan Perjalanan Dinas secara
          elektronik
        </p>

        {/* Indikator muat tipis berjalan halus selama 2 detik */}
        <div className="mt-8 h-1 w-32 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full w-full origin-left animate-[espinas-splash-bar_2s_ease-in-out_forwards] rounded-full bg-gradient-to-r from-orange-400 to-orange-600" />
        </div>
      </div>

      {/* Footer Instansi */}
      <div className="relative z-10 flex flex-col items-center gap-0.5">
        <span className="text-[11px] font-semibold tracking-wide text-slate-600">
          Komisi Pemilihan Umum
        </span>
        <span className="text-[10.5px] font-medium text-slate-400">
          Kabupaten Gorontalo
        </span>
      </div>
    </div>
  );
}
