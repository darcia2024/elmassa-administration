"use client";

import React, { useState, useMemo, useEffect } from "react";
import { createPortal } from "react-dom";
import { Download, Search, X } from "lucide-react";
import roomlistData from "@/lib/roomlist-04nov.json";

export type TicketDocument = {
  hasTicket: boolean;
  airline: string;
  flightNo: string;
  route: string;
  departureDate: string;
  returnDate?: string;
  pnr?: string;
  paxCount: number;
  fileName: string;
  fileUrl: string;
  uploadedAt: string;
  passengers: Array<{
    no: number;
    name: string;
    gender: string;
    ticketNo?: string;
    pnr?: string;
    route?: string;
  }>;
};

export type RoomlistDocument = {
  hasRoomlist: boolean;
  fileName: string;
  fileUrl: string;
  paxCount: number;
  uploadedAt: string;
  hotelJakarta: string;
  hotelMadinah: string;
  hotelMakkah: string;
};

// 36 Passengers from SV & Garuda tickets
export const DEFAULT_PASSENGERS_04NOV = [
  { no: 1, name: "MAIDAH MASDAR ABDULLAH", gender: "F", pnr: "7QO8KT", ticketNo: "126-214919981" },
  { no: 2, name: "SHAFIYA AIZARISTA (CHILD)", gender: "F", pnr: "7QO8KT", ticketNo: "126-214919982" },
  { no: 3, name: "FITRIYANTI ALIKAN", gender: "F", pnr: "7QO8KT", ticketNo: "126-214919987" },
  { no: 4, name: "OLIVIANI LAJUNA AULIA", gender: "F", pnr: "7QO8KT", ticketNo: "126-214919988" },
  { no: 5, name: "FATMAWATI YAHI BANDARUSIN", gender: "F", pnr: "7QO8KT", ticketNo: "126-214919985" },
  { no: 6, name: "NAZIRIN SAIDI BASRI", gender: "M", pnr: "7QO8KT", ticketNo: "126-214919979" },
  { no: 7, name: "HATIJAH DULAMAN BUJANG", gender: "F", pnr: "7QO8KT", ticketNo: "126-214919992" },
  { no: 8, name: "SARI DAMAYANTI", gender: "F", pnr: "7QO8KT", ticketNo: "126-214919993" },
  { no: 9, name: "SECH ERWAN", gender: "M", pnr: "7QO8KT", ticketNo: "126-214919983" },
  { no: 10, name: "SITI HARTINA", gender: "F", pnr: "7QO8KT", ticketNo: "126-214919994" },
  { no: 11, name: "SITI NOR HIDAYATI", gender: "F", pnr: "7QO8KT", ticketNo: "126-214919995" },
  { no: 12, name: "ERWIN HOLIDI", gender: "M", pnr: "7QO8KT", ticketNo: "126-214920012" },
  { no: 13, name: "SUSILAWATI ISMAIL", gender: "F", pnr: "7QO8KT", ticketNo: "126-214920013" },
  { no: 14, name: "RUAINI JALIL", gender: "F", pnr: "7QO8KT", ticketNo: "126-214920014" },
  { no: 15, name: "RUSDIYATI KAMILAN", gender: "F", pnr: "7QO8KT", ticketNo: "126-214920015" },
  { no: 16, name: "TALIP IDRIS KASIM", gender: "M", pnr: "7QO8KT", ticketNo: "126-214920016" },
  { no: 17, name: "MOHAMMAD KUSDARYANTO", gender: "M", pnr: "7QO8KT", ticketNo: "126-214920017" },
  { no: 18, name: "ASPA LISTINA", gender: "F", pnr: "7QO8KT", ticketNo: "126-214920019" },
  { no: 19, name: "OKTA LUSIANTI", gender: "F", pnr: "7QO8KT", ticketNo: "126-214920020" },
  { no: 20, name: "ERITA MAISARI", gender: "F", pnr: "7QO8KT", ticketNo: "126-214920021" },
  { no: 21, name: "SITTI AISYA MAKKIAH", gender: "F", pnr: "7QO8KT", ticketNo: "126-214919990" },
  { no: 22, name: "WIHASTUTI MANIJO", gender: "F", pnr: "7QO8KT", ticketNo: "126-214920022" },
  { no: 23, name: "WARSUMI MARTADI", gender: "F", pnr: "7QO8KT", ticketNo: "126-214920023" },
  { no: 24, name: "ELIS OKTAPIANI", gender: "F", pnr: "7QO8KT", ticketNo: "126-214920018" },
  { no: 25, name: "MOHAMMAD ILHAM PANE", gender: "M", pnr: "7QO8KT", ticketNo: "126-214920024" },
  { no: 26, name: "WIWIT PARDANA", gender: "F", pnr: "7QO8KT", ticketNo: "126-214920025" },
  { no: 27, name: "ZAINURI IBRAHIM RANI", gender: "F", pnr: "7QO8KT", ticketNo: "126-214920026" },
  { no: 28, name: "RUBIANI RIBUT", gender: "F", pnr: "7QO8KT", ticketNo: "126-214919980" },
  { no: 29, name: "VERRY MUKMIN ROMLI", gender: "M", pnr: "7QO8KT", ticketNo: "126-214920027" },
  { no: 30, name: "DEVI ROPIANI", gender: "F", pnr: "7QO8KT", ticketNo: "126-214919981" },
  { no: 31, name: "NENENG SAGITA", gender: "F", pnr: "7QO8KT", ticketNo: "126-214920028" },
  { no: 32, name: "SUMARI SAGIAN SAMIN", gender: "F", pnr: "7QO8KT", ticketNo: "126-214920029" },
  { no: 33, name: "ETI SARASWATI", gender: "F", pnr: "7QO8KT", ticketNo: "126-214920030" },
  { no: 34, name: "MUSTIKA SARI", gender: "F", pnr: "7QO8KT", ticketNo: "126-214920031" },
  { no: 35, name: "KEIZA ORYZA SATIVA", gender: "F", pnr: "7QO8KT", ticketNo: "126-214919991" },
  { no: 36, name: "ELMI SOLKAN", gender: "F", pnr: "7QO8KT", ticketNo: "126-214920032" },
];

