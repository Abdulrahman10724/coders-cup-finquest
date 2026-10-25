"use client";

import { useEffect, useState } from "react";

export function OfficialCountdown({ end, serverTime }: { end: string | null | undefined; serverTime: string }) {
  const [offset] = useState(() => new Date(serverTime).getTime() - Date.now());
  const [now, setNow] = useState(() => Date.now() + offset);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now() + offset), 1000);
    return () => window.clearInterval(timer);
  }, [offset]);

  if (!end) return <span>No active deadline</span>;
  const seconds = Math.max(0, Math.floor((new Date(end).getTime() - now) / 1000));
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor(seconds % 86_400 / 3_600);
  const minutes = Math.floor(seconds % 3_600 / 60);
  const remainingSeconds = seconds % 60;
  const accessible = `${days} days ${hours} hours ${minutes} minutes ${remainingSeconds} seconds remaining`;
  return <span aria-label={accessible}>{days}d {String(hours).padStart(2, "0")}:{String(minutes).padStart(2, "0")}:{String(remainingSeconds).padStart(2, "0")}</span>;
}
