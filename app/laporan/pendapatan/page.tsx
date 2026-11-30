"use client";

import {
  BarChart3,
  Calendar,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Plane,
  Printer,
  Search,
  TrendingUp,
  WalletCards,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { ReportNav } from "@/components/report-nav";
import { exportToCSV } from "@/lib/export-excel";
import { formatDateShortID } from "@/lib/format/date";
import { Pager, usePaged } from "@/components/pager";

type IncomeRowItem = {
  id: string;
  serviceType: string;
  packageName: string;
  bookingCode: string;
  customer: string;
  date: string;
  estimatedMargin: number | null;
  gross: number;
  grossDisplay: string;
  paid: number;
  paidDisplay: string;
  status: string;
};

const statusStyles: Record<string, string> = {
  Lunas: "bg-emerald-50/80 text-emerald-800 border border-emerald-200/60",
  "Sudah 50%": "bg-sky-50/80 text-sky-800 border border-sky-200/60",
  DP: "bg-amber-50/80 text-amber-800 border border-amber-200/60",
  "Belum Bayar": "bg-rose-50/80 text-rose-700 border border-rose-200/60",
};

export default function IncomeReportPage() {
  const [incomeRows, setIncomeRows] = useState<IncomeRowItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  useEffect(() => {
    fetch("/api/reports/income")
      .then((res) => res.json())
      .then((json) => {
        const rows = (json.data ?? []) as any[];
        setIncomeRows(
          rows.map((r) => ({
            id: r.id,
            serviceType: r.serviceType,
            packageName: r.packageName,
            bookingCode: r.bookingCode,
            customer: r.customer,
            // The table's date column is the group's departure, not the day the booking was entered.
            date: r.departureDate || "-",
            estimatedMargin: r.estimatedMargin ?? null,
            gross: r.amount,
            grossDisplay: r.amountDisplay,
            paid: r.paid,
            paidDisplay: r.paidDisplay,
            status: r.status,
          })),
        );
      })
      .catch((e) => console.error(e))
      .finally(() => setLoading(false));
  }, []);

  const filteredRows = useMemo(() => {
    return incomeRows.filter((r) => {
      const q = query.toLowerCase().trim();
      if (!q) return true;
      return (
        r.customer.toLowerCase().includes(q) ||
        r.bookingCode.toLowerCase().includes(q) ||
        r.packageName.toLowerCase().includes(q)
      );
    });
  }, [incomeRows, query]);

  const totalOmzet = useMemo(() => filteredRows.reduce((sum, r) => sum + r.gross, 0), [filteredRows]);
  const totalKasMasuk = useMemo(() => filteredRows.reduce((sum, r) => sum + r.paid, 0), [filteredRows]);
  const paged = usePaged(filteredRows, 10, query);

  return (
    <AppShell eyebrow="Laporan & Analytics" title="Laporan Pendapatan & Gross Profit Omzet">
      <div className="space-y-5">
        <ReportNav />

        {/* Header Hero Banner */}
        <section className="rounded-2xl border border-stone-200/70 bg-white p-5 sm:p-6 shadow-2xs">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-brand-cocoa sm:text-2xl">
                Rekapitulasi Pendapatan Omzet & Estimasi Margin Profit
              </h1>
              <p className="text-xs text-stone-500 mt-1 sm:text-sm">
                Analisa omzet kotor penjualan paket wisata, realisasi dana masuk, serta estimasi margin berdasarkan HPP Quad paket terkini.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition"
              >
                <Printer className="h-3.5 w-3.5 text-stone-500" strokeWidth={1.5} />
                Cetak PDF
              </button>

              <button
                type="button"
                onClick={() => {
                  const headers = ["ID", "Jenis Layanan", "Paket Umrah", "Kode Booking", "Jamaah", "Tgl Berangkat", "Tagihan", "Terbayar", "Status"];
                  const rows = filteredRows.map((r) => [
                    r.id,
                    r.serviceType,
                    r.packageName,
                    r.bookingCode,
                    r.customer,
                    r.date,
                    r.grossDisplay,
                    r.paidDisplay,
                    r.status,
                  ]);
                  exportToCSV("Laporan_Pendapatan_Omset_El_Massa", headers, rows);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-700 transition cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" strokeWidth={1.5} />
                Export Excel CSV
              </button>
            </div>
          </div>
        </section>

        {/* 📊 KPI Metric Cards Grid */}
        <section className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-4">
          <article className="rounded-2xl border border-stone-200/70 bg-white p-3.5 sm:p-5 shadow-2xs">
            <div className="flex items-center justify-between gap-1.5">
              <p className="text-[11px] sm:text-xs font-semibold text-stone-500 truncate">Total Tagihan</p>
              <WalletCards className="h-4 w-4 text-brand-pink shrink-0" strokeWidth={1.5} />
            </div>
            <p className="mt-1 text-base sm:text-xl font-extrabold text-brand-cocoa">
              {loading ? "—" : `Rp ${totalOmzet.toLocaleString("id-ID")}`}
            </p>
            <p className="mt-1 text-[10px] sm:text-[11px] text-stone-400 truncate">Harga paket yang disepakati jamaah</p>
          </article>

          <article className="rounded-2xl border border-stone-200/70 bg-white p-3.5 sm:p-5 shadow-2xs">
            <div className="flex items-center justify-between gap-1.5">
              <p className="text-[11px] sm:text-xs font-semibold text-stone-500 truncate">Sudah Terbayar</p>
              <BarChart3 className="h-4 w-4 text-emerald-600 shrink-0" strokeWidth={1.5} />
            </div>
            <p className="mt-1 text-base sm:text-xl font-extrabold text-emerald-700">
              {loading ? "—" : `Rp ${totalKasMasuk.toLocaleString("id-ID")}`}
            </p>
            <p className="mt-1 text-[10px] sm:text-[11px] text-stone-400 truncate">
              {totalOmzet > 0 ? `${String(Math.round((totalKasMasuk / totalOmzet) * 1000) / 10).replace(".", ",")}% dari tagihan` : "Uang jamaah yang sudah masuk"}
            </p>
          </article>

          <article className="rounded-2xl border border-stone-200/70 bg-white p-3.5 sm:p-5 shadow-2xs">
            <div className="flex items-center justify-between gap-1.5">
              <p className="text-[11px] sm:text-xs font-semibold text-stone-500 truncate">Perkiraan Laba Kotor</p>
              <TrendingUp className="h-4 w-4 text-brand-pink shrink-0" strokeWidth={1.5} />
            </div>
            {(() => {
              // Only bookings whose package has an HPP count; the rest are named, never counted as zero cost.
              const known = filteredRows.filter((r) => r.estimatedMargin !== null);
              const missing = filteredRows.length - known.length;
              return (
                <>
                  <p className="mt-1 text-base sm:text-xl font-extrabold text-brand-cocoa">
                    {known.length ? `Rp ${known.reduce((sum, r) => sum + (r.estimatedMargin ?? 0), 0).toLocaleString("id-ID")}` : "HPP belum diisi"}
                  </p>
                  <p className="mt-1 text-[10px] sm:text-[11px] text-stone-400">
                    {known.length
                      ? `Dari ${known.length} booking yang paketnya punya HPP.${missing ? ` ${missing} booking lain belum punya HPP, jadi belum ikut dihitung.` : ""}`
                      : "Isi HPP di kalkulator paket supaya laba bisa dihitung."}
                  </p>
                </>
              );
            })()}
          </article>

          <article className="rounded-2xl border border-stone-200/70 bg-white p-3.5 sm:p-5 shadow-2xs">
            <div className="flex items-center justify-between gap-1.5">
              <p className="text-[11px] sm:text-xs font-semibold text-stone-500 truncate">Total Booking</p>
              <Plane className="h-4 w-4 text-sky-600 shrink-0" strokeWidth={1.5} />
            </div>
            <p className="mt-1 text-lg sm:text-2xl font-bold text-sky-800">{loading ? "—" : `${filteredRows.length} Booking`}</p>
            <p className="mt-1 text-[10px] sm:text-[11px] text-stone-400 truncate">Semua booking di semua grup</p>
          </article>
        </section>

        {/* Table Card */}
        <section className="rounded-2xl border border-stone-200/70 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-stone-100 pb-4">
            <div>
              <h3 className="text-base font-bold text-brand-cocoa">Rincian Pendapatan Per Booking</h3>
              <p className="text-xs text-stone-500">Data omzet, realisasi kas terbayar, dan estimasi margin kotor per transaksi.</p>
            </div>

            <label className="flex h-9 items-center gap-2 rounded-xl border border-stone-200 bg-stone-50/70 px-3 text-xs text-stone-500 w-full sm:w-64">
              <Search className="h-3.5 w-3.5 text-stone-400" strokeWidth={1.5} />
              <input
                className="w-full bg-transparent outline-none text-xs placeholder:text-stone-400"
                placeholder="Cari kode booking / nama..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          </div>

          {/* Kartu mobile -- tabel di bawah butuh 900px, layar HP tidak punya itu */}
          <div className="block space-y-3 md:hidden">
            {loading && <p className="py-6 text-center text-xs text-stone-400">Memuat laporan pendapatan...</p>}

            {!loading && filteredRows.length === 0 && (
              <p className="py-6 text-center text-xs text-stone-400">Belum ada data booking.</p>
            )}

            {paged.rows.map((r) => (
              <div key={r.id} className="space-y-2.5 rounded-2xl border border-stone-200/80 bg-white p-4 shadow-2xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="block font-mono text-[10px] font-bold text-stone-400">{r.bookingCode}</span>
                    <h4 className="truncate text-xs font-bold text-stone-900">{r.customer}</h4>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${statusStyles[r.status]}`}>
                    {r.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl border border-stone-100 bg-stone-50 p-2.5 text-[11px]">
                  <div>
                    <span className="block text-[10px] font-medium text-stone-400">Omzet Gross</span>
                    <span className="font-bold text-stone-900">{r.grossDisplay}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-medium text-stone-400">Kas Terbayar</span>
                    <span className="font-bold text-emerald-700">{r.paidDisplay}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-stone-100 pt-1 text-[11px] text-stone-500">
                  <span className="truncate">{r.packageName}</span>
                  <span className="shrink-0">{formatDateShortID(r.date === "-" ? "" : r.date)}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden overflow-x-auto rounded-xl border border-stone-200/60 md:block">
            <table className="w-full min-w-[900px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200/60 bg-stone-50/70 font-semibold text-stone-500 text-[11px] uppercase tracking-wider">
                  <th className="py-2.5 pl-3 pr-2">ID & Kode</th>
                  <th className="py-2.5 pr-2">Nama Jamaah</th>
                  <th className="py-2.5 pr-2">Grup</th>
                  <th className="py-2.5 pr-2">Tgl Berangkat</th>
                  <th className="py-2.5 pr-2">Tagihan</th>
                  <th className="py-2.5 pr-2">Terbayar</th>
                  <th className="py-2.5 pr-3 text-right">Status Bayar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 font-normal">
                {loading && (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-stone-400">Memuat laporan pendapatan...</td>
                  </tr>
                )}
                {!loading && filteredRows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-stone-400">Belum ada data booking.</td>
                  </tr>
                )}
                {paged.rows.map((r) => (
                  <tr key={r.id} className="transition hover:bg-stone-50/60">
                    <td className="py-3 pl-3 pr-2 font-mono font-bold text-brand-cocoa whitespace-nowrap">{r.bookingCode}</td>
                    <td className="py-3 pr-2 font-semibold text-brand-cocoa whitespace-nowrap">{r.customer}</td>
                    <td className="max-w-[220px] truncate py-3 pr-2 text-stone-700">{r.packageName}</td>
                    <td className="py-3 pr-2 text-stone-500 whitespace-nowrap">{formatDateShortID(r.date === "-" ? "" : r.date)}</td>
                    <td className="py-3 pr-2 font-bold text-stone-900 whitespace-nowrap">{r.grossDisplay}</td>
                    <td className="py-3 pr-2 font-semibold text-emerald-700 whitespace-nowrap">{r.paidDisplay}</td>
                    <td className="py-3 pr-3 text-right whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusStyles[r.status]}`}>
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager {...paged} unit="booking" />
        </section>

      </div>
    </AppShell>
  );
}
