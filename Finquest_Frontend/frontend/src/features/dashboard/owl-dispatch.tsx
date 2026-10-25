"use client";

import { useState } from "react";
import { Feather, LockKeyhole } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatDate } from "@/components/competition/shared";
import { apiRequest } from "@/lib/api/client";
import type { StoryEvent } from "@/types/api";

export function OwlDispatch({ message, refresh }: { message?: StoryEvent; refresh: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");

  async function read() {
    if (!message) return;
    setOpen(true);
    if (message.read_at) return;
    try {
      await apiRequest(`/story-events/${message.id}/read`, { method: "POST" });
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The read receipt could not be recorded.");
    }
  }

  return <section className="owl-dispatch" aria-labelledby="owl-dispatch-title">
    <header><Feather aria-hidden="true" /><div><p className="section-kicker">Latest official message</p><h2 id="owl-dispatch-title">Owl Dispatch</h2></div></header>
    {message ? <>
      <button className={message.read_at ? "dispatch-preview" : "dispatch-preview is-unread"} onClick={() => void read()}>
        <span>{message.speaker}{message.visibility === "confidential" ? <small><LockKeyhole aria-hidden="true" /> Confidential</small> : null}</span>
        <strong>{message.title}</strong>
        <p>{message.content}</p>
        <time>{formatDate(message.published_at)}</time>
      </button>
      <Dialog open={open} onOpenChange={setOpen}><DialogContent className="dispatch-dialog">
        <span className="dispatch-dialog-meta">{message.speaker} · {formatDate(message.published_at)}</span>
        <DialogTitle>{message.title}</DialogTitle>
        <DialogDescription>{message.content}</DialogDescription>
        {error ? <p role="alert" className="form-error">{error}</p> : null}
        <footer>Entered in the official Gringotts dispatch ledger</footer>
      </DialogContent></Dialog>
    </> : <p className="dashboard-empty">No official dispatch has been published.</p>}
  </section>;
}
