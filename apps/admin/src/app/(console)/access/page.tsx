"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, ExternalLink, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/controls";
import { Input, Label, Textarea } from "@/components/ui/input-primitives";
import { EmptyState, PageHeroBanner, StatusTag } from "@/components/common/UiPrimitives";
import { useBuildX } from "@/context/BuildXContext";
import { istDate, istTime, istToUtcIso } from "@/lib/ist";
import { HOLDING_PAGE_TEMPLATES, isPortalOpen, type SiteAccessSettings } from "@/lib/site-access";

type SwitchKey =
  "portalOpen" | "signupsOpen" | "emailSignupsOpen" | "uploadsOpen" | "applicationsOpen";

const SWITCHES: { key: SwitchKey; label: string; on: string; off: string }[] = [
  {
    key: "portalOpen",
    label: "Student portal",
    on: "Students can sign in and use the portal.",
    off: "Every student sees the holding page. Sign-in, sign-up and the portal are closed.",
  },
  {
    key: "signupsOpen",
    label: "New sign-ups",
    on: "New students can create accounts while the portal is open.",
    off: "Only existing members can sign in. You can still add people from this console.",
  },
  {
    key: "emailSignupsOpen",
    label: "Sign-up by email",
    on: "New students can join with Google or with an email and password.",
    off: "New students join with Google only. Members with a password can still log in.",
  },
  {
    key: "uploadsOpen",
    label: "Project submissions",
    on: "Students can add and submit projects.",
    off: "Students can browse and edit drafts, but cannot add or submit projects.",
  },
  {
    key: "applicationsOpen",
    label: "Team applications",
    on: "Anyone with the link can apply to join BuildX, even while the portal is closed.",
    off: "The Join BuildX page says applications are closed.",
  },
];

