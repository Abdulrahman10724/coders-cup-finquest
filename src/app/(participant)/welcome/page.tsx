import type { Metadata } from "next";
import { WelcomeTransition } from "@/features/auth/welcome-transition";

export const metadata: Metadata = { title: "Welcome to Gringotts" };

export default function WelcomePage() {
  return <WelcomeTransition />;
}
