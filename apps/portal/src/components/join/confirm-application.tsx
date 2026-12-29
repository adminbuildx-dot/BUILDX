"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SUPPORT_EMAIL } from "@/lib/utils";

type State = "open" | "confirmed" | "withdrawn";

export function ConfirmApplication({
  token,
  alreadyConfirmed,
  rows,
}: {
  token: string;
  alreadyConfirmed: boolean;
  rows: [string, string][];
}) {
  const [state, setState] = useState<State>(alreadyConfirmed ? "confirmed" : "open");
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(action: "confirm" | "withdraw") {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/join/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, action }),
      });
      const result = (await response.json()) as { ok?: boolean; error?: string };
      if (!result.ok) throw new Error(result.error);
      setState(action === "confirm" ? "confirmed" : "withdrawn");
    } catch (cause) {
      setError((cause as Error).message || "This could not be saved. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (state === "withdrawn") {
    return (
      <div className="max-w-xl space-y-3 py-8" role="status">
        <h1 className="text-3xl font-bold tracking-tight">Application removed</h1>
        <p className="text-muted-foreground">
          The details are deleted. If you want to apply yourself, you can still do so.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-xl space-y-6 py-4">
      <div className="space-y-2" role="status">
        <h1 className="text-3xl font-bold tracking-tight">
          {state === "confirmed" ? "Application confirmed" : "Is this your application?"}
        </h1>
        <p className="text-muted-foreground">
          {state === "confirmed"
            ? "Thank you. We will email or call you if you are shortlisted."
            : "Check the details, then confirm."}
        </p>
      </div>
      <dl className="divide-border border-border divide-y border-y text-sm">
        {rows
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className="grid grid-cols-[8rem_1fr] py-2.5">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
      </dl>
      {error ? (
        <p role="alert" className="text-danger text-sm font-medium">
          {error}
        </p>
      ) : null}
      {asking ? (
        <div className="space-y-3">
          <p className="text-sm">Remove this application and delete its details?</p>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" disabled={busy} onClick={() => void send("withdraw")}>
              Yes, remove it
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => setAsking(false)}>
              Keep it
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          {state === "open" ? (
            <Button disabled={busy} onClick={() => void send("confirm")}>
              Confirm my application
            </Button>
          ) : null}
          <Button variant="outline" disabled={busy} onClick={() => setAsking(true)}>
            {state === "open" ? "This was not me" : "Withdraw my application"}
          </Button>
        </div>
      )}
      <p className="text-muted-foreground text-sm">
        Something wrong? Write to{" "}
        <a
          className="text-foreground underline underline-offset-4"
          href={`mailto:${SUPPORT_EMAIL}`}
        >
          {SUPPORT_EMAIL}
        </a>
        .
      </p>
    </div>
  );
}
