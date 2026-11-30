"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Pager, usePaged } from "@/components/pager";
import { ReportNav } from "@/components/report-nav";
import type { OwnerAction, OwnerGroup, OwnerReport } from "@/lib/reports/owner";

const idr = (n: number) => `Rp ${Math.round(Number(n || 0)).toLocaleString("id-ID")}`;
const pct = (n: number) => `${String(n).replace(".", ",")}%`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const MONTHS_LONG = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

function shortDate(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : "—";
}
function monthName(key: string, long = false) {
  const m = /^(\d{4})-(\d{2})/.exec(key);
  return m ? (long ? `${MONTHS_LONG[Number(m[2]) - 1]} ${m[1]}` : MONTHS[Number(m[2]) - 1]) : key;
}
/** Chart labels in millions of rupiah (the chart says so): 123,5. */
function short(n: number) {
  if (!n) return "0";
  const jt = Math.round(n / 1e5) / 10;
  return jt >= 100 ? Math.round(jt).toLocaleString("id-ID") : String(jt).replace(".", ",");
}
function whenLabel(days: number | null) {
  if (days == null) return "Tanggal belum diisi";
  if (days === 0) return "Berangkat hari ini";
  if (days > 0) return `${days} hari lagi`;
  return `Sudah berangkat ${-days} hari lalu`;
}

const TONE: Record<OwnerAction["tone"], { dot: string; label: string }> = {
  urgent: { dot: "bg-rose-500", label: "Segera" },
  check: { dot: "bg-amber-400", label: "Perlu dicek" },
  info: { dot: "bg-stone-300", label: "Catatan" },
};

