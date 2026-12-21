"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { safeNext } from "@/lib/safe-next";
import Link from "next/link";
import { getClient } from "@/lib/supabase/client";
import { Logo } from "@/components/Logo";
import { PublicFooter } from "@/components/PublicFooter";
import { CODE_LENGTH, EMAIL_CODES } from "@/config/app";
type SiteMode = "open" | "waitlist";

// Sign in: Continue with Google, email + a password the person chooses (Log in / Create account), or an emailed code.
// Every email carries a code the person types here (not a link), so it works when the email opens on another device.
//   - "Email me a code instead": signInWithOtp → verifyOtp type "email".
//   - Create account: signUp; with "Confirm email" on, no session yet → code → verifyOtp type "signup".
//   - "Forgot your password?": resetPasswordForEmail → code → verifyOtp type "recovery" → choose a new password.
// Supabase setup (docs/SETUP.md): Email Templates "Magic Link", "Confirm signup" and "Reset Password" show {{ .Token }};
// Email OTP Length = CODE_LENGTH; minimum password length 8.

const RESEND_SECONDS = 30;
const validEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/** Plain strength wording from length and variety; guidance only, the 8-character rule is the gate. */
function pwStrength(pw: string): string {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return score <= 2 ? "weak, add length or mix letters, numbers and symbols" : score === 3 ? "okay" : "strong";
}

const noSubscribe = () => () => {};
const readParam = (k: string) => () => new URLSearchParams(window.location.search).get(k) ?? "";

