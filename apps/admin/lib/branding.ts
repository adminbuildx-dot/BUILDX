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

const PORTAL_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "https://app.buildxsvce.me").replace(
  /\/$/,
  "",
);

/** Logos are stored in Cloudflare R2 and served from our own domain by the student portal. */
export function brandImageUrl(key: string): string {
  return `${PORTAL_URL}/api/storage/r2/${key}`;
}

/** Only our own stored logos are accepted, never an address typed or pasted from elsewhere. */
export function isBrandImage(value: unknown): value is string {
  return (
    typeof value === "string" &&
    (/^\/brand\/[a-z0-9-]+\.png$/.test(value) ||
      (value.startsWith(brandImageUrl("brand/")) && /\/brand\/[a-z0-9-]+\.png$/.test(value)))
  );
}

export const MAX_PARTNERS = 8;

export function validateBranding(
  raw: unknown,
): { ok: true; branding: Branding } | { ok: false; error: string } {
  const input = (raw ?? {}) as Partial<Branding>;
  for (const key of ["wordmark", "wordmarkLight", "mark"] as const) {
    if (!isBrandImage(input[key])) return { ok: false, error: "Upload all three BuildX logos." };
  }
  if (!Array.isArray(input.partners) || input.partners.length > MAX_PARTNERS) {
    return { ok: false, error: `Add up to ${MAX_PARTNERS} partner logos.` };
  }
  const partners: Partner[] = [];
  for (const item of input.partners) {
    const partner: Partner = {
      id: String(item?.id ?? "")
        .replace(/[^a-z0-9-]/gi, "")
        .slice(0, 40),
      label: String(item?.label ?? "")
        .trim()
        .slice(0, 40),
      name: String(item?.name ?? "")
        .trim()
        .slice(0, 80),
      image: String(item?.image ?? ""),
      link: String(item?.link ?? "")
        .trim()
        .slice(0, 300),
      showName: item?.showName === true,
      visible: item?.visible === true,
    };
    if (!partner.id || !partner.name) return { ok: false, error: "Give every partner a name." };
    if (!isBrandImage(partner.image)) {
      return { ok: false, error: `Upload a logo for ${partner.name}.` };
    }
    if (partner.link && !/^https:\/\/[^\s]+$/.test(partner.link)) {
      return { ok: false, error: `The link for ${partner.name} must start with https://` };
    }
    partners.push(partner);
  }
  return {
    ok: true,
    branding: {
      wordmark: input.wordmark!,
      wordmarkLight: input.wordmarkLight!,
      mark: input.mark!,
      partners,
    },
  };
}
