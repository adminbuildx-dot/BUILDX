import React, { useEffect, useRef, useState } from "react";
import { useContent } from "../../lib/content-store";
import { useSiteAccess } from "../../lib/site-access";
import { BuildXLogo } from "../BuildXLogo";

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
      <div className="flex justify-center">
        <BuildXLogo />
      </div>
      <h2
        id="launch-title"
        className="font-display mt-6 text-3xl font-extrabold tracking-tight text-[#0C1836] sm:text-4xl"
      >
        {launch.liveTitle}
      </h2>
      <p className="mt-3 text-base text-[#475569]">
        Student accounts are open. Sign up with your @svce.edu.in email.
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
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
