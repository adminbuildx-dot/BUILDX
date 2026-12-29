import React from "react";
import { useContent } from "../lib/content-store";

const SECTIONS: { title: string; text: string }[] = [
  {
    title: "What we collect",
    text: "When you apply to join the team: your name, college email, mobile number, roll number and your answers to the questions on the form. When you have a student account: your profile, projects, teams, event registrations and support messages.",
  },
  {
    title: "One application per student",
    text: "We place a small cookie on the application page and store a scrambled code made from it and from your network address. We use them only to stop repeated or automated applications.",
  },
  {
    title: "Why we use it",
    text: "To run BuildX: to review applications and projects, answer your messages, and send emails about them. We do not sell your details or use them for advertising.",
  },
  {
    title: "Who can see it",
    text: "BuildX staff see applications and support messages. Verified projects are public on this site. Our hosting, database, storage and email providers process the data for us.",
  },
  {
    title: "The assistant",
    text: "Questions you type into the chat assistant are sent to our assistant service to be answered. We count how many you ask, but do not keep the questions here. Please do not share private details there.",
  },
  {
    title: "Your choices",
    text: "You can withdraw a team application with the link in your confirmation email, which deletes it. To see, correct or delete anything else, write to us.",
  },
];

export const PrivacyPage: React.FC = () => {
  const { email } = useContent().contact;
  return (
    <div className="bg-white">
      <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 lg:py-20">
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0C1836] sm:text-4xl">
          Privacy
        </h1>
        <p className="mt-3 text-base text-[#475569]">
          What BuildX knows about you, and what we do with it.
        </p>
        <div className="mt-10 space-y-8">
          {SECTIONS.map((section) => (
            <section key={section.title}>
              <h2 className="font-display text-xl font-bold text-[#0C1836]">{section.title}</h2>
              <p className="mt-2 text-base leading-relaxed text-[#475569]">{section.text}</p>
            </section>
          ))}
        </div>
        <p className="mt-10 border-t border-slate-200 pt-6 text-base text-[#475569]">
          Questions about your data? Write to{" "}
          <a
            href={`mailto:${email}`}
            className="font-medium text-[#0055F5] underline underline-offset-4"
          >
            {email}
          </a>
          .
        </p>
      </div>
    </div>
  );
};
