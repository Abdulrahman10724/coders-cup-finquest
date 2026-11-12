"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LoaderCircle, Eye, EyeOff, Key } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { adminApi } from "@/lib/api/admin";
import { ApiError } from "@/lib/api/client";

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
    const identifier = String(data.get("identifier") ?? "").trim().toLowerCase();
    const email = identifier.includes("@") ? identifier : `${identifier}@teams.finquest.invalid`;

    const { data: authData, error: authError } = await createClient().auth.signInWithPassword({
      email,
      password: String(data.get("password") ?? ""),
    });

    if (authError) {
      setError("The team ID or access phrase was not accepted by the bank.");
      setPending(false);
      return;
    }

    sessionStorage.removeItem("finquest-welcome-deadline");
    const nextParam = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("next") : null;
    const isTeam = !identifier.includes("@") || email.endsWith("@teams.finquest.invalid");

    if (isTeam) {
      if (typeof window !== "undefined" && authData?.session?.access_token) {
        localStorage.setItem("finquest_participant_token", authData.session.access_token);
        localStorage.setItem("finquest_participant_email", email);
      }
      const target = nextParam && nextParam.startsWith("/") && !nextParam.startsWith("/admin") ? nextParam : "/welcome";
      router.replace(target);
      router.refresh();
      return;
    }

    try {
      if (typeof window !== "undefined" && authData?.session?.access_token) {
        localStorage.setItem("finquest_admin_token", authData.session.access_token);
        localStorage.setItem("finquest_admin_email", email);
      }
      await adminApi.me();
      const target = nextParam && nextParam.startsWith("/") ? nextParam : "/admin";
      router.replace(target);
      router.refresh();
      return;
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 403) {
        if (typeof window !== "undefined" && authData?.session?.access_token) {
          localStorage.setItem("finquest_participant_token", authData.session.access_token);
          localStorage.setItem("finquest_participant_email", email);
        }
        const target = nextParam && nextParam.startsWith("/") && !nextParam.startsWith("/admin") ? nextParam : "/welcome";
        router.replace(target);
        router.refresh();
        return;
      } else {
        setError(reason instanceof Error ? reason.message : "Your account role could not be resolved.");
        setPending(false);
        return;
      }
    }
  }

  return (
    <form className="login-master-form" onSubmit={submit} aria-describedby={error ? "login-error-msg" : undefined}>
      {/* Label 1: Team Login ID or admin email */}
      <label htmlFor="identifier" className="login-label-id">
        Team Login ID or admin email
      </label>

      {/* Input 1: Team Login ID */}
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

      {/* Label 2: Access phrase */}
      <label htmlFor="password" className="login-label-password">
        Access phrase
      </label>

      {/* Input 2 container: Gold filigree box with inner input and eye toggle */}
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
            <span className="login-submit-text">Enter investigation</span>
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