export const DEFAULT_DOMESTIC_04NOV: TicketDocument = {
  hasTicket: true,
  airline: "Garuda Indonesia",
  flightNo: "GA-137 (Feeder Domestik PP)",
  route: "Pangkal Pinang (PGK) ⇄ Jakarta Soekarno-Hatta (CGK)",
  departureDate: "03 November 2026",
  returnDate: "13 November 2026",
  paxCount: 36,
  fileName: "PGK-CGK 3 NOV 2026 GARUDA 36 PAX.pdf",
  fileUrl: "/uploads/documents/tiket-domestik-garuda-03nov2026.pdf",
  uploadedAt: "22 Okt 2026",
  passengers: DEFAULT_PASSENGERS_04NOV,
};

export const DEFAULT_INTERNATIONAL_04NOV: TicketDocument = {
  hasTicket: true,
  airline: "Saudia Airlines (Saudi Arabian Airlines)",
  flightNo: "SV 817 (Pergi) / SV 826 (Pulang)",
  route: "Jakarta (CGK) ⇄ Jeddah (JED) Non-stop Direct",
  departureDate: "04 November 2026, 10:00 WIB (T3 CGK)",
  returnDate: "12 November 2026, 09:05 KSA (T1 JED)",
  pnr: "7QO8KT",
  paxCount: 36,
  fileName: "HASIL INSERTNAME SV 04 NOV 2026 PNR 7QO8KT.pdf",
  fileUrl: "/uploads/documents/tiket-internasional-saudia-04nov2026.pdf",
  uploadedAt: "22 Okt 2026",
  passengers: DEFAULT_PASSENGERS_04NOV,
};

export const DEFAULT_ROOMLIST_04NOV: RoomlistDocument = {
  hasRoomlist: true,
  fileName: "ROOMLIST 4 NOVEMBER REVISI.xlsx",
  fileUrl: "/uploads/documents/roomlist-04nov2026-revisi.xlsx",
  paxCount: 40,
  uploadedAt: "22 Okt 2026",
  hotelJakarta: "FM7 Resort Hotel Bandara CGK (Transit)",
  hotelMadinah: "Hotel Daar El Naeem / Frontel Madinah ⭐4",
  hotelMakkah: "Grand Al Massa Hotel Makkah ⭐4",
};

