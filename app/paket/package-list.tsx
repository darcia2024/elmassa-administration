"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Armchair,
  Award,
  Calculator,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Clock,
  Compass,
  Download,
  Edit3,
  FolderOpen,
  Gift,
  Hotel,
  Image as ImageIcon,
  MapPin,
  MessageSquare,
  Plane,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { ModalTambahGroup } from "@/components/modal-tambah-group";
import { KatalogImportBanner } from "./katalog-import-banner";
import { ItineraryDayItem } from "@/lib/itinerary-generator";
import { formatDateShortID } from "@/lib/format/date";
import { daysUntilDeparture, departureCountdown, posterThumbOf, priceTextOf } from "@/lib/packages/display";

type PackageCardItem = {
  id: string;
  name: string;
  category: string;
  duration: string;
  departuresDate: string;
  price: string;
  numericPrice: number;
  dpMinimum: string;
  makkahHotel: string;
  madinahHotel: string;
  airline: string;
  startPoint: string;
  programUmrah: string;
  bonusHighlights: string[];
  posterImg?: string;
  bannerImg?: string;
  includes: string[];
  excludes: string[];
  itinerary?: ItineraryDayItem[];
  featured?: boolean;
  targetPax?: number;
};

const officialPackages: PackageCardItem[] = [];

const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

/**
 * A departure group belongs to the month it flies out in. `departureDate` is
 * the real ISO column; `departuresDate` is the free-text label staff type, so
 * it is only a fallback and anything unparseable is bucketed honestly rather
 * than guessed into a month it may not belong to.
 */
function monthBucketOf(pkg: PackageCardItem): { key: string; label: string } {
  const iso = (pkg as any).departureDate as string | undefined;
  const match = typeof iso === "string" ? iso.match(/^(\d{4})-(\d{2})/) : null;

  if (match) {
    const [, year, month] = match;
    return { key: `${year}-${month}`, label: `${MONTH_NAMES[Number(month) - 1]} ${year}` };
  }

  return { key: "zz-tanpa-tanggal", label: "Tanggal Keberangkatan Belum Diisi" };
}

