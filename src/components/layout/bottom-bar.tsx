"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ArrowUp, Cpu, Loader2, MessageCircleQuestion, Mic, Plus, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { AskAnswerView } from "@/components/ask/ask-answer";
import { PipPanel } from "@/components/pip/pip-panel";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { IconButton } from "@/components/ui/icon-button";
import { useDictation } from "@/hooks/use-dictation";
import { usePipStatus } from "@/hooks/use-pip-status";
import { useRoomAbove } from "@/hooks/use-room-above";
import { askQuestion, getHome } from "@/lib/api";
import { looksLikeQuestion, type AskAnswer } from "@/lib/ask";
import { useDemoState } from "@/lib/demo";
import { formatLastSync } from "@/lib/formatters";
import { useFormatterLabels } from "@/lib/i18n-data";
import { matchesSearch } from "@/lib/search";
import { cn } from "@/lib/utils";
import { AddMenuItems } from "./add-menu-items";
import { OPEN_COMMAND_PALETTE, useCommands, type Command } from "./command-palette";

const NUDGED_KEY = "penny-stale-nudged";

/** Once per session: a toast when a bank connection is stale, failed or was never synced. */
function useStaleNudge() {
  const t = useTranslations("nav");
  const router = useRouter();
  const labels = useFormatterLabels();
  const home = useQuery({ queryKey: ["home"], queryFn: () => getHome() });
  const health = home.data?.bankHealth;
  useEffect(() => {
    if (!health?.length) return;
    try {
      if (sessionStorage.getItem(NUDGED_KEY)) return;
      sessionStorage.setItem(NUDGED_KEY, "1");
    } catch {
      // Storage is blocked or full: only a remembered preference is lost.
    }
    const bad =
      health.find((h) => h.status === "error") ??
      health.find((h) => h.status === "never") ??
      health.find((h) => h.status === "stale");
    if (!bad) return;
    const description =
      bad.status === "error"
        ? t("staleError")
        : bad.status === "never" || !bad.lastSyncAt
          ? t("staleNever")
          : t("staleBody", { when: formatLastSync(bad.lastSyncAt, labels) });
    toast(t("staleTitle"), {
      description,
      // Long enough to read and act on; short enough not to sit over the page (it used to stay 15 seconds).
      duration: 8000,
      action: {
        label: t("updateNow"),
        onClick: () => router.push("/settings/connections?sync=1"),
      },
    });
  }, [health, labels, router, t]);
}

interface Turn {
  id: number;
  q: string;
  answer: AskAnswer | null;
  failed?: boolean;
}

/**
 * The one bar at the bottom of every page: write to ask, search or run an action, + to add, and room for dictation.
 * Typing lists what matches; Enter takes the marked row. "/" lists actions only. Once a chat is open, Enter keeps it going.
 * On phones it sits above the dock as one line, and shows its buttons once it is tapped.
 */
