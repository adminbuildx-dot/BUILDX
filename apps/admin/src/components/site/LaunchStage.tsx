"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { X } from "lucide-react";
import { DEFAULT_BRANDING } from "@/lib/branding";
import { LogoImage, useBranding } from "@/components/layout/brand";
import type { SiteContent } from "@/lib/site-content";

const SITE = "https://www.buildxsvce.me";
const COUNT_FROM = 5;
const COLOURS = ["#3d84ff", "#ffffff", "#ea4335", "#fbbc04", "#34a853"];

type Phase = "ready" | "counting" | "opening" | "live" | "failed";

/** Paper falling across the whole screen for a few seconds. */
function Confetti() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ratio = Math.min(2, window.devicePixelRatio);
    const width = window.innerWidth;
    const height = window.innerHeight;
    element.width = width * ratio;
    element.height = height * ratio;
    context.scale(ratio, ratio);
    const pieces = Array.from({ length: 220 }, (_, index) => ({
      x: Math.random() * width,
      y: -20 - Math.random() * height,
      size: 7 + Math.random() * 9,
      fall: 150 + Math.random() * 220,
      sway: 20 + Math.random() * 50,
      turn: Math.random() * 6,
      colour: COLOURS[index % COLOURS.length],
    }));
    const started = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      const seconds = (now - started) / 1000;
      context.clearRect(0, 0, width, height);
      for (const piece of pieces) {
        const y = piece.y + piece.fall * seconds;
        if (y > height + 20) continue;
        context.save();
        context.translate(piece.x + Math.sin(seconds * 2 + piece.turn) * piece.sway, y);
        context.rotate(piece.turn + seconds * 3);
        context.scale(1, Math.cos(seconds * 5 + piece.turn));
        context.fillStyle = piece.colour;
        context.fillRect(-piece.size / 2, -piece.size / 3, piece.size, piece.size / 1.5);
        context.restore();
      }
      if (seconds < 12) frame = requestAnimationFrame(draw);
      else context.clearRect(0, 0, width, height);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 h-full w-full"
    />
  );
}

