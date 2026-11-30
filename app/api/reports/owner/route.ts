import { NextResponse } from "next/server";
import { getOwnerReport } from "@/lib/reports/owner";

export async function GET() {
  const data = await getOwnerReport();
  return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
}
