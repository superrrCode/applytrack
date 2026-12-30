"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useSignOut, useUser } from "@/lib/auth";

const NAV = [
  { href: "/", label: "Board" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/resumes", label: "Résumés" },
  { href: "/import", label: "Import" },
];

export default function AppLayout({ children }: { children: ReactNode }) {
  const { data: user, isLoading } = useUser();
  const signOut = useSignOut();
  const pathname = usePathname();
  const router = useRouter();

  // The cookie exists but the session is no longer valid (expired or signed out elsewhere):
  // clear it, otherwise proxy.ts would keep sending us back here.
  useEffect(() => {
    if (!isLoading && !user) {
      api("/auth/logout", { method: "POST" }).finally(() => router.replace("/login"));
    }
  }, [isLoading, user, router]);

  if (isLoading || !user) return <p className="p-8 text-stone-500">Loading…</p>;

  return (
    <div className="min-h-screen">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <span className="text-lg font-semibold tracking-tight">
            Apply<span className="text-brand-600">Track</span>
          </span>
          <nav className="order-last -mx-1 flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto">
            {NAV.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                  pathname === href ? "bg-brand-50 text-brand-700" : "text-stone-600 hover:text-stone-900"
                }`}
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden text-stone-500 sm:inline">{user.name}</span>
            <button
              onClick={async () => {
                await signOut();
                router.replace("/login");
              }}
              className="text-stone-600 hover:text-stone-900"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
