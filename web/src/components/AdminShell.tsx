"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "./AuthProvider";
import { Logo } from "./Logo";

/**
 * Chrome and access check for the admin panel (PRD §4).
 *
 * The check here is presentational. Every admin endpoint is role-gated on the server,
 * and that gate reads the role from the database rather than the token — so hiding
 * these pages is a courtesy to whoever navigated here by accident, not the thing
 * keeping customers out.
 */
const TABS = [
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/products", label: "Products" },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { user, status } = useAuth();
  const pathname = usePathname();

  if (status === "loading") {
    return (
      <div className="min-h-screen bg-cream">
        <div className="mx-auto max-w-6xl px-4 py-10">
          <div className="h-32 animate-pulse rounded-3xl bg-white" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AdminMessage
        title="Sign in to continue"
        body="The admin panel needs an account with the admin role."
        action={{ href: "/signin?next=/admin/orders", label: "Sign in" }}
      />
    );
  }

  if (user.role !== "admin") {
    return (
      <AdminMessage
        title="Not an admin account"
        body={`${user.email} is a customer account. Ask whoever runs this deployment to grant the admin role — it is set out-of-band at boot, never through the app.`}
        action={{ href: "/home", label: "Back to the shop" }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-cream">
      <header className="border-b border-cream-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-6 px-4 py-3">
          <Link href="/home" className="flex items-center gap-2">
            <Logo withText={false} />
            <span className="font-display font-extrabold">PetCommerce</span>
          </Link>
          <span className="rounded-full bg-ink px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
            Admin
          </span>

          <nav className="flex items-center gap-1">
            {TABS.map((tab) => {
              const active = pathname?.startsWith(tab.href);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={`rounded-full px-3 py-1.5 text-sm font-semibold transition ${
                    active ? "bg-brand-soft text-brand" : "text-ink-700 hover:bg-cream"
                  }`}
                >
                  {tab.label}
                </Link>
              );
            })}
          </nav>

          <span className="ml-auto text-sm text-ink-500">{user.email}</span>
          <Link href="/home" className="text-sm font-semibold text-brand">
            Exit admin
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}

function AdminMessage({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action: { href: string; label: string };
}) {
  return (
    <div className="grid min-h-screen place-items-center bg-cream px-4">
      <div className="max-w-md rounded-3xl bg-white p-10 text-center shadow-card">
        <h1 className="font-display text-2xl font-extrabold">{title}</h1>
        <p className="mt-3 text-ink-500">{body}</p>
        <Link href={action.href} className="btn-primary mt-6 inline-flex">
          {action.label}
        </Link>
      </div>
    </div>
  );
}
