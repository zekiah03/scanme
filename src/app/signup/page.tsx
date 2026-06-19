"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { publicEnv } from "@/lib/env";

export default function SignupPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${publicEnv.appUrl}/login`,
          data: { full_name: fullName },
        },
      });
      if (error) {
        setError(error.message);
        return;
      }
      setDone(true);
    } catch (err) {
      // Network / config failure (e.g. wrong Supabase URL) rejects rather than
      // returning an error object — surface it instead of stalling the button.
      setError(
        err instanceof Error
          ? `Could not reach the server: ${err.message}`
          : "Could not reach the server. Check your connection and try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-6 text-center">
        <div className="text-4xl">📧</div>
        <h1 className="text-xl font-bold">Check your email</h1>
        <p className="text-slate-600">
          We sent a confirmation link to <strong>{email}</strong>. Confirm it,
          then log in.
        </p>
        <Link href="/login" className="btn-primary">Go to login</Link>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <div>
        <Link href="/" className="text-sm text-brand">← SafeRelay QR</Link>
        <h1 className="mt-2 text-2xl font-bold">Create a guardian account</h1>
      </div>
      <form onSubmit={onSubmit} className="card flex flex-col gap-4">
        <div>
          <label className="label" htmlFor="name">Your name</label>
          <input id="name" className="input" value={fullName}
            onChange={(e) => setFullName(e.target.value)} autoComplete="name" />
        </div>
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" type="email" required className="input" value={email}
            onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input id="password" type="password" required minLength={8} className="input"
            value={password} onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password" />
          <p className="mt-1 text-xs text-slate-500">At least 8 characters.</p>
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <button type="submit" className="btn-primary" disabled={loading}>
          {loading ? "Creating…" : "Create account"}
        </button>
      </form>
      <p className="text-center text-sm">
        Already have an account? <Link href="/login" className="text-brand">Log in</Link>
      </p>
    </main>
  );
}
