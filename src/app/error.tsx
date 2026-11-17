"use client";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main id="main-content" className="fallback-screen"><h1>The passage could not be opened.</h1><p>Try loading this page again, or return to the entrance.</p><Button onClick={reset}>Try again</Button><Link href="/" className="quiet-link">Return to entrance</Link></main>;
}
