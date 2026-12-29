"use client";

import { useCallback, useEffect, useState } from "react";
import { useBuildX } from "@/context/BuildXContext";
import type { AssistantSettings, SiteContent } from "@/lib/site-content";

type Loaded = {
  content: SiteContent;
  assistant: AssistantSettings;
  usage: { guests: number; studentQuestions: number; students: number };
};

export function useSiteContent() {
  const { showToast } = useBuildX();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await fetch("/api/site-content", { cache: "no-store" });
      const body = (await res.json()) as Loaded & { error?: string };
      if (!res.ok) throw new Error(body.error);
      setData(body);
    } catch (err) {
      setError((err as Error).message || "This could not be loaded.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (
    changes: Partial<Pick<Loaded, "content" | "assistant">>,
    message: string,
  ): Promise<Loaded | null> => {
    setSaving(true);
    try {
      const res = await fetch("/api/site-content", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      });
      const body = (await res.json()) as Loaded & { error?: string };
      if (!res.ok) throw new Error(body.error);
      setData(body);
      showToast(message);
      return body;
    } catch (err) {
      showToast((err as Error).message || "The changes could not be saved.", "error");
      return null;
    } finally {
      setSaving(false);
    }
  };

  return { data, error, saving, load, save };
}

/** Warns before leaving the page with changes that are not saved. */
export function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
}