export function LaunchStage({
  words,
  rehearsal,
  onLaunch,
  onClose,
}: {
  words: SiteContent["launch"];
  rehearsal: boolean;
  onLaunch: () => Promise<void>;
  onClose: () => void;
}) {
  const branding = useBranding();
  const [phase, setPhase] = useState<Phase>("ready");
  const [count, setCount] = useState(COUNT_FROM);
  const [qr, setQr] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const partners = branding.partners.filter((partner) => partner.visible && partner.image);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    // The page behind must not show its scroll bar on the projector.
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = "hidden";
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
    void QRCode.toDataURL(SITE, { width: 720, margin: 2 }).then(setQr);
    return () => {
      document.documentElement.style.overflow = overflow;
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, []);

  useEffect(() => {
    if (phase !== "counting") return;
    const timer = window.setTimeout(async () => {
      if (count > 1) {
        setCount(count - 1);
        return;
      }
      if (rehearsal) {
        setPhase("live");
        return;
      }
      setPhase("opening");
      try {
        await onLaunch();
        setPhase("live");
      } catch {
        setPhase("failed");
      }
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [phase, count, rehearsal, onLaunch]);

  const start = () => {
    setCount(COUNT_FROM);
    setPhase("counting");
  };

  return (
    <dialog
      ref={dialog}
      aria-label="Grand launch"
      onCancel={(event) => {
        // Escape must not end the countdown by accident.
        if (phase === "counting" || phase === "opening") event.preventDefault();
      }}
      onClose={onClose}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-[#0b162c] p-0 text-white backdrop:bg-[#0b162c]"
    >
      {phase === "live" ? <Confetti /> : null}
      <div className="relative flex min-h-full flex-col items-center justify-between gap-8 px-[5vw] py-[5vh] text-center">
        <LogoImage
          src={branding.wordmarkLight}
          fallback={DEFAULT_BRANDING.wordmarkLight}
          alt="BuildX"
          className="h-[clamp(2.5rem,7vh,5rem)] w-auto"
        />

        <div
          className="flex w-full flex-1 flex-col items-center justify-center"
          aria-live="assertive"
        >
          {phase === "ready" ? (
            <>
              <h1 className="font-display text-[clamp(2.25rem,6vw,5.5rem)] leading-tight font-extrabold text-balance">
                {words.title}
              </h1>
              <button
                type="button"
                autoFocus
                onClick={start}
                className="font-display mt-[7vh] cursor-pointer rounded-full bg-[#0055f5] px-[clamp(3rem,7vw,7rem)] py-[clamp(1.25rem,3.5vh,2.5rem)] text-[clamp(1.75rem,4vw,3.75rem)] font-extrabold ring-[clamp(0.75rem,1.8vh,1.25rem)] ring-[#0055f5]/25 transition hover:bg-[#1f6bff] hover:ring-[#0055f5]/40 focus-visible:outline-none active:scale-95"
              >
                {words.button || "Launch"}
              </button>
            </>
          ) : phase === "counting" ? (
            <p className="font-display text-[clamp(10rem,42vh,34rem)] leading-none font-extrabold tabular-nums">
              {count}
            </p>
          ) : phase === "opening" ? (
            <p className="font-display text-[clamp(2.25rem,6vw,5.5rem)] font-extrabold">Opening</p>
          ) : phase === "failed" ? (
            <>
              <h1 className="font-display text-[clamp(1.75rem,4vw,3.5rem)] font-extrabold text-balance">
                One more time
              </h1>
              <p className="mt-4 text-lg text-slate-300">
                BuildX did not open. Check the internet connection and press again.
              </p>
              <button
                type="button"
                autoFocus
                onClick={start}
                className="mt-10 cursor-pointer rounded-full bg-[#0055f5] px-12 py-5 text-2xl font-extrabold hover:bg-[#1f6bff]"
              >
                {words.button || "Launch"}
              </button>
            </>
          ) : (
            <div className="flex flex-col items-center gap-[clamp(2rem,5vw,6rem)] lg:flex-row lg:text-left">
              <div className="max-w-[44rem]">
                <h1 className="font-display text-[clamp(2.75rem,7.5vw,7rem)] leading-[1.05] font-extrabold text-balance">
                  {words.liveTitle}
                </h1>
                <p className="mt-6 text-[clamp(1.125rem,2vw,2rem)] text-slate-200">
                  {words.liveText}
                </p>
                <p className="font-display mt-4 text-[clamp(1.25rem,2.4vw,2.25rem)] font-bold text-[#7fb0ff]">
                  buildxsvce.me
                </p>
              </div>
              {qr ? (
                // eslint-disable-next-line @next/next/no-img-element -- generated in the browser
                <img
                  src={qr}
                  alt="QR code for buildxsvce.me"
                  className="size-[clamp(13rem,42vh,30rem)] rounded-3xl bg-white p-2"
                />
              ) : null}
            </div>
          )}
        </div>

        <ul className="flex flex-wrap items-center justify-center gap-x-12 gap-y-4 text-[clamp(0.9rem,1.3vw,1.25rem)]">
          {partners.map((partner) => (
            <li key={partner.id} className="flex items-center gap-3">
              <span className="text-slate-300">{partner.label}</span>
              <LogoImage
                src={partner.image}
                alt={partner.showName ? "" : partner.name}
                className="h-[clamp(2rem,4.5vh,3.25rem)] w-auto"
              />
              {partner.showName ? <span className="font-semibold">{partner.name}</span> : null}
            </li>
          ))}
        </ul>

        {phase === "counting" || phase === "opening" ? null : (
          <button
            type="button"
            aria-label="Leave the launch screen"
            onClick={() => dialog.current?.close()}
            className="absolute top-4 right-4 flex size-11 cursor-pointer items-center justify-center rounded-full text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="size-5" />
          </button>
        )}
        {rehearsal ? (
          <p className="absolute top-5 left-5 rounded-full bg-amber-400 px-4 py-1.5 text-sm font-bold text-[#0b162c]">
            Rehearsal: nothing will open
          </p>
        ) : null}
      </div>
    </dialog>
  );
}
