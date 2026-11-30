"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { ReportNav } from "@/components/report-nav";
import type { CheckKind, GroupUpdateReport } from "@/lib/reports/group-update";

const idr = (n: number) => `Rp ${Number(n || 0).toLocaleString("id-ID")}`;
const num = (n: number) => Number(n || 0).toLocaleString("id-ID");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
function shortDate(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : "—";
}
/** Package names come in mixed case ("UMRAH 01 OKTOBER 2026"); show them calmly. */
function groupLabel(name: string) {
  return name.replace(/\w\S*/g, (w) => (/\d/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()));
}

const PAY_SEGMENTS = [
  { key: "lunas", label: "Lunas", fill: "bg-brand-pink" },
  { key: "half", label: "Sudah 50%", fill: "bg-pink-300" },
  { key: "dp", label: "DP", fill: "bg-pink-200" },
  { key: "unpaid", label: "Belum bayar", fill: "bg-stone-300" },
  { key: "zeroBill", label: "Tagihan Rp 0", fill: "bg-stone-200" },
] as const;

const KIND_STYLE: Record<CheckKind, string> = {
  "Perlu dicek": "border-amber-200 bg-amber-50 text-amber-800",
  "Tagihan Rp 0": "border-stone-200 bg-stone-50 text-stone-600",
  "Kelebihan bayar": "border-rose-200 bg-rose-50 text-rose-700",
  "Kursi gratis": "border-stone-200 bg-white text-stone-500",
};
const KINDS: CheckKind[] = ["Perlu dicek", "Tagihan Rp 0", "Kelebihan bayar", "Kursi gratis"];

/** Slice a list into pages; the page snaps back into range when the list shrinks (e.g. after filtering). */
function usePaged<T>(items: T[], size: number) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(page, pages);
  const rows = items.slice((current - 1) * size, current * size);
  return { rows, page: current, pages, total: items.length, size, setPage };
}

function Pager({ page, pages, total, size, setPage, unit }: ReturnType<typeof usePaged> & { unit: string }) {
  if (total === 0) return null;
  const from = (page - 1) * size + 1;
  const to = Math.min(page * size, total);
  const btn =
    "inline-flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <nav className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 px-4 py-2.5" aria-label={`Halaman ${unit}`}>
      <p className="text-xs tabular-nums text-stone-500">
        {from}–{to} dari {total} {unit}
      </p>
      {pages > 1 ? (
        <div className="flex items-center gap-1">
          <button type="button" className={`${btn} border-stone-200 bg-white text-stone-600 hover:bg-stone-50`} disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Halaman sebelumnya">
            ‹
          </button>
          {Array.from({ length: pages }, (_, i) => i + 1)
            .filter((p) => p === 1 || p === pages || Math.abs(p - page) <= 1)
            .map((p, i, arr) => (
              <span key={p} className="flex items-center gap-1">
                {i > 0 && p - arr[i - 1] > 1 ? <span className="px-1 text-xs text-stone-400">…</span> : null}
                <button
                  type="button"
                  onClick={() => setPage(p)}
                  aria-current={p === page ? "page" : undefined}
                  className={`${btn} tabular-nums ${p === page ? "border-brand-pink/30 bg-rose-50 text-brand-pink" : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"}`}
                >
                  {p}
                </button>
              </span>
            ))}
          <button type="button" className={`${btn} border-stone-200 bg-white text-stone-600 hover:bg-stone-50`} disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Halaman berikutnya">
            ›
          </button>
        </div>
      ) : null}
    </nav>
  );
}

const selectClass =
  "h-9 rounded-lg border border-stone-200 bg-white px-3 text-[13px] text-stone-700 outline-none focus:border-brand-pink/50 focus:ring-2 focus:ring-brand-pink/10";

