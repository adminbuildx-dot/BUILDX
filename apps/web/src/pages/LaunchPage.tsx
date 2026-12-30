import React, { useCallback, useEffect, useRef, useState } from "react";
import { Maximize } from "lucide-react";
import { LogoImage } from "../components/BuildXLogo";
import { PartnerLine } from "../components/PartnerLine";
import { Confetti } from "../components/landing/Confetti";
import { DEFAULT_BRANDING, useBranding } from "../lib/branding";
import { useContent } from "../lib/content-store";

type Mode = "off" | "rehearsal" | "live";
type Phase = "ready" | "counting" | "opening" | "done" | "failed";

const COUNT_FROM = 5;
const CHECK_EVERY_MS = 3_000;
const KEY_STORE = "buildx-stage";
const heading =
  "font-display text-[clamp(2.5rem,7vw,6rem)] leading-[1.05] font-extrabold tracking-tight text-balance";

/** Takes the stage key out of the address bar, so it is not shown on the projector. */
function takeStageKey(): string {
  const fromLink = window.location.hash.slice(1);
  try {
    if (/^[a-f0-9]{32}$/.test(fromLink)) {
      sessionStorage.setItem(KEY_STORE, fromLink);
      window.history.replaceState(null, "", "/launch");
      return fromLink;
    }
    return sessionStorage.getItem(KEY_STORE) ?? "";
  } catch {
    return fromLink;
  }
}

async function send(key: string, launch: boolean) {
  const res = await fetch("/api/launch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, launch }),
  });
  if (res.status >= 500) throw new Error("unavailable");
  return res.ok;
}

