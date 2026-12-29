import React, { useEffect, useRef, useState } from "react";
import { Bot, Loader2, MessageCircle, RotateCcw, Send, Sparkles, X } from "lucide-react";

interface AiChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  isError?: boolean;
}

const AI_QUICK_PROMPTS = [
  "How do I upload a project?",
  "How can I view or edit my projects?",
  "How do I raise a support ticket?",
  "How do I create a team?",
  "How do I request project guidance?",
] as const;

const AI_PORTAL_GUIDES = [
  { label: "Upload Project", href: "/projects/new" },
  { label: "Your Projects", href: "/projects" },
  { label: "Raise a Ticket", href: "/help" },
  { label: "Teams & Invites", href: "/teams" },
  { label: "Request Guidance", href: "/projects/new?mode=guidance" },
] as const;

function createWelcomeMessage(): AiChatMessage {
  return {
    id: "welcome-ai",
    role: "assistant",
    content:
      "Hi! I am the Build-X AI Assistant. Ask me anything about uploading a project, checking or editing your projects, raising a support ticket, creating a team, or requesting mentor guidance.",
    createdAt: new Date().toISOString(),
  };
}

function extractAiReplyText(payload: unknown): string | null {
  if (typeof payload === "string") {
    const trimmed = payload.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  if (!payload || typeof payload !== "object") {
    return null;
  }

  const obj = payload as Record<string, unknown>;
  const directKeys = ["reply", "answer", "response", "output", "text", "content", "message"];
  for (const key of directKeys) {
    const value = obj[key];
    if (typeof value === "string" && value.trim().length > 0) {
      return value.trim();
    }
  }

  if (obj.data && typeof obj.data === "object") {
    const nested = extractAiReplyText(obj.data);
    if (nested) return nested;
  }

  if (Array.isArray(obj.choices) && obj.choices.length > 0) {
    const first = obj.choices[0] as Record<string, unknown> | undefined;
    if (first?.message && typeof first.message === "object") {
      const content = (first.message as Record<string, unknown>).content;
      if (typeof content === "string" && content.trim().length > 0) {
        return content.trim();
      }
    }
    if (typeof first?.text === "string" && first.text.trim().length > 0) {
      return first.text.trim();
    }
  }

  return null;
}

interface AiAssistantWidgetProps {
  studentName?: string;
}

export function AiAssistantWidget({ studentName }: AiAssistantWidgetProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<AiChatMessage[]>(() => [createWelcomeMessage()]);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const portalBaseUrl = import.meta.env.VITE_PORTAL_URL?.trim() || "https://app.buildxsvce.me";

  useEffect(() => {
    if (open) scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open, sending]);

  useEffect(() => {
    if (open) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  const sendQuestion = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || sending) return;

    const userMsg: AiChatMessage = {
      id: `usr-${crypto.randomUUID()}`,
      role: "user",
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg].filter((message) => !message.isError);
    setMessages((previous) => [...previous, userMsg]);
    setInput("");
    setSending(true);

    try {
      const response = await fetch("https://ai.buildxsvce.me", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: trimmed,
          message: trimmed,
          prompt: trimmed,
          query: trimmed,
          history: nextHistory.map((message) => ({
            role: message.role,
            content: message.content,
          })),
          context: {
            platform: "Build-X Student Portal",
            currentPath: window.location.pathname,
            studentName,
          },
        }),
      });

      const rawResponse = await response.text();
      let data: unknown = rawResponse;
      try {
        data = JSON.parse(rawResponse);
      } catch {
        // Plain-text responses are supported by extractAiReplyText.
      }
      const reply = extractAiReplyText(data);
      const error =
        data && typeof data === "object" && "error" in data && typeof data.error === "string"
          ? data.error
          : null;

      if (response.ok && reply) {
        setMessages((previous) => [
          ...previous,
          {
            id: `ai-${crypto.randomUUID()}`,
            role: "assistant",
            content: reply,
            createdAt: new Date().toISOString(),
          },
        ]);
        return;
      }

      setMessages((previous) => [
        ...previous,
        {
          id: `ai-err-${crypto.randomUUID()}`,
          role: "assistant",
          isError: true,
          content:
            error ||
            `Could not reach ai.buildxsvce.me${response.status ? ` (status ${response.status})` : ""}. Please try again in a moment or use the quick links below.`,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch {
      setMessages((previous) => [
        ...previous,
        {
          id: `ai-err-${crypto.randomUUID()}`,
          role: "assistant",
          isError: true,
          content:
            "Network error while contacting ai.buildxsvce.me. Check your connection or use the quick links below.",
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {open ? (
        <section
          role="dialog"
          aria-label="Build-X AI Assistant"
          className="fixed right-4 bottom-20 z-50 flex h-[min(540px,calc(100svh-6.5rem))] w-[calc(100vw-2rem)] max-w-[390px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:right-5"
        >
          <div className="flex items-center justify-between gap-3 bg-[#0055f5] px-4 py-3 text-white">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <Bot className="size-5" aria-hidden />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold">Build-X AI Assistant</h2>
                <p className="truncate text-[11px] text-white/80">Powered by ai.buildxsvce.me</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                aria-label="Reset conversation"
                title="New conversation"
                onClick={() => setMessages([createWelcomeMessage()])}
                className="inline-flex size-8 items-center justify-center rounded-lg text-white/85 transition hover:bg-white/15 hover:text-white"
              >
                <RotateCcw className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                aria-label="Close AI Assistant"
                onClick={() => setOpen(false)}
                className="inline-flex size-8 items-center justify-center rounded-lg text-white/85 transition hover:bg-white/15 hover:text-white"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-3.5">
            {messages.map((message) => {
              const isUser = message.role === "user";
              return (
                <div
                  key={message.id}
                  className={`flex flex-col gap-1 ${isUser ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap shadow-sm ${
                      isUser
                        ? "rounded-br-sm bg-[#0055f5] text-white"
                        : message.isError
                          ? "rounded-bl-sm border border-amber-300 bg-amber-50 text-slate-800"
                          : "rounded-bl-sm border border-slate-200 bg-white text-slate-800"
                    }`}
                  >
                    {message.content}
                    {message.isError ? (
                      <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-current/15 pt-2">
                        {AI_PORTAL_GUIDES.map((guide) => (
                          <a
                            key={guide.href}
                            href={new URL(
                              guide.href,
                              `${portalBaseUrl.replace(/\/+$/, "")}/`,
                            ).toString()}
                            onClick={() => setOpen(false)}
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-[#0055f5] hover:bg-blue-50"
                          >
                            {guide.label}
                          </a>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}

            {messages.length <= 1 && !sending ? (
              <div className="space-y-2 pt-1">
                <p className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
                  <Sparkles className="size-3" aria-hidden /> Suggested questions
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {AI_QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendQuestion(prompt)}
                      className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-left text-xs text-slate-800 transition hover:border-blue-300 hover:bg-blue-50"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {sending ? (
              <div className="flex items-start">
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-500">
                  <Loader2 className="size-3.5 animate-spin text-[#0055f5]" aria-hidden />
                  Analyzing with ai.buildxsvce.me...
                </div>
              </div>
            ) : null}
            <div ref={scrollEndRef} />
          </div>

          <form
            className="flex items-end gap-2 border-t border-slate-200 bg-white p-3"
            onSubmit={(event) => {
              event.preventDefault();
              void sendQuestion(input);
            }}
          >
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void sendQuestion(input);
                }
              }}
              placeholder="Ask how to upload, edit, create teams..."
              aria-label="Ask Build-X AI Assistant"
              disabled={sending}
              className="max-h-24 min-h-9 flex-1 resize-none rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:opacity-70"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send question"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#0055f5] text-white transition hover:bg-[#0043b3] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {sending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <Send className="size-4" aria-hidden />
              )}
            </button>
          </form>
        </section>
      ) : null}

      <button
        type="button"
        onClick={() => setOpen((previous) => !previous)}
        aria-label={open ? "Close Build-X AI Assistant" : "Open Build-X AI Assistant"}
        aria-expanded={open}
        className="fixed right-5 bottom-5 z-50 flex size-13 items-center justify-center rounded-full bg-[#0055f5] text-white shadow-xl transition hover:scale-105 hover:bg-[#0043b3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        {open ? (
          <X className="size-6" aria-hidden />
        ) : (
          <MessageCircle className="size-6" aria-hidden />
        )}
        {!open ? (
          <span
            aria-hidden
            className="absolute top-0.5 right-0.5 size-3 rounded-full border-2 border-white bg-emerald-500"
          />
        ) : null}
      </button>
    </>
  );
}
