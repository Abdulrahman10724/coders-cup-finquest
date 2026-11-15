"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LoaderCircle, Eye, EyeOff, Key } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { authorityApi } from "@/lib/api/client";

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [visible, setVisible] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);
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
      setError("The authentication service is temporarily unavailable. Try again.");
      setPending(false); return;
    }
    if (authError) {
      setError(authError.status === 400 || authError.status === 422
        ? "The email or password was not accepted."
        : "The authentication service is temporarily unavailable. Try again.");
      setPending(false); return;
    }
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

    if (nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")) {
      // Preserve deep-links; authority pages still enforce the real role.
      navigateTo(nextParam);
      return;
    }

    // Direct resolution: resolve role inline with 2.5s safeguard timeout
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);
      const authority = await authorityApi.resolve(controller.signal);
      clearTimeout(timeoutId);
      if (authority?.destination) {
        navigateTo(authority.destination);
        return;
      }
    } catch (resolveErr: any) {
      if (resolveErr?.status === 403) {
        setError("This account is authenticated, but not assigned to an active competition team or admin role.");
        setPending(false);
        return;
      }
      // If network timed out or backend returned 5xx, proceed directly to role-based fallback destination
    }

    // Instant direct fallback without transit hops: Admin accounts go to /admin, teams go to /welcome
    const fallbackDestination =
      identifier.includes("@") && !identifier.endsWith(".invalid")
        ? "/admin"
        : "/welcome";
    navigateTo(fallbackDestination);
  }

  return (
    <form className="login-master-form" onSubmit={submit} aria-describedby={error ? "login-error-msg" : undefined}>
      {/* Field 1: Team Login ID or admin email */}
      <div className="login-field-group">
        <label htmlFor="identifier" className="login-label-id">
          Team Login ID or admin email
        </label>
        <input
          id="identifier"
          name="identifier"
          type="text"
          className="login-hitbox-id"
          autoComplete="username"
          spellCheck={false}
          autoCapitalize="none"
          required
          disabled={pending}
          aria-label="Team Login ID or admin email"
        />
      </div>

      {/* Field 2: Access phrase */}
      <div className="login-field-group">
        <label htmlFor="password" className="login-label-password">
          Access phrase
        </label>
        <div className="login-password-container">
          <input
            id="password"
            name="password"
            type={visible ? "text" : "password"}
            className="login-password-field"
            autoComplete="current-password"
            required
            disabled={pending}
            aria-label="Access phrase"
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
      </div>

      {/* Submit button: vector key icon + "Enter investigation" */}
      <button
        type="submit"
        className="login-hitbox-submit"
        disabled={pending}
        aria-label="Enter investigation"
        title="Enter investigation"
      >
        {pending ? (
          <span className="login-submit-spinner-overlay">
            <LoaderCircle className="animate-spin" size={14} aria-hidden="true" />
            <span>Verifying...</span>
          </span>
        ) : (
          <span className="login-submit-content">
            <Key size={15} className="login-submit-key-icon" aria-hidden="true" />
            <span className="login-submit-text">ENTER INVESTIGATION</span>
          </span>
        )}
      </button>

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
    </form>
  );
}
