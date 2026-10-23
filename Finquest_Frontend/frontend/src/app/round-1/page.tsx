"use client";

import { useState } from "react";
import {
  Cinema,
  RowsFx,
  StampText,
  RedGlow,
  TrailFx,
  MissionParchment,
  FinaleText,
  type Scene,
} from "@/components/cinema/Cinema";
import { Round1Workspace } from "@/components/investigation/Round1Workspace";

const SCENES: Scene[] = [
  {
    id: 1,
    dur: 10,
    img: "/assets/bank.jpg",
    motion: "in",
    tint: "rgba(10, 16, 26, 0.35)",
    intensity: 0.2,
    cues: [
      { at: 1.5, kind: "title", text: "Gringotts Wizarding Bank", dur: 2.8 },
      { at: 4.8, kind: "title", text: "Finquest", dur: 2.4 },
      { at: 7.5, kind: "title", text: "Round I — The Cursed Ledger", dur: 2.5 },
    ],
  },
  {
    id: 2,
    dur: 12,
    img: "/assets/ledger.jpg",
    motion: "push",
    tint: "rgba(12, 22, 16, 0.3)",
    intensity: 0.35,
    fx: (l) => (
      <>
        <StampText local={l} at={2} text="VAULT 713" className="absolute left-[33%] top-[52%]" />
        <RowsFx
          local={l}
          rows={[
            "Vault 312 · 4,120 G",
            "Vault 687 · 1,950 G",
            "Vault 687 · 1,950 G",
            "Vault ███ · —— G",
            "Vault 711 · −350 G",
          ]}
        />
      </>
    ),
    cues: [],
  },
  {
    id: 3,
    dur: 10,
    img: "/assets/vaults.jpg",
    motion: "pan",
    tint: "rgba(8, 14, 24, 0.45)",
    intensity: 0.5,
    fx: () => <RedGlow />,
    cues: [],
  },
  {
    id: 4,
    dur: 12,
    img: "/assets/records.jpg",
    motion: "push",
    tint: "rgba(18, 12, 6, 0.25)",
    intensity: 0.65,
    fx: (l) => <TrailFx local={l} text="Vault 7·· → Morsmordre Holdings → 750 G" />,
    cues: [
      { at: 6, kind: "whisper", who: "Hermione", text: "That's not possible…", dur: 3.2 },
    ],
  },
  {
    id: 5,
    dur: 13,
    img: "/assets/ledger.jpg",
    motion: "in",
    tint: "rgba(10, 16, 12, 0.45)",
    intensity: 0.55,
    cues: [
      { at: 1, kind: "line", who: "Griphook", text: "Seven vaults have reported discrepancies.", dur: 3 },
      { at: 4.5, kind: "line", who: "Griphook", text: "And someone has been moving gold through records that do not add up.", dur: 3.5 },
      { at: 8.2, kind: "line", who: "Harry", text: "Do you know who's behind it?", dur: 2 },
      { at: 10.4, kind: "line", who: "Griphook", text: "No. …But I know this—if these records cannot be trusted, neither can the trail they reveal.", dur: 2.6 },
    ],
  },
  {
    id: 6,
    dur: 10,
    img: "/assets/bank.jpg",
    motion: "push",
    tint: "rgba(8, 12, 22, 0.55)",
    intensity: 0.8,
    cues: [
      { at: 1.5, kind: "line", who: "Dumbledore", text: "Then we must begin with the records.", dur: 3 },
      { at: 5.5, kind: "line", who: "Dumbledore", text: "Find the truth hidden among the numbers.", dur: 4 },
    ],
  },
  {
    id: 7,
    dur: 9,
    motion: "in",
    tint: "transparent",
    intensity: 0.7,
    fx: (l) => (
      <MissionParchment
        local={l}
        lines={[
          { at: 1.4, text: "Gringotts Needs Investigators.", kind: "small" },
          { at: 3.2, text: "Round I", kind: "round" },
          { at: 4.4, text: "The Cursed Ledger", kind: "big" },
          { at: 6, text: "The trail begins with the numbers.", kind: "body" },
        ]}
      />
    ),
    cues: [],
  },
  {
    id: 8,
    dur: 8,
    img: "/assets/vaults.jpg",
    motion: "push",
    tint: "rgba(6, 10, 18, 0.55)",
    intensity: 0.9,
    fx: (l) => (
      <FinaleText local={l} at={3.5} subAt={5} text="Round I Begins." sub="Your first mission awaits." />
    ),
    cues: [],
  },
];

export default function Round1Page() {
  const [viewingCinema, setViewingCinema] = useState(true);

  if (viewingCinema) {
    return (
      <Cinema
        mode="ledger"
        scenes={SCENES}
        card={{
          eyebrow: "A FinTech Investigation · Gringotts Vault Zero",
          title: "Finquest",
          subtitle: "Round I — The Cursed Ledger",
          button: "Begin Round I",
          hint: "Sound on · ~86 seconds cinematic prologue",
          bg: "/assets/vaults.jpg",
        }}
        end={{
          heading: "Round I Begins.",
          sub: "Inspect the corrupted folios, clean the discrepancies, and uncover the Morsmordre network.",
          next: {
            label: "Open Investigation Workspace →",
            onClick: () => setViewingCinema(false),
          },
        }}
        onComplete={() => setViewingCinema(false)}
      />
    );
  }

  return <Round1Workspace onReplayCinema={() => setViewingCinema(true)} />;
}
