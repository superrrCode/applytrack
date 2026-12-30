"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { api, type User } from "@/lib/api";

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const client = useQueryClient();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isRegister = mode === "register";

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const form = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const { user } = await api<{ user: User }>(`/auth/${mode}`, { method: "POST", body: form });
      client.setQueryData(["me"], user);
      router.replace("/");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <h1 className="mb-1 text-2xl font-semibold tracking-tight">
          Apply<span className="text-brand-600">Track</span>
        </h1>
        <p className="mb-6 text-sm text-stone-500">Every application, deadline and reply in one place.</p>
        <form onSubmit={submit} className="space-y-4 rounded-lg border border-stone-200 bg-white p-6">
          <h2 className="text-lg font-medium">{isRegister ? "Create your account" : "Sign in"}</h2>
          {isRegister && (
            <label className="block text-sm">
              Name
              <input name="name" required className="input mt-1" autoComplete="name" />
            </label>
          )}
          <label className="block text-sm">
            Email
            <input name="email" type="email" required className="input mt-1" autoComplete="email" />
          </label>
          <label className="block text-sm">
            Password
            <input
              name="password"
              type="password"
              required
              minLength={isRegister ? 8 : undefined}
              className="input mt-1"
              autoComplete={isRegister ? "new-password" : "current-password"}
            />
          </label>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <button disabled={busy} className="btn-primary w-full">
            {busy ? "Please wait…" : isRegister ? "Create account" : "Sign in"}
          </button>
        </form>
        <p className="mt-4 text-center text-sm text-stone-500">
          {isRegister ? "Already have an account? " : "New here? "}
          <Link href={isRegister ? "/login" : "/register"} className="font-medium text-brand-600">
            {isRegister ? "Sign in" : "Create an account"}
          </Link>
        </p>
        {!isRegister && (
          <p className="mt-2 text-center text-xs text-stone-400">
            Just looking? Demo account:{" "}
            <span className="whitespace-nowrap">demo@applytrack.dev / demo-password-1</span>
          </p>
        )}
      </div>
    </div>
  );
}
