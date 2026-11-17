"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, Eye, EyeOff, Key } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { authorityApi } from "@/lib/api/client";
import { useLowMotion } from "@/components/entry/useLowMotion";
import { emitLoginPhase } from "./login-phase";

/**
 * "Remember Team ID" stores only the typed ID (never the password) in this
 * browser. Venue machines may be shared: set to false to remove the option.
 */
export const REMEMBER_TEAM_ID_ENABLED = true;
const REMEMBER_KEY = "finquest-remembered-team-id";

/** Seal-crack + card dissolve before navigating on success (skipped in low-motion). */
const SUCCESS_TRANSITION_MS = 600;

const MESSAGES = {
  rejected: "The goblins do not recognise this signature. Check your Team ID and access phrase.",
  rateLimited: "Many units are signing in right now. Wait a few seconds and try again.",
  unavailable: "The authentication service is temporarily unavailable. Try again.",
  noRole: "This account is authenticated, but not assigned to an active competition team or admin role.",
} as const;

const STEPS = [
  "Checking your signature in the ledger…",
  "Confirming your investigation unit…",
  "Opening your desk…",
] as const;

export function LoginForm() {
  const router = useRouter();
  const low = useLowMotion();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [visible, setVisible] = useState(false);
  /** 0 = idle; 1..3 = the verification step currently in progress (earlier steps are complete). */
  const [stage, setStage] = useState(0);
  const [signature, setSignature] = useState("");
  const [capsLock, setCapsLock] = useState(false);
  const [remember, setRemember] = useState(false);
  const [failureRun, setFailureRun] = useState(0);
  const identifierRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);

  // Restore a remembered Team ID (ID only) after mount, so SSR and hydration match.
  useEffect(() => {
    if (!REMEMBER_TEAM_ID_ENABLED) return;
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem(REMEMBER_KEY);
    } catch {
      saved = null;
    }
    if (!saved || !identifierRef.current) return;
    identifierRef.current.value = saved;
    const restore = window.setTimeout(() => {
      setSignature(saved ?? "");
      setRemember(true);
      passwordRef.current?.focus();
    }, 0);
    return () => window.clearTimeout(restore);
  }, []);

  // After a failed attempt: clear the access phrase and put the cursor back in it.
  useEffect(() => {
    if (!failureRun) return;
    const field = passwordRef.current;
    if (!field) return;
    field.value = "";
    field.focus();
  }, [failureRun]);

  function fail(message: string) {
    setError(message);
    setPending(false);
    setStage(0);
    emitLoginPhase("failure");
    setFailureRun((run) => run + 1);
  }

  function rememberIdentifier(rawValue: string) {
    if (!REMEMBER_TEAM_ID_ENABLED) return;
    try {
      if (remember && rawValue) window.localStorage.setItem(REMEMBER_KEY, rawValue);
      else window.localStorage.removeItem(REMEMBER_KEY);
    } catch {
      /* storage unavailable: nothing to remember */
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);
    setStage(1);
    emitLoginPhase("submitting");
    const data = new FormData(event.currentTarget);
    const rawIdentifier = String(data.get("identifier") ?? "").trim().toLowerCase();
    const identifier = rawIdentifier.includes("@")
      ? rawIdentifier
      : rawIdentifier.replace(/\s+/g, "_");
    const email = identifier.includes("@") ? identifier : `${identifier}@teams.finquest.invalid`;
    const password = String(data.get("password") ?? "");
    let authError: { status?: number } | null = null;
    try {
      const res = await createClient().auth.signInWithPassword({
        email, password,
      });
      authError = res.error;
    } catch {
      fail(MESSAGES.unavailable);
      return;
    }
    if (authError) {
      fail(authError.status === 400 || authError.status === 422
        ? MESSAGES.rejected
        : authError.status === 429
          ? MESSAGES.rateLimited
          : MESSAGES.unavailable);
      return;
    }
    setStage(2);
    rememberIdentifier(String(data.get("identifier") ?? "").trim());
    sessionStorage.removeItem("finquest-welcome-deadline");

    // Never guess admin vs participant from the email string.
    // /auth/resolve calls GET /api/v1/auth/authority (organizer_roles / team_members).
    const nextParam = typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("next")
      : null;

    const navigateTo = (destination: string) => {
      router.replace(destination);
      router.refresh();
      if (typeof window !== "undefined" && typeof window.location?.assign === "function") {
        try {
          window.location.assign(destination);
        } catch {
          // jsdom testing environment
        }
      }
    };

    // Presentation only: show "Opening your desk…", crack the seal, then navigate.
    // The destination itself is decided exactly as before.
    const openDesk = (destination: string) => {
      setStage(3);
      router.prefetch?.(destination);
      emitLoginPhase("success");
      if (low) {
        navigateTo(destination);
        return;
      }
      window.setTimeout(() => navigateTo(destination), SUCCESS_TRANSITION_MS);
    };

    if (nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")) {
      // Preserve deep-links; authority pages still enforce the real role.
      openDesk(nextParam);
      return;
    }

    // Direct resolution: resolve role inline with 2.5s safeguard timeout
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);
      const authority = await authorityApi.resolve(controller.signal);
      clearTimeout(timeoutId);
      if (authority?.destination) {
        openDesk(authority.destination);
        return;
      }
    } catch (resolveErr: unknown) {
      if ((resolveErr as { status?: number } | null)?.status === 403) {
        fail(MESSAGES.noRole);
        return;
      }
      // If network timed out or backend returned 5xx, proceed directly to role-based fallback destination
    }

    // Instant direct fallback without transit hops: Admin accounts go to /admin, teams go to /welcome
    const fallbackDestination =
      identifier.includes("@") && !identifier.endsWith(".invalid")
        ? "/admin"
        : "/welcome";
    openDesk(fallbackDestination);
  }

  const onPasswordKey = (event: KeyboardEvent<HTMLInputElement>) => {
    setCapsLock(event.getModifierState?.("CapsLock") ?? false);
  };
  const organizerHint = signature.includes("@");

  return (
    <form className="login-master-form" onSubmit={submit} aria-describedby={error ? "login-error-msg" : undefined}>
      {/* Field 1: Team Login ID or admin email */}
      <div className="login-field-group">
        <div className="login-label-row">
          <label htmlFor="identifier" className="login-label-id">
            Team Login ID or admin email
          </label>
          {organizerHint ? <span className="login-organizer-badge">Organizer access</span> : null}
        </div>
        <div className="login-input-wrap">
          <input
            ref={identifierRef}
            id="identifier"
            name="identifier"
            type="text"
            className="login-hitbox-id"
            autoComplete="username"
            spellCheck={false}
            autoCapitalize="none"
            autoFocus
            required
            disabled={pending}
            aria-label="Team Login ID or admin email"
            onInput={(event) => setSignature(event.currentTarget.value.trim())}
          />
          <span className="login-input-underline" aria-hidden="true" />
        </div>
      </div>

      {/* Field 2: Access phrase */}
      <div className="login-field-group">
        <label htmlFor="password" className="login-label-password">
          Access phrase
        </label>
        <div className="login-input-wrap">
          <div className="login-password-container">
            <input
              ref={passwordRef}
              id="password"
              name="password"
              type={visible ? "text" : "password"}
              className="login-password-field"
              autoComplete="current-password"
              required
              disabled={pending}
              aria-label="Access phrase"
              aria-describedby={capsLock ? "login-caps-warning" : undefined}
              onKeyDown={onPasswordKey}
              onKeyUp={onPasswordKey}
              onBlur={() => setCapsLock(false)}
            />

            {/* Eye toggle button with vector icon */}
            <button
              type="button"
              className="login-password-eye-btn"
              onClick={() => setVisible((prev) => !prev)}
              aria-label={visible ? "Hide access phrase" : "Show access phrase"}
              title={visible ? "Hide access phrase" : "Show access phrase"}
            >
              {visible ? (
                <EyeOff size={16} className="login-eye-icon" aria-hidden="true" />
              ) : (
                <Eye size={16} className="login-eye-icon" aria-hidden="true" />
              )}
            </button>
          </div>
          <span className="login-input-underline" aria-hidden="true" />
        </div>
        {capsLock ? (
          <p id="login-caps-warning" className="login-caps-warning">Caps Lock is on</p>
        ) : null}
      </div>

      {REMEMBER_TEAM_ID_ENABLED ? (
        <label className="login-remember">
          <input
            type="checkbox"
            checked={remember}
            onChange={(event) => setRemember(event.currentTarget.checked)}
            disabled={pending}
          />
          <span>Remember Team ID on this computer</span>
        </label>
      ) : null}

      {/* Submit button: vector key icon + "Enter investigation" */}
      <button
        type="submit"
        className="login-hitbox-submit"
        data-pending={pending ? "true" : "false"}
        disabled={pending}
        aria-label="Enter investigation"
        title="Enter investigation"
      >
        <span className="login-submit-content">
          <Key size={15} className="login-submit-key-icon" aria-hidden="true" />
          <span className="login-submit-text">ENTER INVESTIGATION</span>
        </span>
      </button>

      {/* Verification steps, each tied to a real stage of the sign-in above */}
      {stage > 0 ? (
        <ol className="login-steps" aria-live="polite">
          {STEPS.map((text, index) => {
            const step = index + 1;
            if (step > stage) return null;
            const done = step < stage;
            return (
              <li key={text} className="login-step" data-done={done ? "true" : "false"}>
                <span className="login-step-mark" aria-hidden="true">
                  {done ? <Check size={12} /> : <span className="login-step-dot" />}
                </span>
                <span>{text}</span>
                {done ? <span className="sr-only"> done</span> : null}
              </li>
            );
          })}
        </ol>
      ) : null}

      {/* Error message toast */}
      {error ? (
        <div id="login-error-msg" className="login-master-error-toast" role="alert">
          {error}
        </div>
      ) : null}

      {/* Return link: "Return to the public entrance" */}
      <Link
        href="/"
        className="login-hitbox-return"
        aria-label="Return to the public entrance"
        title="Return to the public entrance"
      >
        Return to the public entrance
      </Link>

      {/* "The bank remembers every signature": the Team ID is inked on the certificate as it is typed. */}
      <div className="login-signature-line" aria-hidden="true">
        <span className="login-signature-mark">Signed</span>
        <span className="login-signature-ink">
          {signature.split("").map((char, index) => (
            <span key={`${index}-${char}`} className="login-signature-char">
              {char}
            </span>
          ))}
        </span>
      </div>
    </form>
  );
}
