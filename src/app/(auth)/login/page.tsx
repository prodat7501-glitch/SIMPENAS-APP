"use client";

import { useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { useTheme } from "next-themes";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { QRCodeSVG } from "qrcode.react";
import { AnimatePresence, motion } from "framer-motion";
import {
  KeyRound,
  User,
  ArrowRight,
  ArrowLeft,
  Loader2,
  AlertCircle,
  ShieldCheck,
  QrCode,
  Copy,
  Check,
  Eye,
  EyeOff,
  FileCheck2,
  Wallet,
  LockKeyhole,
  Sun,
  Moon,
} from "lucide-react";
import { loginSchema, type LoginInput } from "@/schemas/auth.schema";
import { useAuth } from "@/hooks/useAuth";
import type { UserSession } from "@/stores/auth.store";
import { generateTotpSecret, generateOtpAuthUrl } from "@/lib/totp";

type LoginStep = "CREDENTIALS" | "VERIFY_2FA" | "SETUP_2FA";

const emptySubscribe = () => () => {};

const FEATURE_HIGHLIGHTS = [
  {
    icon: FileCheck2,
    title: "Alur Dokumen Terpadu",
    desc: "Pengajuan Nota Dinas, SPT, SPPD, hingga Laporan Perjalanan Dinas terintegrasi.",
  },
  {
    icon: Wallet,
    title: "Realisasi & SPJ Akuntabel",
    desc: "Pemantauan pagu DIPA, SPBY, Daftar Nominatif, Tanda Terima, dan Kuitansi.",
  },
  {
    icon: LockKeyhole,
    title: "Proteksi 2FA Berlapis",
    desc: "Verifikasi dua langkah real-time menggunakan Google Authenticator.",
  },
];

export default function LoginPage() {
  const {
    checkCredentials,
    verifyTotpAndLogin,
    setupTotpAndLogin,
    isLoading,
    error: authError,
  } = useAuth();
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const [step, setStep] = useState<LoginStep>("CREDENTIALS");
  const [pendingSession, setPendingSession] = useState<UserSession | null>(
    null,
  );
  const [totpSecret, setTotpSecret] = useState<string>("");
  const [qrUrl, setQrUrl] = useState<string>("");
  const [otpCode, setOtpCode] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      username: "",
      password: "",
    },
  });

  // Tahap 1: Verifikasi Username & Password
  const onCredentialsSubmit = async (data: LoginInput) => {
    setLocalError(null);
    const result = await checkCredentials(data);

    if (result.status === "INVALID") {
      setLocalError(
        result.message ||
          "Nama pengguna atau kata sandi tidak valid, atau akun telah dinonaktifkan.",
      );
      return;
    }

    if (result.status === "NEED_VERIFY_2FA") {
      setPendingSession(result.session!);
      setOtpCode("");
      setStep("VERIFY_2FA");
      return;
    }

    if (result.status === "NEED_SETUP_2FA") {
      const secret = generateTotpSecret();
      const accountName = result.session!.username;
      const url = generateOtpAuthUrl(accountName, secret);
      setPendingSession(result.session!);
      setTotpSecret(secret);
      setQrUrl(url);
      setOtpCode("");
      setStep("SETUP_2FA");
    }
  };

  // Tahap 2A: Verifikasi Kode Google Authenticator
  const onVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const cleanCode = otpCode.trim();
    if (!cleanCode || cleanCode.length !== 6 || !/^\d{6}$/.test(cleanCode)) {
      setLocalError("Masukkan 6-digit kode numerik Google Authenticator.");
      return;
    }

    if (!pendingSession) {
      setStep("CREDENTIALS");
      return;
    }

    const success = await verifyTotpAndLogin(pendingSession, cleanCode);
    if (!success) {
      setLocalError(
        "Kode autentikasi tidak cocok atau sudah kedaluwarsa. Silakan periksa kembali aplikasi Google Authenticator Anda.",
      );
    }
  };

  // Tahap 2B: Aktivasi Pertama Kali Google Authenticator
  const onSetupOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const cleanCode = otpCode.trim();
    if (!cleanCode || cleanCode.length !== 6 || !/^\d{6}$/.test(cleanCode)) {
      setLocalError("Masukkan 6-digit kode numerik dari aplikasi.");
      return;
    }

    if (!pendingSession || !totpSecret) {
      setStep("CREDENTIALS");
      return;
    }

    const success = await setupTotpAndLogin(
      pendingSession,
      totpSecret,
      cleanCode,
    );
    if (!success) {
      setLocalError(
        "Kode 6 digit konfirmasi tidak cocok. Pastikan Anda telah memindai QR Code di aplikasi Google Authenticator.",
      );
    }
  };

  const handleCopySecret = () => {
    if (!totpSecret) return;
    navigator.clipboard.writeText(totpSecret);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleBackToCredentials = () => {
    setLocalError(null);
    setOtpCode("");
    setPendingSession(null);
    setStep("CREDENTIALS");
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-screen w-full lg:grid lg:grid-cols-12 bg-slate-50 dark:bg-slate-950 text-foreground transition-colors duration-200">
      {/* PANEL KIRI: HERO & SHOWCASE BRANDING (Desktop) */}
      <aside className="relative hidden lg:flex lg:col-span-7 flex-col justify-between overflow-hidden bg-slate-950 p-10 xl:p-14 text-white">
        {/* Background Modern Grid & Ambient Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(249,115,22,0.22),transparent_48%),radial-gradient(circle_at_bottom_right,rgba(239,68,68,0.16),transparent_50%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.14]"
          style={{
            backgroundImage:
              "radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full bg-orange-500/20 blur-3xl"
        />

        {/* Baris Atas: Identitas Instansi */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="inline-flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 backdrop-blur-md">
            <Image
              src="/images/logo-kpu.png"
              alt="Logo Komisi Pemilihan Umum"
              width={34}
              height={34}
              priority
              className="h-8 w-8 object-contain"
            />
            <div className="leading-tight">
              <p className="text-xs font-bold tracking-wide text-white">
                Komisi Pemilihan Umum
              </p>
              <p className="text-[11px] font-medium text-slate-300">
                Kabupaten Gorontalo
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-500/10 px-3.5 py-1.5 text-[11px] font-semibold text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            Portal Resmi Aktif
          </div>
        </div>

        {/* Konten Tengah: Logo ESPINAS & Penjelasan Singkat */}
        <div className="relative z-10 my-auto max-w-2xl py-8">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="space-y-6"
          >
            <div className="flex items-center gap-4">
              <div className="relative flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 p-3 shadow-2xl shadow-orange-500/20 backdrop-blur-xl">
                <Image
                  src="/images/logo-espinas.png"
                  alt="Logo ESPINAS"
                  width={64}
                  height={64}
                  priority
                  className="h-14 w-14 object-contain"
                />
              </div>
              <div>
                <span className="inline-flex items-center rounded-full bg-orange-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-orange-300 border border-orange-400/20">
                  Sistem Elektronik Perjalanan Dinas
                </span>
                <h2 className="mt-2 text-4xl xl:text-5xl font-black tracking-tight bg-gradient-to-r from-white via-orange-100 to-orange-400 bg-clip-text text-transparent">
                  ESPINAS
                </h2>
              </div>
            </div>

            <p className="text-lg xl:text-xl font-medium leading-relaxed text-slate-200">
              Sarana Pemantauan Informasi dan Pengelolaan Perjalanan Dinas
              secara elektronik
            </p>

            {/* 3 Pilar Keunggulan */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2">
              {FEATURE_HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-md transition-colors hover:bg-white/[0.08]"
                  >
                    <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500/25 to-red-500/20 text-orange-300 border border-orange-400/20">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h3 className="text-xs font-bold text-white">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                      {item.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </div>

        {/* Baris Bawah: Footer */}
        <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-5 text-xs text-slate-400">
          <span>Terintegrasi dengan Pengelolaan Anggaran & SPJ</span>
          <span>© 2026 KPU Kabupaten Gorontalo</span>
        </div>
      </aside>

      {/* PANEL KANAN: FORM AUTENTIKASI */}
      <main className="relative lg:col-span-5 flex min-h-screen flex-col justify-between p-5 sm:p-8 lg:p-10 xl:p-14 overflow-hidden">
        {/* Background Accent Ringan */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -right-28 h-80 w-80 rounded-full bg-primary/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -left-28 h-80 w-80 rounded-full bg-accent/10 blur-3xl"
        />

        {/* Baris Atas Panel Kanan: Brand Mobile & Tombol Tema */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-card border border-border shadow-sm p-1.5">
              <Image
                src="/images/logo-espinas.png"
                alt="Logo ESPINAS"
                width={32}
                height={32}
                priority
                className="h-7 w-7 object-contain"
              />
            </div>
            <div className="leading-tight">
              <span className="block text-base font-black tracking-tight text-primary">
                ESPINAS
              </span>
              <span className="block text-[10px] font-medium text-muted-foreground">
                KPU Kabupaten Gorontalo
              </span>
            </div>
          </div>

          <div className="hidden lg:flex items-center gap-2 text-xs font-semibold text-muted-foreground">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <span>Akses Terenkripsi</span>
          </div>

          {mounted && (
            <button
              type="button"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              aria-label="Ubah tema tampilan"
              title="Ubah tema terang/gelap"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-border bg-card/80 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shadow-sm"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        {/* Container Card Login */}
        <div className="relative z-10 my-auto mx-auto w-full max-w-md py-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="rounded-3xl border border-border/80 bg-card/95 p-6 sm:p-8 shadow-2xl shadow-slate-900/5 dark:shadow-black/40 backdrop-blur-xl"
          >
            {/* Header Form */}
            <div className="mb-6">
              {/* Mobile Logo & Subtitle */}
              <div className="mb-5 text-center lg:hidden">
                <p className="text-xs font-semibold text-orange-600 dark:text-orange-400 leading-snug">
                  Sarana Pemantauan Informasi dan Pengelolaan Perjalanan Dinas
                  secara elektronik
                </p>
              </div>

              {/* Step Indicator */}
              <div className="mb-4 flex items-center gap-2">
                <div className="flex flex-1 items-center gap-2">
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold transition-colors ${
                      step === "CREDENTIALS"
                        ? "bg-primary text-white shadow-sm shadow-primary/30"
                        : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    {step === "CREDENTIALS" ? "1" : <Check className="h-3.5 w-3.5" />}
                  </span>
                  <span className="text-[11px] font-semibold text-foreground">
                    Kredensial
                  </span>
                </div>
                <div className="h-px flex-1 bg-border" />
                <div className="flex flex-1 items-center justify-end gap-2">
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold transition-colors ${
                      step !== "CREDENTIALS"
                        ? "bg-primary text-white shadow-sm shadow-primary/30"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    2
                  </span>
                  <span
                    className={`text-[11px] font-semibold ${
                      step !== "CREDENTIALS"
                        ? "text-foreground"
                        : "text-muted-foreground"
                    }`}
                  >
                    Verifikasi 2FA
                  </span>
                </div>
              </div>

              <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
                {step === "CREDENTIALS"
                  ? "Masuk ke Portal"
                  : step === "VERIFY_2FA"
                    ? "Verifikasi Keamanan"
                    : "Aktivasi Authenticator"}
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
                {step === "CREDENTIALS"
                  ? "Silakan masukkan akun pegawai ESPINAS Anda untuk melanjutkan."
                  : step === "VERIFY_2FA"
                    ? "Masukkan kode 6 digit dari aplikasi Google Authenticator."
                    : "Tautkan akun Anda dengan Google Authenticator untuk keamanan ekstra."}
              </p>
            </div>

            {/* Global Error Alert */}
            {displayError && (
              <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-danger/25 bg-danger/10 p-3.5 text-xs font-semibold text-danger animate-in fade-in duration-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="leading-relaxed">{displayError}</span>
              </div>
            )}

            <AnimatePresence mode="wait">
              {/* TAHAP 1: INPUT USERNAME & PASSWORD */}
              {step === "CREDENTIALS" && (
                <motion.form
                  key="step-credentials"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  transition={{ duration: 0.2 }}
                  onSubmit={handleSubmit(onCredentialsSubmit)}
                  className="space-y-4"
                >
                  <div>
                    <label
                      htmlFor="login-username"
                      className="mb-1.5 block text-xs font-bold text-foreground/80"
                    >
                      Nama Pengguna (Username)
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted-foreground">
                        <User className="h-4 w-4" />
                      </span>
                      <input
                        id="login-username"
                        type="text"
                        placeholder="Contoh: nama.pegawai"
                        {...register("username")}
                        disabled={isLoading}
                        autoComplete="username"
                        className="w-full rounded-xl border border-border bg-background/80 py-3 pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground/60 transition-all focus:border-primary focus:bg-background focus:outline-none focus:ring-4 focus:ring-primary/15"
                      />
                    </div>
                    {errors.username && (
                      <p className="mt-1.5 text-[11px] font-semibold text-danger">
                        {errors.username.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="login-password"
                      className="mb-1.5 block text-xs font-bold text-foreground/80"
                    >
                      Kata Sandi
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted-foreground">
                        <KeyRound className="h-4 w-4" />
                      </span>
                      <input
                        id="login-password"
                        type={showPassword ? "text" : "password"}
                        placeholder="Masukkan kata sandi"
                        {...register("password")}
                        disabled={isLoading}
                        autoComplete="current-password"
                        className="w-full rounded-xl border border-border bg-background/80 py-3 pl-10 pr-11 text-sm text-foreground placeholder:text-muted-foreground/60 transition-all focus:border-primary focus:bg-background focus:outline-none focus:ring-4 focus:ring-primary/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword
                            ? "Sembunyikan kata sandi"
                            : "Lihat kata sandi"
                        }
                        className="absolute inset-y-0 right-0 flex cursor-pointer items-center pr-3.5 text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    {errors.password && (
                      <p className="mt-1.5 text-[11px] font-semibold text-danger">
                        {errors.password.message}
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="group mt-6 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 via-orange-600 to-red-500 py-3.5 text-sm font-bold text-white shadow-lg shadow-orange-500/25 transition-all hover:from-orange-600 hover:to-red-600 hover:shadow-orange-500/35 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Memeriksa Kredensial...</span>
                      </>
                    ) : (
                      <>
                        <span>Lanjut Verifikasi 2FA</span>
                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                      </>
                    )}
                  </button>
                </motion.form>
              )}

              {/* TAHAP 2A: VERIFIKASI DENGAN GOOGLE AUTHENTICATOR */}
              {step === "VERIFY_2FA" && (
                <motion.form
                  key="step-verify-2fa"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.2 }}
                  onSubmit={onVerifyOtpSubmit}
                  className="space-y-4"
                >
                  <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-3.5 text-center">
                    <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>Verifikasi Dua Langkah (2FA)</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Akun aktif:{" "}
                      <strong className="text-foreground">
                        @{pendingSession?.username}
                      </strong>
                    </p>
                  </div>

                  <div>
                    <label className="mb-2 block text-center text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Kode Google Authenticator (6 Digit)
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoFocus
                      placeholder="000000"
                      value={otpCode}
                      onChange={(e) =>
                        setOtpCode(e.target.value.replace(/\D/g, ""))
                      }
                      disabled={isLoading}
                      className="w-full rounded-xl border border-border bg-background/80 py-3.5 px-4 text-center font-mono text-2xl font-extrabold tracking-[0.4em] text-foreground transition-all focus:border-primary focus:bg-background focus:outline-none focus:ring-4 focus:ring-primary/15"
                    />
                  </div>

                  <div className="flex flex-col gap-2 pt-2">
                    <button
                      type="submit"
                      disabled={isLoading || otpCode.length !== 6}
                      className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 via-orange-600 to-red-500 py-3.5 text-sm font-bold text-white shadow-lg shadow-orange-500/25 transition-all hover:from-orange-600 hover:to-red-600 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Memverifikasi Kode...</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="h-4 w-4" />
                          <span>Verifikasi & Masuk Portal</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleBackToCredentials}
                      disabled={isLoading}
                      className="flex w-full cursor-pointer items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>Kembali ke Login</span>
                    </button>
                  </div>
                </motion.form>
              )}

              {/* TAHAP 2B: SETUP PERTAMA KALI GOOGLE AUTHENTICATOR (WAJIB) */}
              {step === "SETUP_2FA" && (
                <motion.form
                  key="step-setup-2fa"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.2 }}
                  onSubmit={onSetupOtpSubmit}
                  className="space-y-4"
                >
                  <div className="text-center">
                    <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
                      <QrCode className="h-3.5 w-3.5" />
                      <span>Aktivasi 2FA Google Authenticator</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Akun:{" "}
                      <strong className="text-foreground">
                        @{pendingSession?.username}
                      </strong>
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Pindai QR Code di bawah menggunakan aplikasi{" "}
                      <strong>Google Authenticator</strong> pada ponsel Anda.
                    </p>
                  </div>

                  {/* QR Code Container */}
                  <div className="my-2 flex flex-col items-center justify-center rounded-2xl border border-border bg-white p-4 shadow-sm">
                    {qrUrl ? (
                      <QRCodeSVG
                        value={qrUrl}
                        size={168}
                        level="M"
                        includeMargin={false}
                      />
                    ) : (
                      <div className="flex h-40 w-40 items-center justify-center text-xs text-muted-foreground">
                        Membuat QR Code...
                      </div>
                    )}
                  </div>

                  {/* Manual Secret Key Fallback */}
                  <div className="flex items-center justify-between rounded-xl border border-border bg-muted/40 p-2.5 text-xs">
                    <div className="mr-2 select-all truncate font-mono text-[11px] text-muted-foreground">
                      Kunci Manual:{" "}
                      <span className="font-bold text-foreground">
                        {totpSecret}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopySecret}
                      className="flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-primary/10 px-2.5 py-1 text-[10px] font-bold text-primary transition-colors hover:bg-primary/20"
                    >
                      {copied ? (
                        <Check className="h-3 w-3 text-emerald-500" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copied ? "Tersalin" : "Salin Kunci"}</span>
                    </button>
                  </div>

                  {/* Confirmation 6-digit input */}
                  <div>
                    <label className="mb-2 block text-center text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Masukkan Kode 6-Digit Konfirmasi
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoFocus
                      placeholder="000000"
                      value={otpCode}
                      onChange={(e) =>
                        setOtpCode(e.target.value.replace(/\D/g, ""))
                      }
                      disabled={isLoading}
                      className="w-full rounded-xl border border-border bg-background/80 px-4 py-3 text-center font-mono text-2xl font-extrabold tracking-[0.4em] text-foreground transition-all focus:border-primary focus:bg-background focus:outline-none focus:ring-4 focus:ring-primary/15"
                    />
                  </div>

                  <div className="flex flex-col gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={isLoading || otpCode.length !== 6}
                      className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 via-orange-600 to-red-500 py-3.5 text-sm font-bold text-white shadow-lg shadow-orange-500/25 transition-all hover:from-orange-600 hover:to-red-600 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Mengaktifkan 2FA...</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="h-4 w-4" />
                          <span>Aktivasi & Masuk Portal</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleBackToCredentials}
                      disabled={isLoading}
                      className="flex w-full cursor-pointer items-center justify-center gap-1.5 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>Batal & Kembali</span>
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>
          </motion.div>
        </div>

        {/* Footer Mobile / Panel Kanan */}
        <div className="relative z-10 text-center text-[11px] text-muted-foreground lg:text-left">
          <span>
            ESPINAS • Komisi Pemilihan Umum Kabupaten Gorontalo
          </span>
        </div>
      </main>
    </div>
  );
}
