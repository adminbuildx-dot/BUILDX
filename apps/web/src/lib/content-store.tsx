import React, { createContext, useContext, useEffect, useState } from "react";
import {
  readAssistant,
  readContent,
  type AssistantSettings,
  type SiteContent,
} from "./site-content";
import { publicSupabase } from "./supabase";

type Loaded = { content: SiteContent; assistant: AssistantSettings };

const CACHE_KEY = "buildx-content";
const EDITOR_ORIGINS = [
  "https://admin.buildxsvce.me",
  ...(import.meta.env.DEV || window.location.hostname === "localhost"
    ? ["http://localhost:3002"]
    : []),
];

/** Shown inside the admin editor, which sends unsaved text to try out. */
export const isEditorPreview =
  window.parent !== window && new URLSearchParams(window.location.search).has("editor");

const Context = createContext<Loaded>({
  content: readContent(null),
  assistant: readAssistant(null),
});
export const useContent = () => useContext(Context).content;
export const useAssistant = () => useContext(Context).assistant;

function cached(): Loaded | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as { content?: unknown; assistant?: unknown };
    return { content: readContent(saved.content), assistant: readAssistant(saved.assistant) };
  } catch {
    return null;
  }
}

export const ContentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [value, setValue] = useState<Loaded | null>(() => (isEditorPreview ? null : cached()));

  useEffect(() => {
    let active = true;
    const fallback = () =>
      setValue((now) => now ?? { content: readContent(null), assistant: readAssistant(null) });
    // A slow connection gets the standard wording rather than an empty page.
    const timer = window.setTimeout(fallback, 2_000);

    if (isEditorPreview) {
      const onMessage = (event: MessageEvent) => {
        if (!EDITOR_ORIGINS.includes(event.origin) || event.data?.type !== "buildx-content") return;
        setValue({
          content: readContent(event.data.content),
          assistant: readAssistant(event.data.assistant),
        });
        const section = event.data.section;
        if (typeof section === "string" && section) {
          // Not scrollIntoView, which would also scroll the editor around this frame.
          window.setTimeout(() => {
            const target = document.querySelector(`[data-section="${CSS.escape(section)}"]`);
            if (!target) return;
            const top = target.getBoundingClientRect().top + window.scrollY - 72;
            window.scrollTo({ top: section === "hero" ? 0 : top, behavior: "smooth" });
          }, 80);
        }
      };
      window.addEventListener("message", onMessage);
      EDITOR_ORIGINS.forEach((origin) => {
        window.parent.postMessage({ type: "buildx-preview-ready" }, origin);
      });
      return () => {
        window.clearTimeout(timer);
        window.removeEventListener("message", onMessage);
      };
    }

    void Promise.resolve(publicSupabase?.rpc("buildx_site_content"))
      .then((result) => {
        if (!active || !result?.data) return;
        const data = result.data as { content?: unknown; assistant?: unknown };
        setValue({ content: readContent(data.content), assistant: readAssistant(data.assistant) });
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify(data));
        } catch {
          // Private browsing: ask again next time.
        }
      })
      .catch(() => undefined)
      .finally(fallback);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  // Waits a moment on a first visit, so the wording does not change in front of the visitor.
  if (!value) return <div className="min-h-screen bg-white" aria-busy="true" />;
  return <Context.Provider value={value}>{children}</Context.Provider>;
};

/** Colours the brand name inside a heading. */
export const Highlighted: React.FC<{ text: string }> = ({ text: raw }) => {
  // Keeps a bullet with the word before it, so no line starts with one.
  const text = raw.replace(/ (?=[•·|])/g, "\u00a0");
  const word = useContent().hero.highlight.trim();
  if (!word || !text.includes(word)) return <>{text}</>;
  const parts = text.split(word);
  return (
    <>
      {parts.map((part, index) => (
        <React.Fragment key={index}>
          {index > 0 ? <span className="text-[#0055F5]">{word}</span> : null}
          {part}
        </React.Fragment>
      ))}
    </>
  );
};