export function BottomBar() {
  useStaleNudge();
  const t = useTranslations("bottomBar");
  const tPalette = useTranslations("palette");
  const tPip = useTranslations("pip");
  const tAsk = useTranslations("ask");
  const tTop = useTranslations("topBar");
  const router = useRouter();
  const onAskPage = usePathname() === "/ask";
  // Demo mode refuses writes and questions: only search is left there.
  const demo = useDemoState().data?.active === true;
  const { data: ai, refetch: loadAi } = usePipStatus();
  const pip = ai?.enabled === true;
  const commands = useCommands();

  const [q, setQ] = useState("");
  const [view, setView] = useState<"closed" | "list" | "chat">("closed");
  const [active, setActive] = useState(0);
  const [tucked, setTucked] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [request, setRequest] = useState<{ id: number; text: string } | null>(null);
  const [pipBusy, setPipBusy] = useState(false);
  // Who answers is settled by a chat's first question and stays until it closes, so no answer is lost midway.
  const [chatWith, setChatWith] = useState<"pip" | "ask">("ask");
  const [checking, setChecking] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const chat = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);
  useRoomAbove(root, view !== "closed");

  const text = q.trim();
  const slash = text.startsWith("/");
  const busy = checking || pipBusy || turns.some((turn) => !turn.answer && !turn.failed);
  // A chat stays on screen while the next question is written; "/" still reaches the actions.
  const panel = view === "chat" && slash ? "list" : view;

  const insert = useCallback((words: string) => {
    const el = field.current;
    const from = el?.selectionStart ?? 0;
    const to = el?.selectionEnd ?? 0;
    setQ((old) => old.slice(0, from) + words + old.slice(to));
  }, []);
  const dictation = useDictation(insert);

  const openList = useCallback(() => {
    setView((v) => (v === "chat" ? v : "list"));
    // After the opening click settles: a menu or tooltip may take focus back on that click.
    setTimeout(() => field.current?.focus(), 50);
  }, []);
  const close = useCallback(() => {
    setView("closed");
    setQ("");
    setActive(0);
    setTurns([]);
    setRequest(null);
    setPipBusy(false);
  }, []);

  async function ask(question: string) {
    if (!question || busy || demo) return;
    let backend = chatWith;
    if (view !== "chat") {
      // Not known yet is not "off": Pip has a consent of its own that the other path does not ask for.
      let status = ai;
      if (!status) {
        setChecking(true);
        status = (await loadAi()).data;
        setChecking(false);
        if (!status) return void toast.error(tAsk("error"));
      }
      backend = status.enabled ? "pip" : "ask";
      setChatWith(backend);
    }
    const id = ++nextId.current;
    setQ("");
    setActive(0);
    setView("chat");
    field.current?.focus();
    if (backend === "pip") return setRequest({ id, text: question });
    setTurns((old) => [...old, { id, q: question, answer: null }]);
    const settle = (result: Partial<Turn>) =>
      setTurns((old) => old.map((turn) => (turn.id === id ? { ...turn, ...result } : turn)));
    askQuestion(question).then(
      (answer) => settle({ answer }),
      () => settle({ failed: true }),
    );
  }

  const askRow = (question: string, label = tAsk("askPrefix", { q: question })): Command => ({
    id: `ask:${question}`,
    label,
    hint: tAsk("hint"),
    Icon: MessageCircleQuestion,
    // choose() sends it.
    run: () => {},
  });
  let results: Command[];
  if (slash) {
    const word = text.slice(1).trim();
    results = commands.filter((c) => c.action && matchesSearch(word, [c.label]));
  } else if (!text) {
    const starters: Command[] = pip
      ? [
          {
            id: "pip",
            label: tPip("open"),
            hint: tPip("subtitle"),
            Icon: Sparkles,
            run: () => {
              setChatWith("pip");
              setView("chat");
            },
          },
        ]
      : (tAsk.raw("examples") as string[]).slice(0, 3).map((e) => askRow(e, e));
    results = demo ? commands : [...starters, ...commands];
  } else {
    const found = commands.filter((c) =>
      matchesSearch(text, [c.label, c.hint, ...(c.keywords ?? [])]),
    );
    // A question goes first. Otherwise the best match does, with the question right under it.
    const at = looksLikeQuestion(text) ? 0 : 1;
    results = demo ? found : [...found.slice(0, at), askRow(text), ...found.slice(at)];
  }
  const current = Math.min(active, Math.max(0, results.length - 1));

  function choose(c: Command | undefined) {
    if (!c) return;
    if (c.id.startsWith("ask:")) return void ask(c.id.slice("ask:".length));
    if (c.id !== "pip") {
      close();
      field.current?.blur();
    }
    c.run();
  }
  function submit() {
    if (panel === "chat") void ask(text);
    else if (panel === "list") choose(results[current]);
    else if (text) void ask(text);
    else openList();
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const typing =
        e.target instanceof HTMLElement &&
        (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      const plain = !typing && !e.ctrlKey && !e.metaKey && !e.altKey;
      if ((e.key === "/" && plain) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) {
        e.preventDefault();
        openList();
      } else if (!demo && plain && e.key.toLowerCase() === "n") {
        e.preventDefault();
        router.push("/transactions?add=1");
      }
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_COMMAND_PALETTE, openList);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_COMMAND_PALETTE, openList);
    };
  }, [openList, router, demo]);

  // A click elsewhere puts the list away. A chat stays until it is closed, so the page can be checked beside it.
  useEffect(() => {
    if (view !== "list") return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setView("closed");
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [view]);
  // On phones it steps aside while the page is read downwards and comes back on the first scroll up.
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8) return;
      setTucked(y > last && y > 80);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [current, panel]);
  useEffect(() => {
    // The newest question goes to the top of the chat, so its answer reads from the first line.
    const last = chat.current?.lastElementChild as HTMLElement | null | undefined;
    if (chat.current && last) chat.current.scrollTop = last.offsetTop - chat.current.offsetTop;
  }, [turns]);

  const micLabel = dictation.available
    ? t(dictation.listening ? "dictateStop" : "dictate")
    : t("dictateSoon");

  return (
    <div
      className={cn(
        "pointer-events-none sticky bottom-[calc(96px+env(safe-area-inset-bottom))] z-30 mt-auto justify-center px-3 pt-6 md:bottom-4 md:px-6 print:hidden",
        // The Ask page has a field of its own; there the bar waits for its shortcut.
        onAskPage && view === "closed" ? "hidden" : "flex",
      )}
    >
      <div
        ref={root}
        data-tour="quick"
        role="search"
        aria-label={tPalette("title")}
        onKeyDown={(e) => {
          // Esc inside the + menu (drawn outside the bar) closes that menu only.
          if (e.key !== "Escape" || view === "closed" || !root.current?.contains(e.target as Node))
            return;
          e.preventDefault();
          close();
        }}
        className={cn(
          "pointer-events-auto relative w-full max-w-3xl rounded-3xl bg-popover p-2 text-popover-foreground shadow-[0_12px_32px_-12px_rgb(0_0_0/28%)] ring-1 ring-foreground/10 transition-[box-shadow,transform,opacity] duration-200 ease-out focus-within:ring-foreground/25 motion-reduce:transition-none",
          tucked &&
            view === "closed" &&
            "max-md:not-focus-within:pointer-events-none max-md:not-focus-within:translate-y-4 max-md:not-focus-within:opacity-0",
        )}
      >
        {panel !== "closed" && (
          <div className="absolute inset-x-0 bottom-full z-50 mb-2 flex max-h-[min(34rem,60dvh,var(--room-above,60dvh))] flex-col overflow-hidden rounded-3xl bg-popover shadow-xl ring-1 ring-foreground/10 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150">
            {/* Kept mounted under the "/" list, so looking for an action does not end the chat. */}
            {view === "chat" && (
              <div className={cn("flex min-h-0 flex-1 flex-col", panel !== "chat" && "hidden")}>
                {chatWith === "pip" ? (
                  <div className="min-h-0 flex-1 overflow-y-auto p-4">
                    <PipPanel onClose={close} request={request} onBusy={setPipBusy} />
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between ps-5 pe-2 pt-2">
                      <h2 className="text-sm font-semibold">{tAsk("title")}</h2>
                      <IconButton label={t("closeChat")} variant="ghost" onClick={close}>
                        <X aria-hidden />
                      </IconButton>
                    </div>
                    <div
                      ref={chat}
                      className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 pt-1 pb-5"
                    >
                      {turns.map((turn) => (
                        <div key={turn.id} className="space-y-3">
                          <p className="ms-auto w-fit max-w-[85%] rounded-2xl bg-hover px-4 py-2 text-sm whitespace-pre-wrap">
                            {turn.q}
                          </p>
                          {turn.answer ? (
                            <AskAnswerView answer={turn.answer} onExample={ask} />
                          ) : turn.failed ? (
                            <p role="alert" className="text-footnote text-destructive">
                              {tAsk("error")}
                            </p>
                          ) : (
                            <p role="status" className="text-footnote text-muted-foreground">
                              {tAsk("loading")}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
            {panel === "list" && (
              <>
                <p role="status" className="sr-only">
                  {tPalette("count", { n: results.length })}
                </p>
                <ul
                  id="palette-list"
                  ref={list}
                  role="listbox"
                  aria-label={tPalette("title")}
                  className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2"
                >
                  {results.map((c, i) => (
                    <li
                      key={c.id}
                      id={`palette-${i}`}
                      role="option"
                      aria-selected={i === current}
                      onMouseMove={() => setActive(i)}
                      onClick={() => choose(c)}
                      className={cn(
                        "flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl px-3 text-sm",
                        i === current && "bg-hover",
                      )}
                    >
                      <c.Icon className="size-[18px] shrink-0 text-muted-foreground" />
                      <span className="flex-1 truncate font-medium" title={c.label}>
                        {c.label}
                      </span>
                      {c.hint && (
                        <span className="truncate text-caption text-muted-foreground max-sm:hidden">
                          {c.hint}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                {results.length === 0 && (
                  <p className="px-5 py-6 text-center text-footnote text-muted-foreground">
                    {tPalette("none")}
                  </p>
                )}
                <p className="shrink-0 px-5 py-2.5 text-caption text-muted-foreground max-md:hidden">
                  {t("footer")}
                </p>
              </>
            )}
          </div>
        )}

        <textarea
          ref={field}
          rows={1}
          value={q}
          maxLength={pip ? 2000 : 300}
          onClick={() => view === "closed" && setView("list")}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
            if (view === "closed") setView("list");
          }}
          onKeyDown={(e) => {
            // Enter that only confirms a composed character is not a send.
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            } else if (panel === "list" && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
              e.preventDefault();
              const step = e.key === "ArrowDown" ? 1 : -1;
              setActive(Math.min(Math.max(current + step, 0), results.length - 1));
            }
          }}
          placeholder={demo ? tPalette("placeholder") : t("placeholder")}
          aria-label={demo ? tPalette("title") : t("placeholder")}
          aria-autocomplete="list"
          aria-keyshortcuts="Control+K Meta+K /"
          aria-controls={panel === "list" ? "palette-list" : undefined}
          aria-activedescendant={
            panel === "list" && results.length > 0 ? `palette-${current}` : undefined
          }
          className="field-sizing-content block max-h-40 min-h-10 w-full resize-none bg-transparent px-3 pt-2 pb-1 text-base leading-6 outline-none! placeholder:text-muted-foreground md:text-[0.9375rem]"
        />
        <div className={cn("flex items-center gap-1", view === "closed" && "max-md:hidden")}>
          {!demo && (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={tTop("addMenu")}
                title={`${tTop("addMenu")} (N)`}
                className="press grid size-11 shrink-0 place-items-center rounded-full hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring md:size-9"
              >
                <Plus className="size-5" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" sideOffset={12} className="min-w-64">
                <AddMenuItems />
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {!demo && ai && (
            <Link
              href="/settings/ai"
              title={t("aiSettings")}
              className="flex h-11 min-w-0 items-center gap-1.5 rounded-full px-3 text-footnote text-muted-foreground hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring md:h-9"
            >
              <Cpu className="size-4 shrink-0" aria-hidden />
              <span className="sr-only">{t("aiSettings")}: </span>
              {ai.model ? (
                <bdi className="truncate">{ai.model}</bdi>
              ) : (
                <span className="truncate">{t("connectAi")}</span>
              )}
            </Link>
          )}
          <span className="flex-1" />
          {!demo && (
            <button
              type="button"
              aria-label={micLabel}
              title={micLabel}
              aria-pressed={dictation.available ? dictation.listening : undefined}
              aria-disabled={!dictation.available}
              onClick={() => (dictation.available ? dictation.toggle() : toast(t("dictateSoon")))}
              className="press grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-primary aria-pressed:text-primary-foreground md:size-9"
            >
              <Mic className="size-[18px]" aria-hidden />
            </button>
          )}
          <button
            type="button"
            onClick={submit}
            disabled={!text || busy}
            aria-label={tPip("send")}
            title={tPip("send")}
            className="press grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:bg-hover disabled:text-muted-foreground md:size-9"
          >
            {busy ? (
              <Loader2 className="size-[18px] motion-safe:animate-spin" aria-hidden />
            ) : (
              <ArrowUp className="size-[18px]" aria-hidden />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
