/**
 * Everything written on the public landing page. Staff edit it in the admin console.
 * The public site and the admin console carry an identical copy; a test compares them.
 */
export type ShowWhen = "always" | "closed" | "open";
export const SECTION_IDS = ["steps", "projects", "team", "questions"] as const;
export type SectionId = (typeof SECTION_IDS)[number];

export type SiteContent = {
  announcement: { visible: boolean; text: string; linkLabel: string; linkUrl: string };
  hero: {
    title: string;
    highlight: string;
    text: string;
    image: string;
    joinLabel: string;
    signupLabel: string;
    projectsLabel: string;
    points: string[];
    signs: string[];
  };
  /** The order of the sections under the banner. */
  order: SectionId[];
  steps: {
    visible: boolean;
    title: string;
    items: { title: string; text: string; closedText: string }[];
  };
  projects: {
    visible: boolean;
    title: string;
    text: string;
    emptyTitle: string;
    emptyText: string;
  };
  team: { visible: boolean; title: string; text: string };
  questions: {
    visible: boolean;
    title: string;
    items: { question: string; answer: string; when: ShowWhen }[];
    contactTitle: string;
    contactText: string;
  };
  contact: { email: string; phone: string; address: string };
  footer: { tagline: string; copyright: string };
  launch: { title: string; button: string; liveTitle: string; liveText: string };
};

export const DEFAULT_CONTENT: SiteContent = {
  announcement: { visible: false, text: "", linkLabel: "", linkUrl: "" },
  hero: {
    title: "Showcase • Collaborate • Build with BuildX",
    highlight: "BuildX",
    text: "A college project hub to showcase student innovations, discover exciting projects, collaborate with peers and get guidance from staff, all in one place.",
    image: "/assets/students-hero.png",
    joinLabel: "Join the team",
    signupLabel: "Create your account",
    projectsLabel: "See projects",
    points: ["Verified Projects", "Student Innovations", "Guidance & Support"],
    signs: ["Projects", "Collaboration", "Guidance", "Innovation"],
  },
  order: ["steps", "projects", "team", "questions"],
  steps: {
    visible: true,
    title: "How BuildX works",
    items: [
      {
        title: "Create your account",
        text: "Sign up with your @svce.edu.in email.",
        closedText: "Accounts open at launch for every @svce.edu.in email.",
      },
      {
        title: "Add your project",
        text: "Share what you built, on your own or with your team.",
        closedText: "",
      },
      {
        title: "Get it verified",
        text: "Staff review it and tell you what to improve.",
        closedText: "",
      },
      {
        title: "Show it to campus",
        text: "Verified projects appear here for everyone to see.",
        closedText: "",
      },
    ],
  },
  projects: {
    visible: true,
    title: "Built by SVCE students",
    text: "Every project here has been checked by staff.",
    emptyTitle: "The first verified projects will appear here soon",
    emptyText: "Staff check every project before it is shown.",
  },
  team: {
    visible: true,
    title: "Help us build BuildX",
    text: "BuildX is made by students. Pick a role and apply in about two minutes. You only need your @svce.edu.in email.",
  },
  questions: {
    visible: true,
    title: "Common questions",
    items: [
      {
        question: "Who can use BuildX?",
        answer:
          "Students of Sri Venkateswara College of Engineering with an @svce.edu.in email. Anyone can look at verified projects on this site.",
        when: "always",
      },
      {
        question: "When can I sign up?",
        answer:
          "Student accounts are not open yet. This page will show Login and Sign Up as soon as they are. You can already apply to join the team.",
        when: "closed",
      },
      {
        question: "What kind of project can I add?",
        answer:
          "Anything you built, alone or with a team, in any department. It does not have to be finished: you can save a draft and submit it when it is ready.",
        when: "always",
      },
      {
        question: "What does verified mean?",
        answer:
          "Staff looked at the project and approved it for the public site. If something is missing, they send it back with a note so you can fix it and submit it again.",
        when: "always",
      },
      {
        question: "Can I apply for more than one team role?",
        answer: "No. Each student can apply once, so choose the role that fits you best.",
        when: "always",
      },
    ],
    contactTitle: "Talk to us",
    contactText: "Still have a question? Write to us.",
  },
  contact: {
    email: "contact@buildxsvce.me",
    phone: "",
    address: "Sri Venkateswara College of Engineering, Tirupati",
  },
  footer: { tagline: "Where SVCE students share what they build.", copyright: "BuildX" },
  launch: {
    title: "Ready to launch BuildX?",
    button: "Launch",
    liveTitle: "BuildX is live",
    liveText: "Scan to open it on your phone.",
  },
};

