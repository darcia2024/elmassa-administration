import { getPool } from "@/lib/db/connection";
import { getCashflowSummary } from "@/lib/expenses/store";
import { getFinanceTotals } from "@/lib/finance/totals";
import { todayWIB } from "@/lib/format/date";
import { getGroupUpdateReport } from "@/lib/reports/group-update";

/**
 * "Laporan Owner": the few things an owner asks first -- money in this month,
 * what is still owed, estimated profit per group, the next departure -- plus a
 * list of what needs acting on. Every money figure comes from the shared
 * calculations (lib/finance/totals via the group update report, and the
 * cashflow summary), so it matches the detail pages behind it.
 */

export type OwnerGroup = {
  packageId: string;
  name: string;
  /** The package name exactly as stored, for links that filter by it. */
  rawName: string;
  departureDate: string;
  /** Days until departure; negative once the group has left. Null without a date. */
  daysToDeparture: number | null;
  jamaah: number;
  quota: number;
  billed: number;
  paid: number;
  remaining: number;
  paidPercent: number;
  notPaidUp: number;
  overpaid: number;
  hpp: number | null;
  /** billed - HPP x jamaah, only when the package has an HPP. */
  estimatedProfit: number | null;
  expensesRecorded: number;
  passports: number;
  needsCheck: number;
};

export type OwnerAction = {
  tone: "urgent" | "check" | "info";
  title: string;
  detail: string;
  href: string;
  linkLabel: string;
};

const DAY = 24 * 60 * 60 * 1000;

function monthKey(offset: number, today: string) {
  const d = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + offset);
  return d.toISOString().slice(0, 7);
}

const rp = (n: number) => `Rp ${Math.round(n).toLocaleString("id-ID")}`;

/** Package names come in mixed case ("UMRAH 01 OKTOBER 2026"); show them calmly. */
export function groupLabel(name: string) {
  return name.replace(/\w\S*/g, (w) => (/\d/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()));
}

