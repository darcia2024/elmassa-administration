"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ChevronRight, ExternalLink, List, Plus, Search, X } from "lucide-react";
import {
  COMPLETENESS_STATUSES,
  STATUS_STYLES,
  type Completeness,
  type CompletenessStatus,
} from "@/lib/jamaah/rules";
import type { PaymentSummaryResponse, JamaahPaymentStatus, PaymentSummaryStats } from "@/lib/payments/summary";
import {
  ModalDetailTiket,
  ModalDetailRoomlist,
  ModalUploadDokumen,
  DEFAULT_DOMESTIC_04NOV,
  DEFAULT_INTERNATIONAL_04NOV,
  DEFAULT_ROOMLIST_04NOV,
  type TicketDocument,
  type RoomlistDocument,
} from "./group-documents-modal";
import { ModalDetailJamaahPembayaran } from "./payment-detail-modal";
import { Pager, usePaged } from "@/components/pager";

type JamaahRow = {
  id: string;
  fullName: string;
  gender: string;
  birthDate: string | null;
  nik: string;
  passportNumber: string;
  passportExpiry: string | null;
  phone: string;
  source: string;
  updatedAt: string;
  documentCount: number;
  departureNames: string[];
  companionCount: number;
  completeness: Completeness;
};

function formatDateRange(dep?: string | null, ret?: string | null, duration?: string | null) {
  // Only what the package says: no assumed duration or dates.
  if (!dep) return "";
  const d1 = new Date(dep);
  const d1Str = !isNaN(d1.getTime())
    ? d1.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })
    : dep;
  const tail = duration ? ` (${duration})` : "";
  if (!ret) return `${d1Str}${tail}`;
  const d2 = new Date(ret);
  const d2Str = !isNaN(d2.getTime())
    ? d2.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })
    : ret;
  return `${d1Str} – ${d2Str}${tail}`;
}

function formatDate(iso: string | null) {
  if (!iso) return "—";
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}

