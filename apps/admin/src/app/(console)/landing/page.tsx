"use client";

import { useState } from "react";
import Link from "next/link";
import { ExternalLink, Plus } from "lucide-react";
import { EmptyState, PageHeroBanner } from "@/components/common/UiPrimitives";
import { ImageUpload } from "@/components/site/ImageUpload";
import { SitePreview } from "@/components/site/SitePreview";
import { RowButtons, TextField, Toggle, moved } from "@/components/site/fields";
import { useSiteContent, useUnsavedWarning } from "@/components/site/useSiteContent";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/input-primitives";
import { useBuildX } from "@/context/BuildXContext";
import {
  DEFAULT_CONTENT,
  isSafeLink,
  type SectionId,
  type ShowWhen,
  type SiteContent,
} from "@/lib/site-content";

type Part = "announcement" | "hero" | SectionId | "footer";

const NAMES: Record<Part, string> = {
  announcement: "Announcement bar",
  hero: "Main banner",
  steps: "How it works",
  projects: "Projects",
  team: "Join the team",
  questions: "Questions and contact",
  footer: "Footer",
};

export default function LandingEditorPage() {
  const { state, showToast } = useBuildX();
  const { data, error, saving, load, save } = useSiteContent();
  const [edited, setEdited] = useState<SiteContent | null>(null);
  const [part, setPart] = useState<Part>("hero");
  const draft = edited ?? data?.content ?? null;
  const dirty = Boolean(edited && data && JSON.stringify(edited) !== JSON.stringify(data.content));
  useUnsavedWarning(dirty);

  if (state.currentUser && state.currentUser.role !== "super_admin") {
    return (
      <EmptyState
        title="Super Admins only"
        description="Ask a Super Admin to change the landing page."
      />
    );
  }
  if (error) {
    return (
      <div className="space-y-4">
        <EmptyState title="The landing page did not load" description={error} />
        <Button onClick={() => void load()}>Try again</Button>
      </div>
    );
  }
  if (!draft || !data) return <p className="text-sm text-slate-500">Loading the landing page</p>;

  const set = <K extends keyof SiteContent>(key: K, patch: Partial<SiteContent[K]>) =>
    setEdited({ ...draft, [key]: { ...draft[key], ...patch } });
  const publish = async () => {
    const link = draft.announcement.linkUrl.trim();
    if (link && !isSafeLink(link)) {
      setPart("announcement");
      showToast("The announcement link must start with https:// or /", "error");
      return;
    }
    const email = draft.contact.email.trim();
    if (email && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email)) {
      setPart("questions");
      showToast("Enter a valid contact email.", "error");
      return;
    }
    if (await save({ content: draft }, "Saved. The site now shows your changes.")) setEdited(null);
  };

  const { announcement, hero, steps, projects, team, questions, contact, footer } = draft;
  const forms: Record<Part, React.ReactNode> = {
    announcement: (
      <>
        <Toggle
          label="Show the bar"
          hint="A blue line above the menu, for news such as a launch date."
          checked={announcement.visible}
          onChange={(visible) => set("announcement", { visible })}
        />
        <TextField
          label="Text"
          max={160}
          value={announcement.text}
          onChange={(text) => set("announcement", { text })}
        />
        <TextField
          label="Link text (optional)"
          max={40}
          value={announcement.linkLabel}
          onChange={(linkLabel) => set("announcement", { linkLabel })}
        />
        <TextField
          label="Link address"
          max={300}
          placeholder="https:// or /join"
          value={announcement.linkUrl}
          onChange={(linkUrl) => set("announcement", { linkUrl })}
        />
      </>
    ),
    hero: (
      <>
        <TextField
          label="Headline"
          rows={2}
          max={120}
          value={hero.title}
          onChange={(title) => set("hero", { title })}
        />
        <TextField
          label="Word shown in blue"
          max={60}
          hint="Also coloured in the section headings."
          value={hero.highlight}
          onChange={(highlight) => set("hero", { highlight })}
        />
        <TextField
          label="Text"
          rows={4}
          max={400}
          value={hero.text}
          onChange={(text) => set("hero", { text })}
        />
        <div className="space-y-1.5">
          <Label>Picture</Label>
          <div className="flex flex-wrap items-center gap-2">
            <ImageUpload
              label="Upload banner picture"
              maxSize={1100}
              onUploaded={(image) => set("hero", { image })}
            />
            {hero.image !== DEFAULT_CONTENT.hero.image ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => set("hero", { image: DEFAULT_CONTENT.hero.image })}
              >
                Use the original
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-slate-500">A transparent PNG looks best.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Button while the portal is closed"
            max={40}
            value={hero.joinLabel}
            onChange={(joinLabel) => set("hero", { joinLabel })}
          />
          <TextField
            label="Button once it is open"
            max={40}
            value={hero.signupLabel}
            onChange={(signupLabel) => set("hero", { signupLabel })}
          />
          <TextField
            label="Second button"
            max={40}
            value={hero.projectsLabel}
            onChange={(projectsLabel) => set("hero", { projectsLabel })}
          />
        </div>
        <p className="text-xs text-slate-500">Clear a button&apos;s text to hide it.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          {hero.points.map((point, index) => (
            <TextField
              key={index}
              label={`Point ${index + 1}`}
              max={40}
              value={point}
              onChange={(value) =>
                set("hero", { points: hero.points.map((p, i) => (i === index ? value : p)) })
              }
            />
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {hero.signs.map((sign, index) => (
            <TextField
              key={index}
              label={`Signpost ${index + 1}`}
              max={40}
              value={sign}
              onChange={(value) =>
                set("hero", { signs: hero.signs.map((s, i) => (i === index ? value : s)) })
              }
            />
          ))}
        </div>
      </>
    ),
    steps: (
      <>
        <TextField
          label="Heading"
          max={100}
          value={steps.title}
          onChange={(title) => set("steps", { title })}
        />
        {steps.items.map((step, index) => {
          const change = (patch: Partial<typeof step>) =>
            set("steps", {
              items: steps.items.map((s, i) => (i === index ? { ...s, ...patch } : s)),
            });
          return (
            <fieldset key={index} className="space-y-3 border-t border-slate-100 pt-4">
              <legend className="sr-only">Step {index + 1}</legend>
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-slate-900">Step {index + 1}</p>
                <RowButtons
                  name={`step ${index + 1}`}
                  index={index}
                  count={steps.items.length}
                  onMove={(by) => set("steps", { items: moved(steps.items, index, by) })}
                  onRemove={() =>
                    set("steps", { items: steps.items.filter((_, i) => i !== index) })
                  }
                />
              </div>
              <TextField
                label="Title"
                max={60}
                value={step.title}
                onChange={(title) => change({ title })}
              />
              <TextField
                label="Text"
                rows={2}
                max={200}
                value={step.text}
                onChange={(text) => change({ text })}
              />
              <TextField
                label="Different text while the portal is closed (optional)"
                rows={2}
                max={200}
                value={step.closedText}
                onChange={(closedText) => change({ closedText })}
              />
            </fieldset>
          );
        })}
        {steps.items.length < 4 ? (
          <Button
            variant="outline"
            className="gap-1.5"
            onClick={() =>
              set("steps", { items: [...steps.items, { title: "", text: "", closedText: "" }] })
            }
          >
            <Plus className="h-3.5 w-3.5" /> Add step
          </Button>
        ) : null}
      </>
    ),
    projects: (
      <>
        <TextField
          label="Heading"
          max={100}
          value={projects.title}
          onChange={(title) => set("projects", { title })}
        />
        <TextField
          label="Text"
          rows={2}
          max={240}
          value={projects.text}
          onChange={(text) => set("projects", { text })}
        />
        <TextField
          label="Heading when there are no projects"
          max={120}
          value={projects.emptyTitle}
          onChange={(emptyTitle) => set("projects", { emptyTitle })}
        />
        <TextField
          label="Text when there are no projects"
          rows={2}
          max={240}
          value={projects.emptyText}
          onChange={(emptyText) => set("projects", { emptyText })}
        />
        <p className="text-xs text-slate-500">
          Projects appear by themselves once you approve them under Project Approvals.
        </p>
      </>
    ),
    team: (
      <>
        <TextField
          label="Heading"
          max={100}
          value={team.title}
          onChange={(title) => set("team", { title })}
        />
        <TextField
          label="Text"
          rows={4}
          max={400}
          value={team.text}
          onChange={(text) => set("team", { text })}
        />
        <p className="text-xs text-slate-500">
          The roles come from{" "}
          <Link href="/applications" className="font-semibold underline">
            Team Applications
          </Link>
          . This section hides itself when no role is open.
        </p>
      </>
    ),
    questions: (
      <>
        <TextField
          label="Heading"
          max={100}
          value={questions.title}
          onChange={(title) => set("questions", { title })}
        />
        {questions.items.map((item, index) => {
          const change = (patch: Partial<typeof item>) =>
            set("questions", {
              items: questions.items.map((q, i) => (i === index ? { ...q, ...patch } : q)),
            });
          return (
            <fieldset key={index} className="space-y-3 border-t border-slate-100 pt-4">
              <legend className="sr-only">Question {index + 1}</legend>
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-slate-900">Question {index + 1}</p>
                <RowButtons
                  name={`question ${index + 1}`}
                  index={index}
                  count={questions.items.length}
                  onMove={(by) => set("questions", { items: moved(questions.items, index, by) })}
                  onRemove={() =>
                    set("questions", { items: questions.items.filter((_, i) => i !== index) })
                  }
                />
              </div>
              <TextField
                label="Question"
                max={160}
                value={item.question}
                onChange={(question) => change({ question })}
              />
              <TextField
                label="Answer"
                rows={3}
                max={900}
                value={item.answer}
                onChange={(answer) => change({ answer })}
              />
              <label className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-700">
                Show
                <select
                  value={item.when}
                  onChange={(event) => change({ when: event.target.value as ShowWhen })}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
                >
                  <option value="always">always</option>
                  <option value="closed">only while the portal is closed</option>
                  <option value="open">only once the portal is open</option>
                </select>
              </label>
            </fieldset>
          );
        })}
        {questions.items.length < 20 ? (
          <Button
            variant="outline"
            className="gap-1.5"
            onClick={() =>
              set("questions", {
                items: [...questions.items, { question: "", answer: "", when: "always" }],
              })
            }
          >
            <Plus className="h-3.5 w-3.5" /> Add question
          </Button>
        ) : null}
        <div className="space-y-4 border-t border-slate-100 pt-4">
          <TextField
            label="Contact heading"
            max={100}
            value={questions.contactTitle}
            onChange={(contactTitle) => set("questions", { contactTitle })}
          />
          <TextField
            label="Contact text"
            max={240}
            value={questions.contactText}
            onChange={(contactText) => set("questions", { contactText })}
          />
          <TextField
            label="Email"
            max={160}
            value={contact.email}
            onChange={(email) => set("contact", { email })}
          />
          <TextField
            label="Phone (leave empty to hide)"
            max={30}
            value={contact.phone}
            onChange={(phone) => set("contact", { phone })}
          />
          <TextField
            label="Address (leave empty to hide)"
            max={160}
            value={contact.address}
            onChange={(address) => set("contact", { address })}
          />
        </div>
      </>
    ),
    footer: (
      <>
        <TextField
          label="Line under the logo"
          max={200}
          value={footer.tagline}
          onChange={(tagline) => set("footer", { tagline })}
        />
        <TextField
          label="Name after the copyright year"
          max={80}
          value={footer.copyright}
          onChange={(copyright) => set("footer", { copyright })}
        />
        <p className="text-xs text-slate-500">
          Change the logo, GDG and AIM under{" "}
          <Link href="/branding" className="font-semibold underline">
            Logos &amp; Partners
          </Link>
          .
        </p>
      </>
    ),
  };

  const parts: Part[] = ["announcement", "hero", ...draft.order, "footer"];
  const isSection = (id: Part): id is SectionId => draft.order.includes(id as SectionId);

  return (
    <div className="space-y-6">
      <PageHeroBanner
        title="Landing Page"
        description="Change anything visitors read on the public site. The preview shows your changes as you type."
        actions={
          <>
            <Button
              variant="outline"
              className="gap-1.5"
              onClick={() => window.open("https://www.buildxsvce.me", "_blank", "noopener")}
            >
              Open the site <ExternalLink className="h-3.5 w-3.5" />
            </Button>
            {dirty ? (
              <Button variant="outline" disabled={saving} onClick={() => setEdited(null)}>
                Undo changes
              </Button>
            ) : null}
            <Button disabled={!dirty || saving} onClick={() => void publish()}>
              {saving ? "Saving" : dirty ? "Save changes" : "Saved"}
            </Button>
          </>
        }
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card>
            <CardContent className="p-2">
              <ul>
                {parts.map((id) => (
                  <li key={id} className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-current={part === id ? "true" : undefined}
                      onClick={() => setPart(id)}
                      className={`min-w-0 flex-1 cursor-pointer rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                        part === id
                          ? "bg-blue-50 text-[#0043b3]"
                          : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {NAMES[id]}
                      {(isSection(id) && !draft[id].visible) ||
                      (id === "announcement" && !announcement.visible) ? (
                        <span className="ml-2 text-xs font-normal text-slate-500">Hidden</span>
                      ) : null}
                    </button>
                    {isSection(id) ? (
                      <RowButtons
                        name={NAMES[id]}
                        index={draft.order.indexOf(id)}
                        count={draft.order.length}
                        onMove={(by) =>
                          setEdited({
                            ...draft,
                            order: moved(draft.order, draft.order.indexOf(id), by),
                          })
                        }
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="space-y-4 p-5">
              <h2 className="text-base font-bold text-slate-900">{NAMES[part]}</h2>
              {isSection(part) ? (
                <Toggle
                  label="Show this section"
                  checked={draft[part].visible}
                  onChange={(visible) => set(part as SectionId, { visible })}
                />
              ) : null}
              {forms[part]}
              <div className="border-t border-slate-100 pt-4">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    if (!window.confirm(`Put back the standard text for ${NAMES[part]}?`)) return;
                    setEdited({
                      ...draft,
                      [part]: DEFAULT_CONTENT[part],
                      ...(part === "questions" ? { contact: DEFAULT_CONTENT.contact } : {}),
                    });
                  }}
                >
                  Put back the standard text
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
        <div className="xl:sticky xl:top-[125px]">
          <SitePreview content={draft} assistant={data.assistant} section={part} />
        </div>
      </div>
    </div>
  );
}
