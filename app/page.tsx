"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Banknote,
  Building2,
  Calculator,
  Calendar as CalendarIcon,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  ClipboardList,
  Clock,
  Download,
  FileCheck,
  FileText,
  Filter,
  Layers,
  MapPin,
  Plane,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  TrendingUp,
  Armchair,
  Users,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { formatDateShortID } from "@/lib/format/date";
import { ModalTambahGroup } from "@/components/modal-tambah-group";
import { formatRupiah } from "@/lib/seed-data/derived";

type DashboardStats = {
  packageCount: number;
  totalSeatQuota: number;
  customerCount: number;
  activeCustomerCount: number;
  bookingCount: number;
  bookingsNeedingFollowUp: number;
  totalBookedSeats: number;
  umrahMeActiveBookingCount: number;
  totalRevenue: number;
  paymentCount: number;
  finance?: { jamaah: number; billed: number; paid: number; remaining: number; paidPercent: number };
  revenueBars: { day: string; amount: number; height: number; active: boolean }[];
};

/** A package's price as staff should read it, or "" when it was never set. Used by every card. */
function priceTextOf(pkg: { numericPrice?: unknown; price?: unknown }) {
  const n = Number(pkg.numericPrice) || 0;
  if (n > 0) return formatRupiah(n);
  const text = String(pkg.price ?? "");
  return text && text !== "Rp 0" ? text : "";
}

/**
 * The poster to show on a group card, or null when the group only has the
 * generic default. Mirrors lib/katalog/store: an uploaded (base64) poster is
 * served by /poster-katalog/poster/<id>, a katalog poster has a 480px thumb.
 */
function posterThumbOf(pkg: { id?: string; posterImg?: unknown }) {
  const value = String(pkg.posterImg ?? "").trim();
  if (!value || value === "/poster-el-massa.png") return null;
  if (value.startsWith("data:")) return pkg.id ? `/poster-katalog/poster/${encodeURIComponent(pkg.id)}` : null;
  if (/^\/poster-katalog\/images\/[^/]+\.webp$/.test(value)) return value.replace("/poster-katalog/images/", "/poster-katalog/images/thumbs/");
  return value;
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, { bg: string; border: string; dot: string }> = {
    Lunas: {
      bg: "bg-emerald-50/80 text-emerald-700",
      border: "border-emerald-200/60",
      dot: "bg-emerald-500",
    },
    DP: {
      bg: "bg-amber-50/80 text-amber-800",
      border: "border-amber-200/60",
      dot: "bg-amber-500",
    },
    "Belum Bayar": {
      bg: "bg-rose-50/80 text-rose-800",
      border: "border-rose-200/60",
      dot: "bg-rose-500",
    },
  };

  const style = styles[status] || styles["Belum Bayar"];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.bg} ${style.border}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {status}
    </span>
  );
}

