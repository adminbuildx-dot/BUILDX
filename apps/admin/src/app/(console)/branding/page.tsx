"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/controls";
import { Input, Label } from "@/components/ui/input-primitives";
import { EmptyState, PageHeroBanner } from "@/components/common/UiPrimitives";
import { ImageUpload } from "@/components/site/ImageUpload";
import { LogoImage } from "@/components/layout/brand";
import { useBuildX } from "@/context/BuildXContext";
import { MAX_PARTNERS, type Branding, type Partner } from "@/lib/branding";

const BUILDX_LOGOS = [
  { key: "wordmark", label: "Main logo", hint: "Headers on light backgrounds", dark: false },
  { key: "wordmarkLight", label: "Light logo", hint: "Dark areas such as the footer", dark: true },
  { key: "mark", label: "Icon", hint: "Browser tab and small square spaces", dark: false },
] as const;

export default function BrandingPage() {
  const { state, showToast } = useBuildX();
  const [saved, setSaved] = useState<Branding | null>(null);
  const [draft, setDraft] = useState<Branding | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await fetch("/api/branding", { cache: "no-store" });
      const data = (await res.json()) as { branding?: Branding; error?: string };
      if (!res.ok || !data.branding) throw new Error(data.error);
      setSaved(data.branding);
      setDraft(data.branding);
    } catch (err) {
      setError((err as Error).message || "Logos could not be loaded.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (state.currentUser && state.currentUser.role !== "super_admin") {
    return (
      <EmptyState title="Super Admins only" description="Ask a Super Admin to change logos." />
    );
  }
  if (error) {
    return (
      <div className="space-y-4">
        <EmptyState title="Logos did not load" description={error} />
        <Button onClick={() => void load()}>Try again</Button>
      </div>
    );
  }
  if (!draft) return <p className="text-sm text-slate-500">Loading logos</p>;

  const dirty = JSON.stringify(saved) !== JSON.stringify(draft);
  const setPartner = (index: number, patch: Partial<Partner>) =>
    setDraft({
      ...draft,
      partners: draft.partners.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    });
  const move = (index: number, by: -1 | 1) => {
    const partners = [...draft.partners];
    const [item] = partners.splice(index, 1);
    partners.splice(index + by, 0, item);
    setDraft({ ...draft, partners });
  };

  const save = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/branding", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = (await res.json()) as { branding?: Branding; error?: string };
      if (!res.ok || !data.branding) throw new Error(data.error);
      setSaved(data.branding);
      setDraft(data.branding);
      showToast("Logos saved.");
    } catch (err) {
      showToast((err as Error).message || "Logos could not be saved.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeroBanner
        title="Logos & Partners"
        description="Used on the public site, the student portal and this console. Changes appear within a few minutes. PNG with a transparent background or SVG works best."
        actions={
          <>
            {dirty ? (
              <Button variant="outline" disabled={saving} onClick={() => setDraft(saved)}>
                Undo changes
              </Button>
            ) : null}
            <Button disabled={!dirty || saving} onClick={() => void save()}>
              {saving ? "Saving" : dirty ? "Save changes" : "Saved"}
            </Button>
          </>
        }
      />

      <section className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">BuildX logos</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {BUILDX_LOGOS.map((item) => (
            <Card key={item.key}>
              <CardContent className="space-y-3 p-4">
                <div
                  className={`flex h-24 items-center justify-center rounded-lg border border-slate-200 p-4 ${item.dark ? "bg-[#0b162c]" : "bg-white"}`}
                >
                  <LogoImage
                    src={draft[item.key]}
                    alt={`BuildX ${item.label.toLowerCase()}`}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{item.label}</p>
                    <p className="text-xs text-slate-500">{item.hint}</p>
                  </div>
                  <ImageUpload
                    label={`Upload ${item.label.toLowerCase()}`}
                    onUploaded={(url) => setDraft((d) => (d ? { ...d, [item.key]: url } : d))}
                  />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Partner logos</h2>
            <p className="text-xs text-slate-600">
              Shown on one line in the footer of the public site, the join page and the holding
              page. Use a simple symbol: small text inside a picture looks blurry.
            </p>
          </div>
          <Button
            variant="outline"
            className="gap-1.5"
            disabled={draft.partners.length >= MAX_PARTNERS}
            onClick={() =>
              setDraft({
                ...draft,
                partners: [
                  ...draft.partners,
                  {
                    id: crypto.randomUUID(),
                    label: "Supported by",
                    name: "",
                    image: "",
                    link: "",
                    showName: true,
                    visible: true,
                  },
                ],
              })
            }
          >
            <Plus className="h-3.5 w-3.5" /> Add partner
          </Button>
        </div>
        <Card>
          <CardContent className="divide-y divide-slate-100 p-0">
            {draft.partners.length === 0 ? (
              <EmptyState title="No partner logos" description="Add one to show it on the site." />
            ) : null}
            {draft.partners.map((partner, index) => (
              <div key={partner.id} className="flex flex-wrap items-start gap-5 p-4">
                <div className="flex w-44 shrink-0 flex-col items-center gap-2">
                  <div className="flex h-20 w-full items-center justify-center rounded-lg border border-slate-200 bg-[#0b162c] p-4 text-white">
                    {partner.image ? (
                      <LogoImage
                        src={partner.image}
                        alt={partner.name}
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : (
                      <span className="text-xs text-slate-300">No logo yet</span>
                    )}
                  </div>
                  <ImageUpload
                    label={`Upload logo for ${partner.name || "new partner"}`}
                    onUploaded={(url) =>
                      setDraft((d) =>
                        d
                          ? {
                              ...d,
                              partners: d.partners.map((p) =>
                                p.id === partner.id ? { ...p, image: url } : p,
                              ),
                            }
                          : d,
                      )
                    }
                  />
                </div>
                <div className="grid min-w-0 flex-[1_1_20rem] gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor={`label-${partner.id}`}>Words before the logo</Label>
                    <Input
                      id={`label-${partner.id}`}
                      maxLength={40}
                      placeholder="Powered by"
                      value={partner.label}
                      onChange={(event) => setPartner(index, { label: event.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`name-${partner.id}`}>Name</Label>
                    <Input
                      id={`name-${partner.id}`}
                      maxLength={80}
                      value={partner.name}
                      onChange={(event) => setPartner(index, { name: event.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor={`link-${partner.id}`}>Link (optional)</Label>
                    <Input
                      id={`link-${partner.id}`}
                      type="url"
                      placeholder="https://"
                      value={partner.link}
                      onChange={(event) => setPartner(index, { link: event.target.value })}
                    />
                  </div>
                  <label className="flex items-center gap-2.5 text-xs text-slate-700 sm:col-span-2">
                    <Switch
                      checked={partner.showName}
                      onCheckedChange={(showName) => setPartner(index, { showName })}
                      aria-label={`Write the name beside ${partner.name || "this logo"}`}
                    />
                    Write the name beside the logo
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    checked={partner.visible}
                    onCheckedChange={(visible) => setPartner(index, { visible })}
                    aria-label={`Show ${partner.name || "this partner"}`}
                  />
                  <Button
                    size="icon"
                    variant="outline"
                    aria-label="Move up"
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon"
                    variant="outline"
                    aria-label="Move down"
                    disabled={index === draft.partners.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon"
                    variant="outline"
                    aria-label={`Remove ${partner.name || "partner"}`}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        partners: draft.partners.filter((_, i) => i !== index),
                      })
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