type Raw = Record<string, unknown>;
const obj = (value: unknown): Raw =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {};
const list = (value: unknown, max: number): unknown[] | null =>
  Array.isArray(value) ? value.slice(0, max) : null;

/** Missing text falls back to the standard wording; text that was cleared stays cleared. */
const text = (value: unknown, fallback: string, max: number) =>
  typeof value === "string"
    ? value.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").slice(0, max)
    : fallback;
const flag = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);
/** Addresses may only be https links or places on this site, never scripts. */
export const isSafeLink = (value: string) =>
  /^(https:\/\/[^\s]+|\/(?!\/)[^\s]*|#[\w-]+)$/.test(value);
const isImage = (value: string) =>
  /^\/(assets|brand)\/[\w./-]+\.(png|jpe?g|webp|svg)$/.test(value) ||
  /^https:\/\/app\.buildxsvce\.me\/api\/storage\/r2\/brand\/[\w-]+\.png$/.test(value);

/** Turns whatever is stored into complete, safe content. */
export function readContent(raw: unknown): SiteContent {
  const d = DEFAULT_CONTENT;
  const r = obj(raw);
  const a = obj(r.announcement);
  const h = obj(r.hero);
  const s = obj(r.steps);
  const p = obj(r.projects);
  const t = obj(r.team);
  const q = obj(r.questions);
  const c = obj(r.contact);
  const f = obj(r.footer);
  const l = obj(r.launch);
  const link = text(a.linkUrl, "", 300).trim();
  const image = text(h.image, d.hero.image, 300);
  const email = text(c.email, d.contact.email, 160).trim();
  const saved = (list(r.order, 10) ?? d.order).filter((id): id is SectionId =>
    (SECTION_IDS as readonly unknown[]).includes(id),
  );
  const strings = (value: unknown, fallback: string[], max: number) =>
    (list(value, max) ?? fallback).map((item) => text(item, "", 40));

  return {
    announcement: {
      visible: flag(a.visible, false),
      text: text(a.text, "", 160),
      linkLabel: text(a.linkLabel, "", 40),
      linkUrl: isSafeLink(link) ? link : "",
    },
    hero: {
      title: text(h.title, d.hero.title, 120),
      highlight: text(h.highlight, d.hero.highlight, 60),
      text: text(h.text, d.hero.text, 400),
      image: image === "" || isImage(image) ? image : d.hero.image,
      joinLabel: text(h.joinLabel, d.hero.joinLabel, 40),
      signupLabel: text(h.signupLabel, d.hero.signupLabel, 40),
      projectsLabel: text(h.projectsLabel, d.hero.projectsLabel, 40),
      points: strings(h.points, d.hero.points, 3),
      signs: strings(h.signs, d.hero.signs, 4),
    },
    order: [...new Set([...saved, ...d.order])],
    steps: {
      visible: flag(s.visible, true),
      title: text(s.title, d.steps.title, 100),
      items: (list(s.items, 4) ?? d.steps.items).map((item) => {
        const step = obj(item);
        return {
          title: text(step.title, "", 60),
          text: text(step.text, "", 200),
          closedText: text(step.closedText, "", 200),
        };
      }),
    },
    projects: {
      visible: flag(p.visible, true),
      title: text(p.title, d.projects.title, 100),
      text: text(p.text, d.projects.text, 240),
      emptyTitle: text(p.emptyTitle, d.projects.emptyTitle, 120),
      emptyText: text(p.emptyText, d.projects.emptyText, 240),
    },
    team: {
      visible: flag(t.visible, true),
      title: text(t.title, d.team.title, 100),
      text: text(t.text, d.team.text, 400),
    },
    questions: {
      visible: flag(q.visible, true),
      title: text(q.title, d.questions.title, 100),
      items: (list(q.items, 20) ?? d.questions.items).map((item) => {
        const entry = obj(item);
        return {
          question: text(entry.question, "", 160),
          answer: text(entry.answer, "", 900),
          when: entry.when === "closed" || entry.when === "open" ? entry.when : "always",
        };
      }),
      contactTitle: text(q.contactTitle, d.questions.contactTitle, 100),
      contactText: text(q.contactText, d.questions.contactText, 240),
    },
    contact: {
      email:
        email === "" || /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email) ? email : d.contact.email,
      phone: text(c.phone, d.contact.phone, 30),
      address: text(c.address, d.contact.address, 160),
    },
    footer: {
      tagline: text(f.tagline, d.footer.tagline, 200),
      copyright: text(f.copyright, d.footer.copyright, 80),
    },
    launch: {
      title: text(l.title, d.launch.title, 100),
      button: text(l.button, d.launch.button, 24),
      liveTitle: text(l.liveTitle, d.launch.liveTitle, 60),
      liveText: text(l.liveText, d.launch.liveText, 160),
    },
  };
}