function UmrahMeBadge({ status }: { status: string }) {
  const isActive = (status || "").toLowerCase().startsWith("aktif");

  const style = isActive
    ? { bg: "bg-emerald-50 text-emerald-700", border: "border-emerald-200", dot: "bg-emerald-500 animate-pulse" }
    : { bg: "bg-stone-100 text-stone-500", border: "border-stone-200", dot: "bg-stone-400" };

  return (
    <span
      className={`inline-flex items-center gap-1 font-mono text-[10px] px-2 py-0.5 rounded-full border font-bold whitespace-nowrap ${style.bg} ${style.border}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      UmrahMe {status || "Nonaktif"}
    </span>
  );
}

function DashboardLiveCalendar() {
  const [currentDate, setCurrentDate] = useState<Date | null>(null);

  useEffect(() => {
    setCurrentDate(new Date());
  }, []);

  const monthNames = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
  ];

  if (!currentDate) return null;

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const firstDayIndex = new Date(year, month, 1).getDay();
  const totalDays = new Date(year, month + 1, 0).getDate();
  const prevMonthTotalDays = new Date(year, month, 0).getDate();

  const today = new Date();
  const isCurrentMonthReal = today.getFullYear() === year && today.getMonth() === month;
  const realTodayDate = today.getDate();

  const daysGrid: { day: number; isCurrentMonth: boolean; isToday?: boolean }[] = [];

  for (let i = firstDayIndex - 1; i >= 0; i--) {
    daysGrid.push({ day: prevMonthTotalDays - i, isCurrentMonth: false });
  }

  for (let i = 1; i <= totalDays; i++) {
    daysGrid.push({ day: i, isCurrentMonth: true, isToday: isCurrentMonthReal && i === realTodayDate });
  }

  const remaining = 35 - daysGrid.length;
  const fillCount = remaining >= 0 ? remaining : 42 - daysGrid.length;
  for (let i = 1; i <= fillCount; i++) {
    daysGrid.push({ day: i, isCurrentMonth: false });
  }

  return (
    <article className="rounded-2xl border border-stone-200/70 bg-white p-5 sm:p-6 shadow-2xs font-sans">
      <div className="mb-4 flex items-center justify-between">
        <button
          type="button"
          onClick={handlePrevMonth}
          className="grid h-6 w-6 place-items-center rounded-md text-stone-400 hover:bg-stone-100 transition active:scale-95 cursor-pointer"
          aria-label="Bulan sebelumnya"
        >
          <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
        </button>
        <p className="text-xs font-bold text-brand-cocoa">
          {monthNames[month]}, {year}
        </p>
        <button
          type="button"
          onClick={handleNextMonth}
          className="grid h-6 w-6 place-items-center rounded-md text-stone-400 hover:bg-stone-100 transition active:scale-95 cursor-pointer"
          aria-label="Bulan selanjutnya"
        >
          <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} />
        </button>
      </div>

      <div className="grid grid-cols-7 text-center text-[10px] font-bold text-stone-400 mb-2">
        <span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span>
      </div>

      <div className="grid grid-cols-7 text-center text-[11px] font-normal gap-y-1.5 text-stone-700">
        {daysGrid.map((item, idx) => {
          if (!item.isCurrentMonth) {
            return (
              <span key={idx} className="text-stone-300">
                {item.day}
              </span>
            );
          }
          if (item.isToday) {
            return (
              <span
                key={idx}
                className="grid h-5 w-5 mx-auto place-items-center rounded-full bg-brand-pink text-white font-bold text-[10px] shadow-2xs"
              >
                {item.day}
              </span>
            );
          }
          return <span key={idx}>{item.day}</span>;
        })}
      </div>
    </article>
  );
}

export default function DashboardPage() {
  const [activeFilter, setActiveFilter] = useState<string>("Semua");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [publishedPackages, setPublishedPackages] = useState<any[]>([]);
  const [isCreateGroupModalOpen, setIsCreateGroupModalOpen] = useState(false);
  const [realBookings, setRealBookings] = useState<any[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);

  /**
   * Kartu sorotan & rekomendasi di tampilan ponsel dulu berisi paket karangan
   * ("Umrah Spesial Oktober", rating 4.9 dari 128 ulasan) yang tidak ada di
   * database -- dan sistem ini memang tidak punya fitur rating sama sekali.
   * Keduanya sekarang memakai grup yang benar-benar terbit, diurutkan dari
   * keberangkatan terdekat.
   */
  /**
   * One view of every group, used by the cards, the seat totals, the desktop
   * list and the phone list alike, so they can never disagree. A group whose
   * departure date has passed is "sudah berangkat": it no longer counts as
   * available, and its seats are no longer for sale.
   */
  const groupRows = useMemo(() => {
    const today = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
    return [...publishedPackages]
      .filter((p) => p?.name)
      .map((pkg) => {
        const jamaah = realBookings
          .filter((b) => (b.packageId ? b.packageId === pkg.id : b.packageName === pkg.name))
          .reduce((sum, b) => sum + (Number(b.participants) || 1), 0);
        const quota = Number(pkg.targetPax) || 0;
        const date = String(pkg.departureDate ?? "").slice(0, 10);
        return { pkg, jamaah, quota, seatsLeft: Math.max(quota - jamaah, 0), departed: Boolean(date) && date < today };
      })
      .sort((a, b) =>
        a.departed !== b.departed
          ? Number(a.departed) - Number(b.departed)
          : a.departed
            ? String(b.pkg.departureDate ?? "").localeCompare(String(a.pkg.departureDate ?? ""))
            : String(a.pkg.departureDate ?? "9999").localeCompare(String(b.pkg.departureDate ?? "9999")),
      );
  }, [publishedPackages, realBookings]);
  const upcomingGroups = groupRows.filter((g) => !g.departed);
  const departedCount = groupRows.length - upcomingGroups.length;

  const paketTerdekat = useMemo(() => upcomingGroups.map((g) => g.pkg), [upcomingGroups]);

  const heroPaket = paketTerdekat[0] ?? null;

  const formatTanggal = (iso: unknown) => {
    const m = String(iso ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return "";
    const bulan = ["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
    return `${Number(m[3])} ${bulan[Number(m[2]) - 1]} ${m[1]}`;
  };

  const heroTanggal = useMemo(() => {
    const iso = String(heroPaket?.departureDate ?? "");
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return heroPaket?.departuresDate?.slice(0, 22) || "";
    const bulan = ["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
    return `${Number(m[3])} ${bulan[Number(m[2]) - 1]} ${m[1]}`;
  }, [heroPaket]);

  useEffect(() => {
    // Supabase is the record for all three -- no localStorage fallback or
    // merge. A cached copy that outlives what the server actually has (e.g.
    // a booking deleted on another device) used to keep showing up here.
    fetch("/api/dashboard/stats")
      .then((res) => res.json())
      .then((res) => setStats(res.data))
      .catch((e) => console.error("Failed to load dashboard stats:", e));

    fetch("/api/packages")
      .then((res) => res.json())
      .then((res) => {
        if (res.ok && Array.isArray(res.data)) setPublishedPackages(res.data);
      })
      .catch((e) => console.error("Failed to load packages:", e));

    fetch("/api/bookings")
      .then((res) => res.json())
      .then((res) => {
        if (res.ok && Array.isArray(res.data)) setRealBookings(res.data);
      })
      .catch((e) => console.error("Failed to load bookings:", e));
  }, []);

  const allBookings = useMemo(() => {
    // Empty fields stay visibly empty; never a made-up code, package, date, price or phone.
    return realBookings.map((b) => ({
      code: b.code || "—",
      customer: b.customer || "Tanpa nama",
      packageName: b.packageName || "Paket belum dipilih",
      departure: b.departure || "",
      status: b.status || (b.remainingAmount <= 0 ? "Lunas" : b.paidAmount > 0 ? "DP" : "Belum Bayar"),
      totalAmount: b.totalDisplay || `Rp ${(Number(b.totalAmount) || 0).toLocaleString("id-ID")}`,
      paidAmount: b.paidDisplay || `Rp ${(Number(b.paidAmount) || 0).toLocaleString("id-ID")}`,
      umrahMeStatus: b.umrahMeStatus || "Belum aktif",
      phone: b.phone || "",
      participants: b.participants || 1,
    }));
  }, [realBookings]);

  const filteredBookings = useMemo(() => {
    return allBookings.filter((booking) => {
      const matchesFilter = activeFilter === "Semua" || booking.status === activeFilter;
      const matchesSearch =
        booking.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
        booking.customer.toLowerCase().includes(searchQuery.toLowerCase()) ||
        booking.packageName.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesFilter && matchesSearch;
    });
  }, [allBookings, activeFilter, searchQuery]);

  const totalGrupTersedia = upcomingGroups.length;
  const totalRev = stats?.totalRevenue ?? 0;
  const finance = stats?.finance;

  // Seats for sale: only groups that have not left yet, the same rows the cards below show.
  const totalBookedSeats = upcomingGroups.reduce((s, g) => s + Math.min(g.jamaah, g.quota || g.jamaah), 0);
  const totalTargetSeats = upcomingGroups.reduce((s, g) => s + g.quota, 0);
  const totalRemainingSeats = upcomingGroups.reduce((s, g) => s + g.seatsLeft, 0);

  const revenueBars = stats?.revenueBars ?? [
    { day: "Su", amount: 0, height: 10, active: false },
    { day: "Mo", amount: 0, height: 10, active: false },
    { day: "Tu", amount: 0, height: 10, active: false },
    { day: "We", amount: 0, height: 10, active: false },
    { day: "Th", amount: 0, height: 10, active: false },
    { day: "Fr", amount: 0, height: 10, active: false },
    { day: "Sa", amount: 0, height: 10, active: false },
  ];

  const metricsConfig = [
    {
      key: "grup_tersedia",
      title: "Grup Akan Berangkat",
      value: `${totalGrupTersedia} Grup`,
      subtext: departedCount ? `${departedCount} grup lain sudah berangkat` : "Semua grup belum berangkat",
      trend: "Live",
      icon: Plane,
      iconColor: "text-brand-pink",
      iconBg: "bg-rose-50/80 border-brand-pink/20",
      solidBar: "bg-brand-pink",
      progress: 100,
      progressLabel: "",
      href: "/paket",
    },
    {
      key: "update_seat",
      title: "Sisa Seat",
      value: `${totalRemainingSeats} Seat`,
      subtext: `dari ${totalTargetSeats} kursi di ${totalGrupTersedia} grup yang akan berangkat`,
      trend: "Ready",
      icon: Armchair,
      iconColor: "text-amber-700",
      iconBg: "bg-amber-50/80 border-amber-200/60",
      solidBar: "bg-amber-500",
      progress: Math.min(100, Math.round((totalBookedSeats / (totalTargetSeats || 1)) * 100)),
      progressLabel: "Kursi terisi",
      href: "/paket/seat",
    },
    {
      // People booked into groups (the same count every report uses), not customer records.
      key: "customers",
      title: "Jamaah Terdaftar",
      value: String(finance?.jamaah ?? totalBookedSeats),
      subtext: `di ${groupRows.length} grup, termasuk yang sudah berangkat`,
      trend: "Jamaah",
      icon: Users,
      iconColor: "text-emerald-700",
      iconBg: "bg-emerald-50/80 border-emerald-200/60",
      solidBar: "bg-emerald-600",
      progress: 0,
      progressLabel: "",
      href: "/jamaah",
    },
    {
      key: "revenue",
      title: "Uang Masuk",
      value: formatRupiah(finance?.paid ?? totalRev),
      subtext: finance
        ? `${String(finance.paidPercent).replace(".", ",")}% dari tagihan ${formatRupiah(finance.billed)}`
        : "Pembayaran jamaah yang sudah masuk",
      trend: "Keuangan",
      icon: Wallet,
      iconColor: "text-stone-700",
      iconBg: "bg-stone-100 border-stone-200",
      solidBar: "bg-stone-800",
      progress: finance?.paidPercent ?? 0,
      progressLabel: "Sudah terbayar",
      href: "/laporan-owner",
    },
  ];

  return (
    <AppShell>
      <div className="font-sans">

        {/* ========================================================================= */}
        {/* 🖥️ 1. DESKTOP MODE LAYOUT (100% UNTOUCHED ORIGINAL 2-COLUMN EDITORIAL) */}
        {/* ========================================================================= */}
        <div className="hidden lg:block space-y-5">
          
          {/* 🌟 SLEEK LIGHT HERO BANNER */}
          <section className="rounded-2xl border border-stone-200/70 bg-white p-5 shadow-2xs">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="text-xl font-extrabold tracking-tight text-brand-cocoa sm:text-2xl">
                  Ringkasan Penjualan & Operasional Jamaah
                </h1>
                <p className="text-xs font-normal text-stone-500 mt-1">
                  Pantau jadwal keberangkatan, status pelunasan booking, dan kelengkapan dokumen paspor secara terpusat.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Link
                  href="/booking/form"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand-pink px-4 text-xs font-semibold text-white shadow-2xs hover:bg-brand-pinkHover transition"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Tambah Booking
                </Link>
                <Link
                  href="/manifest"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 transition"
                >
                  <Download className="h-3.5 w-3.5 text-stone-500" strokeWidth={1.5} />
                  Manifest
                </Link>
              </div>
            </div>
          </section>

          {/* 📊 KPI METRIC CARDS (UNIFORM HEIGHT & PERFECT ALIGNMENT) */}
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {metricsConfig.map((stat) => {
              const Icon = stat.icon;
              return (
                <Link key={stat.key} href={stat.href} className="block group">
                  <article className="rounded-2xl border border-stone-200/70 bg-white p-5 shadow-2xs flex flex-col justify-between h-full transition group-hover:border-pink-300 group-hover:shadow-xs cursor-pointer">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className={`grid h-9 w-9 place-items-center rounded-xl border ${stat.iconBg} ${stat.iconColor}`}>
                          <Icon className="h-4.5 w-4.5" strokeWidth={1.5} />
                        </span>

                      </div>

                      <div className="mt-4 space-y-1">
                        <p className="text-xs font-semibold text-stone-500">{stat.title}</p>
                        <p className="text-2xl font-bold tracking-tight text-brand-cocoa group-hover:text-brand-pink transition">{stat.value}</p>
                        <p className="text-[11px] text-stone-400 font-normal">{stat.subtext}</p>
                      </div>
                    </div>

                    {/* A bar only where it measures something, named for what it measures. */}
                    {stat.progressLabel ? (
                      <div className="mt-5 pt-3 border-t border-stone-100">
                        <div className="flex items-center justify-between text-[10px] font-semibold text-stone-400 mb-1.5">
                          <span>{stat.progressLabel}</span>
                          <span className="font-bold text-stone-700">{String(stat.progress).replace(".", ",")}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                          <div
                            className={`h-full rounded-full ${stat.solidBar} transition-all duration-500`}
                            style={{ width: `${stat.progress}%` }}
                          />
                        </div>
                      </div>
                    ) : null}
                  </article>
                </Link>
              );
            })}
          </section>

          {/* 🕋 GRUP KEBERANGKATAN AKTIF (GROUP-FIRST ACCESS TO DATABASE JAMAAH) */}
          <section className="rounded-2xl border border-stone-200/70 bg-white p-5 shadow-2xs space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-stone-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-pink-50 text-brand-pink border border-pink-200/60 font-bold">
                    <Layers className="h-4 w-4" />
                  </span>
                  <h2 className="text-base font-extrabold text-brand-cocoa">
                    Grup Keberangkatan
                  </h2>
                  <span className="rounded-full bg-pink-100 text-pink-700 px-2 py-0.5 text-xs font-bold">
                    {upcomingGroups.length} akan berangkat
                  </span>
                  {departedCount ? (
                    <span className="rounded-full bg-stone-100 text-stone-600 px-2 py-0.5 text-xs font-semibold">
                      {departedCount} sudah berangkat
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-xs text-stone-500">
                  Pilih grup di bawah ini untuk akses langsung ke Database Jamaah masing-masing rombongan, atau buat grup baru.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsCreateGroupModalOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand-pink px-4 text-xs font-bold text-white shadow-2xs hover:bg-brand-pinkHover transition active:scale-95 shrink-0"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                <span>+ Tambah Group Baru</span>
              </button>
            </div>

            <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {groupRows.map(({ pkg, jamaah: jamaahInGroup, quota, departed }) => {
                // Real figures only: an empty group shows 0, an unset quota or price says so.
                const seatsLeft = quota - jamaahInGroup;
                const priceText = priceTextOf(pkg);
                const poster = posterThumbOf(pkg);
                const dateParts = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(pkg.departureDate ?? ""));
                const seatTone = seatsLeft <= 0 ? "text-rose-600" : seatsLeft <= 5 ? "text-amber-700" : "text-emerald-700";

                return (
                  <article
                    key={pkg.id}
                    className={`group flex gap-4 rounded-2xl border border-stone-200/80 bg-white p-3.5 transition hover:border-brand-pink/60 hover:shadow-xs ${departed ? "opacity-75" : ""}`}
                  >
                    {/* The group's own katalog poster; groups without one show their departure date. */}
                    <Link
                      href={`/paket/${encodeURIComponent(pkg.id)}`}
                      className="relative w-28 shrink-0 self-start overflow-hidden rounded-xl bg-stone-100 aspect-[3/4] sm:w-32"
                      aria-label={`Buka paket ${pkg.name}`}
                    >
                      {poster ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={poster} alt={`Poster ${pkg.name}`} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center bg-rose-50 text-brand-cocoa">
                          {dateParts ? (
                            <>
                              <span className="text-3xl font-bold leading-none tabular-nums">{Number(dateParts[3])}</span>
                              <span className="mt-1 text-sm font-semibold uppercase tracking-wide text-brand-pink">
                                {["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"][Number(dateParts[2]) - 1]}
                              </span>
                              <span className="text-xs text-stone-500 tabular-nums">{dateParts[1]}</span>
                            </>
                          ) : (
                            <span className="px-2 text-center text-xs text-stone-500">Tanggal belum diisi</span>
                          )}
                        </div>
                      )}
                      {departed ? (
                        <span className="absolute inset-x-0 bottom-0 bg-stone-900/70 py-1 text-center text-[11px] font-semibold text-white">Sudah berangkat</span>
                      ) : null}
                    </Link>

                    <div className="flex min-w-0 flex-1 flex-col">
                      {pkg.category && !departed ? (
                        <span className="mb-1 self-start rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-600">{pkg.category}</span>
                      ) : null}
                      <h4 className="line-clamp-2 text-[15px] font-bold leading-snug text-brand-cocoa">{pkg.name}</h4>
                      <p className="mt-0.5 text-[13px] text-stone-500">
                        {pkg.departureDate ? formatDateShortID(pkg.departureDate) : "Tanggal belum diisi"}
                        {pkg.duration ? ` · ${pkg.duration}` : ""}
                      </p>

                      <p className={`mt-2 text-lg font-bold tabular-nums leading-tight ${priceText ? "text-brand-pink" : "text-sm font-medium text-stone-400"}`}>
                        {priceText || "Harga belum diisi"}
                      </p>

                      <div className="mt-2 space-y-1.5">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[13px] [&>span]:whitespace-nowrap">
                          <span className="text-stone-500">{jamaahInGroup} jamaah</span>
                          {departed ? (
                            <span className="text-stone-500">{quota ? `${jamaahInGroup}/${quota} berangkat` : ""}</span>
                          ) : quota > 0 ? (
                            <span className={`font-semibold tabular-nums ${seatTone}`}>
                              {seatsLeft <= 0 ? "Penuh" : `Sisa ${seatsLeft} dari ${quota} seat`}
                            </span>
                          ) : (
                            <span className="text-stone-400">Kuota belum diisi</span>
                          )}
                        </div>
                        {quota > 0 && !departed ? (
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-100" aria-hidden="true">
                            <div
                              className={`h-full rounded-full ${seatsLeft <= 0 ? "bg-rose-500" : "bg-brand-pink"}`}
                              style={{ width: `${Math.max(jamaahInGroup ? 3 : 0, Math.min(100, Math.round((jamaahInGroup / quota) * 100)))}%` }}
                            />
                          </div>
                        ) : null}
                      </div>

                      <Link
                        href={`/jamaah?grup=${encodeURIComponent(pkg.name)}`}
                        className="mt-auto inline-flex items-center gap-1 pt-3 text-[13px] font-semibold text-brand-pink hover:underline"
                      >
                        Database jamaah
                        <ChevronRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </article>
                );
              })}

              {/* Dashed Add Card */}
              <button
                type="button"
                onClick={() => setIsCreateGroupModalOpen(true)}
                className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-stone-300 p-6 text-center hover:border-brand-pink hover:bg-pink-50/30 transition group min-h-[160px]"
              >
                <div className="grid h-10 w-10 place-items-center rounded-full bg-stone-100 text-stone-500 group-hover:bg-brand-pink group-hover:text-white transition">
                  <Plus className="h-5 w-5" strokeWidth={2} />
                </div>
                <div>
                  <p className="text-xs font-bold text-stone-700 group-hover:text-brand-pink">
                    + Tambah Group Baru
                  </p>
                  <p className="text-[10px] text-stone-400 mt-0.5">
                    Buat rombongan paket keberangkatan baru
                  </p>
                </div>
              </button>
            </div>
          </section>

          {/* 🗂️ MAIN CONTENT GRID (2 COLUMNS: TABLE & SIDEBAR) */}
          <section className="grid gap-5 xl:grid-cols-[1fr_320px]">
            
            {/* LEFT COLUMN: KATALOG & BOOKING TABLE

                min-w-0 wajib: kolom `1fr` di atas defaultnya `min-width: auto`,
                jadi ia menolak menyusut di bawah lebar minimum isinya. Tanpa
                ini track-nya jadi 684px alih-alih 642px, sisi kanan dashboard
                terdorong keluar layar, dan halaman bisa digeser ke samping di
                desktop 1280px. */}
            <div className="min-w-0 space-y-5">
              
              {/* Catalog Cards Row */}
              <article className="rounded-2xl border border-stone-200/70 bg-white p-5 shadow-2xs">
                <div className="mb-3.5 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-brand-cocoa">Paket Terdekat</h3>
                  <Link href="/paket" className="text-xs font-semibold text-brand-pink hover:underline">
                    Lihat Semua
                  </Link>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  {paketTerdekat.length === 0 ? (
                    <div className="col-span-3 py-6 text-center text-xs text-stone-400 font-medium bg-stone-50/50 rounded-xl border border-stone-200/50">
                      Belum ada paket yang akan berangkat. Terbitkan paket baru dari{" "}
                      <Link href="/paket/kalkulator" className="text-brand-pink font-semibold underline">
                        Kalkulator HPP
                      </Link>
                      .
                    </div>
                  ) : (
                    paketTerdekat.slice(0, 3).map((pkg, idx) => (
                      <div key={pkg.id || idx} className="min-w-0 rounded-xl border border-stone-200/60 bg-stone-50/50 p-3 flex flex-col justify-between">
                        <div className="flex items-center gap-2.5">
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-rose-50 text-brand-pink border border-brand-pink/20">
                            <Plane className="h-4 w-4" strokeWidth={1.5} />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-brand-cocoa">{pkg.name}</p>
                            <p className="truncate text-[10px] text-stone-500">
                              {[formatDateShortID(pkg.departureDate, ""), pkg.duration, pkg.airline].filter(Boolean).join(" • ") || "Detail belum diisi"}
                            </p>
                          </div>
                        </div>
                        <div className="mt-3 flex items-center justify-between border-t border-stone-200/50 pt-2 text-[10px]">
                          <span className="font-semibold text-emerald-700">{priceTextOf(pkg) || "Harga belum diisi"}</span>
                          {pkg.category ? <span className="rounded-md bg-rose-50 px-2 py-0.5 font-medium text-brand-pink">{pkg.category}</span> : null}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </article>

              {/* Table "Booking Terbaru" */}
              <article className="rounded-2xl border border-stone-200/70 bg-white p-5 shadow-2xs">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-brand-cocoa">Booking Terbaru</h3>
                    <p className="text-xs text-stone-500">Daftar transaksi pemesanan jamaah El Massa</p>
                  </div>

                  <div className="flex items-center gap-1 bg-stone-100/80 p-1 rounded-xl border border-stone-200/50">
                    {["Semua", "Lunas", "DP", "Belum Bayar"].map((filter) => (
                      <button
                        key={filter}
                        type="button"
                        onClick={() => setActiveFilter(filter)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                          activeFilter === filter
                            ? "bg-white text-brand-pink shadow-2xs"
                            : "text-stone-600 hover:text-stone-900"
                        }`}
                      >
                        {filter}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-stone-200/60">
                  <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-stone-200/60 bg-stone-50/70 font-semibold text-stone-500 text-[11px] uppercase tracking-wider">
                        <th className="py-2.5 pl-3 pr-2">Kode & Jamaah</th>
                        <th className="py-2.5 pr-2">Paket Wisata</th>
                        <th className="py-2.5 pr-2">Tgl Berangkat</th>
                        <th className="py-2.5 pr-2">Status Pembayaran</th>
                        <th className="py-2.5 pr-2">Akun UmrahMe</th>
                        <th className="py-2.5 pr-2">Total Biaya</th>
                        <th className="py-2.5 pr-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 font-normal">
                      {filteredBookings.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-stone-400">
                            Tidak ada data booking yang sesuai.
                          </td>
                        </tr>
                      ) : (
                        filteredBookings.map((booking) => {
                          const initials = (booking.customer || "Jamaah")
                            .split(" ")
                            .map((n: string) => n[0])
                            .slice(0, 2)
                            .join("")
                            .toUpperCase();

                          return (
                            <tr key={booking.code} className="transition hover:bg-stone-50/60">
                              <td className="py-3 pl-3 pr-2">
                                <div className="flex items-center gap-2.5">
                                  <div className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-rose-50 text-brand-pink font-bold text-[11px] border border-brand-pink/20">
                                    {initials}
                                  </div>
                                  <div>
                                    <p className="font-semibold text-brand-cocoa">{booking.customer}</p>
                                    <p className="font-mono text-[10px] text-stone-400">{booking.code}</p>
                                  </div>
                                </div>
                              </td>

                              <td className="py-3 pr-2 font-medium text-stone-700">
                                <span className="truncate max-w-[160px] inline-block">{booking.packageName}</span>
                              </td>

                              <td className="py-3 pr-2 text-stone-500">
                                {formatDateShortID((booking as any).departure || (booking as any).departureLabel)}
                              </td>

                              <td className="py-3 pr-2">
                                <StatusBadge status={booking.status} />
                              </td>

                              <td className="py-3 pr-2">
                                <UmrahMeBadge status={booking.umrahMeStatus} />
                              </td>

                              <td className="py-3 pr-2 font-semibold text-brand-cocoa">
                                {(booking as any).totalAmount || (booking as any).paidDisplay || "Rp 0"}
                              </td>

                              <td className="py-3 pr-3 text-right">
                                <Link
                                  href={`/booking/${booking.code}`}
                                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-stone-200 bg-white font-medium text-[11px] text-stone-700 hover:border-brand-pink hover:text-brand-pink transition"
                                >
                                  Detail
                                  <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
                                </Link>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </article>

            </div>

            {/* RIGHT COLUMN: SIDEBAR WIDGETS */}
            <aside className="space-y-5">
              
              {/* Slim Chart Card */}
              <article className="rounded-2xl border border-stone-200/70 bg-white p-5 sm:p-6 shadow-2xs">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xs font-bold text-brand-cocoa uppercase tracking-wider">Pemasukan Mingguan</h3>
                  <span className="text-[11px] font-semibold text-stone-600 bg-stone-50 px-2 py-0.5 rounded-md border border-stone-200/60">
                    {totalRev > 0 ? "+18%" : "0%"}
                  </span>
                </div>

                <div className="flex h-36 items-end gap-2 pt-6 px-1">
                  {revenueBars.map((item) => (
                    <div key={item.day} className="relative flex flex-1 flex-col items-center gap-1.5 h-full justify-end group">
                      {item.active && item.amount > 0 && (
                        <div className="absolute -top-7 left-1/2 -translate-x-1/2 z-10 rounded-md bg-brand-cocoa px-2 py-0.5 text-[9px] font-semibold text-white shadow-xs whitespace-nowrap">
                          Rp {(item.amount / 1000000).toFixed(0)}M
                        </div>
                      )}
                      <div
                        className={`w-2.5 rounded-full transition-all ${
                          item.active ? "bg-brand-pink" : "bg-stone-100 group-hover:bg-stone-200"
                        }`}
                        style={{ height: `${item.height}%` }}
                      />
                      <span className="text-[10px] font-medium text-stone-400">{item.day}</span>
                    </div>
                  ))}
                </div>
              </article>

              {/* Dynamic Realtime Interactive Calendar Widget */}
              <DashboardLiveCalendar />

              {/* Document Status Widget */}
              <article className="rounded-2xl border border-stone-200/70 bg-white p-5 sm:p-6 shadow-2xs">
                <h4 className="text-xs font-bold text-brand-cocoa uppercase tracking-wider mb-4">
                  Verifikasi Dokumen
                </h4>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between rounded-xl border border-stone-100 bg-stone-50/50 p-2.5">
                    <div className="flex items-center gap-2">
                      <FileCheck className="h-3.5 w-3.5 text-purple-600" strokeWidth={1.5} />
                      <span className="font-medium text-stone-700">Verifikasi Paspor</span>
                    </div>
                    <span className="text-[10px] font-medium text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md">Proses</span>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-stone-100 bg-stone-50/50 p-2.5">
                    <div className="flex items-center gap-2">
                      <Wallet className="h-3.5 w-3.5 text-emerald-600" strokeWidth={1.5} />
                      <span className="font-medium text-stone-700">Pelunasan Visa</span>
                    </div>
                    <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">Selesai</span>
                  </div>
                </div>
              </article>

            </aside>

          </section>

        </div>

        {/* ========================================================================= */}
        {/* 📱 2. MOBILE NATIVE DASHBOARD LAYOUT (PERSIS GAMBAR REFERENSI BRO) */}
        {/* ========================================================================= */}
        <div className="block lg:hidden space-y-4">
          
          {/* 📍 NATIVE TOP HEADER BAR (LOKASI & LEGALITAS) */}
          <section className="flex items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-stone-200/80 shadow-2xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/60">
                <MapPin className="h-4.5 w-4.5" strokeWidth={2} />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="text-xs font-black text-stone-900 truncate">
                    Komplek Ruko Best Cinema, Pangkalpinang
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-stone-400 shrink-0" />
                </div>
                <p className="text-[10px] font-bold text-stone-500 truncate">
                  PT. AL MASSA AZKA WISATA • PPIU 10032300465890002
                </p>
              </div>
            </div>

            <Link
              href="/pengaturan/identitas"
              className="grid h-8 w-8 place-items-center rounded-full border border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100 transition shrink-0"
            >
              <Building2 className="h-4 w-4" strokeWidth={1.5} />
            </Link>
          </section>

          {/* 🔍 NATIVE FULL-WIDTH SEARCH BAR WITH FILTER SLIDERS */}
          <section className="relative">
            <div className="flex items-center gap-2.5 rounded-full border border-stone-200/90 bg-white px-4 h-11 shadow-2xs focus-within:border-brand-pink focus-within:ring-2 focus-within:ring-rose-100 transition">
              <Search className="h-4 w-4 text-stone-400 shrink-0" strokeWidth={1.5} />
              <input
                type="text"
                placeholder="Cari paket umrah, jamaah, invoice, atau jadwal..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent outline-none text-xs font-medium text-stone-900 placeholder:text-stone-400"
              />
              <button
                type="button"
                className="grid h-7 w-7 place-items-center rounded-full bg-stone-100 text-stone-500 hover:bg-stone-200 transition shrink-0"
                title="Filter"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </div>
          </section>

          {/* 🌟 FEATURED HERO CAROUSEL BANNER CARD (EMERALD GRADIENT PERSIS REFERENSI) */}
          <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-pink via-pink-700 to-[#2a170e] p-5 text-white shadow-xl border border-pink-400/30">
            <div className="absolute right-0 top-0 -mt-10 -mr-10 h-64 w-64 rounded-full bg-pink-300/20 blur-3xl" />

            <div className="relative z-10 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-pink-100 border border-white/25">
                  <Sparkles className="h-3 w-3 text-amber-300" strokeWidth={2} />
                  Keberangkatan Terdekat
                </span>
                <span className="shrink-0 whitespace-nowrap text-[10px] font-bold text-stone-300">{heroTanggal || "Belum dijadwalkan"}</span>
              </div>

              <div>
                <h2 className="text-base font-black text-white leading-snug">
                  {heroPaket?.name || "Belum ada grup keberangkatan"}
                </h2>
                <p className="text-[11px] font-normal text-pink-50/90 mt-1 line-clamp-2">
                  {heroPaket
                    ? [heroPaket.duration, heroPaket.makkahHotel && `Hotel ${heroPaket.makkahHotel}`, heroPaket.airline]
                        .filter(Boolean).join(" · ")
                    : "Buat grup lewat Kalkulator HPP untuk menampilkannya di sini."}
                </p>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <Link
                  href="/booking/form"
                  className="inline-flex h-8 items-center gap-1 rounded-full bg-white px-3.5 text-xs font-black text-brand-pink shadow-md active:scale-95 transition"
                >
                  <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                  <span>Booking</span>
                </Link>
                <Link
                  href="/jadwal"
                  className="inline-flex h-8 items-center gap-1 rounded-full border border-white/30 bg-white/10 backdrop-blur-md px-3.5 text-xs font-bold text-white active:scale-95 transition"
                >
                  <CalendarDays className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Flight</span>
                </Link>
              </div>

              <div className="flex items-center justify-center gap-1.5 pt-1">
                <span className="h-1.5 w-4 rounded-full bg-white" />
                <span className="h-1.5 w-1.5 rounded-full bg-white/40" />
                <span className="h-1.5 w-1.5 rounded-full bg-white/40" />
              </div>
            </div>
          </section>

          {/* 🎛️ GRID 8 ICON QUICK SERVICES (PERSIS GAMBAR REFERENSI 4x2 GRID) */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-stone-900 uppercase tracking-wider">Layanan Utama</h3>
              <Link href="/paket" className="text-[11px] font-bold text-brand-pink hover:underline flex items-center gap-0.5">
                Lihat semua <ChevronRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {[
                { label: "Jadwal Grup", icon: Plane, href: "/paket" },
                { label: "Booking", icon: ClipboardList, href: "/booking" },
                { label: "Kalender", icon: CalendarDays, href: "/jadwal" },
                { label: "Kasir Cicilan", icon: CircleDollarSign, href: "/pembayaran" },
                { label: "Dokumen", icon: FileText, href: "/dokumen" },
                { label: "Kalkulator", icon: Calculator, href: "/paket/kalkulator" },
                { label: "Manifest", icon: Layers, href: "/manifest" },
                { label: "Staf & Role", icon: Users, href: "/pengaturan/staf" },
              ].map((srv) => {
                const Icon = srv.icon;
                return (
                  <Link
                    key={srv.label}
                    href={srv.href}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-2xl p-2.5 active:bg-stone-100 transition text-center"
                  >
                    <Icon className="h-6 w-6 text-brand-cocoa" strokeWidth={1.5} />
                    <span className="text-[10px] font-semibold text-stone-600 leading-tight">
                      {srv.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>

          {/* 📦 HORIZONTAL CAROUSEL CARDS ("REKOMENDASI PAKET UTAMA") */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-stone-900 uppercase tracking-wider">Rekomendasi Paket</h3>
              <Link href="/paket" className="text-[11px] font-bold text-brand-pink hover:underline flex items-center gap-0.5">
                Lihat semua <ChevronRight className="h-3 w-3" />
              </Link>
            </div>

            {paketTerdekat.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-6 text-center">
                <p className="text-xs font-bold text-stone-700">Belum ada grup keberangkatan</p>
                <Link href="/paket/kalkulator" className="mt-1 inline-block text-[11px] font-bold text-brand-pink">
                  Buat lewat Kalkulator HPP →
                </Link>
              </div>
            ) : (
              /* Ditumpuk ke bawah, bukan digeser ke samping. Deret horizontal
                 memaksa lebar kartu tetap, sehingga satu grup pun tetap harus
                 digeser untuk dibaca -- padahal layar ponsel punya ruang
                 vertikal berlimpah dan hampir tidak punya ruang mendatar. */
              <div className="space-y-2">
                {paketTerdekat.slice(0, 4).map((paket) => (
                  <Link
                    key={paket.id}
                    href={`/paket/${encodeURIComponent(paket.id)}`}
                    className="block rounded-2xl border border-stone-200/80 bg-white p-3 shadow-xs active:scale-[0.99] transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="min-w-0 flex-1 text-xs font-black leading-snug text-stone-900">
                        {paket.name}
                      </h4>
                      <span className="shrink-0 rounded-full bg-rose-50 px-2 py-0.5 text-[9px] font-black text-brand-pink border border-brand-pink/20">
                        {paket.duration || paket.category || "Umrah"}
                      </span>
                    </div>

                    <p className="mt-1 flex items-center gap-1 text-[10px] font-medium text-stone-500">
                      <Clock className="h-3 w-3 shrink-0 text-stone-400" />
                      <span className="truncate">{formatTanggal(paket.departureDate) || paket.departuresDate || "Jadwal belum diisi"}</span>
                    </p>
                    {paket.airline ? (
                      <p className="mt-0.5 flex items-center gap-1 text-[10px] font-medium text-stone-500">
                        <Plane className="h-3 w-3 shrink-0 text-stone-400" />
                        <span className="truncate">{paket.airline}</span>
                      </p>
                    ) : null}

                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-stone-100 pt-2">
                      <span className="truncate text-sm font-black text-brand-pink">{priceTextOf(paket) || "Harga belum diisi"}</span>
                      <span className="shrink-0 text-[10px] font-bold text-stone-400">
                        {(() => {
                          // The same row the desktop card and the Sisa Seat total use.
                          const g = groupRows.find((x) => x.pkg.id === paket.id);
                          if (!g || !g.quota) return "Kuota belum diisi";
                          return g.seatsLeft ? `Sisa ${g.seatsLeft} dari ${g.quota} seat` : "Penuh";
                        })()}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* 📋 BOOKING TERBARU JAMAAH MOBILE CARDS */}
          <section className="rounded-2xl border border-stone-200/80 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-stone-900 uppercase tracking-wider">Booking Terbaru</h3>
              <Link href="/booking" className="text-[11px] font-bold text-brand-pink hover:underline flex items-center gap-0.5">
                Lihat semua <ChevronRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="space-y-2.5">
              {filteredBookings.slice(0, 3).map((booking) => {
                const initials = (booking.customer || "Jamaah")
                  .split(" ")
                  .map((n: string) => n[0])
                  .slice(0, 2)
                  .join("")
                  .toUpperCase();

                return (
                  <div
                    key={booking.code}
                    className="rounded-xl border border-stone-200/80 bg-white p-3 shadow-2xs space-y-2 active:bg-stone-50 transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-rose-50 text-brand-pink font-extrabold text-xs border border-brand-pink/20">
                          {initials}
                        </div>
                        <div>
                          <h4 className="font-bold text-xs text-stone-900">{booking.customer}</h4>
                          <p className="font-mono text-[10px] text-stone-400">{booking.code}</p>
                        </div>
                      </div>
                      <StatusBadge status={booking.status} />
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-stone-100 text-[11px]">
                      <span className="text-stone-500 truncate max-w-[170px]">{booking.packageName}</span>
                      <Link
                        href={`/booking/${booking.code}`}
                        className="font-bold text-brand-pink hover:underline text-[11px] flex items-center gap-0.5"
                      >
                        Detail <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

        </div>

      </div>

      <ModalTambahGroup
        isOpen={isCreateGroupModalOpen}
        onClose={() => setIsCreateGroupModalOpen(false)}
        onSuccess={(newGroup) => {
          setPublishedPackages((prev) => [newGroup, ...prev]);
          window.location.href = `/jamaah?grup=${encodeURIComponent(newGroup.name)}`;
        }}
      />
    </AppShell>
  );
}
