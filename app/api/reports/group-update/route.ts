import { NextResponse } from "next/server";
import { getGroupUpdateReport } from "@/lib/reports/group-update";

export async function GET() {
  const data = await getGroupUpdateReport();
  return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
}
