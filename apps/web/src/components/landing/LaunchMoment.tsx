import React, { useEffect, useRef, useState } from "react";
import { useContent } from "../../lib/content-store";
import { useSiteAccess } from "../../lib/site-access";

/** Tells people already on the site that BuildX has just opened. */
export const LaunchMoment: React.FC<{ onSignUp: () => void }> = ({ onSignUp }) => {
  const { justOpened } = useSiteAccess();
  const { launch, hero } = useContent();
  const dialog = useRef<HTMLDialogElement>(null);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    if (justOpened && !closed && !dialog.current?.open) dialog.current?.showModal();
  }, [justOpened, closed]);

  if (!justOpened || closed) return null;
  return (
    <dialog
      ref={dialog}
      onClose={() => setClosed(true)}
      aria-labelledby="launch-title"
      className="m-auto w-[min(92vw,30rem)] rounded-3xl bg-white p-8 text-center shadow-2xl backdrop:bg-[#0B162C]/70 sm:p-10"
    >
      <h2
        id="launch-title"
        className="font-display text-3xl font-extrabold tracking-tight text-[#0C1836] sm:text-4xl"
      >
        {launch.liveTitle}
      </h2>
      <p className="mt-3 text-base text-balance text-[#475569]">
        All you need is your @svce.edu.in email.
      </p>
      <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
        <button
          type="button"
          autoFocus
          onClick={onSignUp}
          className="cursor-pointer rounded-xl bg-[#0055F5] px-6 py-3 text-[15px] font-bold text-white hover:bg-[#0043B3]"
        >
          {hero.signupLabel || "Create your account"}
        </button>
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          className="cursor-pointer rounded-xl border border-slate-300 px-6 py-3 text-[15px] font-bold text-[#334155] hover:bg-slate-50"
        >
          Look around
        </button>
      </div>
    </dialog>
  );
};
