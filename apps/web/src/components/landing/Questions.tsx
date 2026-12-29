import React from "react";
import { ChevronDown, Mail, MapPin, Phone } from "lucide-react";
import { SUPPORT_EMAIL, SUPPORT_PHONE } from "../../lib/contact";
import { useSiteAccess } from "../../lib/site-access";

/** Common questions, with the ways to reach a person beside them. */
export const Questions: React.FC = () => {
  const { portalOpen } = useSiteAccess();
  const items = [
    {
      question: "Who can use BuildX?",
      answer:
        "Students of Sri Venkateswara College of Engineering with an @svce.edu.in email. Anyone can look at verified projects on this site.",
    },
    ...(portalOpen
      ? []
      : [
          {
            question: "When can I sign up?",
            answer:
              "Student accounts are not open yet. This page will show Login and Sign Up as soon as they are. You can already apply to join the team.",
          },
        ]),
    {
      question: "What kind of project can I add?",
      answer:
        "Anything you built, alone or with a team, in any department. It does not have to be finished: you can save a draft and submit it when it is ready.",
    },
    {
      question: "What does verified mean?",
      answer:
        "Staff looked at the project and approved it for the public site. If something is missing, they send it back with a note so you can fix it and submit it again.",
    },
    {
      question: "Can I apply for more than one team role?",
      answer: "No. Each student can apply once, so choose the role that fits you best.",
    },
  ];
  const contact = [
    { icon: Mail, label: SUPPORT_EMAIL, href: `mailto:${SUPPORT_EMAIL}` },
    { icon: Phone, label: SUPPORT_PHONE, href: `tel:${SUPPORT_PHONE.replace(/\s/g, "")}` },
    { icon: MapPin, label: "Sri Venkateswara College of Engineering, Tirupati", href: "" },
  ];

  return (
    <section
      id="contact"
      className="scroll-mt-20 border-t border-slate-200/70 bg-[#F3F7FC] py-16 lg:py-24"
    >
      <div className="mx-auto grid max-w-[1280px] gap-12 px-4 sm:px-6 lg:grid-cols-[1.4fr_1fr] lg:gap-16 lg:px-8">
        <div>
          <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#0C1836] sm:text-4xl">
            Common questions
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
                <p className="max-w-prose pb-5 text-[15px] leading-relaxed text-[#475569]">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>
        </div>
        <div>
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#0C1836]">
            Talk to us
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed text-[#475569]">
            Still have a question? Write to us or call.
          </p>
          <ul className="mt-6 space-y-4 text-[15px] text-[#0C1836]">
            {contact.map(({ icon: Icon, label, href }) => (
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
