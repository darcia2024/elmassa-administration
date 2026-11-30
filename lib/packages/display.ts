import { formatRupiah } from "@/lib/format/rupiah";

/**
 * How a departure group is shown on a card, shared by the dashboard and the
 * Jadwal Keberangkatan page so both say the same thing about the same group.
 * Nothing here fills a gap with an example value: an empty field stays empty.
 */

type PackageLike = {
  id?: string;
  posterImg?: unknown;
  numericPrice?: unknown;
  price?: unknown;
  departureDate?: unknown;
};

/** The package's price as staff should read it, or "" when it was never set. */
export function priceTextOf(pkg: PackageLike) {
  const n = Number(pkg.numericPrice) || 0;
  if (n > 0) return formatRupiah(n);
  const text = String(pkg.price ?? "");
  return text && text !== "Rp 0" ? text : "";
}

/**
 * The poster to show, or null when the group only has the generic default.
 * Mirrors lib/katalog/store: an uploaded (base64) poster is served by
 * /poster-katalog/poster/<id>, and a katalog poster has a 480px thumb.
 */
export function posterThumbOf(pkg: PackageLike) {
  const value = String(pkg.posterImg ?? "").trim();
  if (!value || value === "/poster-el-massa.png") return null;
  if (value.startsWith("data:")) return pkg.id ? `/poster-katalog/poster/${encodeURIComponent(pkg.id)}` : null;
  if (/^\/poster-katalog\/images\/[^/]+\.webp$/.test(value)) return value.replace("/poster-katalog/images/", "/poster-katalog/images/thumbs/");
  return value;
}

/** Today in WIB as YYYY-MM-DD. */
export function todayWIBClient() {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Days from today (WIB) to the departure date; negative once it has passed, null without a date. */
export function daysUntilDeparture(pkg: PackageLike, today = todayWIBClient()) {
  const date = String(pkg.departureDate ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return Math.round((Date.parse(date) - Date.parse(today)) / (24 * 60 * 60 * 1000));
}

export function departureCountdown(days: number | null) {
  if (days == null) return "";
  if (days === 0) return "berangkat hari ini";
  if (days > 0) return `${days} hari lagi`;
  return "sudah berangkat";
}
