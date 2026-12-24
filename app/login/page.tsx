"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export default function LoginPage() {
  const router = useRouter();
  const supabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  const [method, setMethod] = useState<"email" | "phone">("email");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const supabase = createSupabaseBrowserClient();
      if (method === "phone" && codeSent) {
        const { error } = await supabase.auth.verifyOtp({ phone, token: code, type: "sms" });
        if (error) throw error;
        router.push("/portal");
        return;
      }

      const { error } = method === "email"
        ? await supabase.auth.signInWithOtp({
            email,
            options: {
              shouldCreateUser: false,
              emailRedirectTo: `${window.location.origin}/auth/confirm`,
            },
          })
        : await supabase.auth.signInWithOtp({
            phone,
            options: { shouldCreateUser: false },
          });
      if (error) throw error;
      if (method === "email") {
        setMessage("If this address has been invited, a secure sign-in link is on its way.");
      } else {
        setCodeSent(true);
        setMessage("If this number has been invited, a one-time code is on its way.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not send a sign-in link.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-shell">
      <section className="login-card">
        <Link className="brand-lockup" href="/" aria-label="Mapzy home">
          <span className="brand-mark">m</span><span>mapzy</span>
        </Link>
        <p className="eyebrow">YOUR BUSINESS, IN CLEAR VIEW</p>
        <h1>Welcome back.</h1>
        <p className="muted">Sign in using the email address or phone number invited by your Mapzy team.</p>
        <form onSubmit={sendCode} className="stack-form">
          <label htmlFor="method">Sign-in method</label>
          <select
            id="method"
            onChange={(event) => {
              setMethod(event.target.value as "email" | "phone");
              setCodeSent(false);
              setCode("");
              setMessage("");
            }}
            value={method}
          >
            <option value="email">Email link</option>
            <option value="phone">Phone code</option>
          </select>
          {method === "email" ? (
            <>
              <label htmlFor="email">Email address</label>
              <input
                autoComplete="email"
                id="email"
                name="email"
                onChange={(event) => setEmail(event.target.value)}
                required
                type="email"
                value={email}
              />
            </>
          ) : (
            <>
              <label htmlFor="phone">Phone number</label>
              <input
                autoComplete="tel"
                id="phone"
                name="phone"
                onChange={(event) => setPhone(event.target.value)}
                placeholder="+1 555 010 1234"
                required
                type="tel"
                value={phone}
              />
              {codeSent && (
                <>
                  <label htmlFor="otp-code">One-time code</label>
                  <input
                    autoComplete="one-time-code"
                    id="otp-code"
                    inputMode="numeric"
                    name="code"
                    onChange={(event) => setCode(event.target.value)}
                    required
                    value={code}
                  />
                </>
              )}
            </>
          )}
          <button className="button button-primary" disabled={busy || !supabaseConfigured} type="submit">
            {busy ? "Please wait…" : !supabaseConfigured ? "Sign-in setup required" : method === "email" ? "Email me a sign-in link" : codeSent ? "Verify code" : "Text me a sign-in code"}
          </button>
        </form>
        {!supabaseConfigured && (
          <p className="form-message">
            Sign-in is unavailable until Supabase is configured.{" "}
            <Link href="/setup">Open setup instructions</Link>
          </p>
        )}
        {message && <p aria-live="polite" className="form-message">{message}</p>}
        <p className="fine-print">
          Access is invite-only. New accounts cannot be created here.{" "}
          <Link href="/portal/preview">Preview the sample after-login page</Link>
        </p>
      </section>
    </main>
  );
}
