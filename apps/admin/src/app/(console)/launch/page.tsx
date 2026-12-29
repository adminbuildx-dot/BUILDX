"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { EmptyState, PageHeroBanner } from "@/components/common/UiPrimitives";
import { LaunchStage } from "@/components/site/LaunchStage";
import { TextField } from "@/components/site/fields";
import { useSiteContent, useUnsavedWarning } from "@/components/site/useSiteContent";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useBuildX } from "@/context/BuildXContext";
import type { SiteContent } from "@/lib/site-content";
import { isPortalOpen, type SiteAccessSettings } from "@/lib/site-access";

export default function GrandLaunchPage() {
  const { state } = useBuildX();
  const { data, error, saving, save } = useSiteContent();
  const [access, setAccess] = useState<SiteAccessSettings | null>(null);
  const [edited, setEdited] = useState<SiteContent["launch"] | null>(null);
  const [stage, setStage] = useState<"rehearsal" | "real" | null>(null);
  const words = edited ?? data?.content.launch ?? null;
  const dirty = Boolean(
    edited && data && JSON.stringify(edited) !== JSON.stringify(data.content.launch),
  );
  useUnsavedWarning(dirty);

  const loadAccess = useCallback(async () => {
    const res = await fetch("/api/site-access", { cache: "no-store" });
    const body = (await res.json()) as { settings?: SiteAccessSettings };
    if (body.settings) setAccess(body.settings);
  }, []);
  useEffect(() => {
    void loadAccess();
  }, [loadAccess]);

  if (state.currentUser && state.currentUser.role !== "super_admin") {
    return (
      <EmptyState title="Super Admins only" description="Ask a Super Admin to launch BuildX." />
    );
  }
  if (error) return <EmptyState title="The launch screen did not load" description={error} />;
  if (!words || !data || !access) return <p className="text-sm text-slate-500">Loading</p>;

  const open = isPortalOpen(access);
  const set = (patch: Partial<SiteContent["launch"]>) => setEdited({ ...words, ...patch });

  /** Opens the portal and sign-ups for everyone. Reads the settings again first. */
  const launch = async () => {
    const current = await fetch("/api/site-access", { cache: "no-store" });
    const { settings } = (await current.json()) as { settings?: SiteAccessSettings };
    if (!current.ok || !settings) throw new Error("load");
    const res = await fetch("/api/site-access", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        settings: { ...settings, portalOpen: true, signupsOpen: true, autoOpen: false },
      }),
    });
    if (!res.ok) throw new Error("save");
  };

  const checks = [
    {
      ok: !open,
      yes: "The student portal is closed and waiting",
      no: "The portal is already open",
    },
    {
      ok: access.uploadsOpen,
      yes: "Students can add projects after launch",
      no: "Project submissions are off. Turn them on in Launch Controls",
    },
    { ok: !dirty, yes: "The words on screen are saved", no: "Save the words below first" },
  ];

  return (
    <div className="space-y-6">
      <PageHeroBanner
        title="Grand Launch"
        description="A full-screen launch button for the stage. Pressing it counts down and really opens BuildX to every student."
        actions={
          <>
            <Button variant="outline" onClick={() => setStage("rehearsal")}>
              Rehearse
            </Button>
            <Button disabled={open || dirty} onClick={() => setStage("real")}>
              Open the launch screen
            </Button>
          </>
        }
      />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Card>
          <CardContent className="space-y-4 p-5">
            <h2 className="text-base font-bold text-slate-900">Before you go on stage</h2>
            <ul className="space-y-2.5 text-sm">
              {checks.map((check) => (
                <li key={check.yes} className="flex items-start gap-2.5">
                  {check.ok ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  )}
                  {check.ok ? check.yes : check.no}
                </li>
              ))}
            </ul>
            <ol className="list-decimal space-y-1.5 border-t border-slate-100 pt-4 pl-5 text-sm text-slate-700">
              <li>Rehearse on the hall projector. Nothing opens during a rehearsal.</li>
              <li>Open the launch screen and leave it showing.</li>
              <li>Your guest presses the button, or the space bar.</li>
              <li>After 5, 4, 3, 2, 1, BuildX opens and a QR code appears.</li>
            </ol>
            <p className="text-sm text-slate-700">
              People already on the site or the holding page are told within about 15 seconds.
            </p>
            <p className="text-xs text-slate-500">
              Changed your mind? Close the portal again in{" "}
              <Link href="/access" className="font-semibold underline">
                Launch Controls
              </Link>
              .
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-4 p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-bold text-slate-900">Words on screen</h2>
              <Button
                size="sm"
                disabled={!dirty || saving}
                onClick={async () => {
                  const saved = await save(
                    { content: { ...data.content, launch: words } },
                    "Launch screen saved.",
                  );
                  if (saved) setEdited(null);
                }}
              >
                {saving ? "Saving" : dirty ? "Save" : "Saved"}
              </Button>
            </div>
            <TextField
              label="Before launch"
              max={100}
              value={words.title}
              onChange={(title) => set({ title })}
            />
            <TextField
              label="Button"
              max={24}
              value={words.button}
              onChange={(button) => set({ button })}
            />
            <TextField
              label="After launch"
              max={60}
              hint="Also shown to people who are on the site at that moment."
              value={words.liveTitle}
              onChange={(liveTitle) => set({ liveTitle })}
            />
            <TextField
              label="Text beside the QR code"
              max={160}
              value={words.liveText}
              onChange={(liveText) => set({ liveText })}
            />
          </CardContent>
        </Card>
      </div>
      {stage ? (
        <LaunchStage
          words={words}
          rehearsal={stage === "rehearsal"}
          onLaunch={launch}
          onClose={() => {
            setStage(null);
            void loadAccess();
          }}
        />
      ) : null}
    </div>
  );
}
