import { getPool } from "@/lib/db/connection";

/**
 * Data per grup keberangkatan yang dulu hanya tersimpan di browser staf (localStorage):
 * petugas rombongan, berkas grup (tiket domestik, tiket internasional, roomlist), dan
 * proses dokumen per jamaah. Sekarang di database, jadi semua staf melihat hal yang sama.
 *
 * Grup dikenali dari namanya (sama seperti daftar grup di Database Jamaah), karena
 * jamaah tanpa paket pun punya "grup" ("Belum Masuk Paket Keberangkatan").
 */

export const GROUP_DOC_TYPES = ["domestic", "international", "roomlist"] as const;
export type GroupDocType = (typeof GROUP_DOC_TYPES)[number];

export const PROCESS_STATUSES = [
  "Melengkapi dokumen",
  "Proses pembuatan paspor",
  "Jamaah sudah memiliki paspor",
  "Dokumen lengkap",
] as const;

export type GroupLeaders = {
  tlName: string;
  tlPhone: string;
  muthawwifName: string;
  muthawwifPhone: string;
};

export type GroupDocument = {
  fileName: string;
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  uploadedBy: string;
};

export type GroupData = {
  group: string;
  leaders: GroupLeaders | null;
  documents: Partial<Record<GroupDocType, GroupDocument>>;
  updatedAt: string | null;
};

let ready = false;

export async function ensureGroupTables() {
  if (ready) return;
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS jamaah_group_settings (
      group_name TEXT PRIMARY KEY,
      tour_leader_name TEXT NOT NULL DEFAULT '',
      tour_leader_phone TEXT NOT NULL DEFAULT '',
      muthawwif_name TEXT NOT NULL DEFAULT '',
      muthawwif_phone TEXT NOT NULL DEFAULT '',
      leaders_set BOOLEAN NOT NULL DEFAULT FALSE,
      documents JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_by TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS jamaah_doc_process (
      jamaah_id UUID PRIMARY KEY REFERENCES jamaah_profiles(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_by TEXT NOT NULL DEFAULT ''
    );
  `);
  ready = true;
}

const clean = (v: unknown, max = 120) => String(v ?? "").trim().slice(0, max);

export function isGroupDocType(v: unknown): v is GroupDocType {
  return (GROUP_DOC_TYPES as readonly string[]).includes(String(v));
}

export function normalizeGroupName(v: unknown) {
  return clean(v, 200);
}

export async function getGroupData(group: string): Promise<GroupData> {
  await ensureGroupTables();
  const res = await getPool().query(
    `SELECT tour_leader_name, tour_leader_phone, muthawwif_name, muthawwif_phone, leaders_set, documents, updated_at
       FROM jamaah_group_settings WHERE group_name = $1`,
    [group],
  );
  const r = res.rows[0];
  if (!r) return { group, leaders: null, documents: {}, updatedAt: null };
  return {
    group,
    leaders: r.leaders_set
      ? { tlName: r.tour_leader_name, tlPhone: r.tour_leader_phone, muthawwifName: r.muthawwif_name, muthawwifPhone: r.muthawwif_phone }
      : null,
    documents: r.documents ?? {},
    updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : r.updated_at,
  };
}

/**
 * Simpan petugas rombongan. Kalau grupnya terhubung ke paket yang punya batch UmrahMe,
 * nama dan nomor yang sama ikut ke batch itu, supaya aplikasi jamaah tidak menampilkan
 * petugas yang berbeda dari sistem staf.
 */
export async function saveGroupLeaders(group: string, leaders: GroupLeaders, actor: string, packageId?: string) {
  await ensureGroupTables();
  const v = {
    tlName: clean(leaders.tlName),
    tlPhone: clean(leaders.tlPhone, 40),
    muthawwifName: clean(leaders.muthawwifName),
    muthawwifPhone: clean(leaders.muthawwifPhone, 40),
  };
  await getPool().query(
    `INSERT INTO jamaah_group_settings (group_name, tour_leader_name, tour_leader_phone, muthawwif_name, muthawwif_phone, leaders_set, updated_at, updated_by)
     VALUES ($1,$2,$3,$4,$5,TRUE,NOW(),$6)
     ON CONFLICT (group_name) DO UPDATE SET tour_leader_name = EXCLUDED.tour_leader_name, tour_leader_phone = EXCLUDED.tour_leader_phone,
       muthawwif_name = EXCLUDED.muthawwif_name, muthawwif_phone = EXCLUDED.muthawwif_phone, leaders_set = TRUE,
       updated_at = NOW(), updated_by = EXCLUDED.updated_by`,
    [group, v.tlName, v.tlPhone, v.muthawwifName, v.muthawwifPhone, actor],
  );
  if (packageId) {
    await getPool().query(
      `UPDATE keberangkatan SET tour_leader_name = NULLIF($2,''), tour_leader_whatsapp = NULLIF($3,''),
              guide_name = NULLIF($4,''), guide_whatsapp = NULLIF($5,'')
        WHERE package_id = $1`,
      [packageId, v.tlName, v.tlPhone, v.muthawwifName, v.muthawwifPhone],
    ).catch(() => undefined);
  }
  return getGroupData(group);
}

/** Catat berkas grup yang sudah ada di storage. Mengembalikan path lama (untuk dihapus). */
export async function saveGroupDocument(group: string, type: GroupDocType, doc: GroupDocument, actor: string) {
  await ensureGroupTables();
  const prev = await getGroupData(group);
  const previousPath = prev.documents[type]?.storagePath ?? null;
  await getPool().query(
    `INSERT INTO jamaah_group_settings (group_name, documents, updated_at, updated_by)
     VALUES ($1, jsonb_build_object($2::text, $3::jsonb), NOW(), $4)
     ON CONFLICT (group_name) DO UPDATE SET documents = jamaah_group_settings.documents || jsonb_build_object($2::text, $3::jsonb),
       updated_at = NOW(), updated_by = EXCLUDED.updated_by`,
    [group, type, JSON.stringify(doc), actor],
  );
  return { data: await getGroupData(group), previousPath: previousPath !== doc.storagePath ? previousPath : null };
}

export async function getProcessStatuses(): Promise<Record<string, string>> {
  await ensureGroupTables();
  const res = await getPool().query(`SELECT jamaah_id::text AS id, status FROM jamaah_doc_process`);
  return Object.fromEntries(res.rows.map((r) => [r.id, r.status]));
}

export async function saveProcessStatus(jamaahId: string, status: string, actor: string) {
  await ensureGroupTables();
  await getPool().query(
    `INSERT INTO jamaah_doc_process (jamaah_id, status, updated_at, updated_by) VALUES ($1::uuid, $2, NOW(), $3)
     ON CONFLICT (jamaah_id) DO UPDATE SET status = EXCLUDED.status, updated_at = NOW(), updated_by = EXCLUDED.updated_by`,
    [jamaahId, status, actor],
  );
}