export default function UpdateLaporanPage() {
  const [report, setReport] = useState<GroupUpdateReport | null>(null);
  const [error, setError] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [kindFilter, setKindFilter] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    fetch("/api/reports/group-update", { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.error || `Gagal memuat laporan (${res.status})`);
        setReport(json.data);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Gagal memuat laporan"));
  }, []);

  const checks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (report?.checks ?? []).filter(
      (c) =>
        (!groupFilter || c.packageId === groupFilter) &&
        (!kindFilter || c.kind === kindFilter) &&
        (!q || `${c.name} ${c.bookingCode} ${c.reason}`.toLowerCase().includes(q)),
    );
  }, [report, groupFilter, kindFilter, query]);

  const groupBars = usePaged(report?.groups ?? [], 5);
  const groupTable = usePaged(report?.groups ?? [], 5);
  const checkPage = usePaged(checks, 10);
  const resetChecks = () => checkPage.setPage(1);

  const t = report?.totals;
  const maxBar = Math.max(1, ...(report?.groups ?? []).map((g) => g.paid + g.remaining));
  const allCounts = (report?.groups ?? []).reduce(
    (acc, g) => {
      for (const s of PAY_SEGMENTS) acc[s.key] += g[s.key];
      return acc;
    },
    { lunas: 0, half: 0, dp: 0, unpaid: 0, zeroBill: 0 } as Record<(typeof PAY_SEGMENTS)[number]["key"], number>,
  );
  const overpaid = (report?.checks ?? []).filter((c) => c.kind === "Kelebihan bayar");

  return (
    <AppShell eyebrow="Laporan" title="Update Laporan">
      <div className="space-y-5">
        <ReportNav />

        <header className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-brand-cocoa sm:text-[22px]">Update laporan grup</h1>
          <p className="max-w-3xl text-[13px] leading-relaxed text-stone-600">
            {t ? (
              <>
                Dari tagihan {t.groups} grup sebesar <span className="font-medium text-brand-cocoa tabular-nums">{idr(t.billed)}</span>, yang sudah masuk{" "}
                <span className="font-medium text-brand-cocoa tabular-nums">{idr(t.paid)}</span> ({String(t.paidPercent).replace(".", ",")}%). Sisa yang belum dibayar{" "}
                <span className="font-medium text-brand-cocoa tabular-nums">{idr(t.remaining)}</span>, dan{" "}
                <span className="font-medium text-brand-cocoa tabular-nums">{num(t.needsCheck)}</span> jamaah masih menunggu konfirmasi keuangan.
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

        {/* Summary: four figures, then one bar of every booking by payment state. */}
        <section className="rounded-xl border border-stone-200/80 bg-white" aria-label="Ringkasan">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "Jamaah terdaftar", value: t ? num(t.jamaah) : "—", note: t ? `di ${t.groups} grup keberangkatan` : "" },
              { label: "Total tagihan", value: t ? idr(t.billed) : "—", note: "harga setelah diskon" },
              { label: "Sudah terbayar", value: t ? idr(t.paid) : "—", note: t ? `${String(t.paidPercent).replace(".", ",")}% dari tagihan` : "" },
              { label: "Sisa tagihan", value: t ? idr(t.remaining) : "—", note: overpaid.length ? "kelebihan bayar tidak mengurangi sisa" : "belum dibayar jamaah" },
            ].map((s, i) => (
              <div
                key={s.label}
                className={`min-w-0 p-4 ${i > 0 ? "border-t border-stone-100" : ""} ${i === 1 ? "sm:border-t-0 sm:border-l" : ""} ${i === 2 ? "sm:border-t xl:border-t-0 xl:border-l" : ""} ${i === 3 ? "sm:border-l xl:border-t-0" : ""}`}
              >
                <p className="text-xs font-medium text-stone-500">{s.label}</p>
                <p className="mt-1.5 whitespace-nowrap text-xl font-semibold tabular-nums tracking-tight text-brand-cocoa sm:text-[22px]">{s.value}</p>
                <p className="mt-0.5 text-xs text-stone-500">{s.note}</p>
              </div>
            ))}
          </div>
          <div className="border-t border-stone-100 px-4 py-3">
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-stone-100" aria-hidden="true">
              {t
                ? PAY_SEGMENTS.map((seg) =>
                    allCounts[seg.key] > 0 ? (
                      <span key={seg.key} className={`${seg.fill} h-full border-r-2 border-white last:border-r-0`} style={{ width: `${(allCounts[seg.key] / (t.jamaah || 1)) * 100}%` }} />
                    ) : null,
                  )
                : null}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
              {PAY_SEGMENTS.map((seg) => (
                <span key={seg.key} className="inline-flex items-center gap-1.5 text-xs text-stone-600">
                  <span className={`h-2 w-2 rounded-full ${seg.fill}`} />
                  {seg.label}
                  <span className="font-medium tabular-nums text-brand-cocoa">{t ? allCounts[seg.key] : "—"}</span>
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Per group */}
        <section className="rounded-xl border border-stone-200/80 bg-white" aria-labelledby="per-grup">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-stone-100 px-4 py-3">
            <h2 id="per-grup" className="text-[15px] font-semibold text-brand-cocoa">Pembayaran per grup</h2>
            <span className="inline-flex items-center gap-4 text-xs text-stone-500">
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-brand-pink" />Terbayar</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-stone-300" />Sisa</span>
            </span>
          </div>
          <ul className="divide-y divide-stone-100">
            {!report && !error ? <li className="px-4 py-6 text-center text-xs text-stone-400">Memuat grup…</li> : null}
            {report?.groups.length === 0 ? <li className="px-4 py-6 text-center text-xs text-stone-400">Belum ada grup dengan booking.</li> : null}
            {groupBars.rows.map((g) => {
              const pct = g.billed ? Math.round((g.paid / g.billed) * 100) : 0;
              return (
                <li key={g.packageId} className="grid gap-2 px-4 py-3.5 md:grid-cols-[minmax(0,260px)_1fr] md:items-center md:gap-5">
                  <div className="min-w-0">
                    <Link href={`/jamaah?grup=${encodeURIComponent(g.name)}`} className="block truncate text-[13px] font-semibold text-brand-cocoa hover:text-brand-pink">
                      {groupLabel(g.name)}
                    </Link>
                    <p className="text-xs text-stone-500">
                      Berangkat {shortDate(g.departureDate)} · {g.jamaah}
                      {g.quota ? `/${g.quota}` : ""} jamaah
                    </p>
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-stone-100" role="img" aria-label={`${groupLabel(g.name)}: terbayar ${idr(g.paid)}, sisa ${idr(g.remaining)}`}>
                      <span className="h-full bg-brand-pink" style={{ width: `${(g.paid / maxBar) * 100}%` }} />
                      <span className="h-full border-l-2 border-white bg-stone-300" style={{ width: `${(g.remaining / maxBar) * 100}%` }} />
                    </div>
                    <p className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs tabular-nums text-stone-600">
                      <span>Terbayar <span className="font-medium text-brand-cocoa">{idr(g.paid)}</span> ({pct}%)</span>
                      <span>Sisa <span className="font-medium text-brand-cocoa">{idr(g.remaining)}</span></span>
                      <span className="text-stone-400">Tagihan {idr(g.billed)}</span>
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
          <Pager {...groupBars} unit="grup" />
        </section>

        {/* Group detail table */}
        <section className="rounded-xl border border-stone-200/80 bg-white" aria-labelledby="rincian-grup">
          <div className="border-b border-stone-100 px-4 py-3">
            <h2 id="rincian-grup" className="text-[15px] font-semibold text-brand-cocoa">Rincian grup</h2>
            <p className="text-xs text-stone-500">Harga paket dan HPP per jamaah, status bayar, dan kelengkapan data.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-[13px] tabular-nums">
              <thead>
                <tr className="border-b border-stone-100 text-xs font-medium text-stone-500">
                  <th className="px-4 py-2.5 font-medium">Grup</th>
                  <th className="px-3 py-2.5 text-right font-medium">Jamaah</th>
                  <th className="px-3 py-2.5 text-right font-medium">Harga paket</th>
                  <th className="px-3 py-2.5 text-right font-medium">HPP</th>
                  <th className="px-3 py-2.5 text-right font-medium">Lunas</th>
                  <th className="px-3 py-2.5 text-right font-medium">50%</th>
                  <th className="px-3 py-2.5 text-right font-medium">DP</th>
                  <th className="px-3 py-2.5 text-right font-medium">Belum bayar</th>
                  <th className="px-3 py-2.5 text-right font-medium">Rp 0</th>
                  <th className="px-3 py-2.5 text-right font-medium">Perlu dicek</th>
                  <th className="px-4 py-2.5 text-right font-medium">Paspor terisi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {groupTable.rows.map((g) => (
                  <tr key={g.packageId} className="hover:bg-stone-50/60">
                    <td className="px-4 py-3">
                      <span className="block font-medium text-brand-cocoa">{groupLabel(g.name)}</span>
                      <span className="text-xs text-stone-500">{shortDate(g.departureDate)}</span>
                    </td>
                    <td className="px-3 py-3 text-right text-stone-700">{g.jamaah}{g.quota ? <span className="text-stone-400">/{g.quota}</span> : null}</td>
                    <td className="px-3 py-3 text-right text-stone-700">{g.price ? idr(g.price) : "—"}</td>
                    <td className="px-3 py-3 text-right text-stone-700">{g.hpp != null ? idr(g.hpp) : <span className="text-stone-400">Belum ada</span>}</td>
                    <td className="px-3 py-3 text-right text-stone-700">{g.lunas}</td>
                    <td className="px-3 py-3 text-right text-stone-700">{g.half}</td>
                    <td className="px-3 py-3 text-right text-stone-700">{g.dp}</td>
                    <td className="px-3 py-3 text-right text-stone-700">{g.unpaid}</td>
                    <td className="px-3 py-3 text-right text-stone-700">{g.zeroBill}</td>
                    <td className={`px-3 py-3 text-right ${g.needsCheck ? "font-medium text-amber-700" : "text-stone-400"}`}>{g.needsCheck}</td>
                    <td className={`px-4 py-3 text-right ${g.passports < g.jamaah ? "text-stone-700" : "text-stone-400"}`}>
                      {g.passports}<span className="text-stone-400">/{g.jamaah}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager {...groupTable} unit="grup" />
        </section>

        {/* Bookings finance has to look at */}
        <section className="rounded-xl border border-stone-200/80 bg-white" aria-labelledby="perlu-dicek">
          <div className="space-y-3 border-b border-stone-100 px-4 py-3">
            <div>
              <h2 id="perlu-dicek" className="text-[15px] font-semibold text-brand-cocoa">Jamaah yang perlu dicek keuangan</h2>
              <p className="text-xs text-stone-500">Data di file grup belum lengkap atau saling bertentangan. Alasan yang sama tertulis di catatan profil jamaah.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="cari-cek"
                value={query}
                onChange={(e) => { setQuery(e.target.value); resetChecks(); }}
                placeholder="Cari nama atau kode booking"
                className={`${selectClass} w-full sm:w-64`}
                aria-label="Cari nama atau kode booking"
              />
              <select id="filter-grup" value={groupFilter} onChange={(e) => { setGroupFilter(e.target.value); resetChecks(); }} className={selectClass} aria-label="Grup">
                <option value="">Semua grup</option>
                {report?.groups.map((g) => (
                  <option key={g.packageId} value={g.packageId}>{groupLabel(g.name)}</option>
                ))}
              </select>
              <select id="filter-jenis" value={kindFilter} onChange={(e) => { setKindFilter(e.target.value); resetChecks(); }} className={selectClass} aria-label="Jenis">
                <option value="">Semua jenis</option>
                {KINDS.map((k) => (
                  <option key={k} value={k}>{k}</option>
                ))}
              </select>
              <span className="text-xs text-stone-500">{report ? `${checks.length} jamaah` : ""}</span>
            </div>
          </div>

          {/* Phone: cards */}
          <ul className="divide-y divide-stone-100 md:hidden">
            {report && checks.length === 0 ? <li className="px-4 py-6 text-center text-xs text-stone-400">Tidak ada jamaah untuk pilihan ini.</li> : null}
            {checkPage.rows.map((c) => (
              <li key={c.bookingCode} className="space-y-1.5 px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-brand-cocoa">{c.name}</p>
                    <p className="text-xs text-stone-500">{groupLabel(c.groupName)} · {c.bookingCode}</p>
                  </div>
                  <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium ${KIND_STYLE[c.kind]}`}>{c.kind}</span>
                </div>
                <p className="text-xs tabular-nums text-stone-600">
                  Tagihan {idr(c.billed)} · bayar {idr(c.paid)} · sisa {idr(c.remaining)}
                </p>
                <p className="text-xs leading-relaxed text-stone-600">{c.reason}</p>
              </li>
            ))}
          </ul>

          {/* Desktop: table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[960px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-stone-100 text-xs font-medium text-stone-500">
                  <th className="px-4 py-2.5 font-medium">Jamaah</th>
                  <th className="px-3 py-2.5 font-medium">Jenis</th>
                  <th className="px-3 py-2.5 text-right font-medium">Tagihan</th>
                  <th className="px-3 py-2.5 text-right font-medium">Terbayar</th>
                  <th className="px-3 py-2.5 text-right font-medium">Sisa</th>
                  <th className="px-4 py-2.5 font-medium">Alasan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {!report && !error ? (
                  <tr><td colSpan={6} className="px-4 py-6 text-center text-xs text-stone-400">Memuat daftar…</td></tr>
                ) : null}
                {report && checks.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-6 text-center text-xs text-stone-400">Tidak ada jamaah untuk pilihan ini.</td></tr>
                ) : null}
                {checkPage.rows.map((c) => (
                  <tr key={c.bookingCode} className="align-top hover:bg-stone-50/60">
                    <td className="px-4 py-3">
                      <span className="block font-medium text-brand-cocoa">{c.name}</span>
                      <span className="text-xs text-stone-500">{groupLabel(c.groupName)} · {c.bookingCode}</span>
                    </td>
                    <td className="px-3 py-3">
                      <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${KIND_STYLE[c.kind]}`}>{c.kind}</span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-stone-700">{idr(c.billed)}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-stone-700">{idr(c.paid)}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-stone-700">{idr(c.remaining)}</td>
                    <td className="max-w-[460px] px-4 py-3 text-xs leading-relaxed text-stone-600">{c.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager {...checkPage} unit="jamaah" />
        </section>

        <details className="rounded-xl border border-stone-200/80 bg-white px-4 py-3 text-xs text-stone-600">
          <summary className="cursor-pointer text-[13px] font-medium text-brand-cocoa">Arti angka di laporan ini</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 leading-relaxed">
            <li>Tagihan adalah harga yang disepakati per jamaah setelah diskon, sesuai invoice atau rekap di file grup.</li>
            <li>Sisa tagihan dijumlah per booking. Kelebihan bayar satu jamaah tidak menutup kekurangan jamaah lain, jadi tagihan dikurangi terbayar bisa lebih kecil dari sisa.</li>
            <li>Tagihan Rp 0 berarti di file belum ada harga atau bukti bayar untuk orang itu, atau kursinya gratis.</li>
            <li>HPP diambil dari file biaya paket. Grup tanpa file biaya tertulis "Belum ada".</li>
            <li>Paspor terisi menghitung jamaah yang nomor paspornya sudah tercatat di sistem.</li>
          </ul>
        </details>
      </div>
    </AppShell>
  );
}