/**
 * Shared frame for every modal on the Database Jamaah screen: one white panel, a plain
 * header (title, one grey line, close), a scrolling body and an optional footer.
 */
export function ModalShell({
  isOpen,
  onClose,
  title,
  subtitle,
  width = "max-w-4xl",
  children,
  footer,
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: React.ReactNode;
  width?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-3 font-sans sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`flex max-h-[90vh] w-full ${width} flex-col overflow-hidden rounded-xl bg-white shadow-xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-5 pb-3 pt-4">
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold tracking-tight text-brand-cocoa">{title}</h3>
            {subtitle ? <div className="mt-0.5 text-xs font-medium text-stone-500">{subtitle}</div> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="grid h-8 w-8 flex-none place-items-center rounded-lg text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">{children}</div>
        {footer ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 px-5 py-3">{footer}</div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

/** A label over its value; a missing value is a grey dash, never a guess. */
function Fact({ label, value }: { label: string; value?: string | number | null }) {
  const v = value === 0 ? "0" : String(value ?? "").trim();
  return (
    <div className="min-w-0">
      <dt className="text-xs text-stone-500">{label}</dt>
      <dd className={`mt-0.5 text-[13px] ${v ? "text-brand-cocoa" : "text-stone-400"}`} title={v || undefined}>
        {v || "—"}
      </dd>
    </div>
  );
}

function Tabs<T extends string>({
  value,
  onChange,
  items,
}: {
  value: T;
  onChange: (v: T) => void;
  items: Array<{ value: T; label: string }>;
}) {
  return (
    <div className="flex gap-5 overflow-x-auto border-b border-stone-200">
      {items.map((t) => (
        <button
          key={t.value}
          type="button"
          onClick={() => onChange(t.value)}
          className={`-mb-px flex-none whitespace-nowrap border-b-2 pb-2 text-[13px] transition ${
            value === t.value
              ? "border-brand-pink font-semibold text-brand-cocoa"
              : "border-transparent text-stone-500 hover:text-brand-cocoa"
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

function SearchField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative w-full sm:w-72">
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" strokeWidth={1.5} />
      <input
        type="search"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full rounded-lg border border-stone-200 bg-white pl-9 pr-3 text-[13px] text-brand-cocoa outline-none placeholder:text-stone-400 focus:border-brand-pink"
      />
    </div>
  );
}

const genderLabel = (g?: string) => (g === "F" || g === "P" ? "Wanita" : g === "M" || g === "L" ? "Pria" : "—");

const ghostButton =
  "inline-flex h-9 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 text-[13px] font-medium text-brand-cocoa transition hover:border-stone-300 hover:bg-stone-50";

/**
 * Modal Detail Tiket (Domestik / Internasional). Shows only what the ticket file holds:
 * a missing e-ticket number or PNR is a dash, never a generated one.
 */
export function ModalDetailTiket({
  isOpen,
  onClose,
  type,
  data,
  groupName,
  onOpenUpload,
}: {
  isOpen: boolean;
  onClose: () => void;
  type: "domestic" | "international";
  data: TicketDocument;
  groupName?: string;
  onOpenUpload?: () => void;
}) {
  const passengers = data?.passengers ?? [];
  // No tab chosen yet: open on the passenger list when the ticket has one.
  const [tab, setTab] = useState<"passengers" | "file" | null>(null);
  const [search, setSearch] = useState("");

  const q = search.trim().toLowerCase();
  const filteredPax = passengers.filter(
    (p) =>
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.pnr ?? "").toLowerCase().includes(q) ||
      (p.ticketNo ?? "").toLowerCase().includes(q),
  );
  const title = type === "domestic" ? "Tiket domestik" : "Tiket internasional";
  const activeTab: "passengers" | "file" = passengers.length ? (tab ?? "passengers") : "file";

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle={[groupName, data?.airline].filter(Boolean).join(" · ") || undefined}
      footer={
        <>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenUpload?.();
            }}
            className="text-[13px] font-medium text-stone-600 hover:text-brand-cocoa"
          >
            Ganti berkas tiket
          </button>
          <div className="flex items-center gap-2">
            {data?.fileUrl ? (
              <a href={data.fileUrl} download={data.fileName} className={ghostButton}>
                <Download className="h-4 w-4 text-stone-400" />
                Unduh berkas
              </a>
            ) : null}
            <button type="button" onClick={onClose} className="h-9 rounded-lg bg-brand-pink px-4 text-[13px] font-semibold text-white hover:bg-brand-pinkHover">
              Tutup
            </button>
          </div>
        </>
      }
    >
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-lg bg-stone-50 p-4 sm:grid-cols-3">
        <Fact label="Penerbangan" value={data?.flightNo} />
        <Fact label="Rute" value={data?.route} />
        <Fact label="PNR" value={data?.pnr} />
        <Fact label="Berangkat" value={data?.departureDate} />
        <Fact label="Pulang" value={data?.returnDate} />
        <Fact label="Penumpang" value={data?.paxCount ? `${data.paxCount} orang` : ""} />
      </dl>

      <div className="mt-5">
        <Tabs
          value={activeTab}
          onChange={setTab}
          items={[
            ...(passengers.length ? [{ value: "passengers" as const, label: `Penumpang (${passengers.length})` }] : []),
            { value: "file" as const, label: "Berkas asli" },
          ]}
        />
      </div>

      {activeTab === "passengers" ? (
        <div className="mt-4 space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <SearchField value={search} onChange={setSearch} placeholder="Cari nama, e-tiket, atau PNR" />
            <span className="text-[13px] tabular-nums text-stone-500">
              {filteredPax.length} dari {passengers.length} penumpang
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-[13px]">
              <thead>
                <tr className="text-xs text-stone-500">
                  <th className="w-10 py-2 pr-3 text-right font-normal">No</th>
                  <th className="py-2 pr-3 font-normal">Nama penumpang</th>
                  <th className="py-2 pr-3 font-normal">Gender</th>
                  <th className="py-2 pr-3 font-normal">No. e-tiket</th>
                  <th className="py-2 font-normal">PNR</th>
                </tr>
              </thead>
              <tbody>
                {filteredPax.map((p, idx) => (
                  <tr key={`${p.no}-${p.name}`} className="border-t border-stone-100">
                    <td className="py-2.5 pr-3 text-right tabular-nums text-stone-400">{p.no || idx + 1}</td>
                    <td className="py-2.5 pr-3 font-medium text-brand-cocoa">{p.name}</td>
                    <td className="py-2.5 pr-3 text-stone-600">{genderLabel(p.gender)}</td>
                    <td className="py-2.5 pr-3 tabular-nums text-stone-700">{p.ticketNo || <span className="text-stone-400">—</span>}</td>
                    <td className="py-2.5 tabular-nums text-stone-700">{p.pnr || data?.pnr || <span className="text-stone-400">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : data?.fileUrl ? (
        <div className="mt-4 overflow-hidden rounded-lg border border-stone-200">
          <iframe src={`${data.fileUrl}#toolbar=1`} className="h-[60vh] min-h-[420px] w-full border-0" title={data.fileName || title} />
        </div>
      ) : (
        <div className="mt-4 rounded-lg bg-stone-50 px-6 py-10 text-center">
          <p className="text-[13px] font-medium text-brand-cocoa">Berkas tiket belum diunggah</p>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenUpload?.();
            }}
            className="mt-3 text-[13px] font-medium text-brand-pink hover:underline"
          >
            Unggah berkas tiket
          </button>
        </div>
      )}
    </ModalShell>
  );
}

/**
 * Modal Detail Roomlist. The room-by-room list exists only for the 04 November group
 * (lib/roomlist-04nov.json, Madinah and Makkah). Other groups show their uploaded file;
 * nothing is generated.
 */
export function ModalDetailRoomlist({
  isOpen,
  onClose,
  data,
  groupName,
  onOpenUpload,
}: {
  isOpen: boolean;
  onClose: () => void;
  data: RoomlistDocument;
  groupName?: string;
  onOpenUpload?: () => void;
}) {
  const [city, setCity] = useState<"madinah" | "mekkah">("madinah");
  const [search, setSearch] = useState("");

  const hasRoomRows = /04\s*NOVEMBER\s*2026/i.test(groupName || "") && data?.fileName === DEFAULT_ROOMLIST_04NOV.fileName;
  const rows = useMemo(
    () => (hasRoomRows ? ((city === "madinah" ? roomlistData?.madinah : roomlistData?.mekkah) ?? []) : []),
    [hasRoomRows, city],
  );
  const q = search.trim().toLowerCase();
  const filtered = rows.filter(
    (r: { nama?: string; tipeKamar?: string; nomorKamar?: string }) =>
      !q ||
      String(r.nama || "").toLowerCase().includes(q) ||
      String(r.tipeKamar || "").toLowerCase().includes(q) ||
      String(r.nomorKamar || "").toLowerCase().includes(q),
  );

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Roomlist hotel"
      subtitle={[groupName, data?.fileName].filter(Boolean).join(" · ") || undefined}
      footer={
        <>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenUpload?.();
            }}
            className="text-[13px] font-medium text-stone-600 hover:text-brand-cocoa"
          >
            Ganti berkas roomlist
          </button>
          <div className="flex items-center gap-2">
            {data?.fileUrl ? (
              <a href={data.fileUrl} download={data.fileName} className={ghostButton}>
                <Download className="h-4 w-4 text-stone-400" />
                Unduh berkas
              </a>
            ) : null}
            <button type="button" onClick={onClose} className="h-9 rounded-lg bg-brand-pink px-4 text-[13px] font-semibold text-white hover:bg-brand-pinkHover">
              Tutup
            </button>
          </div>
        </>
      }
    >
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-lg bg-stone-50 p-4 sm:grid-cols-4">
        <Fact label="Hotel Jakarta" value={data?.hotelJakarta} />
        <Fact label="Hotel Madinah" value={data?.hotelMadinah} />
        <Fact label="Hotel Makkah" value={data?.hotelMakkah} />
        <Fact label="Jamaah" value={data?.paxCount ? `${data.paxCount} orang` : ""} />
      </dl>

      {hasRoomRows ? (
        <>
          <div className="mt-5">
            <Tabs
              value={city}
              onChange={(v) => {
                setCity(v);
                setSearch("");
              }}
              items={[
                { value: "madinah", label: "Madinah" },
                { value: "mekkah", label: "Makkah" },
              ]}
            />
          </div>
          <div className="mt-4 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <SearchField value={search} onChange={setSearch} placeholder="Cari nama, tipe, atau nomor kamar" />
              <span className="text-[13px] tabular-nums text-stone-500">
                {filtered.length} dari {rows.length} jamaah
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-[13px]">
                <thead>
                  <tr className="text-xs text-stone-500">
                    <th className="w-10 py-2 pr-3 text-right font-normal">No</th>
                    <th className="py-2 pr-3 font-normal">Nama jamaah</th>
                    <th className="py-2 pr-3 font-normal">Gender</th>
                    <th className="py-2 pr-3 font-normal">Tipe kamar</th>
                    <th className="py-2 pr-3 font-normal">No. kamar</th>
                    <th className="py-2 font-normal">Keterangan</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(
                    (r: { no?: number; nama?: string; gender?: string; tipeKamar?: string; nomorKamar?: string; keterangan?: string }, idx: number) => (
                      <tr key={`${r.no}-${r.nama}`} className="border-t border-stone-100">
                        <td className="py-2.5 pr-3 text-right tabular-nums text-stone-400">{r.no || idx + 1}</td>
                        <td className="py-2.5 pr-3 font-medium text-brand-cocoa">{r.nama || "—"}</td>
                        <td className="py-2.5 pr-3 text-stone-600">{genderLabel(r.gender)}</td>
                        <td className="py-2.5 pr-3 text-stone-700">{r.tipeKamar || <span className="text-stone-400">—</span>}</td>
                        <td className="py-2.5 pr-3 tabular-nums text-stone-700">{r.nomorKamar || <span className="text-stone-400">—</span>}</td>
                        <td className="py-2.5 text-stone-500">{r.keterangan || "—"}</td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="mt-5 rounded-lg bg-stone-50 px-6 py-10 text-center">
          <p className="text-[13px] font-medium text-brand-cocoa">
            {data?.fileUrl ? "Daftar kamar ada di berkas roomlist" : "Roomlist belum diunggah"}
          </p>
          <p className="mt-1 text-xs font-medium text-stone-500">
            {data?.fileUrl ? "Unduh berkasnya untuk melihat pembagian kamar." : "Unggah berkas roomlist grup ini (Excel atau PDF)."}
          </p>
          {!data?.fileUrl ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenUpload?.();
              }}
              className="mt-3 text-[13px] font-medium text-brand-pink hover:underline"
            >
              Unggah roomlist
            </button>
          ) : null}
        </div>
      )}
    </ModalShell>
  );
}