// The launch state arrives from the server (cached), so the heading is right on first paint.
// Request-time details from the browser: where to go after signing in (?next=) and a failed
// Google sign-in (?error=google). Errors sit with their field: emailError under the email input,
// passwordError under the password input, formError only for account-level failures.
export function LoginForm({ joinUrl = "/", betaCode = false, google = false, siteMode = "open" }: { joinUrl?: string; betaCode?: boolean; google?: boolean; siteMode?: SiteMode }) {
  const next = safeNext(useSyncExternalStore(noSubscribe, readParam("next"), () => ""));
  const googleFailed = useSyncExternalStore(noSubscribe, readParam("error"), () => "") === "google";
  const prelaunch = siteMode === "waitlist";
  const [step, setStep] = useState<"email" | "code" | "newpw">("email");
  // Which email the code came from: a sign-in code, a new account's confirmation, or a password reset.
  const [codeKind, setCodeKind] = useState<"email" | "signup" | "recovery">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [adultError, setAdultError] = useState<string | null>(null);
  const [adult, setAdult] = useState(false);
  const [pwTouched, setPwTouched] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const adultRef = useRef<HTMLInputElement>(null);
  const shownError = error ?? (googleFailed ? "Google sign-in didn't finish. Please try again, or use your email." : null);

  function clearErrors() { setError(null); setEmailError(null); setPasswordError(null); setAdultError(null); }
  function failEmail(message: string) { setEmailError(message); emailRef.current?.focus(); }
  function failPassword(message: string) { setPasswordError(message); passwordRef.current?.focus(); }

  // "Continue with Google": Google confirms the email; /auth/callback turns that into a session.
  // The beta tester list and the 18+ box still apply afterwards.
  async function googleSignIn() {
    setBusy(true); clearErrors();
    const { error: e } = await getClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`, queryParams: { prompt: "select_account" } },
    });
    if (e) { setBusy(false); setError("Google sign-in isn't available right now. Please use your email."); }
  }
  // Email + password: one form, two modes. Accounts made earlier with a code or Google have no password.
  const startSignup = useSyncExternalStore(noSubscribe, () => { const q = new URLSearchParams(window.location.search); return q.get("signup") === "1" || q.get("next") === "/setup"; }, () => false);
  const [modePicked, setMode] = useState<"login" | "signup" | null>(null);
  const mode = modePicked ?? (startSignup ? "signup" : "login");
  const [useCode, setUseCode] = useState(false);
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  // Creating an account (password sign-up, or a code that creates one) needs the visible 18+ attestation.
  const needsAdult = !betaCode && (useCode || mode === "signup");
  const pwLiveError = pwTouched && password.length > 0 && password.length < 8
    ? `Add ${8 - password.length} more character${8 - password.length === 1 ? "" : "s"} (at least 8).` : null;
  const pwShownError = passwordError ?? pwLiveError;

  // The tab title follows the active tab/step, not just the page's static "Log in".
  useEffect(() => {
    document.title = step === "code" ? "Check your email · Nayboro"
      : step === "newpw" ? "Choose a new password · Nayboro"
      : prelaunch ? "Beta tester sign in · Nayboro"
      : mode === "signup" && !useCode ? "Create account · Nayboro" : "Log in · Nayboro";
  }, [step, mode, useCode, prelaunch]);

  async function passwordSubmit(e: React.FormEvent) {
    e.preventDefault();
    const v = email.trim().toLowerCase();
    if (!validEmail(v)) return failEmail("Please check this email address.");
    if (mode === "signup" && !adult) { setAdultError("Please confirm you're 18 or older."); adultRef.current?.focus(); return; }
    if (password.length < 8) return failPassword("Your password needs at least 8 characters.");
    setBusy(true);
    clearErrors();
    const sb = getClient();
    if (mode === "signup") {
      const { data, error: e2 } = await sb.auth.signUp({ email: v, password });
      if (e2) {
        setBusy(false);
        if (/already|registered|exists/i.test(e2.message)) { setMode("login"); return setError("You already have an account with this email. Log in instead."); }
        if (e2.status === 429) return setError("Too many tries. Please wait a minute and try again.");
        if (/password/i.test(e2.message)) return failPassword("Please choose a stronger password: at least 8 characters, not easy to guess.");
        return setError("We couldn't create your account. Please try again.");
      }
      // Supabase hides whether an email is taken: an existing account comes back with no identities and no email sent.
      if (data.user && data.user.identities?.length === 0) { setBusy(false); setMode("login"); return setError("You already have an account with this email. Log in instead."); }
      if (!data.session) { setBusy(false); setEmail(v); return toCode("signup"); }
    } else {
      const { error: e2 } = await sb.auth.signInWithPassword({ email: v, password });
      if (e2) {
        setBusy(false);
        return setError(e2.status === 429 ? "Too many tries. Please wait a minute and try again."
          : /confirm/i.test(e2.message) ? "Please confirm your email first: tap Forgot your password? to get a new code."
          : "That email and password don't match. Joined with Google before? Use Continue with Google. No password yet? Tap Forgot your password?");
      }
    }
    // Full page load: the session cookie just changed, so every server check should see it fresh.
    window.location.assign(next);
  }
  const [wait, setWait] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  // Private beta: email + shared beta code, no email sent.
  const [beta, setBeta] = useState("");
  const [betaError, setBetaError] = useState<string | null>(null);
  const betaRef = useRef<HTMLInputElement>(null);
  async function betaSignIn(e: React.FormEvent) {
    e.preventDefault();
    const v = email.trim().toLowerCase();
    if (!validEmail(v)) return failEmail("Please check this email address.");
    if (!beta.trim()) { setBetaError("Enter the beta code you were given."); betaRef.current?.focus(); return; }
    setBusy(true);
    clearErrors(); setBetaError(null);
    const r = await fetch("/api/beta-login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: v, code: beta }) }).catch(() => null);
    if (r?.ok) return window.location.assign(next);
    const j = await r?.json().catch(() => null);
    setBusy(false);
    setError(j?.error ?? "We couldn't sign you in. Please try again.");
  }

  function toCode(kind: "email" | "signup" | "recovery") {
    setCodeKind(kind);
    setStep("code");
    setCode("");
    setWait(RESEND_SECONDS);
    setTimeout(() => codeRef.current?.focus(), 50);
  }

  // Sends (or re-sends) the email for `kind`. Unknown emails get no reset email, but we don't say so (no account lookup).
  async function sendCode(e?: React.FormEvent, kind: "email" | "signup" | "recovery" = step === "code" ? codeKind : "email") {
    e?.preventDefault();
    const v = email.trim().toLowerCase();
    if (!validEmail(v)) return failEmail(kind === "recovery" ? "Enter your email above, then tap Forgot your password?" : "Please check this email address.");
    // A sign-in code creates an account for a new email, so it needs the 18+ attestation first.
    if (kind === "email" && useCode && !adult) { setAdultError("Please confirm you're 18 or older."); adultRef.current?.focus(); return; }
    setBusy(true);
    clearErrors();
    const auth = getClient().auth;
    const { error } = kind === "recovery" ? await auth.resetPasswordForEmail(v)
      : kind === "signup" ? await auth.resend({ type: "signup", email: v })
      : await auth.signInWithOtp({ email: v, options: { shouldCreateUser: true } });
    setBusy(false);
    if (error) {
      setError(error.status === 429 ? "Too many tries. Please wait a minute and try again." : "We couldn't send the email. Please try again.");
      return;
    }
    setEmail(v);
    toCode(kind);
  }

  async function verify(value: string) {
    setBusy(true);
    clearErrors();
    const { error } = await getClient().auth.verifyOtp({ email, token: value, type: codeKind });
    if (error) {
      setBusy(false);
      setError("That code didn't work. Check it, or send a new one.");
      return;
    }
    if (codeKind === "recovery") { setBusy(false); setPassword(""); setShowPw(false); setStep("newpw"); return; }
    // Full page load: the session cookie just changed, so every server check should see it fresh.
    window.location.assign(next);
  }

  // After a reset code: the person is signed in; they choose the password they'll use from now on.
  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) return failPassword("Your password needs at least 8 characters.");
    setBusy(true);
    clearErrors();
    const { error } = await getClient().auth.updateUser({ password });
    if (error) {
      setBusy(false);
      if (/different|same/i.test(error.message)) return setError("That's your current password. Choose a new one, or just continue.");
      if (/password/i.test(error.message)) return failPassword("Please choose a stronger password: at least 8 characters, not easy to guess.");
      return setError("We couldn't save your password. Please try again.");
    }
    window.location.assign(next);
  }

  function onCode(v: string) {
    const digits = v.replace(/\D/g, "").slice(0, CODE_LENGTH);
    setCode(digits);
    clearErrors();
    if (digits.length === CODE_LENGTH && !busy) verify(digits);
  }

  return (
    <div className="app-frame">
      <div className="px-4 pt-4">
        {step !== "code" ? (
          <Link href="/" aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-[14px] border border-line bg-surface">
            <BackIcon />
          </Link>
        ) : (
          <button type="button" aria-label="Back" onClick={() => { setStep("email"); clearErrors(); setCode(""); }} className="flex h-11 w-11 items-center justify-center rounded-[14px] border border-line bg-surface">
            <BackIcon />
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-4 pb-6 pt-4">
        <Logo size={34} />

        {step === "email" ? (
          <form onSubmit={betaCode ? betaSignIn : useCode ? sendCode : passwordSubmit} className="flex flex-1 flex-col gap-5" noValidate>
            <div>
              <h1 className="font-display text-[28px] font-extrabold leading-[1.05] tracking-[-0.5px]">{prelaunch ? "Beta tester sign in" : betaCode || useCode ? "Log in or join" : mode === "login" ? "Welcome back" : "Create your account"}</h1>
              <p className="mt-1.5 text-[14px] leading-normal text-muted">{betaCode ? (google ? "Continue with Google, or use the email you were invited with and your beta code." : "Use the email you were invited with and the beta code we gave you.")
                : useCode ? `We\u2019ll email you a ${CODE_LENGTH}-digit code. No password to remember.`
                : mode === "login" ? "Log in with your email and password." : "Choose a password with at least 8 characters. 18+ only."}</p>
            </div>
            {!betaCode && !useCode && (
              <div role="tablist" aria-label="Log in or create an account" className="grid grid-cols-2 gap-1 rounded-[16px] bg-line-soft p-1">
                {(["login", "signup"] as const).map((m) => (
                  <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); clearErrors(); }}
                    className={`h-11 rounded-[12px] text-[15px] font-bold ${mode === m ? "bg-surface text-ink shadow-sm" : "text-muted"}`}>
                    {m === "login" ? "Log in" : "Create account"}
                  </button>
                ))}
              </div>
            )}
            {google && (
              <>
                <button type="button" onClick={googleSignIn} disabled={busy}
                  className="flex h-12 items-center justify-center gap-3 rounded-[18px] border-2 border-line bg-surface text-[15px] font-bold text-ink disabled:opacity-60">
                  <GoogleG /> Continue with Google
                </button>
                <div className="flex items-center gap-3 text-xs font-semibold text-muted" aria-hidden="true">
                  <span className="h-px flex-1 bg-line" />or use your email<span className="h-px flex-1 bg-line" />
                </div>
              </>
            )}
            <div className="flex flex-col gap-2">
              <label htmlFor="email" className="text-[12px] font-bold">Email</label>
              <input
                id="email"
                ref={emailRef}
                type="email"
                inputMode="email"
                autoComplete="email"
                autoFocus
                value={email}
                onChange={(e) => { setEmail(e.target.value); setEmailError(null); setError(null); }}
                placeholder="you@example.com"
                aria-invalid={!!emailError}
                aria-describedby={emailError ? "email-error" : undefined}
                className={`h-[52px] w-full rounded-2xl border-2 bg-surface px-4 text-base outline-none focus:border-green ${emailError ? "border-warn" : "border-line"}`}
              />
              {emailError && <span id="email-error" role="alert" className="text-[12px] font-semibold text-warn">{emailError}</span>}
            </div>
            {!betaCode && !useCode && (
              <div className="flex flex-col gap-2">
                <label htmlFor="password" className="text-[12px] font-bold">Password</label>
                <div className="relative">
                  <input
                    id="password"
                    ref={passwordRef}
                    type={showPw ? "text" : "password"}
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); setPasswordError(null); setError(null); }}
                    onBlur={() => setPwTouched(true)}
                    aria-invalid={!!pwShownError}
                    aria-describedby={mode === "signup" ? (pwShownError ? "pw-hint pw-error" : "pw-hint") : pwShownError ? "pw-error" : undefined}
                    className={`h-[52px] w-full rounded-2xl border-2 bg-surface pl-4 pr-[72px] text-base outline-none focus:border-green ${pwShownError ? "border-warn" : "border-line"}`}
                  />
                  <button type="button" onClick={() => setShowPw((s) => !s)} aria-pressed={showPw} aria-label={showPw ? "Hide password" : "Show password"}
                    className="absolute inset-y-0 right-1 my-auto flex h-11 min-w-11 items-center justify-center px-2.5 text-[13px] font-bold text-green">{showPw ? "Hide" : "Show"}</button>
                </div>
                {mode === "signup" && <span id="pw-hint" className="text-[12px] text-muted">At least 8 characters.{password.length >= 8 ? ` Strength: ${pwStrength(password)}.` : ""}</span>}
                {pwShownError && <span id="pw-error" role="alert" className="text-[12px] font-semibold text-warn">{pwShownError}</span>}
              </div>
            )}
            {needsAdult && (
              <div className="flex flex-col gap-2">
                <label className="flex min-h-12 cursor-pointer items-center gap-3 text-[14px] font-semibold">
                  <input ref={adultRef} type="checkbox" checked={adult} aria-invalid={!!adultError} aria-describedby={adultError ? "adult-error" : undefined}
                    onChange={(e) => { setAdult(e.target.checked); setAdultError(null); }} className="m-0 h-6 w-6 flex-none accent-green" />
                  I confirm I&apos;m 18 or older
                </label>
                {adultError && <span id="adult-error" role="alert" className="text-[12px] font-semibold text-warn">{adultError}</span>}
              </div>
            )}
            {!betaCode && shownError && <span role="alert" className="text-[12px] font-semibold text-warn">{shownError}</span>}
            {betaCode && (
              <div className="flex flex-col gap-2">
                <label htmlFor="betacode" className="text-[12px] font-bold">Beta code</label>
                <input
                  id="betacode"
                  ref={betaRef}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  value={beta}
                  onChange={(e) => { setBeta(e.target.value); setBetaError(null); setError(null); }}
                  aria-invalid={!!betaError}
                  aria-describedby={betaError ? "beta-error" : undefined}
                  className={`h-[52px] w-full rounded-2xl border-2 bg-surface px-4 text-base uppercase tracking-[2px] outline-none focus:border-green ${betaError ? "border-warn" : "border-line"}`}
                />
                {betaError && <span id="beta-error" role="alert" className="text-[12px] font-semibold text-warn">{betaError}</span>}
                {shownError && <span role="alert" className="text-[12px] font-semibold text-warn">{shownError}</span>}
              </div>
            )}
            <div className="flex-1" />
            <div className="flex flex-col gap-2">
              <button type="submit" disabled={busy || !email.trim() || (betaCode && !beta.trim()) || (!betaCode && !useCode && !password) || (needsAdult && !adult)} className="flex h-12 items-center justify-center rounded-[18px] bg-green text-[16px] font-bold text-white disabled:bg-line disabled:text-muted">
                {betaCode ? (busy ? "Signing in..." : "Sign in") : useCode ? (busy ? "Sending..." : "Send me a code")
                  : mode === "login" ? (busy ? "Logging in..." : "Log in") : (busy ? "Creating your account..." : "Create account")}
              </button>
              {!busy && (!email.trim() || (betaCode && !beta.trim()) || (!betaCode && !useCode && !password) || (needsAdult && !adult)) && <span className="text-center text-xs font-semibold text-muted">{!email.trim() ? "Enter your email to continue." : betaCode ? "Enter your beta code to continue." : needsAdult && !adult ? "Confirm you're 18 or older to continue." : "Enter your password to continue."}</span>}
              {!betaCode && !useCode && (
                <button type="button" onClick={() => { setMode(mode === "login" ? "signup" : "login"); clearErrors(); }} className="min-h-11 text-sm font-bold text-green">
                  {mode === "login" ? "New to Nayboro? Create an account" : "Already have an account? Log in"}
                </button>
              )}
              {!betaCode && !useCode && mode === "login" && (
                <button type="button" disabled={busy} onClick={() => sendCode(undefined, "recovery")} className="-mt-2 min-h-11 text-xs font-semibold text-muted underline">Forgot your password?</button>
              )}
              {!betaCode && EMAIL_CODES && (
                <button type="button" onClick={() => { setUseCode((u) => !u); clearErrors(); }} className="-mt-2 min-h-11 text-xs font-semibold text-muted underline">{useCode ? "Use a password instead" : "Email me a code instead"}</button>
              )}
              <span className="text-center text-xs leading-[1.45] text-muted">By continuing you agree to our <Link href="/terms" className="font-semibold text-green underline">Terms</Link> and <Link href="/privacy" className="font-semibold text-green underline">Privacy policy</Link>.</span>
              {prelaunch ? (
                <span className="text-center text-xs leading-[1.45] text-muted">Not a beta tester? <a href={joinUrl} className="font-bold text-green underline">Join Nayboro</a> — it&apos;s open to everyone.</span>
              ) : (
                useCode ? <span className="text-center text-xs leading-[1.45] text-muted">New here? The same code creates your account. 18+ only.</span> : null
              )}
              <PublicFooter compact />
            </div>
          </form>
        ) : step === "code" ? (
          <div className="flex flex-1 flex-col gap-5">
            <div>
              <h1 className="font-display text-[28px] font-extrabold leading-[1.05] tracking-[-0.5px]">{codeKind === "signup" ? "Confirm your email" : codeKind === "recovery" ? "Reset your password" : "Check your email"}</h1>
              <p className="mt-1.5 text-[14px] leading-normal text-muted">
                {codeKind === "recovery" ? "If there\u2019s an account for " : "We sent a code to "}<b className="text-ink">{email}</b>{codeKind === "recovery" ? ", we sent it a code." : codeKind === "signup" ? " to check it\u2019s yours." : "."} It can take a minute. Check spam too.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="code" className="text-[12px] font-bold">{CODE_LENGTH}-digit code</label>
              <input
                id="code"
                ref={codeRef}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                value={code}
                onChange={(e) => onCode(e.target.value)}
                placeholder={"\u2022".repeat(CODE_LENGTH)}
                className="h-[58px] w-full rounded-[18px] border-2 border-line bg-surface px-4 text-center font-display text-[22px] font-extrabold tracking-[10px] outline-none focus:border-green"
              />
              {error && <span role="alert" className="text-[12px] font-semibold text-warn">{error}</span>}
            </div>
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => { setStep("email"); clearErrors(); setCode(""); }} className="min-h-11 text-sm font-bold text-green">Use a different email</button>
              <button type="button" disabled={wait > 0 || busy} onClick={() => sendCode()} className="min-h-11 text-sm font-bold text-green disabled:text-muted">
                {wait > 0 ? `Send again in ${wait}s` : "Send a new code"}
              </button>
            </div>
            <div className="flex-1" />
            <button type="button" disabled={busy || code.length < CODE_LENGTH} onClick={() => verify(code)} className="flex h-12 items-center justify-center rounded-[18px] bg-green text-[16px] font-bold text-white disabled:bg-line disabled:text-muted">
              {busy ? "Checking..." : "Continue"}
            </button>
            {!busy && code.length < CODE_LENGTH && <span className="text-center text-xs font-semibold text-muted">Enter the {CODE_LENGTH}-digit code from the email.</span>}
          </div>
        ) : (
          <form onSubmit={savePassword} className="flex flex-1 flex-col gap-5" noValidate>
            <div>
              <h1 className="font-display text-[28px] font-extrabold leading-[1.05] tracking-[-0.5px]">Choose a new password</h1>
              <p className="mt-1.5 text-[14px] leading-normal text-muted">You&apos;re signed in as <b className="text-ink">{email}</b>. Use this password next time you log in.</p>
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="newpw" className="text-[12px] font-bold">New password</label>
              <div className="relative">
                <input
                  id="newpw"
                  ref={passwordRef}
                  type={showPw ? "text" : "password"}
                  autoComplete="new-password"
                  autoFocus
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setPasswordError(null); setError(null); }}
                  onBlur={() => setPwTouched(true)}
                  aria-invalid={!!pwShownError}
                  aria-describedby={pwShownError ? "newpw-hint newpw-error" : "newpw-hint"}
                  className={`h-[52px] w-full rounded-2xl border-2 bg-surface pl-4 pr-[72px] text-base outline-none focus:border-green ${pwShownError ? "border-warn" : "border-line"}`}
                />
                <button type="button" onClick={() => setShowPw((s) => !s)} aria-pressed={showPw} aria-label={showPw ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-1 my-auto flex h-11 min-w-11 items-center justify-center px-2.5 text-[13px] font-bold text-green">{showPw ? "Hide" : "Show"}</button>
              </div>
              <span id="newpw-hint" className="text-[12px] text-muted">At least 8 characters.{password.length >= 8 ? ` Strength: ${pwStrength(password)}.` : ""}</span>
              {pwShownError && <span id="newpw-error" role="alert" className="text-[12px] font-semibold text-warn">{pwShownError}</span>}
              {error && <span role="alert" className="text-[12px] font-semibold text-warn">{error}</span>}
            </div>
            <div className="flex-1" />
            <button type="submit" disabled={busy || !password} className="flex h-12 items-center justify-center rounded-[18px] bg-green text-[16px] font-bold text-white disabled:bg-line disabled:text-muted">
              {busy ? "Saving..." : "Save password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

function BackIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 18l-6-6 6-6" />
    </svg>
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
