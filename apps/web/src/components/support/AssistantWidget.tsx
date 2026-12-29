import React, { useEffect, useRef, useState } from "react";
import { Loader2, MessageCircle, Send, X } from "lucide-react";
import { isEditorPreview, useAssistant, useContent } from "../../lib/content-store";
import { useSiteAccess } from "../../lib/site-access";

type Message = { from: "visitor" | "assistant" | "notice"; text: string };

/**
 * Visitors may ask a limited number of questions without an account. The server counts them, so
 * reloading the page does not give more.
 */
export const AssistantWidget: React.FC = () => {
  const settings = useAssistant();
  const { email } = useContent().contact;
  const { portalOpen } = useSiteAccess();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [finished, setFinished] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const end = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) field.current?.focus();
  }, [open]);
  useEffect(() => {
    if (open) end.current?.scrollIntoView({ block: "nearest" });
  }, [messages, sending, open]);

  if (!settings.guestsEnabled) return null;

  const close = () => {
    setOpen(false);
    opener.current?.focus();
  };

  async function ask(question: string) {
    const text = question.trim();
    if (!text || sending || finished) return;
    setMessages((now) => [...now, { from: "visitor", text }]);
    setDraft("");
    if (isEditorPreview) {
      setMessages((now) => [...now, { from: "notice", text: "Answers are off in the preview." }]);
      return;
    }
    setSending(true);
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      const result = (await response.json()) as {
        reply?: string;
        error?: string;
        remaining?: number;
      };
      if (response.ok && result.reply) {
        setMessages((now) => [...now, { from: "assistant", text: result.reply! }]);
        if (result.remaining === 0) {
          setFinished(true);
          setMessages((now) => [...now, { from: "notice", text: settings.guestLimitMessage }]);
        }
      } else {
        if (response.status === 429) setFinished(true);
        setMessages((now) => [
          ...now,
          { from: "notice", text: result.error ?? "No answer came back. Please try again." },
        ]);
      }
    } catch {
      setMessages((now) => [
        ...now,
        { from: "notice", text: "The assistant could not be reached. Please try again." },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      {open ? (
        <section
          role="dialog"
          aria-label={settings.name}
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
          }}
          className="fixed right-4 bottom-24 z-50 flex max-h-[min(520px,calc(100svh-8rem))] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        >
          <div className="flex items-center justify-between bg-[#0055F5] py-3 pr-2 pl-4 text-white">
            <h2 className="font-display text-base font-bold">{settings.name}</h2>
            <button
              type="button"
              aria-label="Close"
              onClick={close}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg hover:bg-white/15"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <div
            className="flex-1 space-y-3 overflow-y-auto p-4 text-[15px] leading-relaxed"
            role="log"
          >
            {settings.welcome ? (
              <p className="whitespace-pre-wrap text-[#0C1836]">{settings.welcome}</p>
            ) : null}
            {messages.length === 0 ? (
              <div className="flex flex-col items-start gap-2 pt-1">
                {settings.suggestions.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => void ask(item)}
                    className="cursor-pointer rounded-xl border border-slate-300 px-3.5 py-2 text-left text-sm font-medium text-[#0055F5] hover:border-[#0055F5] hover:bg-[#F0F6FF]"
                  >
                    {item}
                  </button>
                ))}
              </div>
            ) : null}
            {messages.map((message, index) =>
              message.from === "visitor" ? (
                <p
                  key={index}
                  className="ml-10 rounded-2xl rounded-br-md bg-[#0055F5] px-4 py-2.5 break-words whitespace-pre-wrap text-white"
                >
                  {message.text}
                </p>
              ) : (
                <p
                  key={index}
                  className={`mr-6 rounded-2xl rounded-bl-md px-4 py-2.5 break-words whitespace-pre-wrap ${
                    message.from === "notice"
                      ? "bg-amber-50 text-[#713F12]"
                      : "bg-[#F1F5F9] text-[#0C1836]"
                  }`}
                >
                  {message.text}
                </p>
              ),
            )}
            {sending ? (
              <p className="flex items-center gap-2 text-sm text-[#475569]" role="status">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Thinking
              </p>
            ) : null}
            {finished ? (
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-bold text-[#0055F5]">
                {portalOpen ? (
                  <a href="/login" className="underline underline-offset-4">
                    Sign in
                  </a>
                ) : null}
                {email ? (
                  <a href={`mailto:${email}`} className="underline underline-offset-4">
                    {email}
                  </a>
                ) : null}
              </div>
            ) : null}
            <div ref={end} />
          </div>
          {finished ? null : (
            <form
              className="flex items-end gap-2 border-t border-slate-200 p-3"
              onSubmit={(event) => {
                event.preventDefault();
                void ask(draft);
              }}
            >
              <textarea
                ref={field}
                rows={1}
                maxLength={500}
                aria-label="Your question"
                placeholder={settings.guestLimit === 1 ? "Ask one question" : "Ask a question"}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void ask(draft);
                  }
                }}
                className="field-sizing-content max-h-28 min-h-11 flex-1 resize-none rounded-xl border border-slate-300 px-3.5 py-2.5 text-base text-[#0C1836] placeholder:text-[#64748B] focus:border-[#0055F5] focus:ring-2 focus:ring-[#0055F5]/20 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Send"
                disabled={sending || !draft.trim()}
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#0055F5] text-white hover:bg-[#0043B3] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          )}
        </section>
      ) : null}
      <button
        ref={opener}
        type="button"
        aria-label={open ? "Close the assistant" : `Open ${settings.name}`}
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
        className="fixed right-5 bottom-5 z-50 flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-[#0055F5] text-white shadow-lg hover:bg-[#0043B3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0055F5]"
      >
        {open ? (
          <X className="h-6 w-6" aria-hidden="true" />
        ) : (
          <MessageCircle className="h-6 w-6" aria-hidden="true" />
        )}
      </button>
    </>
  );
};
