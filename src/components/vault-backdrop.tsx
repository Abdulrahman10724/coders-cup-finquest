import Image from "next/image";
import { cn } from "@/lib/utils";

export function VaultBackdrop({ className }: { className?: string }) {
  return <div className={cn("vault-backdrop", className)} aria-hidden="true">
    <Image src="/assets/gringotts-vault.webp" alt="" fill sizes="100vw" priority className="vault-image" />
    <div className="vault-shade" />
  </div>;
}
