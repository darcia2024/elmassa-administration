import { getPool } from "@/lib/db/connection";

/**
 * The one place money totals are counted. Every report page (dashboard,
 * Laporan tabs, Rekap Keuangan Grup, Arus Kas, Update Laporan) reads its
 * headline figures from here, so the same question always gets the same answer.
 *
 * The source is real_bookings: lib/payments keeps paid_amount, remaining_amount
 * and status in step with the payments rows on every create/update/delete.
 *
 * - billed     = SUM(total_amount)       what jamaah agreed to pay
 * - paid       = SUM(paid_amount)        money received (= SUM(payments.amount))
 * - remaining  = SUM(remaining_amount)   still to collect, per booking; one
 *                jamaah's overpayment never offsets another's debt
 * - overpaid   = money received above a booking's bill (to refund or confirm)
 * - jamaah     = SUM(participants)       people, not bookings or customers
 * - status     = the booking's stored status, one of PAYMENT_STATUSES
 */

export const PAYMENT_STATUSES = ["Lunas", "Sudah 50%", "DP", "Belum Bayar"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** Any stored or legacy label mapped onto the four statuses the whole app shows. */
export function normalizePaymentStatus(stored: string | null | undefined, total = 0, paid = 0): PaymentStatus {
  if ((PAYMENT_STATUSES as readonly string[]).includes(stored ?? "")) return stored as PaymentStatus;
  if (total > 0 && paid >= total) return "Lunas";
  if (total > 0 && paid >= total * 0.5) return "Sudah 50%";
  if (paid > 0) return "DP";
  return "Belum Bayar";
}

export type FinanceTotals = {
  bookings: number;
  jamaah: number;
  billed: number;
  paid: number;
  remaining: number;
  overpaid: number;
  /** paid / billed, one decimal (82.6). */
  paidPercent: number;
  /** Jamaah per payment status; zeroBill counts bookings with no price yet or a free seat. */
  byStatus: Record<PaymentStatus, number>;
  zeroBill: number;
};

const TOTALS_QUERY = `
  SELECT
    COALESCE(package_id, '') AS "packageId",
    COUNT(*)::int AS bookings,
    COALESCE(SUM(COALESCE(participants, 1)), 0)::int AS jamaah,
    COALESCE(SUM(total_amount), 0)::bigint AS billed,
    COALESCE(SUM(paid_amount), 0)::bigint AS paid,
    COALESCE(SUM(remaining_amount), 0)::bigint AS remaining,
    COALESCE(SUM(GREATEST(paid_amount - total_amount, 0)) FILTER (WHERE total_amount > 0), 0)::bigint AS overpaid,
    COALESCE(SUM(COALESCE(participants, 1)) FILTER (WHERE status = 'Lunas'), 0)::int AS "Lunas",
    COALESCE(SUM(COALESCE(participants, 1)) FILTER (WHERE status = 'Sudah 50%'), 0)::int AS "Sudah 50%",
    COALESCE(SUM(COALESCE(participants, 1)) FILTER (WHERE status = 'DP'), 0)::int AS "DP",
    COALESCE(SUM(COALESCE(participants, 1)) FILTER (WHERE status NOT IN ('Lunas', 'Sudah 50%', 'DP')), 0)::int AS "Belum Bayar",
    COALESCE(SUM(COALESCE(participants, 1)) FILTER (WHERE total_amount <= 0), 0)::int AS "zeroBill"
  FROM real_bookings
  GROUP BY 1;
`;

function emptyTotals(): FinanceTotals {
  return {
    bookings: 0,
    jamaah: 0,
    billed: 0,
    paid: 0,
    remaining: 0,
    overpaid: 0,
    paidPercent: 0,
    byStatus: { Lunas: 0, "Sudah 50%": 0, DP: 0, "Belum Bayar": 0 },
    zeroBill: 0,
  };
}

function addInto(target: FinanceTotals, row: Record<string, unknown>) {
  target.bookings += Number(row.bookings);
  target.jamaah += Number(row.jamaah);
  target.billed += Number(row.billed);
  target.paid += Number(row.paid);
  target.remaining += Number(row.remaining);
  target.overpaid += Number(row.overpaid);
  target.zeroBill += Number(row.zeroBill);
  for (const s of PAYMENT_STATUSES) target.byStatus[s] += Number(row[s]);
}

function finish(t: FinanceTotals) {
  t.paidPercent = t.billed > 0 ? Math.round((t.paid / t.billed) * 1000) / 10 : 0;
  return t;
}

export async function getFinanceTotals(): Promise<{ all: FinanceTotals; byPackage: Record<string, FinanceTotals> }> {
  const res = await getPool().query(TOTALS_QUERY);
  const all = emptyTotals();
  const byPackage: Record<string, FinanceTotals> = {};
  for (const row of res.rows) {
    addInto(all, row);
    if (row.packageId) addInto((byPackage[row.packageId] ??= emptyTotals()), row);
  }
  for (const t of Object.values(byPackage)) finish(t);
  return { all: finish(all), byPackage };
}
