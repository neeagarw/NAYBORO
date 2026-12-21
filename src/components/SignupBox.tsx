"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getClient } from "@/lib/supabase/client";
import { safeNext } from "@/lib/safe-next";
import { CODE_LENGTH, REF_KEY } from "@/config/app";

// Passwordless join on the landing page (Dec 19 review): email → emailed code → in. No password to choose.
// New people go on to setup; members who already finished setup land where they were heading (?next=).
// The same code signs existing members in, so nobody hits a "Welcome back" wall from a shared link.

const noSubscribe = () => () => {};
const readNext = () => new URLSearchParams(window.location.search).get("next") ?? "";
const validEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const RESEND_SECONDS = 30;

export function SignupBox({ google = false }: { google?: boolean }) {
  const nextRaw = useSyncExternalStore(noSubscribe, readNext, () => "");
  const next = nextRaw ? safeNext(nextRaw) : "/setup";
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  // A personal invite link (/r/CODE → /?ref=CODE): remember it until setup credits the inviter.
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (ref && /^[A-Za-z0-9]{4,16}$/.test(ref)) { try { localStorage.setItem(REF_KEY, ref); } catch { /* private mode */ } }
  }, []);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const v = email.trim().toLowerCase();
    if (!validEmail(v)) return setError("Please check this email address.");
    setBusy(true); setError(null);
    const { error: err } = await getClient().auth.signInWithOtp({ email: v, options: { shouldCreateUser: true } });
    setBusy(false);
    if (err) return setError(err.status === 429 ? "Too many tries. Please wait a minute and try again." : "We couldn't send the email. Please try again.");
    setEmail(v); setStep("code"); setCode(""); setWait(RESEND_SECONDS);
    setTimeout(() => codeRef.current?.focus(), 50);
  }

  async function verify(value: string) {
    setBusy(true); setError(null);
    const { error: err } = await getClient().auth.verifyOtp({ email, token: value, type: "email" });
    if (err) { setBusy(false); return setError("That code didn't work. Check it, or send a new one."); }
    // Full page load: the session cookie just changed. Setup sends finished members on to the app.
    window.location.assign(next);
  }

  function onCode(v: string) {
    const digits = v.replace(/\D/g, "").slice(0, CODE_LENGTH);
    setCode(digits); setError(null);
    if (digits.length === CODE_LENGTH && !busy) void verify(digits);
  }

  async function googleSignIn() {
    setBusy(true); setError(null);
    const { error: err } = await getClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`, queryParams: { prompt: "select_account" } },
    });
    if (err) { setBusy(false); setError("Google sign-in isn't available right now. Please use your email."); }
  }

  if (step === "code") {
    return (
      <div id="join" className="flex flex-col gap-3 rounded-3xl border border-line-soft bg-surface p-4">
        <h2 className="font-display text-[20px] font-extrabold">Check your email</h2>
        <p className="text-[14px] leading-normal text-muted">We sent a {CODE_LENGTH}-digit code to <b className="text-ink">{email}</b>. It can take a minute. Check spam too.</p>
        <label htmlFor="join-code" className="text-[12px] font-bold">{CODE_LENGTH}-digit code</label>
        <input id="join-code" ref={codeRef} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" value={code}
          onChange={(e) => onCode(e.target.value)} placeholder={"\u2022".repeat(CODE_LENGTH)}
          className="h-[56px] w-full rounded-[18px] border-2 border-line bg-surface px-4 text-center font-display text-[22px] font-extrabold tracking-[10px] outline-none focus:border-green" />
        {error && <span role="alert" className="text-[12px] font-semibold text-warn">{error}</span>}
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => { setStep("email"); setError(null); }} className="min-h-11 text-sm font-bold text-green">Use a different email</button>
          <button type="button" disabled={wait > 0 || busy} onClick={() => send()} className="min-h-11 text-sm font-bold text-green disabled:text-muted">
            {wait > 0 ? `Send again in ${wait}s` : "Send a new code"}
          </button>
        </div>
        <button type="button" disabled={busy || code.length < CODE_LENGTH} onClick={() => verify(code)}
          className="flex h-12 items-center justify-center rounded-[18px] bg-green text-[16px] font-bold text-white disabled:bg-line disabled:text-muted">
          {busy ? "Checking..." : "Continue"}
        </button>
      </div>
    );
  }

  return (
    <form id="join" onSubmit={send} noValidate className="flex flex-col gap-3">
      <label htmlFor="join-email" className="text-[12px] font-bold">Your email</label>
      <input id="join-email" type="email" inputMode="email" autoComplete="email" value={email}
        onChange={(e) => { setEmail(e.target.value); setError(null); }} placeholder="you@example.com"
        aria-invalid={error ? true : undefined} aria-describedby={error ? "join-email-err" : undefined}
        className={`h-[52px] w-full rounded-2xl border-2 bg-surface px-4 text-base outline-none ${error ? "border-warn" : "border-line focus:border-green"}`} />
      {error && <span id="join-email-err" role="alert" className="-mt-1 text-[12px] font-semibold text-warn">{error}</span>}
      <button type="submit" disabled={busy || !email.trim()}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-[18px] bg-green text-[16px] font-bold text-white disabled:bg-line disabled:text-muted">
        {busy ? "Sending..." : "Join free with your email"}
      </button>
      <span className="-mt-1 text-center text-xs text-muted">We&apos;ll email you a code. No password needed.</span>
      {google && (
        <button type="button" onClick={googleSignIn} disabled={busy}
          className="flex h-12 items-center justify-center gap-3 rounded-[18px] border-2 border-line bg-surface text-[15px] font-bold text-ink disabled:opacity-60">
          <GoogleG /> Continue with Google
        </button>
      )}
    </form>
  );
}

/** Google's "G" mark, as Google's sign-in branding guidelines ask for on "Continue with Google" buttons. */
function GoogleG() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
      <path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
    </svg>
  );
}
