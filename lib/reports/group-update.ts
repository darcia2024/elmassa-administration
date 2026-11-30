import { getPool } from "@/lib/db/connection";
import { getFinanceTotals } from "@/lib/finance/totals";

/**
 * "Update laporan": one row per departure group that has bookings, plus every
 * booking finance still has to look at. Computed live from real_bookings /
 * payments / jamaah_profiles on each request, like the other reports.
 */

export type GroupSummary = {
  packageId: string;
  name: string;
  departureDate: string;
  jamaah: number;
  quota: number;
  price: number;
  hpp: number | null;
  billed: number;
  paid: number;
  remaining: number;
  lunas: number;
  half: number;
  dp: number;
  unpaid: number;
  zeroBill: number;
  payments: number;
  needsCheck: number;
  passports: number;
};

export type CheckKind = "Perlu dicek" | "Tagihan Rp 0" | "Kelebihan bayar" | "Kursi gratis";

export type CheckRow = {
  bookingCode: string;
  packageId: string;
  groupName: string;
  name: string;
  kind: CheckKind;
  billed: number;
  paid: number;
  remaining: number;
  reason: string;
};

const GROUPS_QUERY = `
  SELECT
    p.id AS "packageId", p.name, COALESCE(p.departure_date::text, '') AS "departureDate",
    COALESCE(p.target_pax, 0)::int AS quota, COALESCE(p.numeric_price, 0)::bigint AS price,
    NULLIF(p.costing_data ->> 'estimatedHppQuadPerPax', '')::numeric::bigint AS hpp,
    -- Status counts are people (participants), like every other jamaah count.
    COALESCE(SUM(COALESCE(b.participants, 1)) FILTER (WHERE b.status = 'Lunas' AND b.total_amount > 0), 0)::int AS lunas,
    COALESCE(SUM(COALESCE(b.participants, 1)) FILTER (WHERE b.status = 'Sudah 50%'), 0)::int AS half,
    COALESCE(SUM(COALESCE(b.participants, 1)) FILTER (WHERE b.status = 'DP'), 0)::int AS dp,
    COALESCE(SUM(COALESCE(b.participants, 1)) FILTER (WHERE b.status NOT IN ('Lunas', 'Sudah 50%', 'DP') AND b.total_amount > 0), 0)::int AS unpaid,
    COALESCE(SUM(COALESCE(b.participants, 1)) FILTER (WHERE b.total_amount <= 0), 0)::int AS "zeroBill",
    (SELECT COUNT(*)::int FROM payments y JOIN real_bookings b2 ON b2.code = y.booking_code WHERE b2.package_id = p.id) AS payments,
    (SELECT COUNT(*)::int FROM participants pa JOIN real_bookings b2 ON b2.code = pa.booking_code
       JOIN jamaah_profiles pr ON pr.id = pa.jamaah_id WHERE b2.package_id = p.id AND pr.notes LIKE '%PERLU DICEK%') AS "needsCheck",
    (SELECT COUNT(*)::int FROM participants pa JOIN real_bookings b2 ON b2.code = pa.booking_code
       JOIN jamaah_profiles pr ON pr.id = pa.jamaah_id WHERE b2.package_id = p.id AND COALESCE(pr.passport_number, '') <> '') AS passports
  FROM published_packages p
  JOIN real_bookings b ON b.package_id = p.id
  GROUP BY p.id
  ORDER BY p.departure_date NULLS LAST, p.name;
`;

const CHECK_QUERY = `
  SELECT b.code AS "bookingCode", b.package_id AS "packageId", COALESCE(p.name, b.package_name) AS "groupName",
    COALESCE(pr.full_name, b.customer_name) AS name, b.total_amount::bigint AS billed, b.paid_amount::bigint AS paid,
    b.remaining_amount::bigint AS remaining, b.status, COALESCE(pr.notes, '') AS notes
  FROM real_bookings b
  JOIN published_packages p ON p.id = b.package_id
  LEFT JOIN participants pa ON pa.booking_code = b.code
  LEFT JOIN jamaah_profiles pr ON pr.id = pa.jamaah_id
  WHERE pr.notes LIKE '%PERLU DICEK%'
     OR b.paid_amount > b.total_amount
     OR (b.total_amount <= 0 AND b.status = 'Lunas')
  ORDER BY p.departure_date NULLS LAST, COALESCE(pr.full_name, b.customer_name);
`;

const rp = (n: number) => `Rp ${n.toLocaleString("id-ID")}`;

/** Import notes carry a "[Impor …]" tag and a trailing "PERLU DICEK" flag; the reason is what sits between. */
function cleanReason(notes: string) {
  return notes
    .replace(/\[Impor [^\]]+\]\s*·?\s*/g, "")
    .replace(/\s*·?\s*PERLU DICEK\s*$/, "")
    .replace(/\d{10,}/g, "…")
    .trim();
}

export async function getGroupUpdateReport() {
  const pool = getPool();
  const [groups, checks, finance] = await Promise.all([pool.query(GROUPS_QUERY), pool.query(CHECK_QUERY), getFinanceTotals()]);

  // Money, jamaah and status counts come from lib/finance/totals, the same
  // calculation as every other report; this query adds only what is specific here.
  const groupRows: GroupSummary[] = groups.rows.map((r) => {
    const f = finance.byPackage[r.packageId];
    return {
      ...r,
      price: Number(r.price),
      hpp: r.hpp == null ? null : Number(r.hpp),
      jamaah: f?.jamaah ?? 0,
      billed: f?.billed ?? 0,
      paid: f?.paid ?? 0,
      remaining: f?.remaining ?? 0,
    };
  });

  const checkRows: CheckRow[] = checks.rows.map((r) => {
    const billed = Number(r.billed), paid = Number(r.paid);
    let reason = cleanReason(r.notes);
    let kind: CheckKind = "Perlu dicek";
    if (billed > 0 && paid > billed) {
      kind = "Kelebihan bayar";
      reason = `Terbayar melebihi tagihan sebesar ${rp(paid - billed)}. ${reason}`.trim();
    } else if (billed <= 0 && r.status === "Lunas") {
      kind = "Kursi gratis";
      reason = reason || "Tagihan Rp 0 dan ditandai lunas.";
    } else if (billed <= 0) {
      kind = "Tagihan Rp 0";
    }
    return { bookingCode: r.bookingCode, packageId: r.packageId, groupName: r.groupName, name: r.name, kind, billed, paid, remaining: Number(r.remaining), reason };
  });

  const sum = (k: keyof GroupSummary) => groupRows.reduce((s, g) => s + Number(g[k] ?? 0), 0);
  const all = finance.all;
  return {
    groups: groupRows,
    checks: checkRows,
    totals: {
      groups: groupRows.length,
      jamaah: all.jamaah,
      billed: all.billed,
      paid: all.paid,
      remaining: all.remaining,
      needsCheck: sum("needsCheck"),
      paidPercent: all.paidPercent,
    },
    generatedAt: new Date().toISOString(),
  };
}

export type GroupUpdateReport = Awaited<ReturnType<typeof getGroupUpdateReport>>;
