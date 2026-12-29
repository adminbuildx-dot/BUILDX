"use client";

import { useState } from "react";
import { Upload } from "lucide-react";
import { useBuildX } from "@/context/BuildXContext";

/** Turns any image the browser can open, SVG included, into a PNG no larger than needed. */
async function toPng(file: File, maxSize: number): Promise<Blob> {
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const width = image.naturalWidth || 600;
    const height = image.naturalHeight || 300;
    const fit = maxSize / Math.max(width, height);
    const scale = file.type === "image/svg+xml" ? fit : Math.min(1, fit);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
    if (!blob) throw new Error("convert");
    return blob;
  } catch {
    throw new Error("This file is not an image the browser can open. Try a PNG or SVG.");
  } finally {
    URL.revokeObjectURL(source);
  }
}

export function ImageUpload({
  label,
  maxSize = 800,
  onUploaded,
}: {
  label: string;
  maxSize?: number;
  onUploaded: (url: string) => void;
}) {
  const { showToast } = useBuildX();
  const [busy, setBusy] = useState(false);

  const upload = async (file: File) => {
    setBusy(true);
    try {
      const res = await fetch("/api/branding", {
        method: "POST",
        headers: { "Content-Type": "image/png" },
        body: await toPng(file, maxSize),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error ?? "The image could not be uploaded.");
      onUploaded(data.url);
    } catch (err) {
      showToast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <label className="inline-flex h-8 w-fit cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 has-focus-visible:outline-2 has-focus-visible:outline-[var(--bx-accent)]">
      <Upload className="h-3.5 w-3.5" /> {busy ? "Uploading" : "Upload"}
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        aria-label={label}
        disabled={busy}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void upload(file);
        }}
      />
    </label>
  );
}
