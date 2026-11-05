import { notFound } from "next/navigation";
import { CartLinePreview } from "@/features/round-two/dev-preview";
import { r2Mono } from "@/features/round-two/fonts";

// Visual harness with fixed sample data, for layout and motion checks without signing in.
export default async function Round2DevPreview({ searchParams }: { searchParams: Promise<{ sealed?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { sealed } = await searchParams;
  return <div className={`${r2Mono.variable} r2-dev-host`}><CartLinePreview sealed={sealed === "1"}/></div>;
}