/**
 * Modal Upload / Input Dokumen Baru
 */
export function ModalUploadDokumen({
  isOpen,
  onClose,
  type,
  groupName,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  type: "domestic" | "international" | "roomlist";
  groupName?: string;
  // Receives the group's saved data (leaders and documents) as the server now has it.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onSuccess: (groupData: any) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const labels = {
    domestic: { title: "Unggah tiket domestik", accept: ".pdf", hint: "Berkas PDF tiket feeder, maksimal 25 MB." },
    international: { title: "Unggah tiket internasional", accept: ".pdf", hint: "Berkas PDF tiket internasional, maksimal 25 MB." },
    roomlist: { title: "Unggah roomlist", accept: ".xlsx,.xls,.pdf", hint: "Berkas Excel (.xlsx/.xls) atau PDF, maksimal 25 MB." },
  }[type];

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setErrorMessage("Pilih berkas terlebih dahulu.");
      return;
    }
    setIsUploading(true);
    setErrorMessage("");
    try {
      const group = groupName || "default";
      // 1. Ask the server for a one-time upload URL for this group and type.
      const signRes = await fetch("/api/jamaah/group-data/file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ group, type, fileName: file.name, size: file.size }),
      });
      const sign = await signRes.json().catch(() => null);
      if (!signRes.ok) throw new Error(sign?.error || "Gagal menyiapkan unggahan");
      // 2. Send the file straight to storage (no size cap from the server function).
      const putRes = await fetch(sign.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": sign.contentType, "x-upsert": "true" },
        body: file,
      });
      if (!putRes.ok) throw new Error(`Unggah ke penyimpanan gagal (${putRes.status})`);
      // 3. Record it for the group so every staff member sees it.
      const saveRes = await fetch("/api/jamaah/group-data/file", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ group, type, path: sign.path, fileName: file.name }),
      });
      const saved = await saveRes.json().catch(() => null);
      if (!saveRes.ok) throw new Error(saved?.error || "Gagal menyimpan berkas");
      onSuccess(saved.data);
      setFile(null);
      onClose();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Gagal mengunggah berkas");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <ModalShell isOpen={isOpen} onClose={onClose} title={labels.title} subtitle={groupName || undefined} width="max-w-md">
      <form onSubmit={handleUpload} className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-[13px] text-brand-cocoa">Berkas</span>
          <input
            type="file"
            accept={labels.accept}
            aria-describedby="upload-hint"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="w-full cursor-pointer rounded-lg border border-stone-200 p-1 text-[13px] text-stone-600 file:mr-3 file:rounded-md file:border-0 file:bg-stone-100 file:px-3 file:py-1.5 file:text-[13px] file:font-medium file:text-brand-cocoa hover:file:bg-stone-200"
          />
          <span id="upload-hint" className="mt-1 block text-xs text-stone-500">
            {labels.hint}
          </span>
        </label>

        {errorMessage ? <p className="rounded-lg bg-rose-50 px-3 py-2 text-[13px] text-rose-700">{errorMessage}</p> : null}

        <div className="flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className={ghostButton}>
            Batal
          </button>
          <button
            type="submit"
            disabled={isUploading || !file}
            className="h-9 rounded-lg bg-brand-pink px-4 text-[13px] font-semibold text-white hover:bg-brand-pinkHover disabled:opacity-50"
          >
            {isUploading ? "Mengunggah…" : "Simpan"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
