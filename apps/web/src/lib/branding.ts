import { useEffect, useState } from "react";
import { publicSupabase } from "./supabase";

export type Partner = {
  id: string;
  label: string;
  name: string;
  image: string;
  link: string;
  /** Writes the name beside the logo. Off for logos that already contain it. */
  showName: boolean;
  visible: boolean;
};

export type Branding = {
  wordmark: string;
  /** For dark backgrounds. */
  wordmarkLight: string;
  mark: string;
  partners: Partner[];
};

/** Copies shipped with the site, used until staff choose others and if an image cannot load. */
export const DEFAULT_BRANDING: Branding = {
  wordmark: "/brand/buildx-wordmark.png",
  wordmarkLight: "/brand/buildx-wordmark-light.png",
  mark: "/brand/buildx-mark.png",
  partners: [
    {
      id: "gdg-svce",
      label: "Powered by",
      name: "Google Developer Groups On Campus SVCE",
      image: "/brand/gdg-mark.png",
      link: "",
      showName: true,
      visible: true,
    },
    {
      id: "aim",
      label: "Backed by",
      name: "Association of Intellectual Minds",
      image: "/brand/aim.png",
      link: "",
      showName: true,
      visible: true,
    },
  ],
};

export function mergeBranding(raw: unknown): Branding {
  const saved = raw && typeof raw === "object" ? (raw as Partial<Branding>) : {};
  return {
    wordmark: saved.wordmark || DEFAULT_BRANDING.wordmark,
    wordmarkLight: saved.wordmarkLight || DEFAULT_BRANDING.wordmarkLight,
    mark: saved.mark || DEFAULT_BRANDING.mark,
    partners: Array.isArray(saved.partners) ? saved.partners : DEFAULT_BRANDING.partners,
  };
}

const CACHE_KEY = "buildx-branding";
let current: Branding | null = null;
let loading: Promise<Branding> | null = null;

function cached(): Branding {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? mergeBranding(JSON.parse(raw)) : DEFAULT_BRANDING;
  } catch {
    return DEFAULT_BRANDING;
  }
}

function load(): Promise<Branding> {
  loading ??= (async () => {
    if (!publicSupabase) return DEFAULT_BRANDING;
    const { data, error } = await publicSupabase.rpc("buildx_branding");
    if (error) return cached();
    current = mergeBranding(data);
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(current));
    } catch {
      // Private browsing: the logos load again next time.
    }
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (icon) icon.href = current.mark;
    return current;
  })();
  return loading;
}

/** The logos staff chose in the admin console. Starts from the last known set, so nothing flickers. */
export function useBranding(): Branding {
  const [branding, setBranding] = useState<Branding>(() => current ?? cached());
  useEffect(() => {
    let active = true;
    void load().then((value) => {
      if (active) setBranding(value);
    });
    return () => {
      active = false;
    };
  }, []);
  return branding;
}
