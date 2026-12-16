"use client";

import { Gift, History, Stamp, X } from "lucide-react";
import { useRef, useState } from "react";
import type { LoyaltyStamp } from "@/types/loyalty";

type HistoryPage = {
  entries: Pick<LoyaltyStamp, "id" | "created_at" | "type">[];
  added: number;
  gifts_count: number;
  stamps_count: number;
  hasMore: boolean;
};

const dates = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Port-au-Prince",
});

export default function CardHistory({ token }: { token: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<HistoryPage>();
  const [page, setPage] = useState(0);
  const [gifts, setGifts] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);

  async function load(onlyGifts: boolean, index: number) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    setGifts(onlyGifts);
    setPage(index);
    try {
      const res = await fetch(
        `/api/loyalty/card/${encodeURIComponent(token)}?history=${onlyGifts ? "gifts" : "all"}&page=${index}`,
        { cache: "no-store", signal: controller.signal },
      );
      if (!res.ok) throw new Error();
      const result: HistoryPage = await res.json();
      if (!controller.signal.aborted) {
        setData(result);
        list.current?.scrollTo(0, 0);
      }
    } catch {
      if (!controller.signal.aborted)
        setError("Impossible de charger l’historique.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        title="Mon historique"
        aria-label="Mon historique"
        aria-haspopup="dialog"
        className="grid size-10 cursor-pointer [corner-shape:round] place-items-center rounded-full border border-orange-100 bg-white text-orange-600 shadow-sm transition hover:-translate-y-0.5 hover:border-orange-200 hover:bg-orange-50 hover:shadow-md active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 dark:border-gray-700 dark:bg-gray-900 dark:text-orange-400"
        onClick={() => {
          setData(undefined);
          dialog.current?.showModal();
          void load(false, 0);
        }}
      >
        <History size={16} strokeWidth={1.8} aria-hidden />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="history-heading"
        onClose={() => request.current?.abort()}
        className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-3xl bg-white text-gray-900 shadow-xl backdrop:bg-gray-950/50 backdrop:backdrop-blur-sm dark:bg-gray-900 dark:text-white"
      >
        <div className="flex max-h-[90dvh] flex-col p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h2
              id="history-heading"
              className="flex items-center gap-2 text-lg font-bold"
            >
              <History size={21} className="text-orange-500" />
              Mon historique
            </h2>
            <button
              type="button"
              aria-label="Fermer"
              onClick={() => dialog.current?.close()}
              className="rounded-full p-2 hover:bg-gray-100 dark:hover:bg-gray-800"
            >
              <X size={20} />
            </button>
          </div>
          {data && (
            <div className="my-4 grid grid-cols-3 gap-2 text-center">
              {[
                [data.added, "Tampons ajoutés"],
                [data.gifts_count, "Cadeaux reçus"],
                [data.stamps_count, "Solde actuel"],
              ].map(([value, label]) => (
                <div
                  key={label}
                  className="rounded-xl bg-orange-50 px-1 py-3 text-xs text-orange-950 dark:bg-orange-950 dark:text-orange-100"
                >
                  <strong className="block text-xl">{value}</strong>
                  {label}
                </div>
              ))}
            </div>
          )}
          <div className="mb-3 flex gap-2">
            {["Tout", "Cadeaux"].map((label, i) => (
              <button
                type="button"
                key={label}
                aria-pressed={gifts === !!i}
                onClick={() => load(!!i, 0)}
                className="rounded-full border border-gray-200 px-4 py-2 text-sm font-semibold aria-pressed:border-orange-500 aria-pressed:bg-orange-500 aria-pressed:text-white"
              >
                {label}
              </button>
            ))}
          </div>
          <div
            ref={list}
            aria-live="polite"
            className="min-h-16 overflow-y-auto overscroll-contain text-sm"
          >
            {busy ? (
              <p role="status">Chargement…</p>
            ) : error ? (
              <p>
                {error}{" "}
                <button
                  type="button"
                  className="underline"
                  onClick={() => load(gifts, page)}
                >
                  Réessayer
                </button>
              </p>
            ) : !data?.entries.length ? (
              <p>
                {gifts
                  ? "Aucun cadeau reçu pour le moment."
                  : "Votre historique est encore vide."}
              </p>
            ) : (
              <ol className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.entries.map((entry) => {
                  const gift = entry.type === "gift_redeemed";
                  return (
                    <li key={entry.id} className="flex items-center gap-3 py-3">
                      <span
                        className={`grid size-9 shrink-0 place-items-center rounded-full ${gift ? "bg-orange-500 text-white" : "bg-orange-50 text-orange-700"}`}
                      >
                        {gift ? <Gift size={18} /> : <Stamp size={17} />}
                      </span>
                      <div>
                        <strong>
                          {gift ? "Cadeau reçu" : "Tampon ajouté"}
                        </strong>
                        <time
                          dateTime={entry.created_at}
                          className="block text-xs text-gray-500 dark:text-gray-400"
                        >
                          {dates.format(new Date(entry.created_at))}
                        </time>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
          {data && !busy && !error && (page > 0 || data.hasMore) && (
            <div className="flex justify-between border-t pt-3 text-sm">
              <button
                type="button"
                disabled={!page}
                className="disabled:opacity-40"
                onClick={() => load(gifts, page - 1)}
              >
                Précédente
              </button>
              <span>Page {page + 1}</span>
              <button
                type="button"
                disabled={!data.hasMore}
                className="disabled:opacity-40"
                onClick={() => load(gifts, page + 1)}
              >
                Suivante
              </button>
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}
