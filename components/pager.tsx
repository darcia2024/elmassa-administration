"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";

/**
 * Slice a list into pages; the page snaps back into range when the list shrinks (e.g. after filtering).
 * Pass `resetKey` (e.g. the search text and filter values joined) to jump back to page 1 whenever it changes.
 *
 * While the browser prints (a "Cetak" button calling window.print()), every row is rendered,
 * so a printed report is the whole list and not just the page on screen.
 */
export function usePaged<T>(items: T[], size: number, resetKey?: unknown) {
  const [page, setPage] = useState(1);
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    setPage(1);
  }, [resetKey]);
  useEffect(() => {
    // flushSync so the full list is in the DOM before the browser takes its print snapshot.
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(page, pages);
  const rows = printing ? items : items.slice((current - 1) * size, current * size);
  return { rows, page: current, pages, total: items.length, size, setPage };
}

type PagerProps = {
  page: number;
  pages: number;
  total: number;
  size: number;
  setPage: (page: number) => void;
  unit: string;
};

export function Pager({ page, pages, total, size, setPage, unit }: PagerProps) {
  if (total === 0) return null;
  const from = (page - 1) * size + 1;
  const to = Math.min(page * size, total);
  const btn =
    "inline-flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <nav className="print-hidden flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 px-4 py-2.5" aria-label={`Halaman ${unit}`}>
      <p className="text-xs tabular-nums text-stone-500">
        {from}–{to} dari {total} {unit}
      </p>
      {pages > 1 ? (
        <div className="flex items-center gap-1">
          <button type="button" className={`${btn} border-stone-200 bg-white text-stone-600 hover:bg-stone-50`} disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Halaman sebelumnya">
            ‹
          </button>
          {Array.from({ length: pages }, (_, i) => i + 1)
            .filter((p) => p === 1 || p === pages || Math.abs(p - page) <= 1)
            .map((p, i, arr) => (
              <span key={p} className="flex items-center gap-1">
                {i > 0 && p - arr[i - 1] > 1 ? <span className="px-1 text-xs text-stone-400">…</span> : null}
                <button
                  type="button"
                  onClick={() => setPage(p)}
                  aria-current={p === page ? "page" : undefined}
                  className={`${btn} tabular-nums ${p === page ? "border-brand-pink/30 bg-rose-50 text-brand-pink" : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"}`}
                >
                  {p}
                </button>
              </span>
            ))}
          <button type="button" className={`${btn} border-stone-200 bg-white text-stone-600 hover:bg-stone-50`} disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Halaman berikutnya">
            ›
          </button>
        </div>
      ) : null}
    </nav>
  );
}
