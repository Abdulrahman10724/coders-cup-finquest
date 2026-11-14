"use client";

import { useState } from "react";
import Image from "next/image";
import { Feather, LockKeyhole } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatDate } from "@/components/competition/shared";
import { apiRequest } from "@/lib/api/client";
import type { StoryEvent } from "@/types/api";

export function OwlDispatch({
  message,
  refresh,
}: {
  message?: StoryEvent;
  refresh: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");

  // Default fallback matching the exact reference image
  const displayMessage = message ?? {
    id: "sample-dispatch",
    speaker: "Snape",
    visibility: "confidential",
    title: "A PATTERN BENEATH THE TOTALS",
    content:
      "Do not assume that every repeated transaction is accidental. Trace the parties and timing before drawing a conclusion.",
    published_at: "2008-11-01T19:00:00Z",
    read_at: null,
  };

  async function read() {
    setOpen(true);
    if (!message || message.read_at) return;
    try {
      await apiRequest(`/story-events/${message.id}/read`, { method: "POST" });
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The read receipt could not be recorded.");
    }
  }

  return (
    <>
      <section
        className="desk-owl-dispatch"
        onClick={() => void read()}
        aria-label={`${displayMessage.speaker}: ${displayMessage.title}`}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            void read();
          }
        }}
      >
        {/* Authentic Red Wax Seal at top right */}
        <div className="desk-owl-seal" aria-hidden="true">
          <Image
            src="/assets/gringotts-red-seal-4k.png"
            alt="Gringotts Red Wax Seal"
            width={52}
            height={52}
            priority
            className="desk-owl-seal-img"
          />
        </div>

        <div>
          {/* Header */}
          <div className="desk-owl-header">
            <Feather className="desk-owl-feather-icon" aria-hidden="true" />
            <span className="desk-owl-kicker">LATEST OFFICIAL MESSAGE</span>
          </div>

          <h3 id="owl-dispatch-title" className="desk-owl-title">
            OWL DISPATCH
          </h3>

          <div className="desk-owl-meta">
            <strong>{displayMessage.speaker}</strong>
            {displayMessage.visibility === "confidential" ? (
              <span className="desk-owl-confidential">
                <LockKeyhole size={11} aria-hidden="true" />
                Confidential
              </span>
            ) : null}
          </div>

          <p className="desk-owl-body">{displayMessage.content}</p>
        </div>

        <time className="desk-owl-time">
          {message?.published_at ? formatDate(message.published_at) : "1 Nov 2008, 19:00"}
        </time>
      </section>

      {/* Modal Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="dispatch-dialog">
          <span className="dispatch-dialog-meta">
            {displayMessage.speaker} ·{" "}
            {message?.published_at ? formatDate(message.published_at) : "1 Nov 2008, 19:00"}
          </span>
          <DialogTitle>{displayMessage.title}</DialogTitle>
          <DialogDescription>{displayMessage.content}</DialogDescription>
          {error ? (
            <p role="alert" className="form-error">
              {error}
            </p>
          ) : null}
          <footer>Entered in the official Gringotts dispatch ledger</footer>
        </DialogContent>
      </Dialog>
    </>
  );
}
