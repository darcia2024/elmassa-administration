import { NextResponse } from "next/server";
import { getGroupData, normalizeGroupName, saveGroupLeaders } from "@/lib/jamaah/group-data";

const NO_STORE = { "Cache-Control": "no-store" };

/** Petugas rombongan dan berkas grup untuk satu grup (?group=<nama grup>). */
export async function GET(request: Request) {
  const group = normalizeGroupName(new URL(request.url).searchParams.get("group"));
  if (!group) return NextResponse.json({ error: "Nama grup wajib diisi" }, { status: 400 });
  try {
    return NextResponse.json({ data: await getGroupData(group) }, { headers: NO_STORE });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message || "Gagal memuat data grup" }, { status: 500 });
  }
}

/** Simpan petugas rombongan: { group, packageId?, leaders: { tlName, tlPhone, muthawwifName, muthawwifPhone } }. */
export async function PUT(request: Request) {
  const body = await request.json().catch(() => null);
  const group = normalizeGroupName(body?.group);
  if (!group || !body?.leaders || typeof body.leaders !== "object") {
    return NextResponse.json({ error: "Data petugas tidak lengkap" }, { status: 400 });
  }
  try {
    const data = await saveGroupLeaders(
      group,
      body.leaders,
      request.headers.get("x-el-massa-user-id") ?? "",
      typeof body.packageId === "string" ? body.packageId : undefined,
    );
    return NextResponse.json({ data }, { headers: NO_STORE });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message || "Gagal menyimpan petugas" }, { status: 500 });
  }
}
