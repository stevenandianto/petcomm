"use client";

import Link from "next/link";
import {
  BookOpen,
  CalendarDays,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Package,
  PawPrint,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { User } from "@/lib/types";

/**
 * The signed-in links live behind one "Hai, name" button, so the header stays on
 * one line at any width instead of wrapping six links into two rows.
 */
export function AccountMenu({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const firstName = user.name.split(" ")[0] || user.name;

  // Close on a click elsewhere or Escape, like any other menu.
  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const links = [
    { href: "/orders", label: "Pesanan", icon: Package },
    { href: "/bookings", label: "Booking", icon: CalendarDays },
    { href: "/passport", label: "Pet Passport", icon: BookOpen },
    { href: "/pet-profile", label: "Hewanku", icon: PawPrint },
  ];
  if (user.role === "admin" || user.role === "partner") {
    links.push({ href: "/admin", label: "Dashboard mitra", icon: LayoutDashboard });
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex h-11 items-center gap-2 whitespace-nowrap rounded-full bg-white pl-1.5 pr-3 text-sm font-medium text-ink shadow-card hover:bg-brand-50"
      >
        <span
          className="grid h-8 w-8 place-items-center rounded-full bg-brand-100 font-semibold text-brand-700"
          aria-hidden
        >
          {firstName.charAt(0).toUpperCase()}
        </span>
        <span className="hidden max-w-[10rem] truncate sm:inline">Hai, {firstName}</span>
        <ChevronDown
          size={16}
          className={`text-ink-500 transition ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-56 overflow-hidden rounded-md bg-white py-1 shadow-raised"
        >
          {links.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 px-4 py-2.5 text-sm text-ink-700 hover:bg-brand-50 hover:text-ink"
            >
              <Icon size={18} className="text-brand" aria-hidden />
              {label}
            </Link>
          ))}
          <div className="my-1 border-t border-neutral-100" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onSignOut();
            }}
            className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-ink-500 hover:bg-brand-50 hover:text-ink"
          >
            <LogOut size={18} aria-hidden />
            Keluar
          </button>
        </div>
      )}
    </div>
  );
}
