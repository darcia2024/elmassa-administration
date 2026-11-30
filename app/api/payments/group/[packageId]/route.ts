import { NextResponse } from "next/server";
import { getFinanceTotals } from "@/lib/finance/totals";
import { listGroupPayments } from "@/lib/payments/store";

/**
 * Payment timeline for every jamaah in one departure group.
 *
 * Deliberately lives under /api/payments rather than /api/packages/<id>/...:
 * lib/auth/modules.ts maps route prefixes to permission modules, so a package-
 * shaped URL would have gated this behind `paket` view -- letting anyone who
 * can browse the catalogue read what every jamaah still owes. Under
 * /api/payments it is gated by `pembayaran`, same as the rest of the money.
 *
 * The group totals come from lib/finance/totals, the same calculation every
 * other report uses, so this page cannot quote a different sisa tagihan.
 */

type RouteProps = {
  params: Promise<{
    packageId: string;
  }>;
};

export async function GET(_: Request, { params }: RouteProps) {
  const { packageId } = await params;
  const id = decodeURIComponent(packageId);
  const [rows, { byPackage }] = await Promise.all([listGroupPayments(id), getFinanceTotals()]);
  const t = byPackage[id];

  const countOf = (status: string) => rows.filter((r) => r.status === status).length;
  const settled = countOf("Lunas");

  return NextResponse.json(
    {
      data: rows,
      meta: {
        bookings: t?.bookings ?? 0,
        jamaah: t?.jamaah ?? 0,
        totalBilled: t?.billed ?? 0,
        totalPaid: t?.paid ?? 0,
        totalOutstanding: t?.remaining ?? 0,
        overpaid: t?.overpaid ?? 0,
        paidPercent: t?.paidPercent ?? 0,
        settled,
        unsettled: rows.length - settled,
        countLunas: settled,
        count50: countOf("Sudah 50%"),
        countDp: countOf("DP"),
        countBelumBayar: rows.length - settled - countOf("Sudah 50%") - countOf("DP"),
        jamaahLunas: t?.byStatus.Lunas ?? 0,
        jamaah50: t?.byStatus["Sudah 50%"] ?? 0,
        jamaahDp: t?.byStatus.DP ?? 0,
        jamaahBelumBayar: t?.byStatus["Belum Bayar"] ?? 0,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
