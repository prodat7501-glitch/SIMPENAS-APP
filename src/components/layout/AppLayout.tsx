"use client";

import React, { useState, useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Menu,
  X,
  Sun,
  Moon,
  Bell,
  User,
  ChevronDown,
  LayoutDashboard,
  Users,
  Building,
  FileText,
  FileCheck,
  Wallet,
  Settings,
  FolderOpen,
  LogOut,
  Map,
  ShieldCheck,
  ClipboardList,
  Archive,
  UserCog,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import {
  isNotificationVisibleFor,
  useNotificationStore,
} from "@/stores/notification.store";
import { ConnectionStatus } from "./ConnectionStatus";
import { usePegawai } from "@/modules/pegawai/usePegawai";
import { approvalService } from "@/modules/approval/approval.service";
import { penomoranService } from "@/modules/pengaturan/penomoran.service";
import { useJabatan } from "@/modules/jabatan/useJabatan";
import { usePangkat } from "@/modules/pangkat/usePangkat";
import { resolveCurrentPegawai } from "@/lib/document-access";
import { getStoredAvatar } from "@/lib/profile-avatar";
import { toProperCase } from "@/lib/text-format";

interface AppLayoutProps {
  children: React.ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);
  const [masterMenuOpen, setMasterMenuOpen] = useState(false);
  const [transaksiMenuOpen, setTransaksiMenuOpen] = useState(false);
  const [keuanganMenuOpen, setKeuanganMenuOpen] = useState(false);

  const { user, logout, hasPermission, hasHydrated } = useAuth();
  const { items: pegawais } = usePegawai();
  const { items: jabatans } = useJabatan();
  const { items: pangkats } = usePangkat();
  const currentPegawai = resolveCurrentPegawai(user, pegawais);
  const sidebarNip = currentPegawai?.nip?.trim() || "-";
  const sidebarJabatan =
    toProperCase(
      jabatans.find((item) => item.id === currentPegawai?.jabatanId)?.nama || "",
    ) || "-";
  const sidebarPangkatItem = pangkats.find(
    (item) => item.id === currentPegawai?.pangkatId,
  );
  const sidebarPangkat = sidebarPangkatItem
    ? `${toProperCase(sidebarPangkatItem.namaPangkat)} (${sidebarPangkatItem.golongan})`
    : "-";
  const activeAvatar =
    user?.avatar || getStoredAvatar(user?.id, user?.pegawaiId);
  const { notifications, markAllAsRead } = useNotificationStore();
  const notifDropdownRef = useRef<HTMLDivElement>(null);
  const userDropdownRef = useRef<HTMLDivElement>(null);

  // Tutup dropdown notifikasi & profil saat klik di luar atau menekan Escape
  useEffect(() => {
    if (!notifDropdownOpen && !userDropdownOpen) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (
        notifDropdownOpen &&
        notifDropdownRef.current &&
        target &&
        !notifDropdownRef.current.contains(target)
      ) {
        setNotifDropdownOpen(false);
      }
      if (
        userDropdownOpen &&
        userDropdownRef.current &&
        target &&
        !userDropdownRef.current.contains(target)
      ) {
        setUserDropdownOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setNotifDropdownOpen(false);
        setUserDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [notifDropdownOpen, userDropdownOpen]);
  const visibleNotifications = notifications.filter((notification) =>
    isNotificationVisibleFor(notification, user?.pegawaiId),
  );
  const visibleUnreadCount = visibleNotifications.filter(
    (notification) => !notification.read,
  ).length;

  // Sinkronkan notifikasi real-time dari server & riwayat approval untuk perangkat aktif
  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    const syncNotifications = async () => {
      try {
        await useNotificationStore.getState().load();
        const history = await approvalService.listHistory();
        if (!active) return;
        useNotificationStore
          .getState()
          .syncFromApprovalHistory(history, user.pegawaiId);
      } catch {
        // Biarkan berjalan diam-diam agar tidak mengganggu navigasi pengguna
      }
    };
    void syncNotifications();
    const handleFocus = () => {
      void syncNotifications();
    };
    window.addEventListener("focus", handleFocus);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void syncNotifications();
      }
    }, 60000);
    return () => {
      active = false;
      window.removeEventListener("focus", handleFocus);
      window.clearInterval(interval);
    };
  }, [user?.id, user?.pegawaiId]);

  // Avoid hydration mismatch
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
    try {
      if (localStorage.getItem("espinas_sidebar_collapsed") === "true") {
        setSidebarCollapsed(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("espinas_sidebar_collapsed", String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  // Redirect to login if mounted & hydrated but session is missing
  useEffect(() => {
    if (mounted && hasHydrated && !user) {
      router.replace("/login");
    }
  }, [mounted, hasHydrated, user, router]);

  // Tarik pengaturan penomoran & riwayat booking terbaru dari Google Sheet sekali per sesi
  const currentUserId = user?.id;
  useEffect(() => {
    if (mounted && hasHydrated && currentUserId) {
      void penomoranService.apiPullAndMerge();
    }
  }, [mounted, hasHydrated, currentUserId]);

  // Open sidebar parent menus automatically if active child exists
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (pathname.startsWith("/master")) setMasterMenuOpen(true);
    if (
      ["/nota-dinas", "/spt", "/sppd", "/laporan"].some((p) =>
        pathname.startsWith(p),
      )
    )
      setTransaksiMenuOpen(true);
    if (
      [
        "/spj",
        "/spby",
        "/daftar-nominatif",
        "/tanda-terima",
        "/kuitansi",
        "/arsip-spj",
      ].some((p) => pathname.startsWith(p))
    )
      setKeuanganMenuOpen(true);
  }, [pathname]);

  // Navigation logic and active matching
  const isActive = (path: string) =>
    pathname === path || pathname.startsWith(path + "/");

  // Dynamic Breadcrumb generation
  const getBreadcrumbs = () => {
    const segments = pathname.split("/").filter(Boolean);
    const breadcrumbs = [{ name: "ESPINAS", href: "/dashboard" }];

    let currentHref = "";
    segments.forEach((segment) => {
      currentHref += `/${segment}`;

      let name = segment;
      if (segment === "dashboard") name = "Dashboard";
      else if (segment === "master") name = "Master Data";
      else if (segment === "pegawai") name = "Pegawai";
      else if (segment === "akun-pengguna") name = "Akun Pengguna";
      else if (segment === "jabatan") name = "Jabatan";
      else if (segment === "unit-kerja") name = "Unit Kerja";
      else if (segment === "pangkat") name = "Pangkat & Golongan";
      else if (segment === "dipa") name = "Anggaran DIPA";
      else if (segment === "penandatangan") name = "Pejabat Penandatangan";
      else if (segment === "sbm") name = "Standar Biaya (SBM)";
      else if (segment === "nota-dinas") name = "Nota Dinas";
      else if (segment === "spt") name = "Surat Perintah Tugas (SPT)";
      else if (segment === "sppd") name = "SPPD";
      else if (segment === "laporan") name = "Laporan Perjalanan";
      else if (segment === "spj") name = "Validasi SPJ dan Pembayaran";
      else if (segment === "spby") name = "Surat Perintah Bayar (SPBY)";
      else if (segment === "daftar-nominatif") name = "Daftar Nominatif";
      else if (segment === "tanda-terima") name = "Tanda Terima";
      else if (segment === "kuitansi") name = "Kuitansi";
      else if (segment === "arsip-spj") name = "Arsip SPJ";
      else if (segment === "rekapitulasi") name = "Rekapitulasi";
      else if (segment === "pengaturan") name = "Pengaturan";
      else if (segment === "demo-components") name = "Demo Komponen";

      // Capitalize first letter
      name = name.charAt(0).toUpperCase() + name.slice(1);
      const breadcrumbHref =
        currentHref === "/master"
          ? masterSubmenu[0]?.href || "/master/pegawai"
          : currentHref;
      breadcrumbs.push({ name, href: breadcrumbHref });
    });

    // Remove redundant root if only dashboard is present
    if (segments.length === 1 && segments[0] === "dashboard") {
      return [
        { name: "ESPINAS", href: "/dashboard" },
        { name: "Dashboard", href: "/dashboard" },
      ];
    }

    return breadcrumbs;
  };

  // Master Data submenus filter by permission
  const masterSubmenu = [
    {
      name: "Pegawai",
      href: "/master/pegawai",
      icon: Users,
      show: hasPermission("Master Pegawai", "R"),
    },
    {
      name: "Akun Pengguna",
      href: "/master/akun-pengguna",
      icon: UserCog,
      show: hasPermission("Master Akun Pengguna", "R"),
    },
    {
      name: "Jabatan",
      href: "/master/jabatan",
      icon: Users,
      show: hasPermission("Master Jabatan", "R"),
    },
    {
      name: "Unit Kerja",
      href: "/master/unit-kerja",
      icon: Building,
      show: hasPermission("Master Unit Kerja", "R"),
    },
    {
      name: "Pangkat/Golongan",
      href: "/master/pangkat",
      icon: FileCheck,
      show: hasPermission("Master Pangkat/Golongan", "R"),
    },
    {
      name: "Anggaran DIPA",
      href: "/master/dipa",
      icon: Wallet,
      show: hasPermission("Master Anggaran DIPA", "R"),
    },
    {
      name: "Pejabat Penandatangan",
      href: "/master/penandatangan",
      icon: FileText,
      show: hasPermission("Master Pejabat Penandatangan", "R"),
    },
    {
      name: "Standar Biaya (SBM)",
      href: "/master/sbm",
      icon: ClipboardList,
      show: hasPermission("Master Standar Biaya Masukan", "R"),
    },
  ].filter((item) => item.show);

  // Transaksi submenus filter by permission
  const transaksiSubmenu = [
    {
      name: "Nota Dinas",
      href: "/nota-dinas",
      icon: FileText,
      show: hasPermission("Nota Dinas", "R"),
    },
    {
      name: "Surat Perintah Tugas (SPT)",
      href: "/spt",
      icon: FileCheck,
      show: hasPermission("SPT", "R"),
    },
    {
      name: "SPPD",
      href: "/sppd",
      icon: Map,
      show: hasPermission("SPPD", "R"),
    },
    {
      name: "Laporan Perjalanan",
      href: "/laporan",
      icon: FolderOpen,
      show: hasPermission("Laporan Perjalanan Dinas", "R"),
    },
    {
      name: "Approval SPT dan Nota Dinas",
      href: "/approval",
      icon: ShieldCheck,
      show: hasPermission("Approval", "R"),
    },
  ].filter((item) => item.show);

  // Keuangan submenus filter by permission
  const keuanganSubmenu = [
    {
      name: "Validasi SPJ dan Pembayaran",
      href: "/spj",
      icon: ShieldCheck,
      show: hasPermission("Validasi SPJ dan Pembayaran", "R"),
    },
    {
      name: "Surat Perintah Bayar (SPBY)",
      href: "/spby",
      icon: Wallet,
      show: hasPermission("SPBY", "R"),
    },
    {
      name: "Daftar Nominatif",
      href: "/daftar-nominatif",
      icon: FileText,
      show: hasPermission("Daftar Nominatif", "R"),
    },
    {
      name: "Tanda Terima",
      href: "/tanda-terima",
      icon: FileText,
      show: hasPermission("Tanda Terima", "R"),
    },
    {
      name: "Kuitansi",
      href: "/kuitansi",
      icon: FileText,
      show: hasPermission("Kuitansi", "R"),
    },
    {
      name: "Arsip SPJ",
      href: "/arsip-spj",
      icon: Archive,
      show: hasPermission("Arsip SPJ", "R"),
    },
  ].filter((item) => item.show);

  // General modules permission mapping
  const showMaster = masterSubmenu.length > 0;
  const showTransaksi = transaksiSubmenu.length > 0;
  const showKeuangan = keuanganSubmenu.length > 0;
  const showRekap = hasPermission("Rekapitulasi", "R");
  const showPengaturan = hasPermission("Pengaturan Penomoran", "R");

  return (
    <div className="flex h-screen overflow-hidden bg-background text-foreground transition-colors duration-200">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:bg-primary focus:text-primary-foreground focus:px-4 focus:py-2 focus:rounded-lg"
      >
        Lewati ke konten utama
      </a>
      {/* Sidebar overlay for mobile */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        className={cn(
          "fixed top-0 bottom-0 left-0 z-50 flex flex-col bg-sidebar border-r border-sidebar-border transition-[width,transform] duration-200 lg:static lg:translate-x-0",
          sidebarCollapsed ? "w-72 lg:w-20" : "w-72",
          sidebarOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        {/* Sidebar Brand Header */}
        <div
          className={cn(
            "flex items-center border-b border-sidebar-border transition-all",
            sidebarCollapsed
              ? "min-h-20 justify-center px-2 py-3"
              : "min-h-24 justify-between gap-2 px-3.5 py-3",
          )}
        >
          <Link
            href="/dashboard"
            title="ESPINAS — KPU Kabupaten Gorontalo"
            className={cn(
              "flex min-w-0",
              sidebarCollapsed ? "flex-col items-center gap-1.5" : "flex-col gap-1.5",
            )}
          >
            <div
              className={cn(
                "flex items-center",
                sidebarCollapsed ? "gap-1" : "gap-2",
              )}
            >
              <Image
                src="/images/logo-kpu.png"
                alt="Logo KPU"
                width={34}
                height={34}
                priority
                className={cn(
                  "shrink-0 object-contain",
                  sidebarCollapsed ? "h-7 w-7" : "h-8.5 w-8.5",
                )}
              />
              {!sidebarCollapsed && (
                <span className="h-6 w-px bg-sidebar-border shrink-0" />
              )}
              <Image
                src="/images/logo-espinas.png"
                alt="Logo ESPINAS"
                width={34}
                height={34}
                priority
                className={cn(
                  "shrink-0 object-contain",
                  sidebarCollapsed ? "h-7 w-7" : "h-8.5 w-8.5",
                )}
              />
              {!sidebarCollapsed && (
                <span className="min-w-0 leading-tight">
                  <span className="block text-base font-black tracking-tight text-primary">
                    ESPINAS
                  </span>
                  <span className="block text-[9px] font-bold text-sidebar-foreground/75 truncate">
                    KPU Kab. Gorontalo
                  </span>
                </span>
              )}
            </div>
            {!sidebarCollapsed && (
              <span className="block text-[8.5px] font-semibold leading-snug tracking-tight text-sidebar-foreground/65">
                Sarana Pemantauan Informasi dan Pengelolaan Perjalanan Dinas secara elektronik
              </span>
            )}
          </Link>
          <button
            onClick={() => setSidebarOpen(false)}
            className="p-1 rounded-md text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground lg:hidden shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sidebar Content Links */}
        <nav
          className={cn(
            "flex-1 py-6 overflow-y-auto space-y-1",
            sidebarCollapsed ? "px-2.5" : "px-4",
          )}
        >
          {/* Dashboard URL */}
          <Link
            href="/dashboard"
            title="Dashboard"
            className={cn(
              "flex items-center rounded-lg text-sm font-semibold transition-all",
              sidebarCollapsed ? "justify-center p-3" : "gap-3 px-4 py-3",
              isActive("/dashboard")
                ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm"
                : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
            )}
          >
            <LayoutDashboard className="w-5 h-5 shrink-0" />
            {!sidebarCollapsed && <span>Dashboard</span>}
          </Link>

          {/* Master Submenu Group */}
          {showMaster && (
            <div>
              <button
                onClick={() => {
                  if (sidebarCollapsed) {
                    setSidebarCollapsed(false);
                    try {
                      localStorage.setItem("espinas_sidebar_collapsed", "false");
                    } catch {
                      // ignore storage errors
                    }
                    setMasterMenuOpen(true);
                  } else {
                    setMasterMenuOpen(!masterMenuOpen);
                  }
                }}
                aria-expanded={masterMenuOpen}
                title="Master Data"
                className={cn(
                  "flex items-center w-full rounded-lg text-sm font-semibold text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all",
                  sidebarCollapsed
                    ? "justify-center p-3"
                    : "justify-between px-4 py-3",
                )}
              >
                <div className="flex items-center gap-3">
                  <Users className="w-5 h-5 shrink-0" />
                  {!sidebarCollapsed && <span>Master Data</span>}
                </div>
                {!sidebarCollapsed && (
                  <ChevronDown
                    className={cn(
                      "w-4 h-4 transition-transform duration-200",
                      masterMenuOpen && "rotate-180",
                    )}
                  />
                )}
              </button>
              {masterMenuOpen && !sidebarCollapsed && (
                <div className="mt-1 ml-4 pl-4 border-l border-sidebar-border space-y-1">
                  {masterSubmenu.map((sub) => (
                    <Link
                      key={sub.name}
                      href={sub.href}
                      prefetch={false}
                      className={cn(
                        "flex items-center gap-3 px-4 py-2 rounded-lg text-xs font-medium transition-all",
                        isActive(sub.href)
                          ? "bg-sidebar-accent text-primary font-semibold"
                          : "text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent",
                      )}
                    >
                      <sub.icon className="w-4 h-4 shrink-0" />
                      <span>{sub.name}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Transaksi Submenu Group */}
          {showTransaksi && (
            <div>
              <button
                onClick={() => {
                  if (sidebarCollapsed) {
                    setSidebarCollapsed(false);
                    try {
                      localStorage.setItem("espinas_sidebar_collapsed", "false");
                    } catch {
                      // ignore storage errors
                    }
                    setTransaksiMenuOpen(true);
                  } else {
                    setTransaksiMenuOpen(!transaksiMenuOpen);
                  }
                }}
                aria-expanded={transaksiMenuOpen}
                title="Perjalanan Dinas"
                className={cn(
                  "flex items-center w-full rounded-lg text-sm font-semibold text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all",
                  sidebarCollapsed
                    ? "justify-center p-3"
                    : "justify-between px-4 py-3",
                )}
              >
                <div className="flex items-center gap-3">
                  <FileText className="w-5 h-5 shrink-0" />
                  {!sidebarCollapsed && <span>Perjalanan Dinas</span>}
                </div>
                {!sidebarCollapsed && (
                  <ChevronDown
                    className={cn(
                      "w-4 h-4 transition-transform duration-200",
                      transaksiMenuOpen && "rotate-180",
                    )}
                  />
                )}
              </button>
              {transaksiMenuOpen && !sidebarCollapsed && (
                <div className="mt-1 ml-4 pl-4 border-l border-sidebar-border space-y-1">
                  {transaksiSubmenu.map((sub) => (
                    <Link
                      key={sub.name}
                      href={sub.href}
                      prefetch={false}
                      className={cn(
                        "flex items-center gap-3 px-4 py-2 rounded-lg text-xs font-medium transition-all",
                        isActive(sub.href)
                          ? "bg-sidebar-accent text-primary font-semibold"
                          : "text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent",
                      )}
                    >
                      <sub.icon className="w-4 h-4 shrink-0" />
                      <span>{sub.name}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Keuangan Submenu Group */}
          {showKeuangan && (
            <div>
              <button
                onClick={() => {
                  if (sidebarCollapsed) {
                    setSidebarCollapsed(false);
                    try {
                      localStorage.setItem("espinas_sidebar_collapsed", "false");
                    } catch {
                      // ignore storage errors
                    }
                    setKeuanganMenuOpen(true);
                  } else {
                    setKeuanganMenuOpen(!keuanganMenuOpen);
                  }
                }}
                aria-expanded={keuanganMenuOpen}
                title="Administrasi Keuangan"
                className={cn(
                  "flex items-center w-full rounded-lg text-sm font-semibold text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all",
                  sidebarCollapsed
                    ? "justify-center p-3"
                    : "justify-between px-4 py-3",
                )}
              >
                <div className="flex items-center gap-3">
                  <Wallet className="w-5 h-5 shrink-0" />
                  {!sidebarCollapsed && <span>Administrasi Keuangan</span>}
                </div>
                {!sidebarCollapsed && (
                  <ChevronDown
                    className={cn(
                      "w-4 h-4 transition-transform duration-200",
                      keuanganMenuOpen && "rotate-180",
                    )}
                  />
                )}
              </button>
              {keuanganMenuOpen && !sidebarCollapsed && (
                <div className="mt-1 ml-4 pl-4 border-l border-sidebar-border space-y-1">
                  {keuanganSubmenu.map((sub) => (
                    <Link
                      key={sub.name}
                      href={sub.href}
                      prefetch={false}
                      className={cn(
                        "flex items-center gap-3 px-4 py-2 rounded-lg text-xs font-medium transition-all",
                        isActive(sub.href)
                          ? "bg-sidebar-accent text-primary font-semibold"
                          : "text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent",
                      )}
                    >
                      <sub.icon className="w-4 h-4 shrink-0" />
                      <span>{sub.name}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* General Links */}
          {showRekap && (
            <Link
              href="/rekapitulasi"
              title="Rekapitulasi"
              className={cn(
                "flex items-center rounded-lg text-sm font-semibold transition-all",
                sidebarCollapsed ? "justify-center p-3" : "gap-3 px-4 py-3",
                isActive("/rekapitulasi")
                  ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm"
                  : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              )}
            >
              <BarChart3Icon className="w-5 h-5 shrink-0" />
              {!sidebarCollapsed && <span>Rekapitulasi</span>}
            </Link>
          )}

          {showPengaturan && (
            <Link
              href="/pengaturan"
              title="Pengaturan"
              className={cn(
                "flex items-center rounded-lg text-sm font-semibold transition-all",
                sidebarCollapsed ? "justify-center p-3" : "gap-3 px-4 py-3",
                isActive("/pengaturan")
                  ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm"
                  : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              )}
            >
              <Settings className="w-5 h-5 shrink-0" />
              {!sidebarCollapsed && <span>Pengaturan</span>}
            </Link>
          )}

          {hasPermission("Manajemen Dokumen", "R") && (
            <Link
              href="/dokumen"
              title="Manajemen Dokumen"
              className={cn(
                "flex items-center rounded-lg text-sm font-semibold transition-all",
                sidebarCollapsed ? "justify-center p-3" : "gap-3 px-4 py-3",
                isActive("/dokumen")
                  ? "bg-sidebar-primary text-sidebar-primary-foreground"
                  : "text-sidebar-foreground/80 hover:bg-sidebar-accent",
              )}
            >
              <FolderOpen className="w-5 h-5 shrink-0" />
              {!sidebarCollapsed && <span>Manajemen Dokumen</span>}
            </Link>
          )}
          {hasPermission("Notifikasi", "R") && (
            <Link
              href="/notifikasi"
              title="Notifikasi"
              className={cn(
                "flex items-center rounded-lg text-sm font-semibold transition-all",
                sidebarCollapsed ? "justify-center p-3" : "gap-3 px-4 py-3",
                isActive("/notifikasi")
                  ? "bg-sidebar-primary text-sidebar-primary-foreground"
                  : "text-sidebar-foreground/80 hover:bg-sidebar-accent",
              )}
            >
              <Bell className="w-5 h-5 shrink-0" />
              {!sidebarCollapsed && <span>Notifikasi</span>}
            </Link>
          )}
          {hasPermission("Log Aktivitas", "R") && (
            <Link
              href="/log-aktivitas"
              title="Log Aktivitas"
              className={cn(
                "flex items-center rounded-lg text-sm font-semibold transition-all",
                sidebarCollapsed ? "justify-center p-3" : "gap-3 px-4 py-3",
                isActive("/log-aktivitas")
                  ? "bg-sidebar-primary text-sidebar-primary-foreground"
                  : "text-sidebar-foreground/80 hover:bg-sidebar-accent",
              )}
            >
              <ClipboardList className="w-5 h-5 shrink-0" />
              {!sidebarCollapsed && <span>Log Aktivitas</span>}
            </Link>
          )}
        </nav>

        {/* Sidebar User Footer */}
        <div
          className={cn(
            "border-t border-sidebar-border bg-sidebar-accent/30",
            sidebarCollapsed ? "p-2.5 flex justify-center" : "p-3.5",
          )}
        >
          {sidebarCollapsed ? (
            <Link
              href="/profile"
              title={`${user?.name || "Profil Saya"}\nNIP: ${sidebarNip}\nJabatan: ${sidebarJabatan}\nPangkat: ${sidebarPangkat}`}
              className="w-11 h-11 rounded-xl border-2 border-primary/25 bg-primary/10 overflow-hidden flex items-center justify-center text-primary font-black text-base shadow-sm hover:border-primary/60 transition-colors"
            >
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
            </Link>
          ) : (
            <Link
              href="/profile"
              className="block rounded-2xl border border-sidebar-border/80 bg-card/80 p-3 shadow-xs transition-colors hover:border-primary/40 hover:bg-card"
              title="Buka Profil Saya"
            >
              <div className="flex flex-col items-center text-center gap-2.5">
                <div className="w-full max-w-[216px] aspect-square rounded-xl border-2 border-primary/25 bg-primary/10 overflow-hidden flex items-center justify-center text-primary font-black text-5xl shadow-sm shrink-0">
                  {activeAvatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeAvatar}
                      alt={user?.name || "Foto profil"}
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    user?.name?.charAt(0)?.toUpperCase() || "U"
                  )}
                </div>
                <div className="w-full min-w-0">
                  <p className="text-xs font-extrabold text-foreground leading-snug break-words">
                    {user?.name || "Nama Pengguna"}
                  </p>
                  <span className="mt-1 inline-block rounded-full bg-primary/10 px-2 py-0.5 text-[9.5px] font-bold text-primary">
                    {user?.role || "Role Hak Akses"}
                  </span>
                </div>
              </div>
              <div className="mt-2.5 pt-2 border-t border-sidebar-border/70 space-y-1 text-[10px] leading-tight">
                <div className="flex justify-between gap-2">
                  <span className="text-sidebar-foreground/60 shrink-0">NIP</span>
                  <span className="font-mono font-semibold text-foreground text-right truncate">
                    {sidebarNip}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-sidebar-foreground/60 shrink-0">Jabatan</span>
                  <span
                    className="font-semibold text-foreground text-right leading-snug line-clamp-2"
                    title={sidebarJabatan}
                  >
                    {sidebarJabatan}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-sidebar-foreground/60 shrink-0">Pangkat</span>
                  <span
                    className="font-semibold text-foreground text-right leading-snug line-clamp-2"
                    title={sidebarPangkat}
                  >
                    {sidebarPangkat}
                  </span>
                </div>
              </div>
            </Link>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header Topbar */}
        <header className="flex items-center justify-between h-16 px-6 bg-card border-b border-border shadow-sm">
          <div className="flex items-center gap-3">
            {/* Sidebar toggle button (mobile) */}
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Buka navigasi"
              className="p-1 rounded-md hover:bg-muted text-foreground lg:hidden"
            >
              <Menu className="w-6 h-6" />
            </button>

            {/* Sidebar minimize/expand button (desktop) */}
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              aria-label={
                sidebarCollapsed
                  ? "Perluas panel menu"
                  : "Minimalkan panel menu"
              }
              title={
                sidebarCollapsed
                  ? "Tampilkan tulisan menu"
                  : "Sembunyikan tulisan menu (mode ikon)"
              }
              className="hidden lg:inline-flex items-center justify-center p-2 rounded-lg border border-border/70 bg-muted/30 hover:bg-muted text-foreground transition-colors cursor-pointer"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4 text-primary" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>

            {/* Dynamic Breadcrumbs */}
            <div className="hidden sm:flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              {getBreadcrumbs().map((b, idx, arr) => (
                <React.Fragment key={b.href + idx}>
                  <Link
                    href={b.href}
                    className={cn(
                      "hover:text-foreground transition-colors",
                      idx === arr.length - 1 && "text-foreground font-bold",
                    )}
                  >
                    {b.name}
                  </Link>
                  {idx < arr.length - 1 && (
                    <span className="text-[10px] text-border">/</span>
                  )}
                </React.Fragment>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Status Koneksi Backend */}
            <ConnectionStatus />

            {mounted && (
              <button
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                className="p-2 rounded-lg hover:bg-muted text-foreground transition-colors"
                title="Toggle Theme"
              >
                {theme === "dark" ? (
                  <Sun className="w-5 h-5" />
                ) : (
                  <Moon className="w-5 h-5" />
                )}
              </button>
            )}

            {/* Notifications Dropdown */}
            <div ref={notifDropdownRef} className="relative">
              <button
                onClick={() => {
                  setNotifDropdownOpen(!notifDropdownOpen);
                  setUserDropdownOpen(false);
                  if (!notifDropdownOpen) {
                    markAllAsRead(user?.pegawaiId);
                  }
                }}
                aria-label={
                  visibleUnreadCount > 0
                    ? `Notifikasi, ${visibleUnreadCount} belum dibaca`
                    : "Notifikasi"
                }
                aria-expanded={notifDropdownOpen}
                title={
                  visibleUnreadCount > 0
                    ? `${visibleUnreadCount} notifikasi belum dibaca`
                    : "Tidak ada notifikasi baru"
                }
                className={cn(
                  "relative rounded-xl p-2 transition-all duration-200",
                  visibleUnreadCount > 0
                    ? "bg-danger/10 text-danger ring-2 ring-danger/50 shadow-lg shadow-danger/20 hover:bg-danger/20"
                    : "text-foreground hover:bg-muted",
                )}
              >
                {visibleUnreadCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-xl border border-danger/60 animate-ping"
                  />
                )}
                <Bell
                  className={cn(
                    "relative h-5 w-5",
                    visibleUnreadCount > 0 && "fill-danger/20",
                  )}
                />
                {visibleUnreadCount > 0 && (
                  <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-card bg-danger px-1 text-[9px] font-black leading-none text-white">
                    {visibleUnreadCount > 99 ? "99+" : visibleUnreadCount}
                  </span>
                )}
              </button>

              {notifDropdownOpen && (
                <div className="fixed left-3 right-3 top-[4.25rem] w-auto sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80 bg-card border border-border rounded-xl shadow-lg z-50 py-2">
                  <div className="px-4 py-2 border-b border-border font-bold text-sm">
                    Notifikasi Terbaru
                  </div>
                  <div className="max-h-[60vh] sm:max-h-60 overflow-y-auto">
                    {visibleNotifications.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-muted-foreground">
                        Tidak ada notifikasi baru
                      </div>
                    ) : (
                      visibleNotifications.map((n) => (
                        <Link
                          key={n.id}
                          href={n.actionUrl ?? "/notifikasi"}
                          onClick={() => setNotifDropdownOpen(false)}
                          className={cn(
                            "block border-b border-border/50 px-4 py-3 text-xs hover:bg-muted",
                            n.type === "error" &&
                              "border-l-4 border-l-danger bg-danger/10 hover:bg-danger/15",
                          )}
                        >
                          <p
                            className={cn(
                              "font-semibold text-primary",
                              n.type === "error" && "text-danger",
                            )}
                          >
                            {n.title}
                          </p>
                          <p className="text-muted-foreground mt-1">
                            {n.message}
                          </p>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div ref={userDropdownRef} className="relative">
              <button
                type="button"
                aria-expanded={userDropdownOpen}
                aria-haspopup="menu"
                onClick={() => {
                  setUserDropdownOpen(!userDropdownOpen);
                  setNotifDropdownOpen(false);
                }}
                className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-muted transition-colors"
              >
                <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-white font-semibold text-sm overflow-hidden shrink-0">
                  {activeAvatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeAvatar}
                      alt={user?.name || "Foto profil"}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    user?.name?.charAt(0) || "U"
                  )}
                </div>
                <ChevronDown className="w-4 h-4 text-muted-foreground" />
              </button>

              {userDropdownOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-card border border-border rounded-xl shadow-lg z-50 py-2">
                  <div className="px-4 py-2 border-b border-border">
                    <p className="text-sm font-bold">
                      {user?.name || "Nama User"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {user?.email || "email@kpu.go.id"}
                    </p>
                  </div>
                  <div className="py-1">
                    <Link
                      href="/profile"
                      onClick={() => setUserDropdownOpen(false)}
                      className="flex items-center gap-2 px-4 py-2 text-sm text-foreground hover:bg-muted"
                    >
                      <User className="w-4 h-4" /> Profil Saya
                    </Link>
                  </div>
                  <div className="border-t border-border py-1">
                    <button
                      onClick={() => {
                        setUserDropdownOpen(false);
                        logout();
                      }}
                      className="flex items-center gap-2 w-full px-4 py-2 text-sm text-danger hover:bg-muted text-left"
                    >
                      <LogOut className="w-4 h-4" /> Keluar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Content Body */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 overflow-x-hidden overflow-y-auto bg-background p-3 sm:p-4 lg:p-6"
        >
          {children}
        </main>
      </div>
    </div>
  );
}

// Helper SVG Icon for chart mapping
function BarChart3Icon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <line x1="18" x2="18" y1="20" y2="10" />
      <line x1="12" x2="12" y1="20" y2="4" />
      <line x1="6" x2="6" y1="20" y2="14" />
    </svg>
  );
}
