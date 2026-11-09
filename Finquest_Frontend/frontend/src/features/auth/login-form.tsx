"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, KeyRound, LoaderCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { adminApi } from "@/lib/api/admin";
import { ApiError } from "@/lib/api/client";

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [visible, setVisible] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setPending(true);
    const data = new FormData(event.currentTarget);
    const identifier = String(data.get("identifier") ?? "").trim().toLowerCase();
    const email = identifier.includes("@") ? identifier : `${identifier}@teams.finquest.invalid`;
    const { data: authData, error: authError } = await createClient().auth.signInWithPassword({
      email, password: String(data.get("password") ?? ""),
    });
    if (authError) { setError("The email or password was not accepted."); setPending(false); return; }
    sessionStorage.removeItem("finquest-welcome-deadline");
    const isTeam = !identifier.includes("@") || email.endsWith("@teams.finquest.invalid");
    if (isTeam) {
      if (typeof window !== "undefined" && authData?.session?.access_token) {
        localStorage.setItem("finquest_participant_token", authData.session.access_token);
        localStorage.setItem("finquest_participant_email", email);
      }
      router.replace("/welcome");
      router.refresh();
      return;
    }

    try {
      if (typeof window !== "undefined" && authData?.session?.access_token) {
        localStorage.setItem("finquest_admin_token", authData.session.access_token);
        localStorage.setItem("finquest_admin_email", email);
      }
      await adminApi.me();
      router.replace("/admin");
      router.refresh();
      return;
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 403) {
        if (typeof window !== "undefined" && authData?.session?.access_token) {
          localStorage.setItem("finquest_participant_token", authData.session.access_token);
          localStorage.setItem("finquest_participant_email", email);
        }
        router.replace("/welcome");
        router.refresh();
        return;
      } else {
        setError(reason instanceof Error ? reason.message : "Your account role could not be resolved.");
        setPending(false);
        return;
      }
    }
  }

  return <form className="login-form" onSubmit={submit} aria-describedby={error ? "login-error" : undefined}>
    <div className="field-group"><label htmlFor="identifier">Team Login ID or admin email</label>
      <input id="identifier" name="identifier" type="text" autoComplete="username" spellCheck={false} required /></div>
    <div className="field-group"><label htmlFor="password">Access phrase</label>
      <div className="password-field"><input id="password" name="password" type={visible ? "text" : "password"} autoComplete="current-password" required />
        <button type="button" className="icon-button" onClick={() => setVisible(value => !value)} aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible}>
          {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </button></div></div>
    {error ? <p id="login-error" className="form-error" role="alert">{error}</p> : null}
    <button className="button button-gold login-submit" disabled={pending}>
      {pending ? <LoaderCircle className="spin" aria-hidden="true" /> : <KeyRound aria-hidden="true" />} {pending ? "Verifying authority…" : "Enter investigation"}
    </button>
    <p className="form-help">Accounts are issued by competition organizers. Password managers and paste are supported.</p>
  </form>;
}
