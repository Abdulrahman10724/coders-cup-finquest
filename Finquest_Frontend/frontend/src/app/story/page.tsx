import type { Metadata } from "next";
import { StoryPlayer } from "@/features/story/story-player";
import { VaultBackdrop } from "@/components/vault-backdrop";

export const metadata: Metadata = { title: "The opening brief" };

export default function StoryPage() {
  return <StoryPlayer backdrop={<VaultBackdrop className="story-backdrop" />} />;
}
