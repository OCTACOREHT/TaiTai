"use client";

import { Flame, X } from "lucide-react";
import { useRef, useState } from "react";

const fallback =
  "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600";

export default function DishPhoto({
  src,
  name,
  price,
  category,
  bestSeller,
  outOfStock,
  promo,
}: {
  src?: string | null;
  name: string;
  price: string | number;
  category?: string | null;
  bestSeller?: boolean | null;
  outOfStock: boolean;
  promo?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState<string>();
  const url = src && failed !== src ? src : fallback;
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={`Gade foto ${name}`}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
        className="relative block aspect-square w-full min-w-0 shrink-0 cursor-zoom-in overflow-hidden bg-white focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-orange-500"
      >
        <img
          src={url}
          alt={name}
          loading="lazy"
          decoding="async"
          onError={() => {
            if (src) setFailed(src);
          }}
          className="absolute inset-0 h-full w-full object-contain object-center"
        />
      </button>
      <div className="flex flex-wrap items-center gap-1 border-t border-gray-100 px-2.5 pt-2 sm:gap-2 sm:px-4 sm:pt-3">
        {category && <span className="min-w-0 break-words text-[10px] font-bold uppercase tracking-wider text-[#667085]">{category}</span>}
        {outOfStock ? (
          <span className="rounded-lg bg-gray-100 px-3 py-1 text-xs font-bold">
            Pa disponib
          </span>
        ) : (
          <>
            {bestSeller && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-orange-50 px-2 py-1 text-[11px] font-bold text-orange-800">
                <Flame size={13} fill="currentColor" />
                PI VANN
              </span>
            )}
            {promo && (
              <span className="rounded-lg bg-red-600 px-2 py-1 text-xs font-bold text-white">
                {promo}
              </span>
            )}
          </>
        )}
        <strong className="text-sm max-sm:w-full sm:ml-auto sm:whitespace-nowrap sm:text-base font-black text-[#101828]">
          {price} HTG
        </strong>
      </div>
      <dialog
        ref={dialog}
        aria-label={name}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
        data-dish-preview=""
        className="fixed inset-0 m-auto w-fit max-w-[94vw] max-h-[94dvh] overflow-hidden border-0 bg-transparent p-0 backdrop:bg-black/85"
      >
        <div className="flex justify-end pb-2">
          <button
            type="button"
            aria-label="Fèmen"
            onClick={() => dialog.current?.close()}
            className="grid size-10 place-items-center rounded-full bg-white text-gray-900"
          >
            <X size={20} />
          </button>
        </div>
        {open && (
          <img
            src={url}
            alt={name}
            className="mx-auto block h-auto max-h-[calc(94dvh-48px)] w-auto max-w-[min(94vw,960px)] object-contain"
          />
        )}
      </dialog>
    </>
  );
}