export default function LaunchControlsPage() {
  const { state, showToast } = useBuildX();
  const [saved, setSaved] = useState<SiteAccessSettings | null>(null);
  const [draft, setDraft] = useState<SiteAccessSettings | null>(null);
  const [portalUrl, setPortalUrl] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoadError("");
    try {
      const res = await fetch("/api/site-access", { cache: "no-store" });
      const data = (await res.json()) as {
        settings?: SiteAccessSettings;
        portalUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.settings) throw new Error(data.error);
      setSaved(data.settings);
      setDraft(data.settings);
      setPortalUrl(data.portalUrl ?? "");
    } catch (err) {
      setLoadError((err as Error).message || "Launch controls could not be loaded.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const send = async (body: object, message: string) => {
    setSaving(true);
    setErrors({});
    try {
      const res = await fetch("/api/site-access", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as {
        settings?: SiteAccessSettings;
        error?: string;
        errors?: Record<string, string>;
      };
      if (!res.ok || !data.settings) {
        setErrors(data.errors ?? {});
        showToast(data.error ?? "Launch controls could not be saved.", "error");
        return null;
      }
      setSaved(data.settings);
      showToast(message);
      return data.settings;
    } catch {
      showToast("Launch controls could not be saved. Check your connection.", "error");
      return null;
    } finally {
      setSaving(false);
    }
  };

  if (state.currentUser && state.currentUser.role !== "super_admin") {
    return (
      <EmptyState
        title="Super Admins only"
        description="Ask a Super Admin to open or close the student portal."
      />
    );
  }
  if (loadError) {
    return (
      <div className="space-y-4">
        <EmptyState title="Launch controls did not load" description={loadError} />
        <Button onClick={() => void load()}>Try again</Button>
      </div>
    );
  }
  if (!draft || !saved) return <p className="text-sm text-slate-500">Loading launch controls</p>;

  const set = <K extends keyof SiteAccessSettings>(key: K, value: SiteAccessSettings[K]) => {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
    setErrors((current) => ({ ...current, [key]: "" }));
  };
  const openNow = isPortalOpen(saved);
  const dirty = JSON.stringify(saved) !== JSON.stringify(draft);
  const date = draft.opensAt ? istDate(draft.opensAt) : "";
  const time = draft.opensAt ? istTime(draft.opensAt) : "";
  const setOpening = (nextDate: string, nextTime: string) =>
    set("opensAt", nextDate ? istToUtcIso(nextDate, nextTime || "09:00") : "");
  const previewUrl = saved.previewKey ? `${portalUrl}/login?preview=${saved.previewKey}` : "";

  const save = async () => {
    const closing = openNow && !isPortalOpen(draft);
    if (
      closing &&
      !window.confirm(
        "Close the student portal? Everyone using it now will be moved to the holding page within a few seconds.",
      )
    ) {
      return;
    }
    // Closing by hand must win over an opening time that has already passed.
    const next = { ...draft };
    if (!next.portalOpen && next.autoOpen && new Date(next.opensAt) <= new Date()) {
      next.autoOpen = false;
    }
    const result = await send({ settings: next }, "Launch controls saved.");
    if (result) setDraft(result);
  };

  const fieldError = (key: string) =>
    errors[key] ? (
      <p role="alert" className="text-xs font-medium text-rose-600">
        {errors[key]}
      </p>
    ) : null;

  return (
    <div className="space-y-6">
      <PageHeroBanner
        title="Launch Controls"
        description="Decide what students can use right now, and what they see when something is closed. Changes reach the student portal within about 10 seconds. This console always stays open to staff."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => window.open(portalUrl, "_blank", "noopener")}
              className="gap-1.5"
            >
              View student site <ExternalLink className="h-3.5 w-3.5" />
            </Button>
            <Button disabled={!dirty || saving} onClick={() => void save()}>
              {saving ? "Saving" : dirty ? "Save changes" : "Saved"}
            </Button>
          </>
        }
      />

      <Card>
        <CardContent className="divide-y divide-slate-100 p-0">
          {SWITCHES.map((item) => {
            const live = item.key === "portalOpen" ? openNow : saved[item.key];
            const waiting =
              !openNow &&
              (item.key === "signupsOpen" ||
                item.key === "emailSignupsOpen" ||
                item.key === "uploadsOpen") &&
              saved[item.key];
            return (
              <div key={item.key} className="flex items-start justify-between gap-6 px-5 py-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">{item.label}</p>
                    <StatusTag
                      status={waiting ? "Waiting for portal" : live ? "Active" : "Closed"}
                    />
                  </div>
                  <p className="mt-1 max-w-2xl text-xs text-slate-600">
                    {draft[item.key] ? item.on : item.off}
                  </p>
                </div>
                <Switch
                  checked={draft[item.key]}
                  onCheckedChange={(checked) => set(item.key, checked)}
                  aria-label={item.label}
                />
              </div>
            );
          })}
        </CardContent>
      </Card>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Card>
          <CardContent className="space-y-5 p-5">
            <div>
              <h2 className="text-base font-bold text-slate-900">Holding page</h2>
              <p className="mt-1 text-xs text-slate-600">
                Shown to students while the portal is closed. Start from a template, then edit it.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {HOLDING_PAGE_TEMPLATES.map((template) => (
                <Button
                  key={template.id}
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setDraft({ ...draft, title: template.title, message: template.message })
                  }
                >
                  {template.label}
                </Button>
              ))}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="hold-title">Heading</Label>
              <Input
                id="hold-title"
                maxLength={90}
                value={draft.title}
                onChange={(event) => set("title", event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="hold-message">Message</Label>
              <Textarea
                id="hold-message"
                rows={5}
                maxLength={600}
                value={draft.message}
                onChange={(event) => set("message", event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="hold-date">Opening date</Label>
                  <Input
                    id="hold-date"
                    type="date"
                    value={date}
                    onChange={(event) => setOpening(event.target.value, time)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="hold-time">Time (IST)</Label>
                  <Input
                    id="hold-time"
                    type="time"
                    value={time}
                    disabled={!date}
                    onChange={(event) => setOpening(date, event.target.value)}
                  />
                </div>
              </div>
              {fieldError("opensAt")}
              <p className="text-xs text-slate-500">
                Shows a countdown. Leave empty to show no time.
              </p>
            </div>
            <label className="flex items-center justify-between gap-4 text-xs text-slate-700">
              Open the portal automatically at this time
              <Switch
                checked={draft.autoOpen}
                disabled={!draft.opensAt}
                onCheckedChange={(checked) => set("autoOpen", checked)}
                aria-label="Open the portal automatically"
              />
            </label>
            <label className="flex items-center justify-between gap-4 text-xs text-slate-700">
              Show the “Join the BuildX team” button
              <Switch
                checked={draft.showJoinLink}
                onCheckedChange={(checked) => set("showJoinLink", checked)}
                aria-label="Show the join button"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="hold-button">Extra button label</Label>
                <Input
                  id="hold-button"
                  maxLength={40}
                  value={draft.buttonLabel}
                  onChange={(event) => set("buttonLabel", event.target.value)}
                />
                {fieldError("buttonLabel")}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hold-link">Extra button link</Label>
                <Input
                  id="hold-link"
                  type="url"
                  placeholder="https://"
                  value={draft.buttonUrl}
                  onChange={(event) => set("buttonUrl", event.target.value)}
                />
                {fieldError("buttonUrl")}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="hold-email">Contact email</Label>
              <Input
                id="hold-email"
                type="email"
                placeholder="support@buildxsvce.me"
                value={draft.contactEmail}
                onChange={(event) => set("contactEmail", event.target.value)}
              />
              {fieldError("contactEmail")}
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardContent className="p-5">
              <p className="text-xs font-medium text-slate-500">Preview of the holding page</p>
              <div className="mt-3 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-6">
                <p className="text-2xl font-bold tracking-tight text-balance text-slate-900">
                  {draft.title || "The student portal is closed for now"}
                </p>
                <p className="text-sm leading-relaxed whitespace-pre-line text-slate-600">
                  {draft.message || "We are getting things ready. Please check back soon."}
                </p>
                {date ? (
                  <p className="text-sm text-slate-800">
                    Opens {date} at {time} IST
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2 text-xs font-semibold">
                  {draft.showJoinLink && draft.applicationsOpen ? (
                    <span className="rounded-md bg-slate-900 px-3 py-2 text-white">
                      Join the BuildX team
                    </span>
                  ) : null}
                  {draft.buttonLabel && draft.buttonUrl ? (
                    <span className="rounded-md border border-slate-300 bg-white px-3 py-2">
                      {draft.buttonLabel}
                    </span>
                  ) : null}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 p-5">
              <div>
                <h2 className="text-base font-bold text-slate-900">Staff preview link</h2>
                <p className="mt-1 text-xs text-slate-600">
                  Opens the student portal for testing while it is closed. It works for 7 days in
                  the browser that opens it, and the person still needs a student account. Share it
                  with testers only. Replacing the link stops the old one.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {previewUrl ? (
                  <Button
                    variant="outline"
                    className="gap-1.5"
                    onClick={() => {
                      void navigator.clipboard
                        .writeText(previewUrl)
                        .then(() => showToast("Preview link copied."))
                        .catch(() => showToast("The link could not be copied.", "error"));
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy preview link
                  </Button>
                ) : null}
                <Button
                  variant="outline"
                  className="gap-1.5"
                  disabled={saving}
                  onClick={async () => {
                    const result = await send(
                      { newPreviewLink: true },
                      previewUrl ? "Preview link replaced." : "Preview link created.",
                    );
                    if (result) set("previewKey", result.previewKey);
                  }}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {previewUrl ? "Replace link" : "Create preview link"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
