"use client";

import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type Mode = "off" | "rehearsal" | "live";
type Reply = { mode?: Mode; url?: string; link?: string; error?: string };

const MODES: { id: Mode; label: string; text: string }[] = [
  { id: "off", label: "Off", text: "The address goes to the home page." },
  { id: "rehearsal", label: "Rehearsal", text: "The page is public. The button opens nothing." },
  { id: "live", label: "Real launch", text: "The page is public. The button opens BuildX." },
];

/** Switches the public launch screen and hands out the link that has the button. */
export function StageControls({ canLaunch }: { canLaunch: boolean }) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    fetch("/api/launch-stage", { cache: "no-store" })
      .then(async (res) => {
        const body = (await res.json()) as Reply;
        if (!res.ok || !body.mode) throw new Error(body.error);
        setMode(body.mode);
        setUrl(body.url ?? "");
      })
      .catch(() => setProblem("The launch screen could not be loaded. Reload this page."));
  }, []);

  const save = async (change: { mode?: Mode; newLink?: boolean }) => {
    setBusy(true);
    try {
      const res = await fetch("/api/launch-stage", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(change),
      });
      const body = (await res.json()) as Reply;
      if (!res.ok || !body.mode) throw new Error(body.error);
      setMode(body.mode);
      return body;
    } catch (error) {
      toast.error((error instanceof Error && error.message) || "That was not saved. Try again.");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const openHere = async () => {
    // Opened first, because browsers block windows that appear after a wait.
    const tab = window.open("", "_blank");
    const link = (await save({ newLink: true }))?.link;
    if (link && tab) tab.location.href = link;
    else tab?.close();
    if (link && !tab) toast.error("Allow pop-ups for this site, then try again.");
  };

  const copyLink = async () => {
    const link = (await save({ newLink: true }))?.link;
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Stage link copied.");
    } catch {
      window.prompt("Copy the stage link", link);
    }
  };

  if (problem) return <p className="text-sm text-red-700">{problem}</p>;
  return (
    <Card>
      <CardContent className="space-y-5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">Launch screen</h2>
          {mode && mode !== "off" ? (
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 underline underline-offset-4"
            >
              buildxsvce.me/launch <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : (
            <span className="text-sm text-slate-500">buildxsvce.me/launch</span>
          )}
        </div>
        <div role="radiogroup" aria-label="Launch screen" className="grid gap-3 sm:grid-cols-3">
          {MODES.map((item) => (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={mode === item.id}
              disabled={busy || !mode || (item.id === "live" && !canLaunch && mode !== "live")}
              onClick={() => mode !== item.id && void save({ mode: item.id })}
              className={`cursor-pointer rounded-xl border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                mode === item.id
                  ? "border-blue-600 bg-blue-50"
                  : "border-slate-200 hover:border-slate-400"
              }`}
            >
              <span className="block text-sm font-bold text-slate-900">{item.label}</span>
              <span className="mt-1 block text-sm text-slate-600">{item.text}</span>
            </button>
          ))}
        </div>
        {mode && mode !== "off" ? (
          <div className="space-y-3 border-t border-slate-100 pt-5">
            <p className="text-sm text-slate-700">
              Open the stage link on the computer connected to the projector. Keep it private:
              anyone who has it can press the button. Making a new one stops the last one.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button disabled={busy} onClick={() => void openHere()}>
                Open the stage here
              </Button>
              <Button variant="outline" disabled={busy} onClick={() => void copyLink()}>
                Copy a new stage link
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
