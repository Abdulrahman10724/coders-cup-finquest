import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Building2, ShieldCheck } from "lucide-react";
import { BankSeal, Wordmark } from "@/components/brand";
import { LoginForm } from "@/features/auth/login-form";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Participant access" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const { next } = await searchParams;
  if (data?.claims) redirect(next === "/admin" ? "/admin" : "/dashboard");
  return <main id="main-content" className="login-page">
    <section className="login-identity" aria-labelledby="login-title">
      <Link href="/" className="login-wordmark"><Wordmark /></Link>
      <div className="login-seal"><BankSeal /></div>
      <p className="login-authority"><ShieldCheck aria-hidden="true" /> Authorized investigation portal</p>
      <h1 id="login-title">The bank remembers every signature.</h1>
      <p>Present the credentials issued to your investigation unit. Your team, evidence and official submissions remain isolated from every other unit.</p>
      <div className="login-institution"><Building2 aria-hidden="true" /><span>Gringotts Special Investigations<br /><small>Competition operations desk</small></span></div>
    </section>
    <section className="login-panel" aria-label="Participant sign in">
      <div><p className="section-kicker">Identity verification</p><h2>Enter your credentials</h2><p>Access is monitored and recorded in the official audit ledger.</p></div>
      <LoginForm />
      <Link href="/" className="quiet-link">Return to the public entrance</Link>
    </section>
  </main>;
}
