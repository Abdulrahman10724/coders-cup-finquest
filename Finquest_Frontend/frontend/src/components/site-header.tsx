import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";

export function SiteHeader() {
  return <header className="site-header page-width">
    <Brand />
    <nav aria-label="Main navigation" className="main-nav">
      <a href="#chronicles">The chronicles</a>
      <a href="#your-mission">Your mission</a>
      <Button variant="outline" size="small" asChild><Link href="/story">Enter the bank <ArrowUpRight size={16} aria-hidden="true" /></Link></Button>
    </nav>
  </header>;
}