export type AssistantSettings = {
  /** Visitors on the public site, without an account. */
  guestsEnabled: boolean;
  /** Questions each visitor may ask in total. */
  guestLimit: number;
  /** Questions from all visitors together in one day, to keep costs under control. */
  guestDailyTotal: number;
  /** Students who are signed in to the portal. */
  studentsEnabled: boolean;
  /** Questions each student may ask a day. */
  studentDailyLimit: number;
  name: string;
  welcome: string;
  suggestions: string[];
  studentSuggestions: string[];
  guestLimitMessage: string;
  studentLimitMessage: string;
};

export const DEFAULT_ASSISTANT: AssistantSettings = {
  guestsEnabled: true,
  guestLimit: 1,
  guestDailyTotal: 500,
  studentsEnabled: true,
  studentDailyLimit: 20,
  name: "BuildX Assistant",
  welcome: "Hello! Ask me anything about BuildX.",
  suggestions: ["What is BuildX?", "Who can join BuildX?", "How do projects get verified?"],
  studentSuggestions: [
    "How do I upload a project?",
    "How do I create a team?",
    "How do I raise a support ticket?",
  ],
  guestLimitMessage:
    "You have used your free question. Sign in to the student portal to ask more, or write to us.",
  studentLimitMessage: "You have reached today's limit. Please come back tomorrow.",
};

const whole = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value)))
    : fallback;

export function readAssistant(raw: unknown): AssistantSettings {
  const d = DEFAULT_ASSISTANT;
  const r = obj(raw);
  const prompts = (value: unknown, fallback: string[]) =>
    (list(value, 6) ?? fallback).map((item) => text(item, "", 100)).filter((item) => item.trim());
  return {
    guestsEnabled: flag(r.guestsEnabled, d.guestsEnabled),
    guestLimit: whole(r.guestLimit, d.guestLimit, 1, 20),
    guestDailyTotal: whole(r.guestDailyTotal, d.guestDailyTotal, 1, 20_000),
    studentsEnabled: flag(r.studentsEnabled, d.studentsEnabled),
    studentDailyLimit: whole(r.studentDailyLimit, d.studentDailyLimit, 1, 500),
    name: text(r.name, d.name, 40) || d.name,
    welcome: text(r.welcome, d.welcome, 400),
    suggestions: prompts(r.suggestions, d.suggestions),
    studentSuggestions: prompts(r.studentSuggestions, d.studentSuggestions),
    guestLimitMessage: text(r.guestLimitMessage, d.guestLimitMessage, 300) || d.guestLimitMessage,
    studentLimitMessage:
      text(r.studentLimitMessage, d.studentLimitMessage, 300) || d.studentLimitMessage,
  };
}
