import Link from "next/link";
import { BankSeal } from "@/components/brand";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return <main id="main-content" className="fallback-screen"><BankSeal /><p className="section-kicker">An unmarked passage</p><h1>This vault is not on the map.</h1><p>The page you requested could not be found.</p><Button asChild><Link href="/">Return to the bank entrance</Link></Button></main>;
}
