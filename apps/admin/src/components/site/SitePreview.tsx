"use client";

import { useEffect, useRef, useState } from "react";
import { Monitor, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AssistantSettings, SiteContent } from "@/lib/site-content";

const SITE = "https://www.buildxsvce.me";
const SIZES = { laptop: { width: 1280, height: 860 }, phone: { width: 390, height: 780 } };

/** The real public site in a frame, showing text that is not saved yet. */
export function SitePreview({
  content,
  assistant,
  section,
}: {
  content: SiteContent;
  assistant: AssistantSettings;
  /** Scrolls the preview to this section when it changes. */
  section: string;
}) {
  const [device, setDevice] = useState<keyof typeof SIZES>("laptop");
  const [available, setAvailable] = useState(600);
  const [ready, setReady] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const sentSection = useRef("");

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setAvailable(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin === SITE && event.data?.type === "buildx-preview-ready") {
        sentSection.current = "";
        setReady((count) => count + 1);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    if (!ready) return;
    frame.current?.contentWindow?.postMessage(
      {
        type: "buildx-content",
        content,
        assistant,
        section: sentSection.current === section ? "" : section,
      },
      SITE,
    );
    sentSection.current = section;
  }, [ready, content, assistant, section]);

  const size = SIZES[device];
  const scale = Math.min(1, available / size.width);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-bold text-slate-900">Live preview</h2>
        <div className="flex gap-1.5">
          <Button
            size="sm"
            variant={device === "laptop" ? "default" : "outline"}
            aria-pressed={device === "laptop"}
            className="gap-1.5"
            onClick={() => setDevice("laptop")}
          >
            <Monitor className="h-3.5 w-3.5" /> Laptop
          </Button>
          <Button
            size="sm"
            variant={device === "phone" ? "default" : "outline"}
            aria-pressed={device === "phone"}
            className="gap-1.5"
            onClick={() => setDevice("phone")}
          >
            <Smartphone className="h-3.5 w-3.5" /> Phone
          </Button>
        </div>
      </div>
      <div ref={box}>
        <div
          className="mx-auto overflow-hidden rounded-xl border border-slate-300 bg-white"
          style={{ width: size.width * scale, height: size.height * scale }}
        >
          <iframe
            ref={frame}
            title="Preview of the public site"
            src={`${SITE}/?editor=1`}
            style={{
              width: size.width,
              height: size.height,
              transform: `scale(${scale})`,
              transformOrigin: "0 0",
            }}
          />
        </div>
      </div>
      <p className="text-xs text-slate-500">
        {ready ? "Only you see this until you save." : "Loading the preview"}
      </p>
    </div>
  );
}
