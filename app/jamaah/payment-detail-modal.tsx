"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { ChevronRight, Download, Printer, Search } from "lucide-react";
import type { PaymentSummaryResponse, JamaahPaymentStatus } from "@/lib/payments/summary";
import { ModalShell } from "./group-documents-modal";

type JamaahRow = {
  id: string;
  fullName: string;
  gender: string;
  birthDate: string | null;
  nik: string;
  passportNumber: string;
  passportExpiry: string | null;
  phone: string;
  source: string;
  updatedAt: string;
  documentCount: number;
  departureNames: string[];
  companionCount: number;
};

/** All-caps names (from manifests) are shown in title case so the list reads evenly. */
function displayName(name: string) {
  const n = String(name || "").trim();
  if (!n || n !== n.toUpperCase() || !/[A-Z]/.test(n)) return n;
  return n.toLowerCase().replace(/(^|[\s'(.-])([a-z])/g, (_, p: string, c: string) => p + c.toUpperCase());
}

function formatIDR(value: number) {
  return `Rp ${Math.round(Number(value) || 0).toLocaleString("id-ID")}`;
}

const TITLES: Record<string, string> = {
  "Belum Lunas": "Jamaah belum lunas",
  Lunas: "Jamaah lunas",
  "Sudah 50%": "Jamaah sudah bayar 50% atau lebih",
  DP: "Jamaah baru bayar DP",
  "Belum Bayar": "Jamaah belum bayar",
};

export function ModalDetailJamaahPembayaran({
  isOpen,
  onClose,
  status,
  groupName,
  items,
  paymentSummaryData,
  onFilterTable,
}: {
  isOpen: boolean;
  onClose: () => void;
  status: "Lunas" | "Sudah 50%" | "DP" | "Belum Bayar" | "Belum Lunas" | null;
  groupName?: string | null;
  items: JamaahRow[];
  paymentSummaryData: PaymentSummaryResponse | null;
  onFilterTable?: (status: string) => void;
}) {
  const [search, setSearch] = useState("");

  // Jamaah in this payment state. A jamaah without a booking has no bill: zeros, not a guess.
  const matchingJamaah = useMemo(() => {
    if (!status) return [];
    return items
      .map((r) => {
        const payInfo: JamaahPaymentStatus = paymentSummaryData?.byJamaahId[r.id] || {
          status: "Belum Bayar",
          paidAmount: 0,
          totalAmount: 0,
          remainingAmount: 0,
          percentPaid: 0,
          bookingCode: "",
          packageName: r.departureNames[0] || "",
        };
        return { ...r, payInfo, hasBooking: Boolean(paymentSummaryData?.byJamaahId[r.id]) };
      })
      .filter((r) => {
        if (status === "Belum Lunas") return r.payInfo.status !== "Lunas" || r.payInfo.remainingAmount > 0;
        return r.payInfo.status === status;
      });
  }, [status, items, paymentSummaryData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return matchingJamaah;
    return matchingJamaah.filter(
      (r) =>
        r.fullName.toLowerCase().includes(q) ||
        r.phone.includes(q) ||
        r.passportNumber.toLowerCase().includes(q) ||
        r.nik.includes(q) ||
        (r.payInfo.bookingCode && r.payInfo.bookingCode.toLowerCase().includes(q)),
    );
  }, [matchingJamaah, search]);

  const stats = useMemo(() => {
    let totalBilled = 0;
    let totalPaid = 0;
    let totalRemaining = 0;
    for (const j of matchingJamaah) {
      totalBilled += j.payInfo.totalAmount;
      totalPaid += j.payInfo.paidAmount;
      totalRemaining += j.payInfo.remainingAmount;
    }
    return { totalBilled, totalPaid, totalRemaining, count: matchingJamaah.length };
  }, [matchingJamaah]);

  if (!isOpen || !status) return null;

  const config = { title: TITLES[status] ?? "Daftar jamaah" };

  const handlePrint = () => {
    const printWindow = window.open("", "_blank", "width=950,height=750");
    if (!printWindow) {
      alert("Pop-up diblokir oleh browser. Izinkan pop-up untuk mencetak dokumen.");
      return;
    }

    const todayStr = new Intl.DateTimeFormat("id-ID", {
      dateStyle: "full",
      timeStyle: "short",
    }).format(new Date());

    const rowsHtml = filtered
      .map(
        (j, idx) => `
        <tr>
          <td style="text-align: center; font-size: 11px;">${idx + 1}</td>
          <td style="font-size: 11px; font-weight: 600;">
            ${displayName(j.fullName)}
            <div style="font-size: 9px; color: #666; font-weight: normal;">NIK: ${j.nik || "-"}</div>
          </td>
          <td style="font-size: 11px; font-family: monospace;">${j.passportNumber || "-"}</td>
          <td style="font-size: 11px;">${j.phone || "-"}</td>
          <td style="font-size: 10px; color: #444;">${j.departureNames.join(", ") || groupName || "-"}</td>
          <td style="text-align: right; font-size: 11px;">${formatIDR(j.payInfo.totalAmount)}</td>
          <td style="text-align: right; font-size: 11px; color: #047857; font-weight: 600;">${formatIDR(j.payInfo.paidAmount)}</td>
          <td style="text-align: right; font-size: 11px; color: #dc2626; font-weight: 700;">${formatIDR(j.payInfo.remainingAmount)}</td>
          <td style="text-align: center; font-size: 10px;">
            <span style="display: inline-block; padding: 2px 6px; border-radius: 4px; font-weight: 600; font-size: 9px; ${
              j.payInfo.status === "Lunas"
                ? "background: #d1fae5; color: #065f46;"
                : j.payInfo.status === "DP"
                ? "background: #fef3c7; color: #92400e;"
                : "background: #fee2e2; color: #991b1b;"
            }">
              ${j.payInfo.status}
            </span>
          </td>
        </tr>
      `
      )
      .join("");

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Laporan Keuangan Jamaah - ${config.title}</title>
          <style>
            @page {
              size: A4 portrait;
              margin: 15mm 12mm 15mm 12mm;
            }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
              color: #1c1917;
              margin: 0;
              padding: 10px;
              font-size: 11px;
            }
            .header-table {
              width: 100%;
              border-bottom: 2px solid #b71c1c;
              padding-bottom: 8px;
              margin-bottom: 12px;
            }
            .brand-title {
              font-size: 16px;
              font-weight: 800;
              color: #b71c1c;
              letter-spacing: 0.5px;
              text-transform: uppercase;
            }
            .brand-subtitle {
              font-size: 9px;
              color: #555;
            }
            .report-title {
              text-align: right;
              font-size: 13px;
              font-weight: 800;
              color: #292524;
            }
            .report-meta {
              text-align: right;
              font-size: 10px;
              color: #666;
            }
            .summary-box {
              display: flex;
              gap: 10px;
              margin-bottom: 14px;
              background: #f5f5f4;
              border: 1px solid #e7e5e4;
              border-radius: 6px;
              padding: 8px 10px;
            }
            .summary-item {
              flex: 1;
              text-align: center;
              border-right: 1px solid #d6d3d1;
            }
            .summary-item:last-child {
              border-right: none;
            }
            .summary-label {
              font-size: 9px;
              font-weight: 700;
              color: #78716c;
              text-transform: uppercase;
            }
            .summary-value {
              font-size: 12px;
              font-weight: 800;
              color: #1c1917;
              margin-top: 2px;
            }
            .summary-value.outstanding {
              color: #dc2626;
            }
            .summary-value.paid {
              color: #047857;
            }
            table.data-table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 8px;
            }
            table.data-table th {
              background: #292524;
              color: #ffffff;
              font-weight: 700;
              font-size: 10px;
              padding: 6px 8px;
              text-align: left;
              border: 1px solid #292524;
            }
            table.data-table td {
              border: 1px solid #e7e5e4;
              padding: 5px 8px;
              vertical-align: middle;
            }
            table.data-table tr:nth-child(even) {
              background: #fafaf9;
            }
            .footer-sign {
              margin-top: 35px;
              display: flex;
              justify-content: space-between;
              page-break-inside: avoid;
            }
            .sign-box {
              width: 220px;
              text-align: center;
              font-size: 11px;
            }
            .sign-line {
              margin-top: 50px;
              border-bottom: 1px solid #1c1917;
              font-weight: 700;
            }
            @media print {
              body { padding: 0; }
              .no-print { display: none; }
            }
          </style>
        </head>
        <body>
          <table class="header-table">
            <tr>
              <td style="vertical-align: middle;">
                <div class="brand-title">PT. EL MASSA TOUR & TRAVEL</div>
                <div class="brand-subtitle">Izin PPIU Kemenag RI · Sistem Manajemen Dokumen & Keuangan Jamaah</div>
              </td>
              <td style="text-align: right; vertical-align: middle;">
                <div class="report-title">${config.title}</div>
                <div class="report-meta">Rombongan: <strong>${groupName || "Semua Rombongan"}</strong></div>
                <div class="report-meta">Dicetak: ${todayStr}</div>
              </td>
            </tr>
          </table>

          <div class="summary-box">
            <div class="summary-item">
              <div class="summary-label">Total Jamaah</div>
              <div class="summary-value">${stats.count} Orang</div>
            </div>
            <div class="summary-item">
              <div class="summary-label">Total Tagihan (Billed)</div>
              <div class="summary-value">${formatIDR(stats.totalBilled)}</div>
            </div>
            <div class="summary-item">
              <div class="summary-label">Total Terbayar</div>
              <div class="summary-value paid">${formatIDR(stats.totalPaid)}</div>
            </div>
            <div class="summary-item">
              <div class="summary-label">Total Sisa Tagihan (Piutang)</div>
              <div class="summary-value outstanding">${formatIDR(stats.totalRemaining)}</div>
            </div>
          </div>

          <table class="data-table">
            <thead>
              <tr>
                <th style="width: 25px; text-align: center;">No</th>
                <th>Nama Lengkap Jamaah</th>
                <th style="width: 85px;">No. Paspor</th>
                <th style="width: 95px;">No. Telepon / WA</th>
                <th style="width: 110px;">Paket / Group</th>
                <th style="width: 95px; text-align: right;">Total Biaya</th>
                <th style="width: 95px; text-align: right;">Terbayar</th>
                <th style="width: 95px; text-align: right;">Sisa Tagihan</th>
                <th style="width: 75px; text-align: center;">Status</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || `<tr><td colspan="9" style="text-align: center; padding: 20px; color: #888;">Tidak ada data jamaah</td></tr>`}
            </tbody>
            <tfoot>
              <tr style="background: #f5f5f4; font-weight: 700;">
                <td colspan="5" style="text-align: right; padding: 6px 8px;">TOTAL KESELURUHAN:</td>
                <td style="text-align: right; padding: 6px 8px;">${formatIDR(stats.totalBilled)}</td>
                <td style="text-align: right; padding: 6px 8px; color: #047857;">${formatIDR(stats.totalPaid)}</td>
                <td style="text-align: right; padding: 6px 8px; color: #dc2626;">${formatIDR(stats.totalRemaining)}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>

          <div class="footer-sign">
            <div class="sign-box">
              <div>Mengetahui,</div>
              <div style="font-weight: 600; margin-top: 2px;">Direksi / Pimpinan</div>
              <div class="sign-line">( ........................................ )</div>
            </div>
            <div class="sign-box">
              <div>Pangkalpinang, ${new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}</div>
              <div style="font-weight: 600; margin-top: 2px;">Bagian Keuangan & Kasir</div>
              <div class="sign-line">( Staff Keuangan El Massa )</div>
            </div>
          </div>
        </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 350);
  };

  const handleExportCSV = () => {
    const headers = [
      "No",
      "Nama Lengkap",
      "Gender",
      "NIK",
      "No Paspor",
      "No HP",
      "Rombongan / Keberangkatan",
      "Total Biaya",
      "Terbayar",
      "Sisa Tagihan",
      "Status Pembayaran",
    ];
    const csvRows = filtered.map((j, idx) => [
      idx + 1,
      `"${(j.fullName || "").replace(/"/g, '""')}"`,
      j.gender === "F" || j.gender === "P" ? "Wanita" : "Pria",
      `'${j.nik || ""}`,
      `'${j.passportNumber || ""}`,
      `'${j.phone || ""}`,
      `"${(j.departureNames.join(", ") || groupName || "").replace(/"/g, '""')}"`,
      j.payInfo.totalAmount,
      j.payInfo.paidAmount,
      j.payInfo.remainingAmount,
      j.payInfo.status,
    ]);

    const content = [headers.join(","), ...csvRows.map((r) => r.join(","))].join("\n");
    const blob = new Blob(["\uFEFF" + content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeTitle = (config.title || "laporan-keuangan").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    link.href = url;
    link.download = `${safeTitle}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const percentOf = (j: (typeof filtered)[number]) =>
    j.payInfo.totalAmount > 0 ? Math.min(100, Math.round((j.payInfo.paidAmount / j.payInfo.totalAmount) * 100)) : null;

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title={config.title}
      subtitle={`${groupName || "Semua grup"} · ${stats.count} jamaah`}
      footer={
        <>
          <span className="text-[13px] tabular-nums text-stone-500">
            {filtered.length} dari {matchingJamaah.length} jamaah
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {onFilterTable ? (
              <button
                type="button"
                onClick={() => {
                  onFilterTable(status);
                  onClose();
                }}
                className="h-9 rounded-lg px-3 text-[13px] font-medium text-stone-600 hover:bg-stone-100 hover:text-brand-cocoa"
              >
                Tampilkan di tabel
              </button>
            ) : null}
            <Link
              href="/pembayaran"
              className="inline-flex h-9 items-center rounded-lg border border-stone-200 px-3 text-[13px] font-medium text-brand-cocoa hover:bg-stone-50"
            >
              Buka kasir
            </Link>
            <button type="button" onClick={onClose} className="h-9 rounded-lg bg-brand-pink px-4 text-[13px] font-semibold text-white hover:bg-brand-pinkHover">
              Tutup
            </button>
          </div>
        </>
      }
    >
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 rounded-lg bg-stone-50 p-4 sm:grid-cols-3">
        <div>
          <dt className="text-xs text-stone-500">Total tagihan</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums tracking-tight text-brand-cocoa">{formatIDR(stats.totalBilled)}</dd>
        </div>
        <div>
          <dt className="text-xs text-stone-500">Sudah dibayar</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums tracking-tight text-brand-cocoa">{formatIDR(stats.totalPaid)}</dd>
        </div>
        <div>
          <dt className="text-xs text-stone-500">Sisa tagihan</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums tracking-tight text-brand-cocoa">{formatIDR(stats.totalRemaining)}</dd>
        </div>
      </dl>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" strokeWidth={1.5} />
          <input
            type="search"
            placeholder="Cari nama, paspor, telepon, atau kode booking"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 w-full rounded-lg border border-stone-200 bg-white pl-9 pr-3 text-[13px] text-brand-cocoa outline-none placeholder:text-stone-400 focus:border-brand-pink"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 text-[13px] font-medium text-brand-cocoa hover:bg-stone-50"
          >
            <Printer className="h-4 w-4 text-stone-400" />
            Cetak
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 text-[13px] font-medium text-brand-cocoa hover:bg-stone-50"
          >
            <Download className="h-4 w-4 text-stone-400" />
            Unduh Excel
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-4 rounded-lg bg-stone-50 px-6 py-10 text-center">
          <p className="text-[13px] font-medium text-brand-cocoa">Tidak ada jamaah di daftar ini</p>
          <p className="mt-1 text-xs font-medium text-stone-500">
            {search ? `Tidak ada yang cocok dengan "${search}".` : `${groupName || "Grup ini"} belum punya jamaah dengan status ini.`}
          </p>
        </div>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-[13px]">
            <thead>
              <tr className="text-xs text-stone-500">
                <th className="py-2 pr-3 font-normal">Jamaah</th>
                <th className="py-2 pr-3 text-right font-normal">Tagihan</th>
                <th className="py-2 pr-3 text-right font-normal">Dibayar</th>
                <th className="py-2 pr-3 text-right font-normal">Sisa</th>
                <th className="w-8 py-2" aria-label="Buka" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((j) => {
                const pct = percentOf(j);
                return (
                  <tr key={j.id} className="border-t border-stone-100 transition hover:bg-stone-50/70">
                    <td className="py-2.5 pr-3">
                      <Link href={`/jamaah/${j.id}`} className="font-medium text-brand-cocoa hover:text-brand-pink">
                        {displayName(j.fullName)}
                      </Link>
                      <p className="text-xs text-stone-500">
                        {[j.payInfo.bookingCode || "Belum ada booking", j.passportNumber, j.phone].filter(Boolean).join(" · ")}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-stone-700">
                      {j.hasBooking ? formatIDR(j.payInfo.totalAmount) : <span className="text-stone-400">—</span>}
                    </td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-stone-700">
                      {j.hasBooking ? formatIDR(j.payInfo.paidAmount) : <span className="text-stone-400">—</span>}
                      {pct != null ? <p className="text-xs text-stone-400">{pct}%</p> : null}
                    </td>
                    <td className="py-2.5 pr-3 text-right tabular-nums font-medium text-brand-cocoa">
                      {j.hasBooking ? formatIDR(j.payInfo.remainingAmount) : <span className="font-normal text-stone-400">—</span>}
                    </td>
                    <td className="py-2.5 text-right">
                      <Link
                        href={`/jamaah/${j.id}`}
                        aria-label={`Buka profil ${displayName(j.fullName)}`}
                        className="inline-grid h-7 w-7 place-items-center rounded-lg text-stone-400 hover:bg-stone-100 hover:text-brand-cocoa"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </ModalShell>
  );
}
