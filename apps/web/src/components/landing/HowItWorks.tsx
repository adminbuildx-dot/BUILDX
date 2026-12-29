import React from "react";
import { ShieldCheck, TrendingUp, UploadCloud, UserPlus } from "lucide-react";
import { Highlighted, useContent } from "../../lib/content-store";
import { useSiteAccess } from "../../lib/site-access";

const ICONS = [UserPlus, UploadCloud, ShieldCheck, TrendingUp];

export const HowItWorks: React.FC = () => {
  const { portalOpen } = useSiteAccess();
  const { steps } = useContent();
  if (!steps.visible || steps.items.length === 0) return null;

  return (
    <section id="about" data-section="steps" className="scroll-mt-20 bg-white py-16 lg:py-24">
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <h2 className="font-display text-center text-3xl font-extrabold tracking-tight text-[#0C1836] sm:text-4xl">
          <Highlighted text={steps.title} />
        </h2>
        <div className="relative mt-12 lg:mt-14">
          <svg
            aria-hidden="true"
            viewBox="0 0 1200 80"
            preserveAspectRatio="none"
            className={`absolute inset-x-0 top-0 hidden h-20 w-full ${steps.items.length === 4 ? "lg:block" : ""}`}
          >
            <path
              d="M40 64 C90 64 110 64 150 64 S390 24 450 24 S690 64 750 64 S990 24 1050 24 S1130 20 1170 14"
              fill="none"
              stroke="#0055F5"
              strokeWidth="2"
              strokeDasharray="7 8"
              opacity="0.45"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <ol className="relative grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
            {steps.items.map((step, index) => {
              const Icon = ICONS[index]!;
              return (
                <li
                  key={index}
                  className={`flex gap-4 lg:flex-col lg:items-center lg:gap-5 lg:text-center ${index % 2 === 0 ? "lg:mt-10" : "lg:mt-0"}`}
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#0055F5] text-white ring-8 ring-white">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="lg:max-w-[230px]">
                    <h3 className="font-display text-lg font-bold text-[#0C1836]">
                      {index + 1}. {step.title}
                    </h3>
                    <p className="mt-1.5 text-[15px] leading-relaxed text-[#475569]">
                      {(!portalOpen && step.closedText) || step.text}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
};
