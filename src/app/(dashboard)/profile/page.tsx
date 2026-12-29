"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Save,
  User,
  KeyRound,
  ShieldCheck,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Lock,
  Camera,
  Trash2,
} from "lucide-react";
import { PushNotificationCard } from "@/components/pwa/PushNotificationCard";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { useAuthStore } from "@/stores/auth.store";
import { AuthService } from "@/services/auth.service";
import { useActivityStore } from "@/stores/activity.store";
import { usePegawai } from "@/modules/pegawai/usePegawai";
import { usePegawaiStore } from "@/modules/pegawai/pegawai.store";
import { pegawaiService } from "@/modules/pegawai/pegawai.service";
import { useJabatan } from "@/modules/jabatan/useJabatan";
import { useJabatanStore } from "@/modules/jabatan/jabatan.store";
import { jabatanService } from "@/modules/jabatan/jabatan.service";
import { usePangkat } from "@/modules/pangkat/usePangkat";
import { userAccountService } from "@/modules/user-account/user-account.service";
import { resolveCurrentPegawai } from "@/lib/document-access";
import {
  getStoredAvatar,
  removeStoredAvatar,
  saveStoredAvatar,
  validateAvatarFile,
} from "@/lib/profile-avatar";
import { AvatarCropDialog } from "@/components/profile/AvatarCropDialog";
import { sanitizeNip18, toProperCase, toUpperText } from "@/lib/text-format";

