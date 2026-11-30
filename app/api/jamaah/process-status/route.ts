import { NextResponse } from "next/server";
import { PROCESS_STATUSES, getProcessStatuses, saveProcessStatus } from "@/lib/jamaah/group-data";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Proses dokumen yang dipilih staf untuk tiap jamaah: { [jamaahId]: status }. */
export async function GET() {
  try {
    return NextResponse.json({ data: await getProcessStatuses() }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message || "Gagal memuat proses dokumen" }, { status: 500 });
  }
}

/** Simpan proses dokumen: { jamaahId, status } atau { items: [{ jamaahId, status }] }. */
export async function PUT(request: Request) {
  const body = await request.json().catch(() => null);
  const items: Array<{ jamaahId?: unknown; status?: unknown }> = Array.isArray(body?.items) ? body.items : body ? [body] : [];
  const valid = items.filter(
    (i) => UUID.test(String(i.jamaahId ?? "")) && (PROCESS_STATUSES as readonly string[]).includes(String(i.status ?? "")),
  );
  if (valid.length === 0 || valid.length !== items.length) {
    return NextResponse.json({ error: "Jamaah atau status proses tidak valid" }, { status: 400 });
  }
  const actor = request.headers.get("x-el-massa-user-id") ?? "";
  try {
    for (const i of valid) await saveProcessStatus(String(i.jamaahId), String(i.status), actor);
    return NextResponse.json({ data: await getProcessStatuses() });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message || "Gagal menyimpan proses dokumen" }, { status: 500 });
  }
}
