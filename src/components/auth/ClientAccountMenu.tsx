"use client";

import {
  ChevronDown,
  ChevronRight,
  LogOut,
  Mail,
  MapPin,
  Phone,
  TicketPercent,
} from "lucide-react";
import Link from "next/link";
import { useId, useRef, useState } from "react";
import type { ClientUser } from "@/context/AuthContext";

export default function ClientAccountMenu({
  user,
  showNewCard,
  signOut,
}: {
  user: ClientUser;
  showNewCard: boolean;
  signOut: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const names = user.nom.trim().split(/\s+/);
  const initials =
    (names.length > 1
      ? names[0][0] + names[names.length - 1][0]
      : names[0].slice(0, 2)
    ).toUpperCase() || "TT";
  const location = [user.ville, user.departement].filter(Boolean).join(", ");
  const phone = user.telephone
    ?.replace(/[^\d+]/g, "")
    .replace(/^(?:\+?509)?(\d{2})(\d{2})(\d{4})$/, "+509 $1 $2 $3");
  return (
    <div
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button
        type="button"
        ref={trigger}
        aria-label={`Kont mwen · ${user.nom}`}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
        className="relative z-50 flex items-center gap-2 rounded-2xl border border-gray-200 bg-white p-1 text-sm font-semibold text-gray-900 transition hover:border-orange-300 aria-expanded:border-orange-300 sm:pr-3"
      >
        <span className="grid size-9 place-items-center rounded-xl bg-orange-100 text-sm font-bold text-orange-900">
          {initials}
        </span>
        <span className="hidden max-w-24 truncate sm:block">
          {names[0] || "Kont mwen"}
        </span>
        <ChevronDown
          size={15}
          className={`hidden text-gray-500 transition-transform sm:block ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <>
          <div
            aria-hidden="true"
            className="fixed inset-0 z-40"
            onClick={() => setOpen(false)}
          />
          <section
            id={id}
            aria-label="Kont mwen"
            className="fixed inset-x-3 top-[4.5rem] z-50 mx-auto max-h-[calc(100dvh-6rem)] max-w-[21rem] overflow-y-auto overscroll-contain rounded-3xl border border-gray-200 bg-white text-left text-gray-900 shadow-[0_12px_40px_rgba(16,24,40,0.14)] sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-3 sm:w-[21rem]"
          >
            <div className="flex items-center gap-3 border-b border-gray-100 px-5 py-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-orange-100 font-bold text-orange-900">
                {initials}
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-bold leading-tight [overflow-wrap:anywhere]">
                  {user.nom}
                </h2>
                <p className="mt-1 text-xs font-medium text-gray-500">
                  Kont kliyan TaïTaï
                </p>
              </div>
            </div>
            <ul className="space-y-3 px-5 py-4 text-sm text-gray-700 [overflow-wrap:anywhere] [&_svg]:shrink-0 [&_svg]:text-gray-400">
              {phone && (
                <li className="flex items-center gap-3">
                  <Phone size={16} aria-hidden />
                  {phone}
                </li>
              )}
              {user.email && (
                <li className="flex items-center gap-3">
                  <Mail size={16} aria-hidden />
                  {user.email}
                </li>
              )}
              {location && (
                <li className="flex items-center gap-3">
                  <MapPin size={16} aria-hidden />
                  {location}
                </li>
              )}
            </ul>
            <Link
              href="/fidelite/carte"
              onClick={() => setOpen(false)}
              className="mx-3 flex items-center gap-2 rounded-xl bg-orange-50 px-3 py-3 text-sm font-semibold text-orange-900 transition hover:bg-orange-100"
            >
              <TicketPercent
                size={19}
                className="shrink-0 text-orange-600"
                aria-hidden
              />
              Kat fidelite mwen
              {showNewCard && (
                <span className="rounded-md bg-orange-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  Nouvo
                </span>
              )}
              <ChevronRight
                className="ml-auto shrink-0"
                size={16}
                aria-hidden
              />
            </Link>
            <div className="mt-3 border-t border-gray-100 p-2">
              <button
                type="button"
                onClick={async () => {
                  setOpen(false);
                  await signOut();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-red-700 transition hover:bg-red-50"
              >
                <LogOut size={16} aria-hidden />
                Dekonekte
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
