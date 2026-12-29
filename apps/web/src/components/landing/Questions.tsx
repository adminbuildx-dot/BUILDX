import React from "react";
import { ChevronDown, Mail, MapPin, Phone } from "lucide-react";
import { useContent } from "../../lib/content-store";
import { useSiteAccess } from "../../lib/site-access";

/** Common questions, with the ways to reach a person beside them. */
export const Questions: React.FC = () => {
  const { portalOpen } = useSiteAccess();
  const { questions, contact } = useContent();
  if (!questions.visible) return null;
  const items = questions.items.filter(
    (item) =>
      item.question.trim() &&
      (item.when === "always" || (item.when === "open" ? portalOpen : !portalOpen)),
  );
  const ways = [
    { icon: Mail, label: contact.email, href: `mailto:${contact.email}` },
    { icon: Phone, label: contact.phone, href: `tel:${contact.phone.replace(/[^+\d]/g, "")}` },
    { icon: MapPin, label: contact.address, href: "" },
  ].filter((way) => way.label.trim());

  return (
    <section
      id="contact"
      data-section="questions"
      className="scroll-mt-20 border-t border-slate-200/70 bg-[#F3F7FC] py-16 lg:py-24"
    >
      <div className="mx-auto grid max-w-[1280px] gap-12 px-4 sm:px-6 lg:grid-cols-[1.4fr_1fr] lg:gap-16 lg:px-8">
        <div>
          <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#0C1836] sm:text-4xl">
            {questions.title}
          </h2>
          <div className="mt-6 divide-y divide-slate-200 border-y border-slate-200">
            {items.map((item) => (
              <details key={item.question} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-base font-semibold text-[#0C1836] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0055F5] [&::-webkit-details-marker]:hidden">
                  {item.question}
                  <ChevronDown
                    className="h-5 w-5 shrink-0 text-[#475569] transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <p className="max-w-prose pb-5 text-[15px] leading-relaxed whitespace-pre-line text-[#475569]">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>
        </div>
        <div>
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#0C1836]">
            {questions.contactTitle}
          </h2>
          {questions.contactText ? (
            <p className="mt-2 text-[15px] leading-relaxed text-[#475569]">
              {questions.contactText}
            </p>
          ) : null}
          <ul className="mt-6 space-y-4 text-[15px] text-[#0C1836]">
            {ways.map(({ icon: Icon, label, href }) => (
              <li key={label} className="flex items-start gap-3">
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#0055F5]" aria-hidden="true" />
                {href ? (
                  <a href={href} className="font-medium underline-offset-4 hover:underline">
                    {label}
                  </a>
                ) : (
                  <span>{label}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
};
