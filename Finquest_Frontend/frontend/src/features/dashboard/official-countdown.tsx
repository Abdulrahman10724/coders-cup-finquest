"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

export function OfficialCountdown({ end, serverTime }: { end: string | null | undefined; serverTime: string }) {
  const [offset] = useState(() => new Date(serverTime).getTime() - Date.now());
  const [now, setNow] = useState(() => Date.now() + offset);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now() + offset), 1000);
    return () => window.clearInterval(timer);
  }, [offset]);

  if (!end) {
    return (
      <div className="desk-watch-card" title="Official Competition Timer">
        <div className="desk-watch-dial-wrap">
          <Image
            src="/assets/pocket-watch-ultra-4k.png"
            alt="Pocket Watch Dial"
            width={52}
            height={52}
            priority
            className="desk-watch-dial-img"
          />
        </div>
        <div className="desk-watch-timer-text">NO ACTIVE DEADLINE</div>
      </div>
    );
  }

  const seconds = Math.max(0, Math.floor((new Date(end).getTime() - now) / 1000));
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  const remainingSeconds = seconds % 60;
  const accessible = `${days} days ${hours} hours ${minutes} minutes ${remainingSeconds} seconds remaining`;

  return (
    <div className="desk-watch-card" title="Official Competition Timer">
      <div className="desk-watch-dial-wrap">
        <Image
          src="/assets/pocket-watch-ultra-4k.png"
          alt="Pocket Watch Dial"
          width={52}
          height={52}
          priority
          className="desk-watch-dial-img"
        />
      </div>
      <div className="desk-watch-timer-text" aria-label={accessible}>
        {days}D {String(hours).padStart(2, "0")}:{String(minutes).padStart(2, "0")}:{String(remainingSeconds).padStart(2, "0")}
      </div>
    </div>
  );
}