/** All-caps names (from manifests) are shown in title case so the list reads evenly. */
function displayName(name: string) {
  const n = String(name || "").trim();
  if (!n || n !== n.toUpperCase() || !/[A-Z]/.test(n)) return n;
  return n.toLowerCase().replace(/(^|[\s'(.-])([a-z])/g, (_, p: string, c: string) => p + c.toUpperCase());
}

function formatIDR(value: number) {
  return `Rp ${Math.round(Number(value) || 0).toLocaleString("id-ID")}`;
}

// Keys this page used when these choices lived only in the browser; read once to move
// them into the database, then removed.
const LEGACY_PROCESS_KEY = "elmassa_doc_process_status";
const LEGACY_LEADERS_PREFIX = "elmassa_group_leaders_";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type GroupLeadersForm = { tlName: string; tlPhone: string; muthawwifName: string; muthawwifPhone: string };
type ServerGroupDoc = { fileName: string; storagePath: string; mimeType: string; sizeBytes: number; uploadedAt: string };
type ServerGroupData = {
  group: string;
  leaders: GroupLeadersForm | null;
  documents: Partial<Record<"domestic" | "international" | "roomlist", ServerGroupDoc>>;
  updatedAt: string | null;
};

/**
 * Dokumen dasar sebuah grup sebelum ada unggahan. Dokumen resmi 04 November
 * (Tiket Garuda 36 Pax, Saudia PNR 7QO8KT, Roomlist 40 Pax) hanya milik grup itu;
 * grup lain mulai kosong ("Belum diunggah"), tidak meminjam data November.
 */
function baseDocsFor(groupKey: string): { domestic: TicketDocument; international: TicketDocument; roomlist: RoomlistDocument } {
  if (/04\s*NOVEMBER\s*2026/i.test(groupKey)) {
    return { domestic: DEFAULT_DOMESTIC_04NOV, international: DEFAULT_INTERNATIONAL_04NOV, roomlist: DEFAULT_ROOMLIST_04NOV };
  }
  const emptyTicket: TicketDocument = {
    ...DEFAULT_DOMESTIC_04NOV,
    hasTicket: false,
    airline: "",
    flightNo: "",
    route: "",
    departureDate: "",
    returnDate: "",
    pnr: "",
    paxCount: 0,
    fileName: "",
    fileUrl: "",
    uploadedAt: "",
    passengers: [],
  };
  return {
    domestic: emptyTicket,
    international: emptyTicket,
    roomlist: {
      ...DEFAULT_ROOMLIST_04NOV,
      hasRoomlist: false,
      fileName: "",
      fileUrl: "",
      paxCount: 0,
      uploadedAt: "",
      hotelJakarta: "",
      hotelMadinah: "",
      hotelMakkah: "",
    },
  };
}
const PAYMENT_STYLES: Record<string, { label: string; dot: string; text: string }> = {
  Lunas: { label: "Lunas", dot: "bg-emerald-500", text: "text-emerald-800" },
  "Sudah 50%": { label: "Sudah 50%", dot: "bg-brand-pink", text: "text-brand-cocoa" },
  DP: { label: "DP", dot: "bg-amber-500", text: "text-amber-800" },
  "Belum Bayar": { label: "Belum bayar", dot: "bg-stone-300", text: "text-stone-500" },
};

function PaymentBadge({ status }: { status?: string }) {
  const s = PAYMENT_STYLES[status || "Belum Bayar"] ?? PAYMENT_STYLES["Belum Bayar"];
  return (
    <span className={`inline-flex flex-none items-center gap-1.5 whitespace-nowrap text-xs font-medium ${s.text}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

function StatusBadge({ status }: { status: CompletenessStatus }) {
  return (
    <span
      className={`inline-flex flex-none whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium ${STATUS_STYLES[status]}`}
    >
      {status}
    </span>
  );
}

const PROCESS_OPTIONS = [
  "Melengkapi dokumen",
  "Proses pembuatan paspor",
  "Jamaah sudah memiliki paspor",
  "Dokumen lengkap",
] as const;

function processStatusOf(row: JamaahRow, map: Record<string, string>) {
  return (
    map[row.id] ||
    (row.completeness?.status === "Siap Masuk Manifest" || row.documentCount >= 7
      ? "Dokumen lengkap"
      : row.passportNumber && row.passportNumber.trim().length >= 5
        ? "Jamaah sudah memiliki paspor"
        : "Melengkapi dokumen")
  );
}

function ProcessSelect({
  row,
  map,
  onChange,
}: {
  row: JamaahRow;
  map: Record<string, string>;
  onChange?: (id: string, status: string) => void;
}) {
  return (
    <select
      value={processStatusOf(row, map)}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => onChange?.(row.id, e.target.value)}
      aria-label={`Proses dokumen ${displayName(row.fullName)}`}
      className="h-8 w-[58%] min-w-0 max-w-[210px] cursor-pointer truncate rounded-lg md:w-auto border border-stone-200 bg-white px-2 text-xs text-stone-700 outline-none transition hover:border-stone-300 focus:border-brand-pink"
    >
      {PROCESS_OPTIONS.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
}

function JamaahTable({
  items,
  showGroupColumn = true,
  processStatusMap = {},
  paymentStatusMap = {},
  onProcessStatusChange,
  resetKey,
}: {
  items: JamaahRow[];
  showGroupColumn?: boolean;
  processStatusMap?: Record<string, string>;
  paymentStatusMap?: Record<string, JamaahPaymentStatus>;
  onProcessStatusChange?: (id: string, status: string) => void;
  resetKey?: string;
}) {
  const paged = usePaged(items, 10, resetKey);
  if (items.length === 0) {
    return (
      <div className="rounded-xl bg-stone-50 px-6 py-10 text-center">
        <p className="text-[13px] font-medium text-brand-cocoa">Tidak ada jamaah yang cocok</p>
        <p className="mt-1 text-xs text-stone-500">Ubah pencarian atau filter, atau tambahkan jamaah baru.</p>
      </div>
    );
  }

  return (
    <>
      {/* Phone: two-line rows */}
      <ul className="divide-y divide-stone-100 md:hidden">
        {paged.rows.map((row) => (
          <li key={row.id} className="py-3">
            <Link href={`/jamaah/${row.id}`} className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-brand-cocoa">{displayName(row.fullName)}</p>
                <p className="mt-0.5 truncate text-xs text-stone-500">
                  {row.passportNumber || "Paspor —"}
                  {showGroupColumn && row.departureNames[0] ? ` · ${row.departureNames[0]}` : ""}
                </p>
              </div>
              <PaymentBadge status={paymentStatusMap[row.id]?.status} />
            </Link>
            <div className="mt-2 flex items-center justify-between gap-2">
              <StatusBadge status={row.completeness.status} />
              <ProcessSelect row={row} map={processStatusMap} onChange={onProcessStatusChange} />
            </div>
          </li>
        ))}
      </ul>

      {/* Desktop table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[820px] border-collapse text-left text-[13px]">
          <thead>
            <tr className="text-xs font-normal text-stone-500">
              <th className="py-2 pr-3 font-normal">Jamaah</th>
              <th className="py-2 pr-3 font-normal">Paspor</th>
              {showGroupColumn && <th className="py-2 pr-3 font-normal">Grup</th>}
              <th className="py-2 pr-3 text-right font-normal">Dokumen</th>
              <th className="py-2 pr-3 font-normal">Kelengkapan</th>
              <th className="py-2 pr-3 font-normal">Proses dokumen</th>
              <th className="py-2 pr-3 font-normal">Pembayaran</th>
              <th className="w-8 py-2" aria-label="Buka" />
            </tr>
          </thead>
          <tbody>
            {paged.rows.map((row) => (
              <tr key={row.id} className="border-t border-stone-100 transition hover:bg-stone-50/70">
                <td className="py-2.5 pr-3">
                  <Link href={`/jamaah/${row.id}`} className="font-semibold text-brand-cocoa hover:text-brand-pink">
                    {displayName(row.fullName)}
                  </Link>
                  <p className="text-xs text-stone-500">
                    {row.phone || "—"}
                    {row.companionCount > 0 ? ` · ${row.companionCount} penyerta` : ""}
                    {row.source === "umrahme" ? " · daftar via UmrahMe" : ""}
                  </p>
                </td>
                <td className="py-2.5 pr-3">
                  <p className="tabular-nums text-stone-800">{row.passportNumber || "—"}</p>
                  <p className="text-xs text-stone-500">
                    {row.passportExpiry ? `s/d ${formatDate(row.passportExpiry)}` : " "}
                  </p>
                </td>
                {showGroupColumn && (
                  <td className="max-w-[220px] truncate py-2.5 pr-3 text-stone-600" title={row.departureNames.join(", ")}>
                    {row.departureNames.join(", ") || "—"}
                  </td>
                )}
                <td className="py-2.5 pr-3 text-right tabular-nums text-stone-800">
                  {row.documentCount}
                  <span className="text-stone-400"> /7</span>
                </td>
                <td className="py-2.5 pr-3">
                  <StatusBadge status={row.completeness.status} />
                </td>
                <td className="py-2.5 pr-3">
                  <ProcessSelect row={row} map={processStatusMap} onChange={onProcessStatusChange} />
                </td>
                <td className="py-2.5 pr-3">
                  <PaymentBadge status={paymentStatusMap[row.id]?.status} />
                </td>
                <td className="py-2.5 text-right">
                  <Link
                    href={`/jamaah/${row.id}`}
                    className="inline-grid h-7 w-7 place-items-center rounded-lg text-stone-400 transition hover:bg-stone-100 hover:text-brand-cocoa"
                    aria-label={`Buka profil ${displayName(row.fullName)}`}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager {...paged} unit="jamaah" />
    </>
  );
}

export function JamaahList() {
  const [rows, setRows] = useState<JamaahRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<CompletenessStatus | "">("");
  const [processFilter, setProcessFilter] = useState<string>("");
  const [paymentFilter, setPaymentFilter] = useState<string>("");
  const [paymentDetailModal, setPaymentDetailModal] = useState<{
    isOpen: boolean;
    status: "Lunas" | "Sudah 50%" | "DP" | "Belum Bayar" | "Belum Lunas" | null;
  }>({ isOpen: false, status: null });

  // Group-First State
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"group" | "accordion" | "flat">("group");
  const [openAccordions, setOpenAccordions] = useState<Record<string, boolean>>({});

  const router = useRouter();
  const searchParams = useSearchParams();
  const grupParam = searchParams ? searchParams.get("grup") : null;

  const handleSelectGroup = (name: string | null) => {
    setSelectedGroup(name);
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (name) {
        params.set("grup", name);
      } else {
        params.delete("grup");
      }
      const qs = params.toString();
      router.push(qs ? `/jamaah?${qs}` : "/jamaah");
    }
  };

  const [packages, setPackages] = useState<any[]>([]);
  const [paymentSummaryData, setPaymentSummaryData] = useState<PaymentSummaryResponse | null>(null);

  const load = useCallback(async () => {
    try {
      const [resJamaah, resPackages, resPayments] = await Promise.all([
        fetch("/api/jamaah", { cache: "no-store" }),
        fetch("/api/packages", { cache: "no-store" }),
        fetch("/api/jamaah/payments-summary", { cache: "no-store" }).catch(() => null),
      ]);
      const jsonJamaah = await resJamaah.json();
      const jsonPackages = await resPackages.json();
      if (!resJamaah.ok) {
        setLoadError(jsonJamaah?.error || "Gagal memuat database jamaah");
        return;
      }
      setRows(jsonJamaah.data ?? []);
      if (resPackages.ok && Array.isArray(jsonPackages.data)) {
        setPackages(jsonPackages.data);
      }
      if (resPayments && resPayments.ok) {
        const jsonPayments = await resPayments.json();
        setPaymentSummaryData(jsonPayments);
      }
      setLoadError("");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Gagal memuat database jamaah");
    } finally {
      setIsLoading(false);
    }
  }, []);

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Group Mapping: Group Name -> JamaahRow[]
  const groupMap = useMemo(() => {
    const map = new Map<string, JamaahRow[]>();
    for (const r of rows) {
      const deps = r.departureNames.length > 0 ? r.departureNames : ["Belum Masuk Paket Keberangkatan"];
      for (const d of deps) {
        if (!map.has(d)) map.set(d, []);
        map.get(d)!.push(r);
      }
    }
    return map;
  }, [rows]);

  const groupNames = useMemo(() => {
    return Array.from(groupMap.keys()).sort((a, b) => {
      // Keep "Belum Masuk Paket" at the end
      if (a.includes("Belum")) return 1;
      if (b.includes("Belum")) return -1;
      return a.localeCompare(b);
    });
  }, [groupMap]);

  // React to URL ?grup= parameter changes (e.g. clicking sidebar Group links)
  useEffect(() => {
    if (grupParam) {
      let raw = String(grupParam).replace(/\+/g, " ");
      try {
        raw = decodeURIComponent(raw);
      } catch {}
      const decoded = raw.trim().toLowerCase();

      // Match exact or fuzzy against available group names
      const matched =
        groupNames.find((gn) => {
          const l = gn.toLowerCase().trim();
          return l === decoded || l.includes(decoded) || decoded.includes(l);
        }) || raw;

      setSelectedGroup(matched);
      setViewMode("group");
    } else {
      // If no ?grup in URL, reset to show all groups
      setSelectedGroup(null);
    }
  }, [grupParam, groupNames]);

  // Proses dokumen per jamaah: disimpan di database (dulu hanya di browser staf).
  const [docProcessStatusMap, setDocProcessStatusMap] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/jamaah/process-status", { cache: "no-store" });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Gagal memuat proses dokumen");
        let server: Record<string, string> = json.data ?? {};
        // One-time move of choices that were only ever saved in this browser.
        let local: Record<string, string> = {};
        try {
          local = JSON.parse(localStorage.getItem(LEGACY_PROCESS_KEY) || "{}") ?? {};
        } catch {}
        const toMove = Object.entries(local)
          .filter(([id, status]) => !server[id] && UUID_RE.test(id) && (PROCESS_OPTIONS as readonly string[]).includes(status))
          .map(([jamaahId, status]) => ({ jamaahId, status }));
        let moved = true;
        if (toMove.length) {
          const up = await fetch("/api/jamaah/process-status", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ items: toMove }),
          });
          const upJson = await up.json().catch(() => null);
          moved = up.ok;
          if (up.ok && upJson?.data) server = upJson.data;
        }
        if (moved) {
          try {
            localStorage.removeItem(LEGACY_PROCESS_KEY);
          } catch {}
        }
        if (!cancelled) setDocProcessStatusMap(server);
      } catch (err) {
        if (!cancelled) setSaveError(err instanceof Error ? err.message : "Gagal memuat proses dokumen");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleDocProcessChange = async (jamaahId: string, status: string) => {
    const before = docProcessStatusMap[jamaahId];
    setDocProcessStatusMap((prev) => ({ ...prev, [jamaahId]: status }));
    try {
      const res = await fetch("/api/jamaah/process-status", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jamaahId, status }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || "Gagal menyimpan proses dokumen");
      setSaveError("");
    } catch (err) {
      setDocProcessStatusMap((prev) => {
        const next = { ...prev };
        if (before) next[jamaahId] = before;
        else delete next[jamaahId];
        return next;
      });
      setSaveError(err instanceof Error ? err.message : "Gagal menyimpan proses dokumen");
    }
  };

  // Petugas rombongan dan berkas grup per grup, dari database.
  const [groupData, setGroupData] = useState<Record<string, ServerGroupData>>({});
  const [isSavingLeaders, setIsSavingLeaders] = useState(false);
  const [isEditLeadersOpen, setIsEditLeadersOpen] = useState(false);
  const [leaderForm, setLeaderForm] = useState({
    tlName: "",
    tlPhone: "",
    muthawwifName: "",
    muthawwifPhone: "",
  });

  // Scoped Jamaah Rows based on selection or view
  const currentScopedRows = useMemo(() => {
    if (selectedGroup) {
      return groupMap.get(selectedGroup) ?? [];
    }
    return rows;
  }, [selectedGroup, groupMap, rows]);

  // Global and Scoped Status Counts
  const counts = useMemo(
    () =>
      Object.fromEntries(
        COMPLETENESS_STATUSES.map((s) => [
          s,
          currentScopedRows.filter((r) => r.completeness.status === s).length,
        ]),
      ),
    [currentScopedRows],
  );

  // Rekapan Status Dokumen & Paspor per Rombongan / Global
  const docProcessCounts = useMemo(() => {
    let melengkapi = 0;
    let prosesPaspor = 0;
    let punyaPaspor = 0;
    let dokumenLengkap = 0;

    for (const r of currentScopedRows) {
      const status =
        docProcessStatusMap[r.id] ||
        (r.completeness?.status === "Siap Masuk Manifest" || r.documentCount >= 7
          ? "Dokumen lengkap"
          : r.passportNumber && r.passportNumber.trim().length >= 5
          ? "Jamaah sudah memiliki paspor"
          : "Melengkapi dokumen");

      if (status === "Dokumen lengkap") dokumenLengkap++;
      else if (status === "Jamaah sudah memiliki paspor") punyaPaspor++;
      else if (status === "Proses pembuatan paspor") prosesPaspor++;
      else melengkapi++;
    }

    return {
      melengkapi,
      prosesPaspor,
      punyaPaspor,
      dokumenLengkap,
      total: currentScopedRows.length,
    };
  }, [currentScopedRows, docProcessStatusMap]);

  // Active Package Info for selected group
  const activePackage = useMemo(() => {
    if (!selectedGroup) return null;
    const s = selectedGroup.toLowerCase().trim();
    return (
      packages.find((p) => {
        const pName = String(p.name || "").toLowerCase().trim();
        return pName === s || s.includes(pName) || pName.includes(s);
      }) ?? null
    );
  }, [selectedGroup, packages]);

  // Scoped Payment Summary Stats per Selected Group or Global
  const scopedPaymentStats = useMemo<PaymentSummaryStats>(() => {
    if (!paymentSummaryData) {
      return {
        totalBookings: 0,
        totalPax: 0,
        totalBilled: 0,
        totalPaid: 0,
        totalOutstanding: 0,
        countLunas: 0,
        count50: 0,
        countDp: 0,
        countBelumBayar: 0,
        jamaahLunas: 0,
        jamaah50: 0,
        jamaahDp: 0,
        jamaahBelumBayar: 0,
      };
    }
    if (!selectedGroup) return paymentSummaryData.global;
    const s = selectedGroup.toLowerCase().trim();
    const byName = paymentSummaryData.byPackageName;
    const foundKey = Object.keys(byName).find(
      (k) => k.toLowerCase() === s || s.includes(k.toLowerCase()) || k.toLowerCase().includes(s),
    );
    if (foundKey && byName[foundKey]) return byName[foundKey];
    if (activePackage?.id && paymentSummaryData.byPackageId[activePackage.id]) {
      return paymentSummaryData.byPackageId[activePackage.id];
    }
    return paymentSummaryData.global;
  }, [paymentSummaryData, selectedGroup, activePackage]);

  // Total Jamaah Belum Lunas (Sisa tagihan > 0 atau status !== 'Lunas')
  const belumLunasCount = useMemo(() => {
    return currentScopedRows.filter((r) => {
      const pay = paymentSummaryData?.byJamaahId[r.id];
      if (!pay) return true;
      return pay.status !== "Lunas" || pay.remainingAmount > 0;
    }).length;
  }, [currentScopedRows, paymentSummaryData]);

  // Tour Leader & Muthawwif Info for selected group
  const currentLeaders = useMemo(() => {
    // No placeholder people: empty until staff fill them in.
    const defaults = {
      tlName: activePackage?.tourLeaderName || "",
      tlPhone: activePackage?.tourLeaderWhatsapp || "",
      muthawwifName: activePackage?.guideName || "",
      muthawwifPhone: activePackage?.guideWhatsapp || "",
    };

    const saved = selectedGroup ? groupData[selectedGroup]?.leaders : null;
    return saved ?? defaults;
  }, [selectedGroup, activePackage, groupData]);

  // Document Modals State & Storage (Tiket Domestik, Tiket Saudia, Roomlist 3 Kota)
  const [ticketModal, setTicketModal] = useState<{
    isOpen: boolean;
    type: "domestic" | "international";
  }>({ isOpen: false, type: "domestic" });

  const [roomlistModalOpen, setRoomlistModalOpen] = useState(false);

  const [uploadModal, setUploadModal] = useState<{
    isOpen: boolean;
    type: "domestic" | "international" | "roomlist";
  }>({ isOpen: false, type: "domestic" });

  // Load the selected group's leaders and documents. Leaders that were only ever saved
  // in this browser are moved to the database once, when the database has none yet.
  const activePackageId: string = activePackage?.id ? String(activePackage.id) : "";
  useEffect(() => {
    if (!selectedGroup) return;
    const group = selectedGroup;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/jamaah/group-data?group=${encodeURIComponent(group)}`, { cache: "no-store" });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Gagal memuat data grup");
        let data: ServerGroupData = json.data;
        const legacyKey = `${LEGACY_LEADERS_PREFIX}${group}`;
        let legacy: Partial<GroupLeadersForm> | null = null;
        try {
          legacy = JSON.parse(localStorage.getItem(legacyKey) || "null");
        } catch {}
        const hasLegacy = legacy && Object.values(legacy).some((v) => String(v ?? "").trim());
        if (!data.leaders && hasLegacy) {
          const up = await fetch("/api/jamaah/group-data", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ group, packageId: activePackageId || undefined, leaders: legacy }),
          });
          const upJson = await up.json().catch(() => null);
          if (up.ok && upJson?.data) data = upJson.data;
        }
        if (data.leaders || !hasLegacy) {
          try {
            localStorage.removeItem(legacyKey);
          } catch {}
        }
        if (!cancelled) setGroupData((prev) => ({ ...prev, [group]: data }));
      } catch (err) {
        if (!cancelled) setSaveError(err instanceof Error ? err.message : "Gagal memuat data grup");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedGroup, activePackageId]);

  const handleDocumentUploaded = (data: ServerGroupData) => {
    setGroupData((prev) => ({ ...prev, [data.group]: data }));
  };

  const docsGroupKey: string = selectedGroup || activePackage?.name || "default";
  const currentDocs = useMemo(() => {
    const base = baseDocsFor(docsGroupKey);
    const saved = groupData[docsGroupKey]?.documents ?? {};
    const fileUrl = (type: string) =>
      `/api/jamaah/group-data/file?group=${encodeURIComponent(docsGroupKey)}&type=${type}`;
    const asTicket = (type: "domestic" | "international", fallback: TicketDocument): TicketDocument => {
      const d = saved[type];
      return d
        ? { ...fallback, hasTicket: true, fileName: d.fileName, fileUrl: fileUrl(type), uploadedAt: d.uploadedAt }
        : fallback;
    };
    const room = saved.roomlist;
    return {
      domestic: asTicket("domestic", base.domestic),
      international: asTicket("international", base.international),
      roomlist: room
        ? { ...base.roomlist, hasRoomlist: true, fileName: room.fileName, fileUrl: fileUrl("roomlist"), uploadedAt: room.uploadedAt }
        : base.roomlist,
    };
  }, [docsGroupKey, groupData]);

  // Filtered Jamaah Rows
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return currentScopedRows.filter((r) => {
      if (statusFilter && r.completeness.status !== statusFilter) return false;
      if (processFilter) {
        const pStatus =
          docProcessStatusMap[r.id] ||
          (r.completeness?.status === "Siap Masuk Manifest" || r.documentCount >= 7
            ? "Dokumen lengkap"
            : r.passportNumber && r.passportNumber.trim().length >= 5
            ? "Jamaah sudah memiliki paspor"
            : "Melengkapi dokumen");
        if (pStatus !== processFilter) return false;
      }
      if (paymentFilter) {
        if (paymentFilter === "Belum Lunas") {
          const pay = paymentSummaryData?.byJamaahId[r.id];
          const isLunas = pay?.status === "Lunas" && pay?.remainingAmount === 0;
          if (isLunas) return false;
        } else {
          const payStatus = paymentSummaryData?.byJamaahId[r.id]?.status || "Belum Bayar";
          if (payStatus !== paymentFilter) return false;
        }
      }
      if (!q) return true;
      return (
        r.fullName.toLowerCase().includes(q) ||
        r.nik.includes(q) ||
        r.passportNumber.toLowerCase().includes(q) ||
        r.phone.includes(q) ||
        r.departureNames.some((n) => n.toLowerCase().includes(q))
      );
    });
  }, [currentScopedRows, query, statusFilter, processFilter, paymentFilter, docProcessStatusMap, paymentSummaryData]);

  const openEditLeaders = () => {
    setLeaderForm({
      tlName: currentLeaders?.tlName || "",
      tlPhone: currentLeaders?.tlPhone || "",
      muthawwifName: currentLeaders?.muthawwifName || "",
      muthawwifPhone: currentLeaders?.muthawwifPhone || "",
    });
    setIsEditLeadersOpen(true);
  };

  const handleSaveLeaders = async () => {
    if (!selectedGroup || isSavingLeaders) return;
    setIsSavingLeaders(true);
    try {
      const res = await fetch("/api/jamaah/group-data", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ group: selectedGroup, packageId: activePackageId || undefined, leaders: leaderForm }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || "Gagal menyimpan petugas");
      setGroupData((prev) => ({ ...prev, [selectedGroup]: json.data }));
      setSaveError("");
      setIsEditLeadersOpen(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Gagal menyimpan petugas");
    } finally {
      setIsSavingLeaders(false);
    }
  };

  if (isLoading) {
    return (
      <div className="rounded-xl border border-stone-200/70 bg-white p-10 text-center">
        <p className="text-xs font-medium text-stone-500">Memuat database jamaah…</p>
      </div>
    );
  }

  // ── Helpers for the overview rows (one row per departure group) ──
  const packageFor = (name: string) => {
    const s = name.toLowerCase().trim();
    return (
      packages.find((p) => {
        const pName = String(p.name || "").toLowerCase().trim();
        return pName === s || s.includes(pName) || pName.includes(s);
      }) ?? null
    );
  };
  const statsFor = (name: string): PaymentSummaryStats | null => {
    if (!paymentSummaryData) return null;
    const s = name.toLowerCase().trim();
    const key = Object.keys(paymentSummaryData.byPackageName).find(
      (k) => k.toLowerCase() === s || s.includes(k.toLowerCase()) || k.toLowerCase().includes(s),
    );
    if (key) return paymentSummaryData.byPackageName[key];
    const pkg = packageFor(name);
    return pkg?.id ? paymentSummaryData.byPackageId[pkg.id] ?? null : null;
  };
  const paymentCountsOf = (list: JamaahRow[]) => {
    const c = { Lunas: 0, "Sudah 50%": 0, DP: 0, "Belum Bayar": 0 } as Record<string, number>;
    for (const r of list) {
      const st = paymentSummaryData?.byJamaahId[r.id]?.status || "Belum Bayar";
      c[st in c ? st : "Belum Bayar"] += 1;
    }
    return c;
  };
  const filtersActive = Boolean(statusFilter || processFilter || paymentFilter || query.trim());
  const resetFilters = () => {
    setStatusFilter("");
    setProcessFilter("");
    setPaymentFilter("");
    setQuery("");
  };

  const PAY_SEGMENTS: Array<{ key: "Lunas" | "Sudah 50%" | "DP" | "Belum Bayar"; label: string; fill: string }> = [
    { key: "Lunas", label: "Lunas", fill: "bg-brand-pink" },
    { key: "Sudah 50%", label: "Sudah 50%", fill: "bg-pink-300" },
    { key: "DP", label: "DP", fill: "bg-pink-200" },
    { key: "Belum Bayar", label: "Belum bayar", fill: "bg-stone-200" },
  ];

  const tripLine = (pkg: any) =>
    [
      pkg?.departureDate || pkg?.returnDate ? formatDateRange(pkg?.departureDate, pkg?.returnDate, null) : "",
      pkg?.duration || "",
      pkg?.startPoint || "",
    ]
      .filter(Boolean)
      .join(" · ");

  // ── Shared pieces ──
  const searchBox = (placeholder: string) => (
    <div className="relative w-full sm:w-72">
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" strokeWidth={1.5} />
      <input
        type="search"
        placeholder={placeholder}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="h-9 w-full rounded-lg border border-stone-200 bg-white pl-9 pr-3 text-[13px] text-brand-cocoa outline-none transition placeholder:text-stone-400 focus:border-brand-pink"
      />
    </div>
  );

  const addButton = (
    <Link
      href="/jamaah/baru"
      className="inline-flex h-9 flex-none items-center gap-1.5 rounded-lg bg-brand-pink px-4 text-[13px] font-semibold text-white transition hover:bg-brand-pinkHover"
    >
      <Plus className="h-4 w-4" strokeWidth={2} />
      Tambah jamaah
    </Link>
  );

  const filterSelect = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    options: Array<{ value: string; label: string }>,
  ) => (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`h-9 rounded-lg border bg-white px-2.5 text-[13px] outline-none transition focus:border-brand-pink ${
        value ? "border-brand-pink text-brand-cocoa" : "border-stone-200 text-stone-600"
      }`}
    >
      <option value="">{label}: semua</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );

  const listToolbar = (placeholder: string) => (
    <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        {searchBox(placeholder)}
        {filterSelect(
          "Proses dokumen",
          processFilter,
          setProcessFilter,
          PROCESS_OPTIONS.map((o) => ({ value: o, label: o })),
        )}
        {filterSelect(
          "Kelengkapan",
          statusFilter,
          (v) => setStatusFilter(v as CompletenessStatus | ""),
          COMPLETENESS_STATUSES.map((s) => ({ value: s, label: `${s} (${counts[s] ?? 0})` })),
        )}
        {filterSelect("Pembayaran", paymentFilter, setPaymentFilter, [
          { value: "Belum Lunas", label: "Belum lunas" },
          { value: "Lunas", label: "Lunas" },
          { value: "Sudah 50%", label: "Sudah 50%" },
          { value: "DP", label: "DP" },
          { value: "Belum Bayar", label: "Belum bayar" },
        ])}
      </div>
      <div className="flex items-center gap-3 text-xs font-medium text-stone-500">
        <span className="tabular-nums">
          {filtered.length} dari {currentScopedRows.length} jamaah
        </span>
        {filtersActive ? (
          <button type="button" onClick={resetFilters} className="font-medium text-brand-pink hover:underline">
            Hapus filter
          </button>
        ) : null}
      </div>
    </div>
  );

  // One container split by hairlines: the group's (or all groups') headline figures.
  const summaryPanel = (stats: PaymentSummaryStats, list: JamaahRow[], seat: number | null) => {
    const payCounts = paymentCountsOf(list);
    const notPaid = list.length - payCounts.Lunas;
    const ready = list.filter((r) => r.completeness.status === "Siap Masuk Manifest").length;
    const total = list.length || 1;
    return (
      <section className="rounded-xl border border-stone-200/80 bg-white" aria-label="Ringkasan">
        <div className="grid grid-cols-1 divide-stone-100 sm:grid-cols-2 lg:grid-cols-4 lg:divide-x">
          <div className="p-4">
            <p className="text-xs font-medium text-stone-500">Jamaah</p>
            <p className="mt-1.5 whitespace-nowrap text-xl font-semibold tabular-nums tracking-tight text-brand-cocoa sm:text-[22px]">
              {list.length}
              {seat ? <span className="text-[13px] font-medium text-stone-400"> /{seat} seat</span> : null}
            </p>
            <p className="mt-0.5 text-xs text-stone-500">
              {seat == null
                ? selectedGroup
                  ? "Kuota belum diatur di paket"
                  : `Di ${groupNames.filter((g) => !g.includes("Belum")).length} grup keberangkatan`
                : seat - list.length > 0 ? `Sisa ${seat - list.length} seat` : "Seat penuh"}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs font-medium text-stone-500">Dana terkumpul</p>
            <p className="mt-1.5 whitespace-nowrap text-xl font-semibold tabular-nums tracking-tight text-brand-cocoa sm:text-[22px]">{formatIDR(stats.totalPaid)}</p>
            <p className="mt-0.5 text-xs text-stone-500">dari tagihan {formatIDR(stats.totalBilled)}</p>
          </div>
          <div className="border-t border-stone-100 p-4 sm:border-t-0 lg:border-t-0">
            <p className="text-xs font-medium text-stone-500">Sisa tagihan</p>
            <p className="mt-1.5 whitespace-nowrap text-xl font-semibold tabular-nums tracking-tight text-brand-cocoa sm:text-[22px]">{formatIDR(stats.totalOutstanding)}</p>
            <button
              type="button"
              onClick={() => setPaymentDetailModal({ isOpen: true, status: "Belum Lunas" })}
              className="mt-0.5 text-xs font-medium text-brand-pink hover:underline"
            >
              {notPaid} jamaah belum lunas
            </button>
          </div>
          <div className="border-t border-stone-100 p-4 sm:border-t-0 lg:border-t-0">
            <p className="text-xs font-medium text-stone-500">Siap masuk manifest</p>
            <p className="mt-1.5 whitespace-nowrap text-xl font-semibold tabular-nums tracking-tight text-brand-cocoa sm:text-[22px]">
              {ready}
              <span className="text-[13px] font-medium text-stone-400"> /{list.length}</span>
            </p>
            <Link href="/manifest" className="mt-0.5 inline-block text-xs font-medium text-brand-pink hover:underline">
              Buka manifest
            </Link>
          </div>
        </div>

        {/* Payment progress: one bar of the jamaah by payment state; each legend item opens its list. */}
        <div className="border-t border-stone-100 px-4 py-3">
          <div className="flex h-2 w-full overflow-hidden rounded-full bg-stone-100" aria-hidden="true">
            {PAY_SEGMENTS.map((seg) =>
              payCounts[seg.key] > 0 ? (
                <span
                  key={seg.key}
                  className={`${seg.fill} h-full border-r-2 border-white last:border-r-0`}
                  style={{ width: `${(payCounts[seg.key] / total) * 100}%` }}
                />
              ) : null,
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
            {PAY_SEGMENTS.map((seg) => (
              <button
                key={seg.key}
                type="button"
                onClick={() => setPaymentDetailModal({ isOpen: true, status: seg.key })}
                className="inline-flex items-center gap-1.5 text-xs text-stone-600 hover:text-brand-cocoa"
              >
                <span className={`h-2 w-2 rounded-full ${seg.fill}`} />
                {seg.label}
                <span className="tabular-nums font-medium text-brand-cocoa">{payCounts[seg.key]}</span>
              </button>
            ))}
            <span className="ml-auto hidden items-center gap-3 text-xs sm:inline-flex">
              <Link href="/pembayaran/rekap-grup" className="font-medium text-stone-600 hover:text-brand-cocoa">
                Rekap keuangan
              </Link>
              <Link href="/pembayaran" className="font-medium text-brand-pink hover:underline">
                Kasir & pembayaran
              </Link>
            </span>
          </div>
        </div>
      </section>
    );
  };

  const docAction = (
    label: string,
    has: boolean,
    detail: string,
    onView: () => void,
    onUpload: () => void,
  ) => (
    <div className="flex items-center justify-between gap-3 py-2">
      <div className="min-w-0">
        <p className="text-[13px] text-brand-cocoa">{label}</p>
        <p className="truncate text-xs text-stone-500">{has ? detail : "Belum diunggah"}</p>
      </div>
      <button
        type="button"
        onClick={has ? onView : onUpload}
        className="h-8 flex-none rounded-lg border border-stone-200 px-3 text-xs font-medium text-brand-cocoa transition hover:border-stone-300 hover:bg-stone-50"
      >
        {has ? "Lihat" : "Unggah"}
      </button>
    </div>
  );

  const fact = (label: string, value: string) => (
    <div className="min-w-0">
      <dt className="text-xs text-stone-500">{label}</dt>
      <dd className={`mt-0.5 truncate text-[13px] ${value ? "text-brand-cocoa" : "text-stone-400"}`} title={value || undefined}>
        {value || "—"}
      </dd>
    </div>
  );

  // ── Tabs: every group, one click away ──
  const tabs = (
    <div className="flex items-end justify-between gap-4 border-b border-stone-200">
      <nav className="-mb-px flex min-w-0 gap-5 overflow-x-auto" aria-label="Grup keberangkatan">
        {[{ name: null as string | null, label: "Semua grup", count: rows.length }, ...groupNames.map((g) => ({ name: g, label: g, count: groupMap.get(g)?.length ?? 0 }))].map(
          (t) => {
            const active = viewMode !== "flat" && selectedGroup === t.name;
            return (
              <button
                key={t.label}
                type="button"
                onClick={() => {
                  handleSelectGroup(t.name);
                  setViewMode("group");
                }}
                className={`flex flex-none items-center gap-1.5 whitespace-nowrap border-b-2 pb-2.5 pt-1 text-[13px] transition ${
                  active
                    ? "border-brand-pink font-semibold text-brand-cocoa"
                    : "border-transparent text-stone-500 hover:text-brand-cocoa"
                }`}
              >
                {t.label}
                <span className="tabular-nums text-xs text-stone-400">{t.count}</span>
              </button>
            );
          },
        )}
      </nav>
      <button
        type="button"
        onClick={() => {
          setViewMode(viewMode === "flat" ? "group" : "flat");
          handleSelectGroup(null);
        }}
        className={`mb-2 hidden h-8 flex-none items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition sm:inline-flex ${
          viewMode === "flat" ? "bg-brand-pinkSoft text-brand-cocoa" : "text-stone-500 hover:bg-stone-100"
        }`}
      >
        <List className="h-3.5 w-3.5" />
        {viewMode === "flat" ? "Kembali per grup" : "Semua jamaah dalam satu tabel"}
      </button>
    </div>
  );

  return (
    <div className="space-y-5 font-sans">
      {tabs}

      {saveError ? (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg bg-rose-50 px-4 py-2.5 text-[13px] text-rose-800">
          <span>{saveError}</span>
          <button type="button" onClick={() => setSaveError("")} className="font-medium hover:underline">
            Tutup
          </button>
        </div>
      ) : null}

      {/* ── All groups ── */}
      {viewMode === "group" && selectedGroup === null && (
        <>
          <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-brand-cocoa">Database jamaah</h2>
              <p className="mt-0.5 text-xs font-medium text-stone-500">
                {rows.length} jamaah di {groupNames.filter((g) => !g.includes("Belum")).length} grup keberangkatan
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              {searchBox("Cari nama, paspor, atau grup")}
              {addButton}
            </div>
          </header>

          {paymentSummaryData ? summaryPanel(paymentSummaryData.global, rows, null) : null}

          <section className="rounded-xl border border-stone-200/80 bg-white" aria-labelledby="daftar-grup">
            <div className="flex items-center justify-between px-4 pb-1 pt-4">
              <h3 id="daftar-grup" className="text-[15px] font-semibold text-brand-cocoa">
                Grup keberangkatan
              </h3>
              <span className="text-xs text-stone-500">Klik grup untuk membuka daftar jamaahnya</span>
            </div>
            <div className="overflow-x-auto px-4 pb-2">
              <table className="w-full min-w-[720px] text-left text-[13px]">
                <thead>
                  <tr className="text-xs text-stone-500">
                    <th className="py-2 pr-3 font-normal">Grup</th>
                    <th className="py-2 pr-3 font-normal">Berangkat</th>
                    <th className="py-2 pr-3 text-right font-normal">Jamaah</th>
                    <th className="py-2 pr-3 text-right font-normal">Lunas</th>
                    <th className="py-2 pr-3 text-right font-normal">Sisa tagihan</th>
                    <th className="py-2 pr-3 text-right font-normal">Siap manifest</th>
                    <th className="w-8 py-2" aria-label="Buka" />
                  </tr>
                </thead>
                <tbody>
                  {groupNames.map((gName) => {
                    const members = groupMap.get(gName) ?? [];
                    const q = query.trim().toLowerCase();
                    const hits = q
                      ? members.filter(
                          (m) =>
                            m.fullName.toLowerCase().includes(q) ||
                            m.passportNumber.toLowerCase().includes(q) ||
                            m.phone.includes(q),
                        ).length
                      : 0;
                    if (q && !hits && !gName.toLowerCase().includes(q)) return null;
                    const pkg = packageFor(gName);
                    const st = statsFor(gName);
                    const lunas = paymentCountsOf(members).Lunas;
                    const ready = members.filter((m) => m.completeness.status === "Siap Masuk Manifest").length;
                    const seat = pkg ? Number(pkg.targetPax) || null : null;
                    return (
                      <tr
                        key={gName}
                        onClick={() => handleSelectGroup(gName)}
                        className="cursor-pointer border-t border-stone-100 transition hover:bg-stone-50/70"
                      >
                        <td className="py-3 pr-3">
                          <button type="button" className="text-left font-semibold text-brand-cocoa hover:text-brand-pink">
                            {gName}
                          </button>
                          {q && hits ? <p className="text-xs text-brand-pink">{hits} jamaah cocok</p> : null}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-3 text-stone-600">{formatDate(pkg?.departureDate ?? null)}</td>
                        <td className="py-3 pr-3 text-right tabular-nums text-stone-800">
                          {members.length}
                          {seat ? <span className="text-stone-400"> /{seat}</span> : null}
                        </td>
                        <td className="py-3 pr-3 text-right tabular-nums text-stone-800">
                          {lunas}
                          <span className="text-stone-400"> /{members.length}</span>
                        </td>
                        <td className="py-3 pr-3 text-right tabular-nums text-stone-800">
                          {st ? formatIDR(st.totalOutstanding) : "—"}
                        </td>
                        <td className="py-3 pr-3 text-right tabular-nums text-stone-800">
                          {ready}
                          <span className="text-stone-400"> /{members.length}</span>
                        </td>
                        <td className="py-3 text-right text-stone-400">
                          <ChevronRight className="ml-auto h-4 w-4" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* ── One group ── */}
      {viewMode === "group" && selectedGroup !== null && (
        <>
          <header className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => handleSelectGroup(null)}
                className="inline-flex items-center gap-1 text-xs font-medium text-stone-500 hover:text-brand-cocoa"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Semua grup
              </button>
              <h2 className="mt-1 truncate text-xl font-semibold tracking-tight text-brand-cocoa">{selectedGroup}</h2>
              <p className="mt-0.5 text-xs font-medium text-stone-500">{tripLine(activePackage) || "Jadwal belum diisi di paket"}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {groupNames.length > 1 ? (
                <select
                  aria-label="Pindah grup"
                  value={selectedGroup}
                  onChange={(e) => handleSelectGroup(e.target.value)}
                  className="h-9 max-w-[260px] rounded-lg border border-stone-200 bg-white px-2.5 text-[13px] text-stone-600 outline-none focus:border-brand-pink lg:hidden"
                >
                  {groupNames.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              ) : null}
              {activePackage?.id ? (
                <Link
                  href={`/paket/${activePackage.id}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 text-[13px] font-medium text-brand-cocoa transition hover:border-stone-300 hover:bg-stone-50"
                >
                  Rincian paket
                  <ExternalLink className="h-3.5 w-3.5 text-stone-400" />
                </Link>
              ) : null}
              {addButton}
            </div>
          </header>

          {summaryPanel(scopedPaymentStats, currentScopedRows, activePackage ? Number(activePackage.targetPax) || null : null)}

          <section className="grid gap-4 rounded-xl border border-stone-200/80 bg-white p-4 lg:grid-cols-[1fr_340px]" aria-label="Info perjalanan">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-semibold text-brand-cocoa">Perjalanan & petugas</h3>
                <button type="button" onClick={openEditLeaders} className="text-xs font-medium text-brand-pink hover:underline">
                  Atur petugas
                </button>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
                {fact("Maskapai", String(activePackage?.airline || currentDocs.international.airline || ""))}
                {fact("Hotel Makkah", String(activePackage?.makkahHotel || ""))}
                {fact("Hotel Madinah", String(activePackage?.madinahHotel || ""))}
                {fact(
                  "Tour leader",
                  [currentLeaders.tlName, currentLeaders.tlPhone].filter(Boolean).join(" · "),
                )}
                {fact(
                  "Muthawwif",
                  [currentLeaders.muthawwifName, currentLeaders.muthawwifPhone].filter(Boolean).join(" · "),
                )}
                {fact("Titik kumpul", String(activePackage?.startPoint || ""))}
              </dl>
            </div>
            <div className="divide-y divide-stone-100 border-t border-stone-100 pt-2 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
              {docAction(
                "Tiket domestik",
                currentDocs.domestic.hasTicket,
                `${currentDocs.domestic.airline} · ${currentDocs.domestic.paxCount} pax`,
                () => setTicketModal({ isOpen: true, type: "domestic" }),
                () => setUploadModal({ isOpen: true, type: "domestic" }),
              )}
              {docAction(
                "Tiket internasional",
                currentDocs.international.hasTicket,
                `${String(currentDocs.international.airline).split("(")[0].trim()}${currentDocs.international.pnr ? ` · PNR ${currentDocs.international.pnr}` : ""}`,
                () => setTicketModal({ isOpen: true, type: "international" }),
                () => setUploadModal({ isOpen: true, type: "international" }),
              )}
              {docAction(
                "Roomlist hotel",
                currentDocs.roomlist.hasRoomlist,
                `${currentDocs.roomlist.paxCount} pax`,
                () => setRoomlistModalOpen(true),
                () => setUploadModal({ isOpen: true, type: "roomlist" }),
              )}
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-stone-200/80 bg-white p-4" aria-labelledby="daftar-jamaah">
            <h3 id="daftar-jamaah" className="text-[15px] font-semibold text-brand-cocoa">
              Daftar jamaah
            </h3>
            {loadError ? (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-[13px] text-rose-700">{loadError}</p>
            ) : null}
            {listToolbar("Cari dalam grup ini")}
            <JamaahTable
              items={filtered}
              resetKey={`${selectedGroup}|${query}|${statusFilter}|${processFilter}|${paymentFilter}`}
              showGroupColumn={false}
              processStatusMap={docProcessStatusMap}
              paymentStatusMap={paymentSummaryData?.byJamaahId}
              onProcessStatusChange={handleDocProcessChange}
            />
          </section>
        </>
      )}

      {/* ── Every jamaah in one table ── */}
      {viewMode === "flat" && (
        <section className="space-y-3 rounded-xl border border-stone-200/80 bg-white p-4" aria-labelledby="semua-jamaah">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 id="semua-jamaah" className="text-xl font-semibold tracking-tight text-brand-cocoa">
                Semua jamaah
              </h2>
              <p className="mt-0.5 text-xs font-medium text-stone-500">Seluruh profil jamaah dari semua grup.</p>
            </div>
            {addButton}
          </div>
          {listToolbar("Cari nama, NIK, paspor, atau grup")}
          <JamaahTable
            items={filtered}
            resetKey={`flat|${selectedGroup}|${query}|${statusFilter}|${processFilter}|${paymentFilter}`}
            showGroupColumn
            processStatusMap={docProcessStatusMap}
            paymentStatusMap={paymentSummaryData?.byJamaahId}
            onProcessStatusChange={handleDocProcessChange}
          />
        </section>
      )}

      {/* Modal: tour leader & muthawwif */}
      {isEditLeadersOpen && mounted && createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 font-sans"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsEditLeadersOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="atur-petugas"
            className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 id="atur-petugas" className="text-[15px] font-semibold text-brand-cocoa">
                Petugas rombongan
              </h3>
              <button
                type="button"
                onClick={() => setIsEditLeadersOpen(false)}
                aria-label="Tutup"
                className="grid h-8 w-8 place-items-center rounded-lg text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs font-medium text-stone-500">{selectedGroup}</p>
            <div className="grid grid-cols-1 gap-3 text-[13px] sm:grid-cols-2">
              {(
                [
                  ["tlName", "Nama tour leader"],
                  ["tlPhone", "WhatsApp tour leader"],
                  ["muthawwifName", "Nama muthawwif"],
                  ["muthawwifPhone", "WhatsApp muthawwif"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="block">
                  <span className="mb-1 block text-xs text-stone-500">{label}</span>
                  <input
                    type={key.endsWith("Phone") ? "tel" : "text"}
                    value={leaderForm[key]}
                    onChange={(e) => setLeaderForm({ ...leaderForm, [key]: e.target.value })}
                    className="h-9 w-full rounded-lg border border-stone-200 px-3 text-brand-cocoa outline-none focus:border-brand-pink"
                  />
                </label>
              ))}
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsEditLeadersOpen(false)}
                className="h-9 rounded-lg border border-stone-200 px-4 text-[13px] font-medium text-stone-600 hover:bg-stone-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveLeaders}
                disabled={isSavingLeaders}
                className="h-9 rounded-lg bg-brand-pink px-4 text-[13px] font-semibold text-white hover:bg-brand-pinkHover disabled:opacity-60"
              >
                {isSavingLeaders ? "Menyimpan…" : "Simpan"}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── Document Modals: Detail Tiket, Detail Roomlist, Upload Dokumen ── */}
      <ModalDetailTiket
        isOpen={ticketModal.isOpen}
        onClose={() => setTicketModal((prev) => ({ ...prev, isOpen: false }))}
        type={ticketModal.type}
        data={ticketModal.type === "domestic" ? currentDocs.domestic : currentDocs.international}
        groupName={selectedGroup || activePackage?.name || ""}
        onOpenUpload={() => setUploadModal({ isOpen: true, type: ticketModal.type })}
      />

      <ModalDetailRoomlist
        isOpen={roomlistModalOpen}
        onClose={() => setRoomlistModalOpen(false)}
        data={currentDocs.roomlist}
        groupName={selectedGroup || activePackage?.name || ""}
        onOpenUpload={() => setUploadModal({ isOpen: true, type: "roomlist" })}
      />

      <ModalUploadDokumen
        isOpen={uploadModal.isOpen}
        onClose={() => setUploadModal((prev) => ({ ...prev, isOpen: false }))}
        type={uploadModal.type}
        groupName={selectedGroup || activePackage?.name || ""}
        onSuccess={handleDocumentUploaded}
      />

      {/* ── Payment Detail Modal (Daftar Nama Jamaah Lunas, 50%, DP) ── */}
      <ModalDetailJamaahPembayaran
        isOpen={paymentDetailModal.isOpen}
        onClose={() => setPaymentDetailModal((prev) => ({ ...prev, isOpen: false }))}
        status={paymentDetailModal.status}
        groupName={selectedGroup}
        items={currentScopedRows}
        paymentSummaryData={paymentSummaryData}
        onFilterTable={(st) => setPaymentFilter(st)}
      />
    </div>
  );
}
