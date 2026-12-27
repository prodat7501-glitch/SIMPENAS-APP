"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

const SPLASH_SESSION_KEY = "espinas_splash_seen";

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 4 && hour < 11) return "Selamat Pagi";
  if (hour >= 11 && hour < 15) return "Selamat Siang";
  if (hour >= 15 && hour < 18) return "Selamat Sore";
  return "Selamat Malam";
}

export function AppSplashScreen() {
  const [visible, setVisible] = useState(false);
  const [greeting, setGreeting] = useState("Selamat Datang");

  useEffect(() => {
    if (typeof window === "undefined") return;

    const alreadySeen = window.sessionStorage.getItem(SPLASH_SESSION_KEY);
    if (alreadySeen) return;

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true;
    const isMobile = window.matchMedia("(max-width: 767px)").matches;

    if (!isStandalone && !isMobile) return;

    window.sessionStorage.setItem(SPLASH_SESSION_KEY, "1");
    const showFrame = window.requestAnimationFrame(() => {
      setGreeting(getTimeGreeting());
      setVisible(true);
    });

    const timer = window.setTimeout(() => {
      setVisible(false);
    }, 1750);

    return () => {
      window.cancelAnimationFrame(showFrame);
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="dialog"
          aria-label="Selamat Datang di ESPINAS"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.45, ease: "easeOut" } }}
          onClick={() => setVisible(false)}
          className="fixed inset-0 z-[9999] flex cursor-pointer select-none flex-col items-center justify-between bg-white px-7 py-12 text-center print:hidden"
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
            <motion.div
              initial={{ opacity: 0, scale: 0.88, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.5, ease: "easeOut" }}
              className="mb-6 flex items-center justify-center gap-3.5"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/logo-kpu.png"
                alt="Logo KPU"
                className="h-10 w-auto object-contain"
              />
              <span className="h-7 w-px bg-slate-200" aria-hidden="true" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/logo-espinas.png"
                alt="Logo ESPINAS"
                className="h-10 w-auto object-contain"
              />
            </motion.div>

            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.14 }}
              className="text-xs font-semibold tracking-wider text-orange-600 uppercase"
            >
              {greeting}
            </motion.p>

            <motion.h1
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, delay: 0.22 }}
              className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-900"
            >
              Selamat Datang di <span className="text-orange-600">ESPINAS</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.32 }}
              className="mt-2.5 text-xs leading-relaxed text-slate-500"
            >
              Sarana Pemantauan Informasi dan Pengelolaan Perjalanan Dinas
              secara elektronik
            </motion.p>

            {/* Indikator muat tipis modern */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.35, delay: 0.4 }}
              className="mt-8 h-1 w-28 overflow-hidden rounded-full bg-slate-100"
            >
              <motion.div
                initial={{ x: "-100%" }}
                animate={{ x: "0%" }}
                transition={{ duration: 1.3, ease: "easeInOut", delay: 0.3 }}
                className="h-full w-full rounded-full bg-gradient-to-r from-orange-400 to-orange-600"
              />
            </motion.div>
          </div>

          {/* Footer Instansi */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.45, delay: 0.35 }}
            className="relative z-10 flex flex-col items-center gap-0.5"
          >
            <span className="text-[11px] font-semibold tracking-wide text-slate-600">
              Komisi Pemilihan Umum
            </span>
            <span className="text-[10.5px] font-medium text-slate-400">
              Kabupaten Gorontalo
            </span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
