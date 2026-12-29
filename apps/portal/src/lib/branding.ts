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

/** Reads the logos staff chose. Kept for a minute, so changes show up quickly without extra load. */
export async function loadBranding(url?: string, anonKey?: string): Promise<Branding> {
  if (!url || !anonKey) return DEFAULT_BRANDING;
  try {
    const response = await fetch(`${url}/rest/v1/rpc/buildx_branding`, {
      headers: { apikey: anonKey },
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(4_000),
    } as RequestInit);
    return response.ok ? mergeBranding(await response.json()) : DEFAULT_BRANDING;
  } catch {
    return DEFAULT_BRANDING;
  }
}