export async function getOwnerReport() {
  const today = todayWIB();
  const [groupReport, finance, cashflow, expensesByPackage] = await Promise.all([
    getGroupUpdateReport(),
    getFinanceTotals(),
    getCashflowSummary(),
    getPool().query(`SELECT COALESCE(package_id, '') AS "packageId", COALESCE(SUM(amount), 0)::bigint AS total FROM expenses GROUP BY 1;`),
  ]);
  const expenseOf = new Map<string, number>(expensesByPackage.rows.map((r) => [r.packageId, Number(r.total)]));

  const groups: OwnerGroup[] = groupReport.groups.map((g) => {
    const f = finance.byPackage[g.packageId];
    const days = g.departureDate ? Math.round((Date.parse(g.departureDate.slice(0, 10)) - Date.parse(today)) / DAY) : null;
    return {
      packageId: g.packageId,
      name: groupLabel(g.name),
      rawName: g.name,
      departureDate: g.departureDate,
      daysToDeparture: days,
      jamaah: g.jamaah,
      quota: g.quota,
      billed: g.billed,
      paid: g.paid,
      remaining: g.remaining,
      paidPercent: f?.paidPercent ?? 0,
      notPaidUp: g.jamaah - g.lunas - g.zeroBill,
      overpaid: f?.overpaid ?? 0,
      hpp: g.hpp,
      estimatedProfit: g.hpp != null && g.hpp > 0 ? g.billed - g.hpp * g.jamaah : null,
      expensesRecorded: expenseOf.get(g.packageId) ?? 0,
      passports: g.passports,
      needsCheck: g.needsCheck,
    };
  });

  // Money in per month, the last 12 months including this one, gaps as zero.
  const byMonth = new Map(cashflow.months.map((m) => [m.month, m]));
  const months = Array.from({ length: 12 }, (_, i) => {
    const key = monthKey(i - 11, today);
    const m = byMonth.get(key);
    return { month: key, masuk: m?.pemasukan ?? 0, keluar: m?.pengeluaran ?? 0 };
  });
  const thisMonth = months[11];
  const lastMonth = months[10];

  const upcoming = groups
    .filter((g) => g.daysToDeparture != null && g.daysToDeparture >= 0)
    .sort((a, b) => (a.daysToDeparture ?? 0) - (b.daysToDeparture ?? 0));
  const nextGroup = upcoming[0] ?? null;

  const withProfit = groups.filter((g) => g.estimatedProfit != null);
  const profit = {
    total: withProfit.reduce((s, g) => s + (g.estimatedProfit ?? 0), 0),
    groupsWithHpp: withProfit.length,
    groupsWithoutHpp: groups.length - withProfit.length,
  };

  // What needs acting on, most pressing first. Each item is a fact read from the data.
  const actions: OwnerAction[] = [];
  for (const g of groups.filter((x) => (x.daysToDeparture ?? 1) < 0 && x.remaining > 0)) {
    actions.push({
      tone: "urgent",
      title: `${g.name}: sudah berangkat, tagihan belum lunas semua`,
      detail: `Sisa ${rp(g.remaining)} dari ${g.notPaidUp} jamaah.`,
      href: "/laporan",
      linkLabel: "Lihat sisa tagihan",
    });
  }
  for (const g of upcoming) {
    if (g.remaining > 0 && (g.daysToDeparture ?? 99) <= 45) {
      actions.push({
        tone: (g.daysToDeparture ?? 99) <= 14 ? "urgent" : "check",
        title: `${g.name}: berangkat ${g.daysToDeparture === 0 ? "hari ini" : `${g.daysToDeparture} hari lagi`}, masih ada sisa tagihan`,
        detail: `${rp(g.remaining)} dari ${g.notPaidUp} jamaah yang belum lunas.`,
        href: "/laporan",
        linkLabel: "Lihat sisa tagihan",
      });
    }
    if (g.jamaah > 0 && g.passports < g.jamaah && (g.daysToDeparture ?? 99) <= 60) {
      actions.push({
        tone: (g.daysToDeparture ?? 99) <= 21 ? "urgent" : "check",
        title: `${g.name}: ${g.jamaah - g.passports} jamaah belum ada nomor paspor`,
        detail: `Berangkat ${g.daysToDeparture} hari lagi; ${g.passports} dari ${g.jamaah} paspor sudah tercatat.`,
        href: `/jamaah?grup=${encodeURIComponent(g.rawName)}`,
        linkLabel: "Buka data jamaah",
      });
    }
  }
  const needsCheck = groups.reduce((s, g) => s + g.needsCheck, 0);
  if (needsCheck > 0) {
    actions.push({
      tone: "check",
      title: `${needsCheck} jamaah datanya perlu dicek keuangan`,
      detail: "Data di file grup belum lengkap atau saling bertentangan; alasannya tertulis per jamaah.",
      href: "/update-laporan#perlu-dicek",
      linkLabel: "Lihat daftarnya",
    });
  }
  if (finance.all.overpaid > 0) {
    const n = groupReport.checks.filter((c) => c.kind === "Kelebihan bayar").length;
    actions.push({
      tone: "check",
      title: `Ada kelebihan bayar ${rp(finance.all.overpaid)}`,
      detail: `${n} jamaah membayar lebih dari tagihannya. Pastikan dikembalikan atau tagihannya dikoreksi.`,
      href: "/update-laporan#perlu-dicek",
      linkLabel: "Lihat jamaahnya",
    });
  }
  if (profit.groupsWithoutHpp > 0) {
    const names = groups.filter((g) => g.estimatedProfit == null).map((g) => g.name);
    actions.push({
      tone: "info",
      title: `${profit.groupsWithoutHpp} grup belum punya HPP, labanya belum bisa dihitung`,
      detail: names.join(", "),
      href: "/paket/kalkulator",
      linkLabel: "Isi HPP di kalkulator",
    });
  }
  const departedNoExpenses = groups.filter((g) => (g.daysToDeparture ?? 1) < 0 && g.expensesRecorded === 0);
  if (departedNoExpenses.length) {
    actions.push({
      tone: "info",
      title: `${departedNoExpenses.length} grup sudah berangkat tapi belum ada pengeluaran yang dicatat`,
      detail: departedNoExpenses.map((g) => g.name).join(", "),
      href: "/pembayaran/rekap-grup",
      linkLabel: "Catat pengeluaran",
    });
  }

  return {
    today,
    totals: finance.all,
    thisMonth: { month: thisMonth.month, masuk: thisMonth.masuk, keluar: thisMonth.keluar, lastMonthMasuk: lastMonth.masuk },
    months,
    expensesTotal: cashflow.totalPengeluaran,
    nextGroup,
    profit,
    groups,
    actions,
    generatedAt: new Date().toISOString(),
  };
}

export type OwnerReport = Awaited<ReturnType<typeof getOwnerReport>>;