export function PackageList() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Semua");
  const [selectedPkg, setSelectedPkg] = useState<PackageCardItem | null>(null);
  const [customPackages, setCustomPackages] = useState<PackageCardItem[]>([]);
  const [realBookings, setRealBookings] = useState<any[]>([]);
  const [isCreateGroupModalOpen, setIsCreateGroupModalOpen] = useState(false);

  // Load custom published packages from HPP Calculator via localStorage & active user role
  const [userRole, setUserRole] = useState("Super Admin");

  useEffect(() => {
    // 1. Fetch from Supabase PostgreSQL API & Merge with local packages dynamically
    const savedLocalStr = localStorage.getItem("el_massa_published_packages");
    let localPkgs: PackageCardItem[] = [];
    if (savedLocalStr) {
      try {
        localPkgs = JSON.parse(savedLocalStr);
      } catch (e) {}
    }

    fetch("/api/packages")
      .then((res) => res.json())
      .then((res) => {
        if (res.ok && Array.isArray(res.data)) {
          const mergedMap = new Map<string, PackageCardItem>();
          // Put local packages first as base fallback
          localPkgs.forEach((p: PackageCardItem) => mergedMap.set(p.id, p));
          // Overwrite with fresh Supabase Cloud DB packages so DB data ALWAYS takes priority
          res.data.forEach((p: PackageCardItem) => mergedMap.set(p.id, p));
          const finalPackages = Array.from(mergedMap.values());
          setCustomPackages(finalPackages);
          try {
            localStorage.setItem("el_massa_published_packages", JSON.stringify(finalPackages));
          } catch (e) {}
        } else if (localPkgs.length > 0) {
          setCustomPackages(localPkgs);
        }
      })
      .catch(() => {
        if (localPkgs.length > 0) setCustomPackages(localPkgs);
      });

    // Real booked-seat counts, so "Seat Kuota" below can show how many are
    // actually left instead of a number that never changes no matter how
    // many jamaah book.
    fetch("/api/bookings")
      .then((res) => res.json())
      .then((res) => {
        if (res.ok && Array.isArray(res.data)) setRealBookings(res.data);
      })
      .catch((e) => console.error("Failed loading bookings for seat count:", e));

    try {
      const savedRole = localStorage.getItem("el_massa_user_role");
      if (savedRole) {
        setUserRole(savedRole);
      }
    } catch (e) {
      console.error(e);
    }
  }, []);

  // Same packageId-first, fuzzy-name-fallback match /paket/seat uses -- bookings
  // made before the packageId fix (or without it for any reason) still count.
  /** Quota, people booked and seats left. An unset quota stays 0 ("Kuota belum diisi"), never a guessed 45. */
  const seatInfo = (pkg: PackageCardItem) => {
    const quota = Number(pkg.targetPax) || 0;
    const pkgNameClean = (pkg.name || "").split("—")[0].split("(")[0].trim().toLowerCase();

    const booked = realBookings
      .filter((b) => {
        if (b.packageId) return b.packageId === pkg.id;
        const bPkgName = (b.packageName || "").split("—")[0].split("(")[0].trim().toLowerCase();
        return bPkgName.includes(pkgNameClean) || pkgNameClean.includes(bPkgName);
      })
      .reduce((sum, b) => sum + (Number(b.participants) || 1), 0);

    return { quota, booked, left: Math.max(quota - booked, 0) };
  };
  const getRemainingSeats = (pkg: PackageCardItem): number => seatInfo(pkg).left;

  const canEditPackage = useMemo(() => {
    const allowedRoles = ["Super Admin", "Manager Operasional", "Admin Paket", "Direktur Utama", "Akun Master"];
    return allowedRoles.includes(userRole);
  }, [userRole]);

  const canDeletePackage = useMemo(() => {
    const allowedMasterRoles = ["Super Admin", "Manager Operasional", "Direktur Utama", "Akun Master"];
    return allowedMasterRoles.includes(userRole);
  }, [userRole]);

  // Delete Package State & Handlers
  const [deletingPkg, setDeletingPkg] = useState<PackageCardItem | null>(null);

  const confirmDeletePackage = (pkg: PackageCardItem) => {
    setDeletingPkg(pkg);
  };

  const executeDeletePackage = () => {
    if (!deletingPkg) return;
    const deletingPkgName = (deletingPkg.name || (deletingPkg as any).packageName || "").split("—")[0].split("(")[0].trim().toLowerCase();
    const updatedList = customPackages.filter((item) => item.id !== deletingPkg.id);
    setCustomPackages(updatedList);
    try {
      localStorage.setItem("el_massa_published_packages", JSON.stringify(updatedList));

      // Delete from Supabase PostgreSQL Cloud Database
      fetch(`/api/packages?id=${encodeURIComponent(deletingPkg.id)}`, {
        method: "DELETE",
      }).catch((e) => console.error("Supabase package delete error:", e));

      // Cascade delete: automatically purge bookings linked to this deleted package
      const savedBookingsStr = localStorage.getItem("el_massa_real_bookings");
      if (savedBookingsStr) {
        const savedBookings = JSON.parse(savedBookingsStr);
        if (Array.isArray(savedBookings)) {
          const updatedBookings = savedBookings.filter((b: any) => {
            const bPkgName = (b.packageName || "").split("—")[0].split("(")[0].trim().toLowerCase();
            return !bPkgName.includes(deletingPkgName) && !deletingPkgName.includes(bPkgName);
          });
          localStorage.setItem("el_massa_real_bookings", JSON.stringify(updatedBookings));
        }
      }
    } catch (e) {
      console.error(e);
    }
    if (selectedPkg?.id === deletingPkg.id) {
      setSelectedPkg(null);
    }
    if (editingPkg?.id === deletingPkg.id) {
      setEditingPkg(null);
    }
    setDeletingPkg(null);
  };

  // Edit Modal State & Poster Upload State
  const [editingPkg, setEditingPkg] = useState<PackageCardItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editDpMinimum, setEditDpMinimum] = useState("");
  const [editDeparturesDate, setEditDeparturesDate] = useState("");
  const [editAirline, setEditAirline] = useState("");
  const [editMakkahHotel, setEditMakkahHotel] = useState("");
  const [editMadinahHotel, setEditMadinahHotel] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editPosterImg, setEditPosterImg] = useState("");

  const openEditModal = (pkg: PackageCardItem) => {
    setEditingPkg(pkg);
    setEditName(pkg.name);
    setEditPrice(pkg.price);
    setEditDpMinimum(pkg.dpMinimum);
    setEditDeparturesDate(pkg.departuresDate);
    setEditAirline(pkg.airline);
    setEditMakkahHotel(pkg.makkahHotel);
    setEditMadinahHotel(pkg.madinahHotel);
    setEditCategory(pkg.category);
    setEditPosterImg(pkg.posterImg || "");
  };

  const handlePosterUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === "string") {
          setEditPosterImg(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveEdit = () => {
    if (!editingPkg) return;

    const updatedList = customPackages.map((item) => {
      if (item.id === editingPkg.id) {
        return {
          ...item,
          name: editName,
          price: editPrice,
          dpMinimum: editDpMinimum,
          departuresDate: editDeparturesDate,
          airline: editAirline,
          makkahHotel: editMakkahHotel,
          madinahHotel: editMadinahHotel,
          category: editCategory,
          posterImg: editPosterImg || item.posterImg,
        };
      }
      return item;
    });

    setCustomPackages(updatedList);
    try {
      localStorage.setItem("el_massa_published_packages", JSON.stringify(updatedList));
    } catch (e) {
      console.error(e);
    }

    setEditingPkg(null);
    if (selectedPkg && selectedPkg.id === editingPkg.id) {
      setSelectedPkg({
        ...selectedPkg,
        name: editName,
        price: editPrice,
        dpMinimum: editDpMinimum,
        departuresDate: editDeparturesDate,
        airline: editAirline,
        makkahHotel: editMakkahHotel,
        madinahHotel: editMadinahHotel,
        category: editCategory,
        posterImg: editPosterImg || selectedPkg.posterImg,
      });
    }
  };

  const handleReturnToCalculator = (pkg: PackageCardItem) => {
    // localStorage is only a cache for instant paint — the package id in the URL is
    // what keeps the calculator in edit mode across refreshes.
    try {
      localStorage.setItem("el_massa_edit_hpp_package", JSON.stringify(pkg));
    } catch (e) {
      console.error(e);
    }
    window.location.href = `/paket/kalkulator?edit=${encodeURIComponent(pkg.id)}`;
  };

  const allPackages = useMemo(() => {
    return [...customPackages, ...officialPackages];
  }, [customPackages]);

  const isDeparted = (pkg: PackageCardItem) => {
    const days = daysUntilDeparture(pkg as any);
    return days != null && days < 0;
  };

  const matchesSearch = (pkg: PackageCardItem) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return [pkg.name, pkg.makkahHotel, pkg.madinahHotel, pkg.airline, pkg.departuresDate, pkg.category]
      .some((v) => String(v || "").toLowerCase().includes(q));
  };

  const upcomingPackages = useMemo(() => allPackages.filter((p) => !isDeparted(p)), [allPackages]);
  const departedPackages = useMemo(() => allPackages.filter((p) => isDeparted(p)), [allPackages]);

  /** Month chips come from the groups that exist, each with its count -- not a fixed list of months. */
  const monthChips = useMemo(() => {
    const counts = new Map<string, { key: string; label: string; count: number }>();
    for (const pkg of upcomingPackages) {
      const { key, label } = monthBucketOf(pkg);
      const chip = counts.get(key) ?? { key, label, count: 0 };
      chip.count += 1;
      counts.set(key, chip);
    }
    return Array.from(counts.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [upcomingPackages]);

  // selectedCategory: "Semua" (every group that has not left), a month key, or "departed".
  const filteredPackages = useMemo(() => {
    const pool = selectedCategory === "departed" ? departedPackages : upcomingPackages;
    return pool.filter((pkg) => matchesSearch(pkg) && (selectedCategory === "Semua" || selectedCategory === "departed" || monthBucketOf(pkg).key === selectedCategory));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upcomingPackages, departedPackages, searchQuery, selectedCategory]);

  /** Groups become month sections — the way staff actually talk about them
   *  ("rombongan Oktober"), instead of one flat catalogue list. */
  const monthGroups = useMemo(() => {
    const buckets = new Map<string, { key: string; label: string; packages: PackageCardItem[] }>();

    for (const pkg of filteredPackages) {
      const { key, label } = monthBucketOf(pkg);
      const bucket = buckets.get(key) ?? { key, label, packages: [] };
      bucket.packages.push(pkg);
      buckets.set(key, bucket);
    }

    // "zz-" prefix on the undated bucket keeps it last without a special case;
    // departed groups read newest first.
    const sorted = Array.from(buckets.values()).sort((a, b) => a.key.localeCompare(b.key));
    return selectedCategory === "departed" ? sorted.reverse() : sorted;
  }, [filteredPackages, selectedCategory]);

  const handleResetAllData = async () => {
    if (!confirm("⚠️ PERINGATAN:\nApakah kamu yakin ingin MENGHAPUS SEMUA DATA PAKET & BOOKING di SEMUA DEVICE & Supabase Cloud Database?\n\nSeluruh data buatan akan dibersihkan 100% dari semua HP / Komputer.")) {
      return;
    }

    try {
      await fetch("/api/reset-all-data", { method: "POST" });
      await fetch("/api/packages?all=true", { method: "DELETE" });

      localStorage.removeItem("el_massa_published_packages");
      localStorage.removeItem("el_massa_real_bookings");
      localStorage.removeItem("el_massa_edit_hpp_package");

      alert("✅ SELURUH DATA DI SEMUA DEVICE & DATABASE CLOUD TELAH DIBERSIHKAN TOTAL 100%!");
      window.location.reload();
    } catch (e) {
      console.error(e);
      localStorage.removeItem("el_massa_published_packages");
      localStorage.removeItem("el_massa_real_bookings");
      localStorage.removeItem("el_massa_edit_hpp_package");
      window.location.reload();
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <KatalogImportBanner onImported={() => window.location.reload()} />

      {/* One layout for every screen width: the header, a toolbar of real months, then month sections of cards. */}
      <section className="rounded-2xl border border-stone-200/70 bg-white p-5 sm:p-6 shadow-2xs">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-brand-cocoa sm:text-2xl">Jadwal Keberangkatan</h1>
            <p className="mt-1 text-sm text-stone-600">
              <span className="font-semibold text-brand-cocoa">{upcomingPackages.length} grup</span> akan berangkat
              {departedPackages.length ? <span className="text-stone-500"> · {departedPackages.length} sudah berangkat</span> : null}.
              Buka satu grup untuk mengelola flyer & HPP, itinerary, pembayaran dan manifest.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/booking/form"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-4 text-sm font-semibold text-stone-700 hover:bg-stone-50 transition"
            >
              <Plus className="h-4 w-4 text-stone-500" strokeWidth={2} />
              Daftar / Booking
            </Link>
            <button
              type="button"
              onClick={() => setIsCreateGroupModalOpen(true)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-brand-pink/40 bg-rose-50 px-4 text-sm font-semibold text-brand-pink hover:bg-rose-100 transition cursor-pointer"
            >
              <Plus className="h-4 w-4" strokeWidth={2} />
              Tambah Grup
            </button>
            <Link
              href="/paket/kalkulator"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-pink px-4 text-sm font-semibold text-white shadow-2xs hover:bg-brand-pinkHover transition"
            >
              <Calculator className="h-4 w-4" />
              Hitung HPP & Buat Paket
            </Link>
          </div>
        </div>
      </section>

      {/* Toolbar: search, then one chip per month that actually has groups. */}
      <section className="space-y-3 rounded-2xl border border-stone-200/70 bg-white p-4 shadow-2xs">
        <label className="flex h-10 items-center gap-2 rounded-xl border border-stone-200 bg-stone-50/60 px-3 text-sm focus-within:border-brand-pink focus-within:bg-white transition sm:max-w-md">
          <Search className="h-4 w-4 shrink-0 text-stone-400" strokeWidth={1.5} />
          <input
            type="text"
            placeholder="Cari nama paket, hotel, atau maskapai"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-transparent text-sm text-brand-cocoa outline-none placeholder:text-stone-400"
          />
        </label>
        <div className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-1 no-scrollbar">
          {[
            { key: "Semua", label: "Semua", count: upcomingPackages.length },
            ...monthChips,
            ...(departedPackages.length ? [{ key: "departed", label: "Sudah berangkat", count: departedPackages.length }] : []),
          ].map((chip) => {
            const active = selectedCategory === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => setSelectedCategory(chip.key)}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-sm transition ${
                  active ? "bg-brand-cocoa font-semibold text-white" : "text-stone-600 hover:bg-stone-100"
                }`}
              >
                {chip.label}
                <span className={`rounded-full px-1.5 text-xs tabular-nums ${active ? "bg-white/20 text-white" : "bg-stone-100 text-stone-500"}`}>{chip.count}</span>
              </button>
            );
          })}
        </div>
      </section>

      {filteredPackages.length === 0 ? (
        <div className="rounded-2xl border border-stone-200/80 bg-white p-10 text-center shadow-2xs">
          <p className="text-base font-semibold text-brand-cocoa">
            {allPackages.length === 0 ? "Belum ada grup keberangkatan" : "Tidak ada grup yang cocok"}
          </p>
          <p className="mt-1 text-sm text-stone-500">
            {allPackages.length === 0 ? "Buat paket pertama lewat Hitung HPP & Buat Paket." : "Coba kata kunci lain atau pilih Semua."}
          </p>
          {allPackages.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory("Semua");
                setSearchQuery("");
              }}
              className="mt-4 inline-flex h-9 items-center rounded-xl bg-brand-pink px-4 text-sm font-semibold text-white hover:bg-brand-pinkHover transition cursor-pointer"
            >
              Tampilkan semua grup
            </button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-8">
          {monthGroups.map((group) => (
            <section key={group.key} className="space-y-3">
              <header className="flex items-center gap-3">
                <h2 className="whitespace-nowrap text-base font-bold text-brand-cocoa">{group.label}</h2>
                <span className="whitespace-nowrap text-sm text-stone-500">{group.packages.length} grup</span>
                <span className="h-px flex-1 bg-stone-200" />
              </header>

              <div className="grid gap-4 xl:grid-cols-2">
                {group.packages.map((pkg) => {
                  const poster = posterThumbOf(pkg);
                  const priceText = priceTextOf(pkg);
                  const seats = seatInfo(pkg);
                  const days = daysUntilDeparture(pkg as any);
                  const departed = days != null && days < 0;
                  const dateIso = String((pkg as any).departureDate ?? "");
                  const dateParts = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateIso);
                  const seatTone = seats.left <= 0 ? "text-rose-600" : seats.left <= 5 ? "text-amber-700" : "text-emerald-700";
                  const bonuses = (pkg.bonusHighlights ?? []).filter(Boolean).slice(0, 3);
                  const specs = [
                    { label: "Hotel Makkah", value: pkg.makkahHotel },
                    { label: "Hotel Madinah", value: pkg.madinahHotel },
                    { label: "Maskapai", value: pkg.airline },
                  ].filter((s) => s.value && s.value.trim());

                  return (
                    <article
                      key={pkg.id}
                      className={`group flex min-w-0 flex-col gap-4 rounded-2xl border border-stone-200/80 bg-white p-4 shadow-2xs transition hover:border-brand-pink/50 hover:shadow-xs sm:flex-row ${departed ? "opacity-80" : ""}`}
                    >
                      {/* Poster, or the departure date when the group has no poster of its own. */}
                      <Link
                        href={`/paket/${encodeURIComponent(pkg.id)}`}
                        aria-label={`Kelola ${pkg.name}`}
                        className="relative mx-auto aspect-[3/4] w-40 shrink-0 self-start overflow-hidden rounded-xl bg-stone-100 sm:mx-0 sm:w-36"
                      >
                        {poster ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={poster} alt={`Poster ${pkg.name}`} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center bg-rose-50 text-brand-cocoa">
                            {dateParts ? (
                              <>
                                <span className="text-4xl font-bold leading-none tabular-nums">{Number(dateParts[3])}</span>
                                <span className="mt-1 text-sm font-semibold uppercase tracking-wide text-brand-pink">{MONTH_NAMES[Number(dateParts[2]) - 1].slice(0, 3)}</span>
                                <span className="text-xs tabular-nums text-stone-500">{dateParts[1]}</span>
                              </>
                            ) : (
                              <span className="px-2 text-center text-xs text-stone-500">Tanggal belum diisi</span>
                            )}
                          </div>
                        )}
                        {departed ? (
                          <span className="absolute inset-x-0 bottom-0 bg-stone-900/70 py-1 text-center text-xs font-semibold text-white">Sudah berangkat</span>
                        ) : null}
                      </Link>

                      <div className="flex min-w-0 flex-1 flex-col">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {pkg.category ? <span className="rounded-md bg-rose-50 px-2 py-0.5 text-xs font-semibold text-brand-pink">{pkg.category}</span> : null}
                          {pkg.duration ? <span className="rounded-md bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-600">{pkg.duration}</span> : null}
                          {pkg.featured ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                              <Star className="h-3 w-3 fill-amber-500 text-amber-500" /> Rekomendasi
                            </span>
                          ) : null}
                        </div>

                        <h3 className="mt-2 text-lg font-bold leading-snug text-brand-cocoa">{pkg.name}</h3>
                        <p className="mt-0.5 text-sm text-stone-600">
                          {dateParts ? formatDateShortID(dateIso) : pkg.departuresDate || "Tanggal belum diisi"}
                          {days != null && !departed ? <span className="text-stone-400"> · {departureCountdown(days)}</span> : null}
                        </p>

                        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
                          <div>
                            <p className={priceText ? "text-xl font-bold tabular-nums text-brand-pink" : "text-sm text-stone-400"}>{priceText || "Harga belum diisi"}</p>
                            {pkg.dpMinimum && pkg.dpMinimum.trim() && pkg.dpMinimum !== "Rp 0" ? (
                              <p className="text-xs text-stone-500">DP mulai {pkg.dpMinimum}</p>
                            ) : null}
                          </div>
                          <div className="text-right text-sm">
                            {departed ? (
                              <p className="text-stone-500">{seats.booked} jamaah berangkat</p>
                            ) : seats.quota > 0 ? (
                              <p className={`font-semibold tabular-nums ${seatTone}`}>{seats.left <= 0 ? "Penuh" : `Sisa ${seats.left} dari ${seats.quota} seat`}</p>
                            ) : (
                              <p className="text-stone-400">Kuota belum diisi</p>
                            )}
                            {!departed ? <p className="text-xs text-stone-500">{seats.booked} jamaah terdaftar</p> : null}
                          </div>
                        </div>
                        {seats.quota > 0 && !departed ? (
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-stone-100" aria-hidden="true">
                            <div
                              className={`h-full rounded-full ${seats.left <= 0 ? "bg-rose-500" : "bg-brand-pink"}`}
                              style={{ width: `${Math.max(seats.booked ? 3 : 0, Math.min(100, Math.round((seats.booked / seats.quota) * 100)))}%` }}
                            />
                          </div>
                        ) : null}

                        {specs.length ? (
                          <dl className="mt-3 space-y-1 border-t border-stone-100 pt-3 text-sm">
                            {specs.map((s) => (
                              <div key={s.label} className="flex gap-2">
                                <dt className="w-28 shrink-0 text-stone-500">{s.label}</dt>
                                <dd className="min-w-0 truncate font-medium text-stone-800" title={s.value}>{s.value}</dd>
                              </div>
                            ))}
                          </dl>
                        ) : null}

                        {bonuses.length ? (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {bonuses.map((b) => (
                              <span key={b} className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-xs text-amber-900">
                                <Gift className="h-3 w-3 text-amber-600" strokeWidth={1.5} />
                                {b}
                              </span>
                            ))}
                          </div>
                        ) : null}

                        <div className="mt-4 flex flex-wrap items-center gap-2">
                          <Link
                            href={`/paket/${encodeURIComponent(pkg.id)}`}
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand-cocoa px-4 text-sm font-semibold text-white hover:brightness-125 transition"
                            title="Flyer & HPP, itinerary, pembayaran, manifest"
                          >
                            <FolderOpen className="h-4 w-4" strokeWidth={1.75} />
                            Kelola Grup
                          </Link>
                          <Link
                            href={`/jamaah?grup=${encodeURIComponent(pkg.name)}`}
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 text-sm font-medium text-stone-700 hover:bg-stone-50 transition"
                          >
                            <Users className="h-4 w-4 text-stone-500" />
                            Jamaah
                          </Link>
                          <button
                            type="button"
                            onClick={() => setSelectedPkg(pkg)}
                            className="inline-flex h-9 items-center rounded-xl border border-stone-200 bg-white px-3 text-sm font-medium text-stone-700 hover:bg-stone-50 transition cursor-pointer"
                          >
                            Brosur
                          </button>
                          <span className="ml-auto flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleReturnToCalculator(pkg)}
                              className="grid h-9 w-9 place-items-center rounded-xl text-stone-500 hover:bg-stone-100 hover:text-brand-cocoa transition cursor-pointer"
                              title="Edit HPP di kalkulator"
                              aria-label="Edit HPP"
                            >
                              <Calculator className="h-4 w-4" />
                            </button>
                            {canEditPackage ? (
                              <button
                                type="button"
                                onClick={() => openEditModal(pkg)}
                                className="grid h-9 w-9 place-items-center rounded-xl text-stone-500 hover:bg-stone-100 hover:text-brand-cocoa transition cursor-pointer"
                                title="Ubah cepat nama, harga, hotel, poster"
                                aria-label="Ubah cepat"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                            ) : null}
                            {canDeletePackage ? (
                              <button
                                type="button"
                                onClick={() => confirmDeletePackage(pkg)}
                                className="grid h-9 w-9 place-items-center rounded-xl text-stone-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                                title="Hapus paket"
                                aria-label="Hapus paket"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            ) : null}
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Wiping every package and booking is kept, but out of the way of daily work. */}
      <details className="rounded-2xl border border-stone-200/70 bg-white px-4 py-3 text-sm text-stone-600">
        <summary className="cursor-pointer select-none text-stone-500">Pengaturan lanjutan</summary>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-xl text-xs text-stone-500">
            Reset Data menghapus <b>semua</b> paket dan booking di database. Tidak bisa dibatalkan.
          </p>
          <button
            type="button"
            onClick={handleResetAllData}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 text-sm font-medium text-rose-700 hover:bg-rose-50 transition cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
            Reset Data
          </button>
        </div>
      </details>

      {/* 📝 INTERACTIVE DETAIL & BROCHURE MODAL */}
      {selectedPkg && (
        <div className="fixed inset-0 z-50 el-modal flex items-center justify-center bg-stone-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="relative w-full max-w-3xl rounded-2xl border border-stone-200 bg-white p-6 sm:p-8 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
            
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-stone-100 pb-4">
              <div>
                <span className="rounded-full bg-rose-50 px-3 py-0.5 text-xs font-bold text-brand-pink border border-brand-pink/20">
                  {selectedPkg.category}
                </span>
                <h2 className="text-xl font-extrabold text-brand-cocoa mt-2">{selectedPkg.name}</h2>
                <p className="text-xs text-stone-500 mt-1">
                  Keberangkatan: <span className="font-bold text-brand-cocoa">{selectedPkg.departuresDate}</span> • Duration: <span className="font-bold text-brand-cocoa">{selectedPkg.duration}</span> • Start: <span className="font-bold text-brand-cocoa">{selectedPkg.startPoint}</span>
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedPkg(null)}
                className="grid h-8 w-8 place-items-center rounded-xl border border-stone-200 bg-stone-50 text-stone-500 hover:bg-stone-100 transition shrink-0"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>

            {/* Poster Images (Displayed ONLY inside Detail Modal) */}
            {selectedPkg.bannerImg && selectedPkg.posterImg && (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-50 shadow-2xs">
                  <img src={selectedPkg.posterImg} alt="Poster Brosur Resmi" loading="lazy" decoding="async" className="w-full h-auto object-cover" />
                </div>
                <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-50 shadow-2xs">
                  <img src={selectedPkg.bannerImg} alt="Banner Brosur Resmi" loading="lazy" decoding="async" className="w-full h-auto object-cover" />
                </div>
              </div>
            )}

            {/* Price & DP Summary */}
            <div className="rounded-xl border border-brand-pink/20 bg-rose-50/50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-stone-500">Harga Paket All In</p>
                <p className="text-2xl font-black text-brand-pink">{selectedPkg.price}</p>
              </div>
              <div className="sm:text-right">
                <p className="text-xs font-semibold text-stone-500">Uang Muka (DP Minimum)</p>
                <p className="text-lg font-bold text-brand-cocoa">{selectedPkg.dpMinimum}</p>
              </div>
            </div>

            {/* Fasilitas Include & Exclude */}
            <div className="grid gap-4 md:grid-cols-2 text-xs">
              {/* Include */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-2">
                <h4 className="font-extrabold text-emerald-900 text-sm flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Fasilitas Sudah Termasuk (Include):
                </h4>
                <ul className="space-y-1.5 text-stone-700">
                  {(selectedPkg.includes || ["Tiket Pesawat PP", "Hotel Makkah & Madinah Fullboard", "Visa Umrah & Asuransi", "Bus AC Executive", "Muthawwif Berpengalaman"]).map((inc, iIdx) => (
                    <li key={iIdx} className="flex items-start gap-1.5">
                      <span className="text-emerald-600 font-bold">•</span>
                      <span>{inc}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Exclude */}
              <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 space-y-2">
                <h4 className="font-extrabold text-stone-800 text-sm flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 text-stone-500" /> Belum Termasuk (Exclude):
                </h4>
                <ul className="space-y-1.5 text-stone-600">
                  {(selectedPkg.excludes || ["Paspor RI", "Suntik Meningitis", "Pengeluaran Pribadi"]).map((exc, eIdx) => (
                    <li key={eIdx} className="flex items-start gap-1.5">
                      <span className="text-stone-400 font-bold">•</span>
                      <span>{exc}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* 🗓️ ITINERARY RENCANA PERJALANAN DETAIL */}
            {selectedPkg.itinerary && selectedPkg.itinerary.length > 0 && (
              <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 space-y-3">
                <h4 className="font-extrabold text-stone-900 text-sm flex items-center gap-2 border-b border-stone-200 pb-2">
                  <CalendarDays className="h-4 w-4 text-emerald-600" />
                  <span>Rencana Perjalanan (Itinerary Harian)</span>
                </h4>
                <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                  {selectedPkg.itinerary.map((dayItem, dIdx) => (
                    <div key={dIdx} className="rounded-lg border border-stone-200 bg-white p-3 text-xs space-y-1.5 shadow-2xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="grid h-6 w-6 place-items-center rounded-lg bg-stone-900 text-white font-black text-[10px]">
                            H{dayItem.day}
                          </span>
                          <span className="font-extrabold text-stone-900">{dayItem.title}</span>
                        </div>
                        {dayItem.date && (
                          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                            {dayItem.date}
                          </span>
                        )}
                      </div>

                      <div className="space-y-1 pl-8">
                        {(dayItem.activities || []).map((act, aIdx) => (
                          <div key={aIdx} className="flex items-start gap-2">
                            {act.time && (
                              <span className="font-bold text-stone-500 text-[10px] shrink-0 bg-stone-100 px-1.5 py-0.5 rounded">
                                {act.time}
                              </span>
                            )}
                            <p className="text-[11px] text-stone-700">{act.description}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 💺 INFORMASI MONITORING SEAT & KUOTA */}
            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-amber-100 text-amber-900">
                  <Armchair className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-extrabold text-stone-900">Monitoring Kuota Seat Grup</p>
                  <p className="text-[11px] font-medium text-stone-600">Sisa Kuota: <strong className="text-pink-600 font-extrabold text-sm">{getRemainingSeats(selectedPkg)} Seat Ready</strong></p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/paket/seat"
                  className="h-9 px-3.5 rounded-xl bg-stone-900 hover:bg-black text-white text-xs font-bold transition flex items-center gap-1.5"
                >
                  <Armchair className="h-3.5 w-3.5 text-amber-400" />
                  <span>Update Seat Kuota ↗</span>
                </Link>
                <a
                  href={`https://itineraryelmassa-weld.vercel.app/?packageId=${encodeURIComponent(selectedPkg.id)}&packageName=${encodeURIComponent(selectedPkg.name)}&departure=${encodeURIComponent(selectedPkg.departuresDate || (selectedPkg as any).departureDate || "")}&makkahHotel=${encodeURIComponent(selectedPkg.makkahHotel || "")}&madinahHotel=${encodeURIComponent(selectedPkg.madinahHotel || "")}&airline=${encodeURIComponent(selectedPkg.airline || "")}`}
                  target="_blank"
                  rel="noreferrer"
                  className="h-9 px-3.5 rounded-xl bg-[#2a170e] hover:bg-[#3d2417] text-amber-200 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                  <span>Buka Live Itinerary ↗</span>
                </a>
              </div>
            </div>

            {/* Modal Footer Actions */}
            <div className="flex items-center justify-end gap-2 border-t border-stone-100 pt-4">
              <button
                type="button"
                onClick={() => setSelectedPkg(null)}
                className="h-9 rounded-xl border border-stone-200 bg-white px-4 text-xs font-semibold text-stone-600 hover:bg-stone-50"
              >
                Tutup
              </button>

              {canEditPackage && (
                <button
                  type="button"
                  onClick={() => {
                    const current = selectedPkg;
                    setSelectedPkg(null);
                    openEditModal(current);
                  }}
                  className="h-9 rounded-xl border border-amber-300 bg-amber-50 px-4 text-xs font-bold text-amber-900 hover:bg-amber-100 flex items-center gap-1.5"
                >
                  <Edit3 className="h-4 w-4 text-amber-700" />
                  <span>Edit Paket Ini</span>
                </button>
              )}

              {canDeletePackage && (
                <button
                  type="button"
                  onClick={() => {
                    const current = selectedPkg;
                    confirmDeletePackage(current);
                  }}
                  className="h-9 rounded-xl border border-rose-300 bg-rose-50 px-4 text-xs font-bold text-rose-800 hover:bg-rose-100 flex items-center gap-1.5"
                >
                  <Trash2 className="h-4 w-4 text-rose-600" />
                  <span>Hapus Paket</span>
                </button>
              )}

              <Link
                href={`/jamaah?grup=${encodeURIComponent(selectedPkg.name)}`}
                className="h-9 rounded-xl border border-brand-pink/30 bg-rose-50 px-4 text-xs font-bold text-brand-pink hover:bg-brand-pink hover:text-white flex items-center gap-1.5 transition shadow-2xs"
              >
                <Users className="h-4 w-4" />
                <span>Akses Database Jamaah Grup Ini</span>
              </Link>

              <Link
                href="/booking/form"
                className="h-9 rounded-xl bg-brand-pink px-5 text-xs font-semibold text-white shadow-2xs hover:bg-brand-pinkHover flex items-center gap-1"
              >
                <Plus className="h-4 w-4" strokeWidth={1.5} />
                <span>Booking Paket Ini Sekarang</span>
              </Link>
            </div>

          </div>
        </div>
      )}

      {/* ✏️ EDIT PACKAGE MODAL (RESTRICTED TO AUTHORIZED ROLES) */}
      {editingPkg && (
        <div className="fixed inset-0 z-50 el-modal flex items-center justify-center bg-stone-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="relative w-full max-w-2xl rounded-2xl border border-stone-200 bg-white p-6 sm:p-8 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-stone-100 pb-4">
              <div className="flex items-center gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber-50 text-amber-700 border border-amber-200">
                  <Edit3 className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-lg font-extrabold text-stone-900">Edit Data Paket Wisata</h3>
                  <p className="text-xs text-stone-500">Khusus Staf Authorized ({userRole})</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setEditingPkg(null)}
                className="grid h-8 w-8 place-items-center rounded-xl border border-stone-200 bg-stone-50 text-stone-500 hover:bg-stone-100 transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Form Fields Grid */}
            <div className="grid gap-4 sm:grid-cols-2 text-xs">
              <div className="sm:col-span-2 space-y-1">
                <label className="font-semibold text-stone-700">Nama Paket</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-9 rounded-xl border border-stone-200 bg-stone-50/50 px-3 text-xs font-bold text-stone-900 outline-none focus:border-brand-pink"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-stone-700">Harga Jual Paket (All In)</label>
                <input
                  type="text"
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  className="w-full h-9 rounded-xl border border-stone-200 bg-stone-50/50 px-3 text-xs font-bold text-brand-pink outline-none focus:border-brand-pink"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-stone-700">DP Minimum</label>
                <input
                  type="text"
                  value={editDpMinimum}
                  onChange={(e) => setEditDpMinimum(e.target.value)}
                  className="w-full h-9 rounded-xl border border-stone-200 bg-stone-50/50 px-3 text-xs font-semibold text-stone-900 outline-none focus:border-brand-pink"
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label className="font-semibold text-stone-700">Jadwal Keberangkatan & Kepulangan</label>
                <input
                  type="text"
                  value={editDeparturesDate}
                  onChange={(e) => setEditDeparturesDate(e.target.value)}
                  className="w-full h-9 rounded-xl border border-stone-200 bg-stone-50/50 px-3 text-xs font-semibold text-stone-900 outline-none focus:border-brand-pink"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-stone-700">Hotel Makkah</label>
                <input
                  type="text"
                  value={editMakkahHotel}
                  onChange={(e) => setEditMakkahHotel(e.target.value)}
                  className="w-full h-9 rounded-xl border border-stone-200 bg-stone-50/50 px-3 text-xs font-semibold text-stone-900 outline-none focus:border-brand-pink"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-stone-700">Hotel Madinah</label>
                <input
                  type="text"
                  value={editMadinahHotel}
                  onChange={(e) => setEditMadinahHotel(e.target.value)}
                  className="w-full h-9 rounded-xl border border-stone-200 bg-stone-50/50 px-3 text-xs font-semibold text-stone-900 outline-none focus:border-brand-pink"
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label className="font-semibold text-stone-700">Maskapai Flight</label>
                <input
                  type="text"
                  value={editAirline}
                  onChange={(e) => setEditAirline(e.target.value)}
                  className="w-full h-9 rounded-xl border border-stone-200 bg-stone-50/50 px-3 text-xs font-semibold text-stone-900 outline-none focus:border-brand-pink"
                />
              </div>

              {/* 🖼️ POSTER UPLOADER SECTION */}
              <div className="sm:col-span-2 rounded-xl border border-stone-200 bg-stone-50 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-stone-800 flex items-center gap-1.5 text-xs">
                    <ImageIcon className="h-4 w-4 text-brand-pink" />
                    <span>Upload Poster Gambar Paket</span>
                  </label>
                  <span className="text-[10px] text-stone-500">JPG, PNG, WEBP</span>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-3">
                  {editPosterImg ? (
                    <div className="relative h-24 w-20 rounded-lg overflow-hidden border border-stone-300 shrink-0 bg-stone-200">
                      <img src={editPosterImg} alt="Preview Poster" className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setEditPosterImg("")}
                        className="absolute top-1 right-1 rounded-full bg-stone-900/80 text-white p-0.5"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ) : (
                    <div className="h-24 w-20 rounded-lg border-2 border-dashed border-stone-300 bg-white flex flex-col items-center justify-center p-2 text-stone-400 shrink-0">
                      <Upload className="h-5 w-5 mb-1" />
                      <span className="text-[8px] font-bold text-center">Belum ada gambar</span>
                    </div>
                  )}

                  <div className="flex-1 space-y-2">
                    <label className="inline-flex h-9 items-center gap-2 rounded-xl bg-stone-900 text-white font-bold text-xs px-4 cursor-pointer hover:bg-stone-800 transition">
                      <Upload className="h-4 w-4" />
                      <span>Pilih Gambar dari Komputer</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePosterUpload}
                        className="hidden"
                      />
                    </label>
                    <p className="text-[10px] text-stone-500">
                      Poster ini akan langsung tampil di brosur katalog & aplikasi jamaah UmrahMe.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-between border-t border-stone-100 pt-4">
              <div>
                {canDeletePackage && (
                  <button
                    type="button"
                    onClick={() => {
                      const current = editingPkg;
                      confirmDeletePackage(current);
                    }}
                    className="h-9 rounded-xl border border-rose-300 bg-rose-50 px-4 text-xs font-bold text-rose-800 hover:bg-rose-100 flex items-center gap-1.5"
                  >
                    <Trash2 className="h-4 w-4 text-rose-600" />
                    <span>Hapus Paket Ini</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingPkg(null)}
                  className="h-9 rounded-xl border border-stone-200 bg-white px-4 text-xs font-semibold text-stone-600 hover:bg-stone-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  className="h-9 rounded-xl bg-gradient-to-r from-pink-600 to-rose-600 px-5 text-xs font-extrabold text-white shadow-md hover:from-pink-700 hover:to-rose-700 active:scale-95 transition"
                >
                  Simpan Perubahan Paket
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* ⚠️ DELETE PACKAGE CONFIRMATION MODAL */}
      {deletingPkg && (
        <div className="fixed inset-0 z-50 el-modal flex items-center justify-center bg-stone-900/60 backdrop-blur-xs p-4">
          <div className="relative w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 border-b border-stone-100 pb-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-600 border border-rose-200">
                <Trash2 className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-base font-extrabold text-stone-900">Hapus Paket Wisata</h3>
                <p className="text-xs font-semibold text-rose-700">Otorisasi Akun Master ({userRole})</p>
              </div>
            </div>

            <div className="space-y-2 text-xs text-stone-600">
              <p>Apakah Anda yakin ingin menghapus paket berikut secara permanen?</p>
              <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                <p className="font-extrabold text-stone-900">{deletingPkg.name}</p>
                <p className="text-[11px] text-stone-500">{deletingPkg.departuresDate} • {deletingPkg.price}</p>
              </div>
              <p className="text-[11px] text-stone-500 italic">
                * Paket yang dihapus akan otomatis hilang dari katalog travel & aplikasi jamaah UmrahMe.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-stone-100 pt-3">
              <button
                type="button"
                onClick={() => setDeletingPkg(null)}
                className="h-9 rounded-xl border border-stone-200 bg-white px-4 text-xs font-semibold text-stone-600 hover:bg-stone-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={executeDeletePackage}
                className="h-9 rounded-xl bg-rose-600 px-5 text-xs font-extrabold text-white shadow-md hover:bg-rose-700 active:scale-95 transition"
              >
                Ya, Hapus Paket Permanen
              </button>
            </div>
          </div>
        </div>
      )}

      <ModalTambahGroup
        isOpen={isCreateGroupModalOpen}
        onClose={() => setIsCreateGroupModalOpen(false)}
        onSuccess={(newGroup) => {
          setCustomPackages((prev) => [newGroup as any, ...prev]);
          window.location.href = `/jamaah?grup=${encodeURIComponent(newGroup.name)}`;
        }}
      />
    </div>
  );
}