export default function LaporanOwnerPage() {
  const [report, setReport] = useState<OwnerReport | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/reports/owner", { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.error || `Gagal memuat laporan (${res.status})`);
        setReport(json.data);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Gagal memuat laporan"));
  }, []);

  const groupPage = usePaged<OwnerGroup>(report?.groups ?? [], 8);
  const actionPage = usePaged<OwnerAction>(report?.actions ?? [], 6);

  const t = report?.totals;
  const notPaidUp = (report?.groups ?? []).reduce((s, g) => s + g.notPaidUp, 0);
  const next = report?.nextGroup;
  const maxMonth = Math.max(1, ...(report?.months ?? []).map((m) => m.masuk));
  const monthTotal = (report?.months ?? []).reduce((s, m) => s + m.masuk, 0);

  return (
    <AppShell eyebrow="Laporan" title="Laporan Owner">
      <div className="space-y-5">
        <ReportNav />

        <header className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-brand-cocoa sm:text-[22px]">Laporan owner</h1>
          <p className="max-w-3xl text-[13px] leading-relaxed text-stone-600">
            {report && t ? (
              <>
                Bulan {monthName(report.thisMonth.month, true)} uang masuk{" "}
                <span className="font-medium text-brand-cocoa tabular-nums">{idr(report.thisMonth.masuk)}</span>. Dari seluruh tagihan{" "}
                <span className="font-medium text-brand-cocoa tabular-nums">{idr(t.billed)}</span>, sudah terbayar {pct(t.paidPercent)} dan masih ada sisa{" "}
                <span className="font-medium text-brand-cocoa tabular-nums">{idr(t.remaining)}</span>.
              </>
            ) : error ? (
              <span className="text-rose-700">{error}</span>
            ) : (
              "Memuat laporan…"
            )}
          </p>
          {report ? (
            <p className="text-xs text-stone-400">
              Data langsung dari sistem, dihitung {new Date(report.generatedAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}.
            </p>
          ) : null}
        </header>

        {/* The four answers an owner asks for first. */}
        <section className="rounded-xl border border-stone-200/80 bg-white" aria-label="Ringkasan">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
            {[
              {
                label: "Uang masuk bulan ini",
                value: report ? idr(report.thisMonth.masuk) : "—",
                note: report ? `Bulan lalu ${idr(report.thisMonth.lastMonthMasuk)}` : "",
                href: "/pembayaran/arus-kas",
              },
              {
                label: "Sisa tagihan jamaah",
                value: t ? idr(t.remaining) : "—",
                note: t ? `${notPaidUp} jamaah belum lunas` : "",
                href: "/laporan",
              },
              {
                label: "Perkiraan laba kotor",
                value: report ? (report.profit.groupsWithHpp ? idr(report.profit.total) : "HPP belum diisi") : "—",
                note: report
                  ? report.profit.groupsWithHpp
                    ? `Dari ${report.profit.groupsWithHpp} grup yang punya HPP${report.profit.groupsWithoutHpp ? `, ${report.profit.groupsWithoutHpp} belum` : ""}`
                    : "Isi HPP paket supaya laba terhitung"
                  : "",
                href: "/laporan/pendapatan",
              },
              {
                label: "Grup berikutnya",
                value: next ? whenLabel(next.daysToDeparture) : report ? "Belum ada" : "—",
                note: next ? `${next.name} · ${pct(next.paidPercent)} terbayar` : report ? "Tidak ada grup yang akan berangkat" : "",
                href: next ? `/jamaah?grup=${encodeURIComponent(next.rawName)}` : "/paket",
              },
            ].map((s, i) => (
              <Link
                key={s.label}
                href={s.href}
                className={`group block min-w-0 p-4 transition-colors hover:bg-stone-50/70 ${i > 0 ? "border-t border-stone-100" : ""} ${i === 1 ? "sm:border-t-0 sm:border-l" : ""} ${i === 2 ? "sm:border-t xl:border-t-0 xl:border-l" : ""} ${i === 3 ? "sm:border-l xl:border-t-0" : ""}`}
              >
                <p className="text-xs font-medium text-stone-500">{s.label}</p>
                <p className="mt-1.5 truncate text-xl font-semibold tabular-nums tracking-tight text-brand-cocoa group-hover:text-brand-pink sm:text-[22px]">{s.value}</p>
                <p className="mt-0.5 truncate text-xs text-stone-500" title={s.note}>{s.note}</p>
              </Link>
            ))}
          </div>
          {t ? (
            <div className="border-t border-stone-100 px-4 py-3">
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-stone-100" role="img" aria-label={`Sudah terbayar ${pct(t.paidPercent)} dari seluruh tagihan`}>
                <span className="h-full bg-brand-pink" style={{ width: `${Math.min(100, t.paidPercent)}%` }} />
              </div>
              <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs tabular-nums text-stone-600">
                <span>Terbayar <span className="font-medium text-brand-cocoa">{idr(t.paid)}</span> ({pct(t.paidPercent)})</span>
                <span>Sisa <span className="font-medium text-brand-cocoa">{idr(t.remaining)}</span></span>
                <span className="text-stone-400">Tagihan {idr(t.billed)} · {t.jamaah} jamaah</span>
              </p>
            </div>
          ) : null}
        </section>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          {/* What needs acting on */}
          <section className="rounded-xl border border-stone-200/80 bg-white" aria-labelledby="perlu-ditindak">
            <div className="border-b border-stone-100 px-4 py-3">
              <h2 id="perlu-ditindak" className="text-[15px] font-semibold text-brand-cocoa">Perlu ditindak</h2>
              <p className="text-xs text-stone-500">Diurutkan dari yang paling mendesak.</p>
            </div>
            <ul className="divide-y divide-stone-100">
              {!report && !error ? <li className="px-4 py-6 text-center text-xs text-stone-400">Memuat…</li> : null}
              {report && report.actions.length === 0 ? (
                <li className="px-4 py-6 text-center text-xs text-stone-500">Tidak ada yang perlu ditindak saat ini.</li>
              ) : null}
              {actionPage.rows.map((a, i) => (
                <li key={`${a.title}-${i}`} className="flex gap-3 px-4 py-3">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${TONE[a.tone].dot}`} aria-hidden="true" />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-[13px] font-medium leading-snug text-brand-cocoa">
                      <span className="sr-only">{TONE[a.tone].label}: </span>
                      {a.title}
                    </p>
                    <p className="text-xs leading-relaxed text-stone-600">{a.detail}</p>
                    <Link href={a.href} className="inline-block text-xs font-medium text-brand-pink hover:underline">
                      {a.linkLabel} →
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
            <Pager {...actionPage} unit="hal" />
          </section>

          {/* Money in per month */}
          <section className="rounded-xl border border-stone-200/80 bg-white" aria-labelledby="uang-masuk">
            <div className="border-b border-stone-100 px-4 py-3">
              <h2 id="uang-masuk" className="text-[15px] font-semibold text-brand-cocoa">Uang masuk per bulan</h2>
              <p className="text-xs text-stone-500">
                12 bulan terakhir{report ? `, total ${idr(monthTotal)}` : ""}. Angka di atas batang dalam juta rupiah.
              </p>
            </div>
            <div className="px-4 pb-3 pt-5">
              <ol className="flex h-44 items-end gap-1.5 sm:gap-2" aria-label="Uang masuk per bulan">
                {(report?.months ?? []).map((m, i, arr) => {
                  const isNow = i === arr.length - 1;
                  return (
                    <li key={m.month} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                      <span className={`whitespace-nowrap text-[10px] tabular-nums ${m.masuk ? "text-stone-500" : "text-stone-300"}`} aria-hidden="true">{short(m.masuk)}</span>
                      <span
                        className={`w-full max-w-9 rounded-t ${isNow ? "bg-brand-pink" : "bg-pink-200"}`}
                        style={{ height: `${m.masuk ? Math.max(3, (m.masuk / maxMonth) * 100) : 1}%` }}
                        title={`${monthName(m.month, true)}: ${idr(m.masuk)}`}
                      />
                      <span className={`text-[11px] ${isNow ? "font-semibold text-brand-cocoa" : "text-stone-500"}`}>
                        {monthName(m.month)}
                        <span className="sr-only">: {idr(m.masuk)}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
            {report ? (
              <p className="border-t border-stone-100 px-4 py-2.5 text-xs text-stone-600">
                Pengeluaran tercatat bulan ini <span className="font-medium tabular-nums text-brand-cocoa">{idr(report.thisMonth.keluar)}</span>.{" "}
                <Link href="/pembayaran/arus-kas" className="font-medium text-brand-pink hover:underline">Rincian kas →</Link>
              </p>
            ) : null}
          </section>
        </div>

        {/* One line per group */}
        <section className="rounded-xl border border-stone-200/80 bg-white" aria-labelledby="per-grup">
          <div className="border-b border-stone-100 px-4 py-3">
            <h2 id="per-grup" className="text-[15px] font-semibold text-brand-cocoa">Per grup keberangkatan</h2>
            <p className="text-xs text-stone-500">Laba kotor = tagihan dikurangi HPP per jamaah, hanya untuk paket yang HPP-nya sudah diisi.</p>
          </div>

          {/* Phone: cards */}
          <ul className="divide-y divide-stone-100 md:hidden">
            {groupPage.rows.map((g) => (
              <li key={g.packageId} className="space-y-1.5 px-4 py-3">
                <div className="flex items-baseline justify-between gap-2">
                  <Link href={`/jamaah?grup=${encodeURIComponent(g.rawName)}`} className="truncate text-[13px] font-semibold text-brand-cocoa hover:text-brand-pink">
                    {g.name}
                  </Link>
                  <span className="shrink-0 text-xs text-stone-500">{whenLabel(g.daysToDeparture)}</span>
                </div>
                <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-stone-100" aria-hidden="true">
                  <span className="h-full bg-brand-pink" style={{ width: `${Math.min(100, g.paidPercent)}%` }} />
                </div>
                <p className="flex flex-wrap gap-x-3 text-xs tabular-nums text-stone-600">
                  <span>{pct(g.paidPercent)} terbayar</span>
                  <span>Sisa {idr(g.remaining)}</span>
                  <span>{g.estimatedProfit != null ? `Laba ${idr(g.estimatedProfit)}` : "HPP belum diisi"}</span>
                  <span>Paspor {g.passports}/{g.jamaah}</span>
                </p>
              </li>
            ))}
          </ul>

          {/* Desktop: table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[860px] text-left text-[13px] tabular-nums">
              <thead>
                <tr className="border-b border-stone-100 text-xs font-medium text-stone-500">
                  <th className="px-4 py-2.5 font-medium">Grup</th>
                  <th className="px-3 py-2.5 text-right font-medium">Jamaah</th>
                  <th className="px-3 py-2.5 font-medium">Terbayar</th>
                  <th className="px-3 py-2.5 text-right font-medium">Sisa tagihan</th>
                  <th className="px-3 py-2.5 text-right font-medium">Perkiraan laba kotor</th>
                  <th className="px-4 py-2.5 text-right font-medium">Paspor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {!report && !error ? (
                  <tr><td colSpan={6} className="px-4 py-6 text-center text-xs text-stone-400">Memuat grup…</td></tr>
                ) : null}
                {groupPage.rows.map((g) => (
                  <tr key={g.packageId} className="hover:bg-stone-50/60">
                    <td className="px-4 py-3">
                      <Link href={`/jamaah?grup=${encodeURIComponent(g.rawName)}`} className="block font-medium text-brand-cocoa hover:text-brand-pink">
                        {g.name}
                      </Link>
                      <span className="text-xs text-stone-500">{shortDate(g.departureDate)} · {whenLabel(g.daysToDeparture)}</span>
                    </td>
                    <td className="px-3 py-3 text-right text-stone-700">
                      {g.jamaah}
                      {g.quota ? <span className="text-stone-400">/{g.quota}</span> : null}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-stone-100" aria-hidden="true">
                          <span className="block h-full bg-brand-pink" style={{ width: `${Math.min(100, g.paidPercent)}%` }} />
                        </div>
                        <span className="text-stone-700">{pct(g.paidPercent)}</span>
                      </div>
                      <span className="text-xs text-stone-500">{idr(g.paid)} dari {idr(g.billed)}</span>
                    </td>
                    <td className="px-3 py-3 text-right text-stone-700">
                      {idr(g.remaining)}
                      <span className="block text-xs text-stone-500">{g.notPaidUp} jamaah belum lunas</span>
                    </td>
                    <td className="px-3 py-3 text-right">
                      {g.estimatedProfit != null ? (
                        <span className="text-stone-700">{idr(g.estimatedProfit)}</span>
                      ) : (
                        <span className="text-stone-400">HPP belum diisi</span>
                      )}
                    </td>
                    <td className={`px-4 py-3 text-right ${g.passports < g.jamaah ? "text-stone-700" : "text-stone-400"}`}>
                      {g.passports}<span className="text-stone-400">/{g.jamaah}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager {...groupPage} unit="grup" />
        </section>

        <p className="text-xs text-stone-500">
          Rincian lengkap ada di{" "}
          <Link href="/update-laporan" className="font-medium text-brand-pink hover:underline">Update Grup</Link>,{" "}
          <Link href="/laporan" className="font-medium text-brand-pink hover:underline">Sisa Tagihan</Link>,{" "}
          <Link href="/pembayaran/rekap-grup" className="font-medium text-brand-pink hover:underline">Rekap Keuangan Grup</Link>, dan{" "}
          <Link href="/pembayaran/arus-kas" className="font-medium text-brand-pink hover:underline">Pemasukan &amp; Pengeluaran</Link>.
        </p>
      </div>
    </AppShell>
  );
}