/** The launch, for everyone to watch. Only the computer opened with the stage link has the button. */
export const LaunchPage: React.FC = () => {
  const { launch: words, hero } = useContent();
  const branding = useBranding();
  const [stageKey] = useState(takeStageKey);
  const [stage, setStage] = useState<"checking" | "yes" | "no">(stageKey ? "checking" : "no");
  const [state, setState] = useState<{ mode: Mode; open: boolean } | null>(null);
  const [phase, setPhase] = useState<Phase>("ready");
  const [count, setCount] = useState(COUNT_FROM);
  const [full, setFull] = useState(false);
  const watched = useRef(false);

  const check = useCallback(async () => {
    const res = await fetch("/api/launch");
    if (!res.ok) return;
    const next = (await res.json()) as { mode: Mode; open: boolean };
    if (!next.open) watched.current = true;
    setState({ mode: next.mode, open: next.open });
  }, []);

  useEffect(() => {
    void check().catch(() => undefined);
    const timer = window.setInterval(() => {
      if (!document.hidden) void check().catch(() => undefined);
    }, CHECK_EVERY_MS);
    const onFull = () => setFull(Boolean(document.fullscreenElement));
    // A new stage link pasted into this tab only changes the part after the #.
    const onHash = () => window.location.reload();
    document.addEventListener("fullscreenchange", onFull);
    window.addEventListener("hashchange", onHash);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("fullscreenchange", onFull);
      window.removeEventListener("hashchange", onHash);
    };
  }, [check]);

  // Keeps trying, so a weak connection in the hall does not hide the button.
  useEffect(() => {
    if (stage !== "checking") return;
    let active = true;
    let timer = 0;
    const attempt = () =>
      send(stageKey, false)
        .then((ok) => active && setStage(ok ? "yes" : "no"))
        .catch(() => {
          if (active) timer = window.setTimeout(attempt, 2_000);
        });
    void attempt();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [stage, stageKey]);

  useEffect(() => {
    if (phase !== "counting") return;
    const timer = window.setTimeout(() => {
      if (count > 1) {
        setCount(count - 1);
        return;
      }
      if (state?.mode === "rehearsal") {
        rehearsed.current = true;
        setPhase("done");
        return;
      }
      setPhase("opening");
      send(stageKey, true)
        .then((ok) => setPhase(ok ? "done" : "failed"))
        .catch(() => setPhase("failed"));
    }, 1_000);
    return () => window.clearTimeout(timer);
  }, [phase, count, state?.mode, stageKey]);

  // After a rehearsal, choosing Real launch brings the button back without a reload.
  const mode = state?.mode;
  const rehearsed = useRef(false);
  useEffect(() => {
    if (mode === "live" && rehearsed.current) {
      rehearsed.current = false;
      setPhase("ready");
    }
  }, [mode]);

  const running = phase !== "ready";
  const off = state?.mode === "off" && !state.open && !running;
  useEffect(() => {
    if (off) window.location.replace("/");
  }, [off]);

  const start = () => {
    setCount(COUNT_FROM);
    setPhase("counting");
  };

  const live = phase === "done" || Boolean(state?.open && !running);
  const rehearsal = state?.mode === "rehearsal" && !state.open;
  const isStage = Boolean(stageKey);

  const button = (
    <button
      type="button"
      autoFocus
      onClick={start}
      className="font-display mt-[7vh] cursor-pointer rounded-full bg-[#0055F5] px-[clamp(3rem,7vw,7rem)] py-[clamp(1.25rem,3.5vh,2.5rem)] text-[clamp(1.75rem,4vw,3.75rem)] font-extrabold ring-[clamp(0.75rem,1.8vh,1.25rem)] ring-[#0055F5]/25 transition hover:bg-[#1F6BFF] hover:ring-[#0055F5]/40 focus-visible:outline-none active:scale-95"
    >
      {words.button || "Launch"}
    </button>
  );

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-between gap-8 overflow-hidden bg-[#0B162C] px-[5vw] py-[5vh] text-center text-white">
      {live && (watched.current || phase === "done") ? <Confetti /> : null}
      <LogoImage
        src={branding.wordmarkLight}
        fallback={DEFAULT_BRANDING.wordmarkLight}
        alt="BuildX"
        className="relative h-[clamp(2.25rem,7vh,5rem)] w-auto"
      />

      <main
        className="relative flex w-full flex-1 flex-col items-center justify-center"
        aria-live="assertive"
      >
        {!state || off || (stage === "checking" && !running && !live) ? null : live ? (
          <div className="flex flex-col items-center gap-[clamp(2rem,5vw,6rem)] lg:flex-row">
            <div className={isStage ? "lg:text-left" : ""}>
              <h1 className={heading}>{words.liveTitle}</h1>
              {isStage ? (
                <>
                  <p className="mt-6 text-[clamp(1.125rem,2vw,2rem)] text-slate-200">
                    {words.liveText}
                  </p>
                  <p className="font-display mt-4 text-[clamp(1.25rem,2.4vw,2.25rem)] font-bold text-[#7FB0FF]">
                    buildxsvce.me
                  </p>
                </>
              ) : (
                <a
                  href="/signup"
                  className="mt-8 inline-block rounded-xl bg-[#0055F5] px-7 py-3.5 text-base font-bold hover:bg-[#1F6BFF]"
                >
                  {hero.signupLabel || "Create your account"}
                </a>
              )}
            </div>
            {isStage ? (
              <img
                src="/brand/site-qr.svg"
                alt="QR code for buildxsvce.me"
                className="size-[clamp(13rem,42vh,30rem)] rounded-3xl bg-white p-2"
              />
            ) : null}
          </div>
        ) : phase === "counting" ? (
          <p className="font-display text-[clamp(10rem,42vh,34rem)] leading-none font-extrabold tabular-nums">
            {count}
          </p>
        ) : phase === "opening" ? (
          <p className={heading}>Opening</p>
        ) : phase === "failed" ? (
          <>
            <h1 className={heading}>One more time</h1>
            <p className="mt-4 text-lg text-slate-300">
              BuildX did not open. Check the internet connection and press again.
            </p>
            {button}
          </>
        ) : (
          <>
            <h1 className={heading}>{words.title}</h1>
            {stage === "yes" ? (
              button
            ) : (
              <p className="mt-6 text-[clamp(1.05rem,1.8vw,1.75rem)] text-slate-300">
                {stageKey
                  ? "This stage link has expired. Make a new one in Grand Launch."
                  : "Keep this page open. It changes the moment we go live."}
              </p>
            )}
          </>
        )}
      </main>

      <div className="relative text-left">
        <PartnerLine />
      </div>

      {rehearsal && stage === "yes" ? (
        <p className="absolute top-5 left-5 rounded-full bg-amber-400 px-4 py-1.5 text-sm font-bold text-[#0B162C]">
          Rehearsal: nothing will open
        </p>
      ) : null}
      {rehearsal && phase === "done" ? (
        <button
          type="button"
          onClick={() => setPhase("ready")}
          className="absolute top-4 right-4 cursor-pointer rounded-full px-4 py-2.5 text-sm font-semibold text-slate-300 hover:bg-white/10 hover:text-white"
        >
          Rehearse again
        </button>
      ) : null}
      {stage === "yes" && !full && phase === "ready" && document.fullscreenEnabled ? (
        <button
          type="button"
          onClick={() => void document.documentElement.requestFullscreen().catch(() => undefined)}
          className="absolute top-4 right-4 flex cursor-pointer items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold text-slate-300 hover:bg-white/10 hover:text-white"
        >
          <Maximize className="size-4" aria-hidden="true" /> Full screen
        </button>
      ) : null}
    </div>
  );
};
