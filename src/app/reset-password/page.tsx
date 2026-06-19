"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { publicEnv } from "@/lib/env";

export default function ResetPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${publicEnv.appUrl}/update-password`,
      });
      if (error) setError(error.message);
      else setSent(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Could not reach the server: ${err.message}`
          : "Could not reach the server. Check your connection and try again.",
      );
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <div>
        <Link href="/login" className="text-sm text-brand">← Back to login</Link>
        <h1 className="mt-2 text-2xl font-bold">Reset password</h1>
      </div>
      {sent ? (
        <div className="card text-center">
          <p>If an account exists for {email}, a reset link is on its way.</p>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="card flex flex-col gap-4">
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" type="email" required className="input" value={email}
              onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </div>
          {error && <p className="text-sm text-danger">{error}</p>}
          <button type="submit" className="btn-primary">Send reset link</button>
        </form>
      )}
    </main>
  );
}
