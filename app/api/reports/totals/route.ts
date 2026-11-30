import { NextResponse } from "next/server";
import { getPool } from "@/lib/db/connection";
import { getFinanceTotals } from "@/lib/finance/totals";

/** Headline money figures for the Laporan tabs, from the one shared calculation. */
export async function GET() {
  const [{ all, byPackage }, expenses] = await Promise.all([
    getFinanceTotals(),
    getPool().query(`SELECT COUNT(*)::int AS count, COALESCE(SUM(amount), 0)::bigint AS total FROM expenses;`),
  ]);
  return NextResponse.json(
    {
      data: {
        totals: all,
        byPackage,
        expenses: { count: expenses.rows[0].count, total: Number(expenses.rows[0].total) },
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
