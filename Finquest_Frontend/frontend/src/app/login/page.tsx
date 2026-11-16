import type { Metadata } from "next";
import Image from "next/image";
import { LoginForm } from "@/features/auth/login-form";
import { LoginStage } from "@/features/auth/login-stage";
import "@/styles/login-redesign.css";

export const metadata: Metadata = {
  title: "Authorized Investigation Portal | Gringotts Special Investigations",
  description: "Present the credentials issued to your investigation unit. Gringotts Special Investigations portal.",
};

export default function LoginPage() {
  return (
    <main id="main-content" className="login-viewport-container">
      <LoginStage>
        {/* Left Hero Area: 100% Native Vector Typography */}
        <aside className="login-hero-container" aria-label="Portal Introduction">
          {/* Top Brand Logo */}
          <div className="login-hero-brand-block">
            <span className="login-hero-brand-title">FINQUEST</span>
            <span className="login-hero-brand-sub">The Gringotts Chronicles</span>
          </div>

          {/* Gold Bank Crest Emblem Badge */}
          <div className="login-hero-emblem-badge" aria-hidden="true">
            <svg className="login-hero-emblem-icon" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2L2 7V9H22V7L12 2ZM4 11V18H7V11H4ZM10 11V18H14V11H10ZM17 11V18H20V11H17ZM2 20V22H22V20H2Z" />
            </svg>
            <span className="login-hero-emblem-text">AUTHORIZED</span>
          </div>

          <div className="login-hero-middle">
            {/* Eyebrow / Kicker */}
            <div className="login-hero-eyebrow">
              <svg className="login-hero-shield-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="M9 12l2 2 4-4" />
              </svg>
              <span>AUTHORIZED INVESTIGATION PORTAL</span>
            </div>

            {/* Monumental Hero Headline */}
            <h1 className="login-hero-headline">
              THE BANK<br />
              REMEMBERS<br />
              EVERY SIGNATURE.
            </h1>

            {/* Body paragraph */}
            <p className="login-hero-body">
              Present the credentials issued to your investigation unit. Your team, evidence and official submissions remain isolated from every other unit.
            </p>
          </div>

          {/* Bottom Left Footer */}
          <div className="login-hero-footer">
            <div className="login-hero-footer-title">
              <svg className="login-hero-footer-icon" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2L2 7V9H22V7L12 2ZM4 11V18H7V11H4ZM10 11V18H14V11H10ZM17 11V18H20V11H17ZM2 20V22H22V20H2Z" />
              </svg>
              <span>GRINGOTTS SPECIAL INVESTIGATIONS</span>
            </div>
            <span className="login-hero-footer-sub">Competition investigation desk</span>
          </div>
        </aside>

        {/* Ultra-Sharp 4K Vector Emerald Wax Seal directly overlaying the certificate stamp */}
        <div className="login-card-emerald-seal-overlay" aria-hidden="true">
          <div className="login-seal-motion">
            <Image
              src="/assets/gringotts-emerald-seal-ultra.svg"
              alt="Gringotts Bank Emerald Wax Seal"
              width={104}
              height={104}
              priority
              className="login-card-seal-vector-img"
            />
            <span className="login-seal-ripple" />
          </div>
        </div>

        {/* Right Certificate Card Inner Stage: Perfectly Centered */}
        <section className="login-certificate-stage" aria-label="Credentials Verification Card">
          <div className="login-card-tilt">
          <div className="login-card-anim">
          <div className="login-card-header-clean">
            <p className="login-card-kicker">IDENTITY VERIFICATION</p>
            <h2 className="login-card-heading">ENTER YOUR CREDENTIALS</h2>
            <p className="login-card-subtext">
              Access is monitored and recorded in the official audit ledger.
            </p>
          </div>

          <LoginForm />
          </div>
          </div>
        </section>
      </LoginStage>
    </main>
  );
}
