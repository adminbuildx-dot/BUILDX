"use client";

import { useEffect, useState } from "react";

/** Time left until opening. When it reaches zero the page checks whether the portal is open. */
export function OpeningCountdown({ opensAt }: { opensAt: string }) {
  const target = new Date(opensAt).getTime();
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    let reload: number | undefined;
    const startedBefore = Date.now() < target;
    const tick = () => {
      setNow(Date.now());
      if (startedBefore && Date.now() >= target && reload === undefined) {
        // Spread the reloads so everyone waiting does not arrive in the same second.
        reload = window.setTimeout(
          () => window.location.replace("/"),
          9_000 + Math.random() * 12_000,
        );
      }
    };
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      window.clearTimeout(reload);
    };
  }, [target]);

  if (now === null || target <= now) return null;
  const seconds = Math.floor((target - now) / 1000);
  const parts = [
    { label: "Days", value: Math.floor(seconds / 86400) },
    { label: "Hours", value: Math.floor(seconds / 3600) % 24 },
    { label: "Minutes", value: Math.floor(seconds / 60) % 60 },
    { label: "Seconds", value: seconds % 60 },
  ];

  return (
    <dl role="timer" className="divide-border border-border grid grid-cols-4 divide-x border-y">
      {parts.map((part) => (
        <div key={part.label} className="flex flex-col-reverse px-3 py-4 first:pl-0">
          <dt className="text-muted-foreground text-xs">{part.label}</dt>
          <dd className="text-3xl font-semibold tabular-nums sm:text-4xl">
            {String(part.value).padStart(2, "0")}
          </dd>
        </div>
      ))}
    </dl>
  );
}
