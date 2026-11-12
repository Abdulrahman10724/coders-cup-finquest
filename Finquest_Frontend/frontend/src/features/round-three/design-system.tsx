import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";

type DeskBackgroundProps = HTMLAttributes<HTMLDivElement>;

export function DeskBackground({ className = "", ...props }: DeskBackgroundProps) {
  return <div className={`r3-desk-background ${className}`.trim()} {...props} />;
}

type DocumentSheetProps = HTMLAttributes<HTMLElement> & { children: ReactNode };

export function DocumentSheet({ className = "", children, ...props }: DocumentSheetProps) {
  return <article className={`r3-document-sheet ${className}`.trim()} {...props}>{children}</article>;
}

export function DocMasthead({
  organization,
  title,
  reference,
  status,
  children,
  className = "",
}: {
  organization: string;
  title: string;
  reference: string;
  status?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header className={`r3-doc-masthead ${className}`.trim()}>
      <div className="r3-doc-masthead-copy">
        <p className="r3-doc-organization r3-air-corp">{organization}</p>
        <h1 className="r3-air-title">{title}</h1>
        <p className="r3-doc-reference r3-air-meta">
          <span>{reference}</span>
          {status ? <><span aria-hidden="true">·</span><span>{status}</span></> : null}
        </p>
      </div>
      {children ? <div className="r3-doc-masthead-extra">{children}</div> : null}
    </header>
  );
}

export function FieldRow({
  label,
  children,
  mono = false,
  className = "",
}: {
  label: string;
  children: ReactNode;
  mono?: boolean;
  className?: string;
}) {
  return (
    <div className={`r3-field-row ${mono ? "is-mono" : ""} ${className}`.trim()}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function Stamp({
  children,
  tone = "brass",
  className = "",
}: {
  children: ReactNode;
  tone?: "brass" | "verdigris" | "oxblood" | "umber";
  className?: string;
}) {
  return <span className={`r3-ink-stamp is-${tone} ${className}`.trim()}>{children}</span>;
}

export function WaxSeal({
  children = "G",
  tone = "brass",
  className = "",
}: {
  children?: ReactNode;
  tone?: "brass" | "bronze" | "umber" | "ink" | "ivory" | "slate";
  className?: string;
}) {
  return <span className={`r3-wax-seal is-${tone} ${className}`.trim()} aria-hidden="true">{children}</span>;
}

type BrassButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary";
  children: ReactNode;
};

export function BrassButton({
  variant = "primary",
  className = "",
  children,
  ...props
}: BrassButtonProps) {
  return (
    <button className={`r3-brass-button is-${variant} ${className}`.trim()} {...props}>
      {children}
    </button>
  );
}

export function RedactedStrip({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`r3-redacted-strip ${className}`.trim()}>{children}</p>;
}
