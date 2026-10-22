import type { ReactNode } from "react";
import { AlertTriangle, LockKeyhole } from "lucide-react";
import type { RoundState } from "@/types/api";

export function PageHeading({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <header className="workspace-heading"><div><p className="section-kicker">Gringotts investigation ledger</p><h1>{title}</h1><p>{description}</p></div>{action}</header>;
}

export function StatusMark({ state }: { state: RoundState | string }) {
  const label = state.replaceAll("_", " ");
  return <span className={`status-mark status-${state}`}><i aria-hidden="true" />{label}</span>;
}

export function LockedPanel({ message }: { message: string }) {
  return <div className="locked-panel"><LockKeyhole aria-hidden="true" /><h2>Vault remains sealed</h2><p>{message}</p></div>;
}

export function InlineError({ message, retry }: { message: string; retry?: () => void }) {
  return <div className="inline-error" role="alert"><AlertTriangle aria-hidden="true" /><div><strong>Request interrupted</strong><p>{message}</p></div>{retry ? <button className="button button-outline" onClick={retry}>Try again</button> : null}</div>;
}

export function formatDate(value: string | null) {
  return value ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" }).format(new Date(value)) : "Not scheduled";
}
