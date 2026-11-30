import { normalizePaymentStatus, type PaymentStatus } from "@/lib/finance/totals";
import { estimateBookingMargin } from "@/lib/reports/margin";
import { getPool } from "@/lib/db/connection";
import { todayWIB } from "@/lib/format/date";

/**
 * Read-only report aggregations. Deliberately computed from real_bookings /
 * invoices / payments on every request instead of a separate reports table --
 * HANDOFF.md is explicit that laporan should derive from that data, not own
 * a copy of it that can drift.
 */

export type ReceivableRow = {
  bookingCode: string;
  customer: string;
  packageName: string;
  departureDate: string;
  total: number;
  paid: number;
  remaining: number;
  dueDate: string | null;
  ageDays: number;
  status: string;
  priority: "Tinggi" | "Normal";
  phone: string;
};

const RECEIVABLES_QUERY = `
  SELECT
    b.code AS "bookingCode",
    b.customer_name AS "customer",
    b.package_name AS "packageName",
    b.departure AS "departureDate",
    b.total_amount AS "total",
    b.paid_amount AS "paid",
    b.remaining_amount AS "remaining",
    b.phone,
    b.status,
    TO_CHAR(b.created_at, 'YYYY-MM-DD') AS "createdDate",
    TO_CHAR(i.due_date, 'YYYY-MM-DD') AS "dueDate"
  FROM real_bookings b
  LEFT JOIN invoices i ON i.booking_code = b.code
  WHERE b.remaining_amount > 0
  ORDER BY b.created_at DESC;
`;

export async function listReceivables(): Promise<ReceivableRow[]> {
  const res = await getPool().query(RECEIVABLES_QUERY);
  const today = todayWIB();

  return res.rows.map((row) => {
    const ageDays = Math.max(
      Math.floor((Date.parse(today) - Date.parse(row.createdDate)) / (1000 * 60 * 60 * 24)),
      0,
    );
    const overdue = row.dueDate ? row.dueDate < today : false;
    const priority: "Tinggi" | "Normal" = overdue || ageDays > 14 ? "Tinggi" : "Normal";

    return {
      bookingCode: row.bookingCode,
      customer: row.customer,
      packageName: row.packageName,
      departureDate: row.departureDate || "-",
      total: Number(row.total),
      paid: Number(row.paid),
      remaining: Number(row.remaining),
      dueDate: row.dueDate,
      ageDays,
      status: row.status,
      priority,
      phone: row.phone || "",
    };
  });
}

export type IncomeRow = {
  bookingCode: string;
  customer: string;
  packageName: string;
  /** Booking date (when it was registered). */
  date: string;
  departureDate: string;
  total: number;
  paid: number;
  status: PaymentStatus;
  estimatedCost: number | null;
  estimatedMargin: number | null;
};

const INCOME_QUERY = `
  SELECT b.code AS "bookingCode", b.customer_name AS "customer", b.package_name AS "packageName",
    TO_CHAR(b.created_at, 'YYYY-MM-DD') AS "date",
    COALESCE(p.departure_date::text, b.departure, '') AS "departureDate", b.total_amount AS "total",
    b.paid_amount AS "paid", b.status, b.participants,
    p.costing_data ->> 'estimatedHppQuadPerPax' AS "hppPerPax"
  FROM real_bookings b
  LEFT JOIN published_packages p ON p.id = b.package_id
  WHERE b.status NOT IN ('Dibatalkan', 'Batal')
  ORDER BY b.created_at DESC;
`;

export async function listIncome(): Promise<IncomeRow[]> {
  const res = await getPool().query(INCOME_QUERY);
  return res.rows.map((row) => ({
    bookingCode: row.bookingCode,
    customer: row.customer,
    packageName: row.packageName,
    date: row.date,
    departureDate: String(row.departureDate || "").slice(0, 10),
    total: Number(row.total),
    paid: Number(row.paid),
    // The same four statuses every page shows ("Sudah 50%" used to read "Belum Bayar" here).
    status: normalizePaymentStatus(row.status, Number(row.total), Number(row.paid)),
    ...estimateBookingMargin(row.total, row.participants, row.hppPerPax),
  }));
}