export default function ProfilePage() {
  const { user, updateProfile } = useAuthStore();
  const { addToast } = useToast();
  const queryClient = useQueryClient();
  const { items: pegawais } = usePegawai();
  const { items: jabatans } = useJabatan();
  const { items: pangkats } = usePangkat();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const initializedPegawaiKeyRef = useRef<string>("");

  const currentPegawai = useMemo(
    () => resolveCurrentPegawai(user, pegawais),
    [user, pegawais],
  );
  const isAsnSekretariat =
    !currentPegawai || currentPegawai.kategoriPegawai === "ASN/Sekretariat";

  const currentJabatanName = toProperCase(
    jabatans.find((item) => item.id === currentPegawai?.jabatanId)?.nama || "",
  );
  const currentPangkat = pangkats.find(
    (item) => item.id === currentPegawai?.pangkatId,
  );

  const summaryNip = currentPegawai?.nip?.trim() || "-";
  const summaryJabatan = currentJabatanName || "-";
  const summaryPangkat = currentPangkat
    ? `${toProperCase(currentPangkat.namaPangkat)} (${currentPangkat.golongan})`
    : "-";
  const activeAvatar =
    user?.avatar || getStoredAvatar(user?.id, user?.pegawaiId);

  // Profile Form States
  const [name, setName] = useState(() => toUpperText(user?.name ?? ""));
  const [email, setEmail] = useState(() => user?.email ?? "");
  const [nip, setNip] = useState(() =>
    sanitizeNip18(currentPegawai?.nip ?? ""),
  );
  const [jabatanText, setJabatanText] = useState(() => currentJabatanName);
  const [pangkatId, setPangkatId] = useState(
    () => currentPegawai?.pangkatId ?? "",
  );
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isProcessingAvatar, setIsProcessingAvatar] = useState(false);
  const [cropSource, setCropSource] = useState<string | null>(null);

  // Isi ulang field kepegawaian sekali saat data Master Pegawai/Jabatan/Pangkat selesai dimuat
  useEffect(() => {
    if (!currentPegawai) return;
    const key = `${currentPegawai.id}|${currentPegawai.jabatanId}|${currentPegawai.pangkatId}|${jabatans.length > 0 ? 1 : 0}`;
    if (initializedPegawaiKeyRef.current === key) return;
    initializedPegawaiKeyRef.current = key;
    setName(toUpperText(currentPegawai.nama || user?.name || ""));
    setNip(sanitizeNip18(currentPegawai.nip || ""));
    setJabatanText(currentJabatanName);
    setPangkatId(currentPegawai.pangkatId || "");
  }, [currentPegawai, currentJabatanName, jabatans.length, user?.name]);

  // Password Form States
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const handleAvatarChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !user) return;

    const validationError = validateAvatarFile(file);
    if (validationError) {
      addToast(validationError, "error");
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => addToast("Gagal membaca berkas foto.", "error");
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCropSource(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmCroppedAvatar = async (optimizedAvatar: string) => {
    if (!user) return;
    setIsProcessingAvatar(true);
    try {
      // Simpan instan di lokal agar tampilan langsung berubah
      saveStoredAvatar(user.id, optimizedAvatar, user.pegawaiId);
      updateProfile(user.name, user.email, optimizedAvatar);

      // Sinkronkan ke cloud (Google Drive / Google Sheets) agar bisa terbuka di perangkat berbeda
      let finalAvatar = optimizedAvatar;
      try {
        const updatedAcc = await userAccountService.apiUpdate(user.id, {
          avatar: optimizedAvatar,
        });
        if (updatedAcc?.avatar && updatedAcc.avatar.startsWith("http")) {
          finalAvatar = updatedAcc.avatar;
          saveStoredAvatar(user.id, finalAvatar, user.pegawaiId);
          updateProfile(user.name, user.email, finalAvatar);
        }
        queryClient.invalidateQueries({ queryKey: ["akun-pengguna"] });
        addToast(
          finalAvatar.startsWith("http")
            ? "Foto profil berhasil diunggah dan tersinkron ke cloud"
            : "Foto profil berhasil disimpan dan disinkronkan",
          "success",
        );
      } catch {
        addToast(
          "Foto profil diperbarui secara lokal (sinkron cloud akan dicoba lagi saat online).",
          "warning",
        );
      }

      useActivityStore.getState().add({
        action: "Update",
        module: "Profil",
        description: `Mengunggah foto profil pengguna (${user.name})`,
        user: user.name,
      });
      setCropSource(null);
    } catch (error) {
      addToast(
        error instanceof Error ? error.message : "Gagal menyimpan foto profil",
        "error",
      );
    } finally {
      setIsProcessingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!user) return;
    setIsProcessingAvatar(true);
    try {
      removeStoredAvatar(user.id, user.pegawaiId);
      updateProfile(user.name, user.email, null);
      try {
        await userAccountService.apiUpdate(user.id, { avatar: "" });
        queryClient.invalidateQueries({ queryKey: ["akun-pengguna"] });
      } catch {
        // tetap terhapus di lokal
      }
      useActivityStore.getState().add({
        action: "Delete",
        module: "Profil",
        description: `Menghapus foto profil pengguna (${user.name})`,
        user: user.name,
      });
      addToast("Foto profil berhasil dihapus", "info");
    } finally {
      setIsProcessingAvatar(false);
    }
  };

  // Save Profile Info (langsung memperbarui user_accounts, pegawai, dan master jabatan bila baru)
  const handleSaveProfile = async () => {
    if (!user) return;
    const upperName = toUpperText(name);
    const cleanEmail = email.trim().toLowerCase();
    const cleanNip = sanitizeNip18(nip);
    const cleanJabatan = toProperCase(jabatanText);

    if (upperName.length < 3) {
      addToast("Nama lengkap minimal 3 karakter", "error");
      return;
    }
    if (!cleanEmail.includes("@") || !cleanEmail.includes(".")) {
      addToast("Format email tidak valid", "error");
      return;
    }
    if (currentPegawai) {
      if (isAsnSekretariat && cleanNip.length !== 18) {
        addToast("NIP wajib tepat 18 digit angka untuk ASN/Sekretariat", "error");
        return;
      }
      if (!isAsnSekretariat && cleanNip.length > 0 && cleanNip.length !== 18) {
        addToast("Jika diisi, NIP wajib tepat 18 digit angka", "error");
        return;
      }
      if (cleanJabatan.length < 3) {
        addToast("Jabatan minimal 3 karakter", "error");
        return;
      }
      if (isAsnSekretariat && !pangkatId) {
        addToast(
          "Pangkat / Golongan wajib dipilih untuk ASN/Sekretariat",
          "error",
        );
        return;
      }
    }

    setName(upperName);
    setEmail(cleanEmail);
    setNip(cleanNip);
    setJabatanText(cleanJabatan);

    setIsSavingProfile(true);
    try {
      // 1. Pastikan Jabatan tersedia di Master Jabatan (format Proper Case)
      let resolvedJabatanId = currentPegawai?.jabatanId ?? "";
      if (currentPegawai && cleanJabatan) {
        const existingJabatan = jabatans.find(
          (item) =>
            toProperCase(item.nama).toLowerCase() ===
            cleanJabatan.toLowerCase(),
        );
        if (existingJabatan?.id) {
          resolvedJabatanId = existingJabatan.id;
        } else {
          const createdJabatan = await jabatanService.apiCreate({
            nama: cleanJabatan,
          });
          resolvedJabatanId = createdJabatan.id || resolvedJabatanId;
          await queryClient.invalidateQueries({ queryKey: ["jabatan"] });
        }
      }

      // 2. Perbarui data akun di database (user_accounts)
      await userAccountService.apiUpdate(user.id, {
        name: upperName,
        email: cleanEmail,
      });

      // 3. Perbarui data pegawai di database (pegawai) bila terhubung
      if (currentPegawai?.id) {
        await pegawaiService.apiUpdate(currentPegawai.id, {
          ...currentPegawai,
          nama: upperName,
          nip: cleanNip,
          jabatanId: resolvedJabatanId,
          pangkatId,
        });
        await queryClient.invalidateQueries({ queryKey: ["pegawai"] });
      }
      await queryClient.invalidateQueries({ queryKey: ["akun-pengguna"] });
      await queryClient.invalidateQueries({ queryKey: ["pangkat"] });
      useJabatanStore.getState().load();
      usePegawaiStore.getState().load();

      // 4. Perbarui sesi aktif di header & halaman ini
      updateProfile(upperName, cleanEmail);

      useActivityStore.getState().add({
        action: "Update",
        module: "Profil",
        description: `Memperbarui profil mandiri (${upperName}${cleanNip ? ` • NIP ${cleanNip}` : ""})`,
        user: upperName,
      });
      addToast(
        "Profil dan data kepegawaian berhasil diperbarui di database",
        "success",
      );
    } catch (err) {
      addToast(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan perubahan profil ke database.",
        "error",
      );
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Change Password
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user) {
      addToast("Sesi pengguna tidak valid. Silakan masuk kembali.", "error");
      return;
    }

    if (!oldPassword) {
      addToast("Silakan masukkan password lama Anda", "error");
      return;
    }

    if (newPassword.length < 6) {
      addToast("Password baru minimal 6 karakter", "error");
      return;
    }

    if (newPassword === oldPassword) {
      addToast("Password baru tidak boleh sama dengan password lama", "error");
      return;
    }

    if (newPassword !== confirmPassword) {
      addToast("Konfirmasi password baru tidak cocok", "error");
      return;
    }

    setIsChangingPassword(true);
    try {
      const targetUserId =
        user.username.toLowerCase() === "admin" || user.id === "user-admin"
          ? "user-admin"
          : user.id;

      const success = await AuthService.changePassword(
        targetUserId,
        oldPassword,
        newPassword,
      );

      if (success) {
        setOldPassword("");
        setNewPassword("");
        setConfirmPassword("");
        useActivityStore.getState().add({
          action: "Update",
          module: "Keamanan Akun",
          description: `Pengguna ${user.name} berhasil mengubah password secara mandiri`,
          user: user.name,
        });
        addToast(
          "Password berhasil diubah. Silakan gunakan password baru pada login berikutnya.",
          "success",
        );
      } else {
        addToast("Password lama yang Anda masukkan tidak sesuai", "error");
      }
    } catch (err) {
      addToast(
        err instanceof Error
          ? err.message
          : "Gagal mengubah password. Silakan coba lagi.",
        "error",
      );
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6 pb-12">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-black tracking-tight text-foreground">
          Profil Saya
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Kelola identitas akun, data kepegawaian, foto profil, dan kata sandi
          Anda.
        </p>
      </div>

      <PushNotificationCard />

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Left Column: User Summary Card */}
        <div className="md:col-span-4">
          <Card className="border border-border/80 shadow-xs">
            <CardContent className="pt-6 text-center space-y-4">
              <div className="relative mx-auto w-24 h-24">
                <div className="w-24 h-24 rounded-full bg-primary/10 border-2 border-primary/25 flex items-center justify-center text-primary font-black text-3xl shadow-inner overflow-hidden">
                  {activeAvatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeAvatar}
                      alt={user?.name || "Foto profil"}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    user?.name?.charAt(0)?.toUpperCase() || "U"
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isProcessingAvatar}
                  className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-primary text-primary-foreground shadow-md border-2 border-card flex items-center justify-center hover:bg-primary/90 transition-colors cursor-pointer disabled:opacity-60"
                  title="Upload Foto Profil (maks. 500 KB)"
                  aria-label="Upload Foto Profil"
                >
                  <Camera className="w-4 h-4" />
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.JPG,.JPEG,.png,.PNG,.webp,.WEBP,.jfif,.JFIF,image/jpeg,image/jpg,image/pjpeg,image/png,image/webp"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <div className="flex items-center justify-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isProcessingAvatar}
                    className="h-7 px-2.5 text-[11px] gap-1.5"
                  >
                    <Camera className="w-3 h-3" />
                    {isProcessingAvatar ? "Mengunggah..." : "Upload Foto"}
                  </Button>
                  {activeAvatar && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleRemoveAvatar}
                      disabled={isProcessingAvatar}
                      className="h-7 px-2 text-[11px] text-destructive hover:bg-destructive/10 gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      Hapus
                    </Button>
                  )}
                </div>
                <span className="text-[10px] text-muted-foreground">
                  JPG, JPEG, PNG, atau WebP (maks. 500 KB &bull; tersinkron cloud)
                </span>
              </div>

              <div>
                <h3 className="font-extrabold text-base text-foreground">
                  {user?.name || "Nama Pengguna"}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  @{user?.username || "username"}
                </p>
              </div>

              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary font-bold text-xs">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{user?.role || "Pegawai"}</span>
              </div>

              <div className="pt-3 border-t border-border/60 text-left space-y-2 text-xs">
                <div className="flex justify-between gap-2 text-muted-foreground">
                  <span className="shrink-0">ID Akun:</span>
                  <span className="font-mono text-foreground font-semibold text-right">
                    {user?.id}
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-muted-foreground">
                  <span className="shrink-0">Email:</span>
                  <span
                    className="text-foreground font-semibold truncate max-w-[170px] text-right"
                    title={user?.email}
                  >
                    {user?.email || "-"}
                  </span>
                </div>
                {user?.pegawaiId && (
                  <div className="flex justify-between gap-2 text-muted-foreground">
                    <span className="shrink-0">ID Pegawai:</span>
                    <span className="font-mono text-foreground font-semibold text-right">
                      {user.pegawaiId}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-2 text-muted-foreground pt-1.5 border-t border-border/50">
                  <span className="shrink-0">NIP:</span>
                  <span className="font-mono text-foreground font-semibold text-right">
                    {summaryNip}
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-muted-foreground">
                  <span className="shrink-0">Jabatan:</span>
                  <span
                    className="text-foreground font-semibold text-right leading-snug"
                    title={summaryJabatan}
                  >
                    {summaryJabatan}
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-muted-foreground">
                  <span className="shrink-0">Pangkat/Gol.:</span>
                  <span
                    className="text-foreground font-semibold text-right leading-snug"
                    title={summaryPangkat}
                  >
                    {summaryPangkat}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Edit Forms */}
        <div className="md:col-span-8 space-y-6">
          {/* Card 1: Informasi Profil & Kepegawaian Mandiri */}
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-bold flex items-center gap-2 text-foreground">
                <User className="w-4 h-4 text-primary" />
                <span>Informasi Akun &amp; Kepegawaian</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Perubahan langsung memperbarui database. Nama otomatis{" "}
                <strong>HURUF BESAR</strong>, Jabatan otomatis{" "}
                <strong>Proper Case</strong>, dan NIP dikunci{" "}
                <strong>18 digit</strong>.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-foreground">
                    Username
                  </label>
                  <Input
                    value={user?.username ?? ""}
                    disabled
                    className="bg-muted/50 cursor-not-allowed text-xs font-mono"
                  />
                  <span className="text-[10px] text-muted-foreground">
                    Username dikelola oleh Administrator
                  </span>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-foreground">
                    Peran / Hak Akses
                  </label>
                  <Input
                    value={user?.role ?? ""}
                    disabled
                    className="bg-muted/50 cursor-not-allowed text-xs"
                  />
                  <span className="text-[10px] text-muted-foreground">
                    Sesuai penugasan Master Pegawai
                  </span>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-foreground">
                  Nama Lengkap <span className="text-destructive">*</span>
                </label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value.toUpperCase())}
                  onBlur={() => setName((prev) => toUpperText(prev))}
                  placeholder="CONTOH: ERIYANTO MOHAMAD, S.E."
                  className="text-xs uppercase font-semibold"
                />
                <span className="text-[10px] text-muted-foreground">
                  Otomatis diformat HURUF BESAR (UPPER TEXT).
                </span>
              </div>

              {currentPegawai && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-foreground">
                        NIP{" "}
                        {isAsnSekretariat && (
                          <span className="text-destructive">*</span>
                        )}
                      </label>
                      <Input
                        value={nip}
                        onChange={(e) => setNip(sanitizeNip18(e.target.value))}
                        inputMode="numeric"
                        maxLength={18}
                        placeholder={
                          isAsnSekretariat
                            ? "Masukkan 18 digit NIP"
                            : "Opsional (18 digit jika ada)"
                        }
                        className="text-xs font-mono"
                      />
                      <span
                        className={`text-[10px] ${
                          nip.length > 0 && nip.length !== 18
                            ? "text-destructive font-semibold"
                            : "text-muted-foreground"
                        }`}
                      >
                        {nip.length}/18 digit angka
                        {!isAsnSekretariat
                          ? " (kosongkan bila tidak memiliki NIP)"
                          : ""}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-foreground">
                        Pangkat / Golongan{" "}
                        {isAsnSekretariat && (
                          <span className="text-destructive">*</span>
                        )}
                      </label>
                      <Select
                        value={pangkatId}
                        onChange={(e) => setPangkatId(e.target.value)}
                        className="text-xs"
                      >
                        <option value="">
                          {isAsnSekretariat
                            ? "-- Pilih Pangkat / Golongan --"
                            : "-- Tidak Ada / Komisioner --"}
                        </option>
                        {pangkats.map((item) => (
                          <option key={item.id} value={item.id}>
                            {toProperCase(item.namaPangkat)} ({item.golongan})
                          </option>
                        ))}
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-foreground">
                      Jabatan <span className="text-destructive">*</span>
                    </label>
                    <Input
                      value={jabatanText}
                      onChange={(e) => setJabatanText(e.target.value)}
                      onBlur={() =>
                        setJabatanText((prev) => toProperCase(prev))
                      }
                      list="espinas-jabatan-options"
                      placeholder="Contoh: Kepala Sub Bagian Keuangan"
                      className="text-xs"
                    />
                    <datalist id="espinas-jabatan-options">
                      {jabatans.map((item) => (
                        <option
                          key={item.id}
                          value={toProperCase(item.nama)}
                        />
                      ))}
                    </datalist>
                    <span className="text-[10px] text-muted-foreground">
                      Pilih dari daftar atau ketik jabatan; otomatis dirapikan
                      ke Proper Case (Huruf Kapital di Depan Kata).
                    </span>
                  </div>
                </>
              )}

              <div className="space-y-1">
                <label className="text-xs font-bold text-foreground">
                  Alamat Email <span className="text-destructive">*</span>
                </label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@kpu.go.id"
                  className="text-xs"
                />
              </div>

              <div className="pt-2 flex justify-end">
                <Button
                  onClick={handleSaveProfile}
                  disabled={isSavingProfile}
                  className="gap-2 text-xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>
                    {isSavingProfile ? "Menyimpan..." : "Simpan Profil"}
                  </span>
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Ubah Password Mandiri */}
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-bold flex items-center gap-2 text-foreground">
                <KeyRound className="w-4 h-4 text-primary" />
                <span>Ubah Password Mandiri</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Perbarui kata sandi akun Anda secara berkala untuk menjaga
                keamanan data.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleChangePassword} className="space-y-4">
                {/* Password Lama */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <Lock className="w-3 h-3 text-muted-foreground" />
                    <span>Password Saat Ini (Lama)</span>
                    <span className="text-destructive">*</span>
                  </label>
                  <div className="relative">
                    <Input
                      type={showOldPassword ? "text" : "password"}
                      value={oldPassword}
                      onChange={(e) => setOldPassword(e.target.value)}
                      placeholder="Masukkan password saat ini"
                      className="text-xs pr-10"
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowOldPassword(!showOldPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1"
                      aria-label={
                        showOldPassword
                          ? "Sembunyikan password"
                          : "Tampilkan password"
                      }
                    >
                      {showOldPassword ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Password Baru */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                      <KeyRound className="w-3 h-3 text-muted-foreground" />
                      <span>Password Baru</span>
                      <span className="text-destructive">*</span>
                    </label>
                    <div className="relative">
                      <Input
                        type={showNewPassword ? "text" : "password"}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Minimal 6 karakter"
                        className="text-xs pr-10"
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1"
                        aria-label={
                          showNewPassword
                            ? "Sembunyikan password"
                            : "Tampilkan password"
                        }
                      >
                        {showNewPassword ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Konfirmasi Password Baru */}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                      <CheckCircle2 className="w-3 h-3 text-muted-foreground" />
                      <span>Konfirmasi Password Baru</span>
                      <span className="text-destructive">*</span>
                    </label>
                    <div className="relative">
                      <Input
                        type={showConfirmPassword ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Ulangi password baru"
                        className="text-xs pr-10"
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setShowConfirmPassword(!showConfirmPassword)
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1"
                        aria-label={
                          showConfirmPassword
                            ? "Sembunyikan password"
                            : "Tampilkan password"
                        }
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Match indicator */}
                {confirmPassword && (
                  <div className="text-[11px] flex items-center gap-1.5">
                    {newPassword === confirmPassword ? (
                      <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Password
                        konfirmasi cocok
                      </span>
                    ) : (
                      <span className="text-destructive flex items-center gap-1 font-semibold">
                        <AlertCircle className="w-3.5 h-3.5" /> Password
                        konfirmasi belum cocok
                      </span>
                    )}
                  </div>
                )}

                <div className="pt-2 flex justify-end">
                  <Button
                    type="submit"
                    disabled={
                      isChangingPassword ||
                      !oldPassword ||
                      !newPassword ||
                      !confirmPassword
                    }
                    className="gap-2 text-xs"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>
                      {isChangingPassword
                        ? "Memproses..."
                        : "Perbarui Password"}
                    </span>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>

      <AvatarCropDialog
        key={cropSource ?? "closed"}
        imageSrc={cropSource}
        isSaving={isProcessingAvatar}
        onCancel={() => setCropSource(null)}
        onConfirm={handleConfirmCroppedAvatar}
      />
    </div>
  );
}
