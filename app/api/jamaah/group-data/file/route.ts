import { NextResponse } from "next/server";
import {
  getGroupData,
  isGroupDocType,
  normalizeGroupName,
  saveGroupDocument,
  type GroupDocType,
} from "@/lib/jamaah/group-data";
import {
  StorageNotConfiguredError,
  createSignedUploadUrl,
  deleteObjects,
  downloadObject,
  headObject,
} from "@/lib/jamaah/storage";

/**
 * Berkas grup (tiket domestik, tiket internasional, roomlist) di Supabase Storage.
 *   POST  { group, type, fileName, mimeType, size } -> { uploadUrl, path }   (browser PUTs the file there)
 *   PUT   { group, type, path, fileName }           -> records the uploaded file for the group
 *   GET   ?group=&type=[&download=1]                -> serves the file (bucket is private)
 */

const MAX_BYTES = 25 * 1024 * 1024;
const ALLOWED: Record<GroupDocType, Record<string, string>> = {
  domestic: { "application/pdf": "pdf" },
  international: { "application/pdf": "pdf" },
  roomlist: {
    "application/pdf": "pdf",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
    "application/vnd.ms-excel": "xls",
  },
};
const EXT_TO_MIME: Record<string, string> = {
  pdf: "application/pdf",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls: "application/vnd.ms-excel",
};

function slug(group: string) {
  return group.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "grup";
}
const prefixFor = (group: string, type: GroupDocType) => `grup/${slug(group)}/${type}-`;

function storageError(err: unknown) {
  const status = err instanceof StorageNotConfiguredError ? 503 : 502;
  return NextResponse.json({ error: (err as Error).message }, { status });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const group = normalizeGroupName(body?.group);
  const type = body?.type;
  if (!group || !isGroupDocType(type)) return NextResponse.json({ error: "Grup atau jenis berkas tidak valid" }, { status: 400 });

  const fileName = String(body?.fileName ?? "");
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  const mime = EXT_TO_MIME[ext];
  if (!mime || !ALLOWED[type][mime]) {
    return NextResponse.json(
      { error: type === "roomlist" ? "Format roomlist harus Excel (.xlsx/.xls) atau PDF" : "Format tiket harus PDF" },
      { status: 415 },
    );
  }
  const size = Number(body?.size) || 0;
  if (size <= 0) return NextResponse.json({ error: "Berkas kosong" }, { status: 400 });
  if (size > MAX_BYTES) return NextResponse.json({ error: "Ukuran berkas maksimal 25 MB" }, { status: 413 });

  const path = `${prefixFor(group, type)}${Date.now()}.${ALLOWED[type][mime]}`;
  try {
    return NextResponse.json({ uploadUrl: await createSignedUploadUrl(path), path, contentType: mime });
  } catch (err) {
    return storageError(err);
  }
}

export async function PUT(request: Request) {
  const body = await request.json().catch(() => null);
  const group = normalizeGroupName(body?.group);
  const type = body?.type;
  const path = String(body?.path ?? "");
  if (!group || !isGroupDocType(type)) return NextResponse.json({ error: "Grup atau jenis berkas tidak valid" }, { status: 400 });
  // Only a path this route handed out for this group and type can be recorded.
  if (!path.startsWith(prefixFor(group, type)) || path.includes("..")) {
    return NextResponse.json({ error: "Lokasi berkas tidak valid" }, { status: 400 });
  }
  const ext = path.split(".").pop() ?? "";
  const mime = EXT_TO_MIME[ext];
  if (!mime) return NextResponse.json({ error: "Format berkas tidak didukung" }, { status: 415 });

  try {
    const info = await headObject(path);
    if (!info) return NextResponse.json({ error: "Berkas belum sampai di storage, coba unggah lagi" }, { status: 409 });
    if (info.size > MAX_BYTES) {
      await deleteObjects([path]);
      return NextResponse.json({ error: "Ukuran berkas maksimal 25 MB" }, { status: 413 });
    }
    const { data, previousPath } = await saveGroupDocument(
      group,
      type,
      {
        fileName: String(body?.fileName ?? "").slice(0, 200) || `${type}.${ext}`,
        storagePath: path,
        mimeType: mime,
        sizeBytes: info.size,
        uploadedAt: new Date().toISOString(),
        uploadedBy: request.headers.get("x-el-massa-user-id") ?? "",
      },
      request.headers.get("x-el-massa-user-id") ?? "",
    );
    if (previousPath) await deleteObjects([previousPath]);
    return NextResponse.json({ data }, { status: 201 });
  } catch (err) {
    if (err instanceof StorageNotConfiguredError) return storageError(err);
    return NextResponse.json({ error: (err as Error).message || "Gagal menyimpan berkas" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const group = normalizeGroupName(params.get("group"));
  const type = params.get("type");
  if (!group || !isGroupDocType(type)) return NextResponse.json({ error: "Grup atau jenis berkas tidak valid" }, { status: 400 });

  const doc = (await getGroupData(group)).documents[type];
  if (!doc) return NextResponse.json({ error: "Berkas belum diunggah" }, { status: 404 });

  let upstream: Response;
  try {
    upstream = await downloadObject(doc.storagePath);
  } catch (err) {
    return storageError(err);
  }
  const download = params.get("download") === "1";
  const safeName = doc.fileName.replace(/[^\w.\- ]+/g, "_") || type;
  return new Response(upstream.body, {
    headers: {
      "Content-Type": doc.mimeType,
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
