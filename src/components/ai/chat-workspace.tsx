"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  Bot,
  Loader2,
  MessageSquarePlus,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  createConversationAction,
  deleteConversationAction,
  sendChatMessageAction,
} from "@/lib/actions/ai";
import type {
  ChatConversation,
  ChatMessage,
  ScheduleProposal,
} from "@/lib/ai/shared";
import { ScheduleProposalCard } from "@/components/ai/schedule-proposal-card";
import { MarkdownText } from "@/components/ui/markdown-text";
import { formatJst } from "@/lib/date";
import { cn } from "@/lib/utils";

const SUGGESTIONS = [
  "今日は何を勉強すればいい？",
  "明日の数学を金曜の夜に移して",
  "ワーク3周→間違えたところだけ3周で予定を作って",
  "テストまでに間に合いそう？",
];

export function ChatWorkspace({
  conversations,
  selectedId,
  initialMessages,
  providerLabel,
  pendingProposal = null,
}: {
  conversations: ChatConversation[];
  selectedId: string | null;
  initialMessages: ChatMessage[];
  providerLabel: string;
  pendingProposal?: ScheduleProposal | null;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposals, setProposals] = useState<Record<string, ScheduleProposal>>(
    {},
  );
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const selected = conversations.find((item) => item.id === selectedId) ?? null;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, sending]);

  async function handleNewConversation() {
    setCreating(true);
    try {
      const result = await createConversationAction();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (result.conversationId) {
        router.push(`/ai-assistant?c=${result.conversationId}`);
        router.refresh();
      }
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteConversation(target: ChatConversation | null) {
    if (!target) return;
    if (!window.confirm(`「${target.title}」を削除しますか？`)) return;
    setDeleting(true);
    try {
      const result = await deleteConversationAction(target.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "会話を削除しました");
      if (target.id === selectedId) {
        router.push("/ai-assistant");
      }
      router.refresh();
    } finally {
      setDeleting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = input.trim();
    if (!content || !selectedId || sending) return;

    setError(null);
    setInput("");
    setSending(true);

    const optimistic: ChatMessage = {
      id: `temp-${Date.now()}`,
      role: "user",
      content,
      created_at: new Date().toISOString(),
    };
    setMessages((previous) => [...previous, optimistic]);

    try {
      const result = await sendChatMessageAction({
        conversationId: selectedId,
        content,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setMessages((previous) => [...previous, result.message]);
      if (result.proposal) {
        setProposals((previous) => ({
          ...previous,
          [result.message.id]: result.proposal as ScheduleProposal,
        }));
      }
      router.refresh();
    } catch {
      setError("送信に失敗しました。通信状況を確認してください。");
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[250px_minmax(0,1fr)]">
      <aside className="hidden lg:block">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/70">
          <Button
            type="button"
            variant="secondary"
            className="w-full"
            onClick={handleNewConversation}
            loading={creating}
          >
            <MessageSquarePlus className="size-4" />
            新しい会話
          </Button>
          <div className="mt-3 space-y-1">
            {conversations.length === 0 ? (
              <p className="px-2 py-6 text-center text-[11px] leading-relaxed text-slate-400">
                会話はまだありません。
                <br />
                「新しい会話」から始めましょう。
              </p>
            ) : (
              conversations.map((conversation) => {
                const active = conversation.id === selectedId;
                return (
                  <div
                    key={conversation.id}
                    className={cn(
                      "group flex items-center gap-1 rounded-xl px-2 py-1.5 transition",
                      active
                        ? "bg-indigo-50 dark:bg-indigo-500/10"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/60",
                    )}
                  >
                    <Link
                      href={`/ai-assistant?c=${conversation.id}`}
                      className="min-w-0 flex-1"
                    >
                      <span
                        className={cn(
                          "block truncate text-xs font-medium",
                          active
                            ? "text-indigo-700 dark:text-indigo-300"
                            : "text-slate-700 dark:text-slate-300",
                        )}
                      >
                        {conversation.title}
                      </span>
                      <span className="block text-[9px] text-slate-400">
                        {formatJst(conversation.updated_at, "M/d HH:mm")}
                      </span>
                    </Link>
                    <button
                      type="button"
                      aria-label="会話を削除"
                      onClick={() => void handleDeleteConversation(conversation)}
                      className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-slate-300 opacity-0 transition hover:bg-rose-50 hover:text-rose-500 group-hover:opacity-100 dark:hover:bg-rose-400/10"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </aside>

      <div className="flex min-h-[min(72dvh,680px)] flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-50">
              {selected?.title ?? "AI学習パートナー"}
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-400">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              {providerLabel} ・ あなたの学習データだけを参照
            </p>
          </div>
          <div className="flex items-center gap-1 lg:hidden">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={handleNewConversation}
              loading={creating}
              aria-label="新しい会話"
            >
              <MessageSquarePlus className="size-4" />
            </Button>
            {selected ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => void handleDeleteConversation(selected)}
                loading={deleting}
                aria-label="会話を削除"
                className="text-rose-500"
              >
                <Trash2 className="size-4" />
              </Button>
            ) : null}
          </div>
        </div>

        {conversations.length > 1 ? (
          <div className="border-b border-slate-100 px-3 py-2 dark:border-slate-800 lg:hidden">
            <label htmlFor="conversation-select" className="sr-only">
              会話を選択
            </label>
            <select
              id="conversation-select"
              value={selectedId ?? ""}
              onChange={(event) => {
                const id = event.target.value;
                if (id) router.push(`/ai-assistant?c=${id}`);
              }}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {conversations.map((conversation) => (
                <option key={conversation.id} value={conversation.id}>
                  {conversation.title}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="flex-1 space-y-4 overflow-y-auto px-3 py-4 sm:px-5">
          {messages.length === 0 ? (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center px-4 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/25">
                <Sparkles className="size-6" />
              </span>
              <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-50">
                今日の学習を一緒に考えましょう
              </p>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                予定・実績・振り返りをもとに、今日やることや計画の見直しを提案します。
              </p>
              <div className="mt-4 grid w-full max-w-md gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => {
                      setInput(suggestion);
                      textareaRef.current?.focus();
                    }}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-left text-[11px] leading-relaxed text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50/60 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-500/40 dark:hover:bg-indigo-500/10"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((message) => {
              const isUser = message.role === "user";
              return (
                <div key={message.id} className="space-y-2">
                <div
                  className={cn(
                    "flex items-start gap-2.5",
                    isUser ? "flex-row-reverse" : "flex-row",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full",
                      isUser
                        ? "bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-300"
                        : "bg-gradient-to-br from-indigo-500 to-violet-600 text-white",
                    )}
                  >
                    {isUser ? (
                      <span className="text-[10px] font-semibold">You</span>
                    ) : (
                      <Bot className="size-3.5" />
                    )}
                  </span>
                  <div
                    className={cn(
                      "max-w-[85%] rounded-2xl px-3.5 py-2.5 sm:max-w-[75%]",
                      isUser
                        ? "rounded-tr-sm bg-indigo-600 text-white"
                        : "rounded-tl-sm border border-slate-200/80 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-200",
                    )}
                  >
                    {isUser ? (
                      <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed">
                        {message.content}
                      </p>
                    ) : (
                      <MarkdownText
                        text={message.content}
                        className="break-words text-[13px] leading-relaxed"
                      />
                    )}
                    <p
                      className={cn(
                        "mt-1 text-right text-[9px]",
                        isUser ? "text-indigo-200" : "text-slate-400",
                      )}
                    >
                      {formatJst(message.created_at, "HH:mm")}
                    </p>
                  </div>
                </div>
                {proposals[message.id] ? (
                  <ScheduleProposalCard proposal={proposals[message.id]} />
                ) : null}
                </div>
              );
            })
          )}

          {pendingProposal &&
          !Object.values(proposals).some(
            (proposal) => proposal.id === pendingProposal.id,
          ) ? (
            <ScheduleProposalCard proposal={pendingProposal} />
          ) : null}

          {sending ? (
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white">
                <Bot className="size-3.5" />
              </span>
              <div className="rounded-2xl rounded-tl-sm border border-slate-200/80 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/60">
                <span className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <Loader2 className="size-3.5 animate-spin text-indigo-500" />
                  AIが学習データを確認しています…
                </span>
              </div>
            </div>
          ) : null}
          <div ref={bottomRef} />
        </div>

        {error ? (
          <div
            role="alert"
            className="mx-3 mb-2 flex items-start gap-2 rounded-xl border border-rose-200/70 bg-rose-50/80 px-3 py-2 text-[11px] leading-relaxed text-rose-700 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-300 sm:mx-5"
          >
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <form
          onSubmit={handleSubmit}
          className="border-t border-slate-100 p-3 dark:border-slate-800 sm:p-4"
        >
          <div className="flex items-end gap-2">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(event) => setInput(event.target.value.slice(0, 2000))}
              onKeyDown={(event) => {
                // IME変換確定のEnterでは送信しない
                if (event.nativeEvent.isComposing || event.keyCode === 229) {
                  return;
                }
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              rows={1}
              maxLength={2000}
              placeholder={
                selectedId
                  ? "学習について質問する（例：今日は何を勉強すればいい？）"
                  : "「新しい会話」からチャットを始めてください"
              }
              disabled={!selectedId || sending}
              className="max-h-32 min-h-10 flex-1 resize-none rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <Button
              type="submit"
              size="icon"
              disabled={!selectedId || !input.trim() || sending}
              aria-label="送信"
            >
              {pendingProposal &&
          !Object.values(proposals).some(
            (proposal) => proposal.id === pendingProposal.id,
          ) ? (
            <ScheduleProposalCard proposal={pendingProposal} />
          ) : null}

          {sending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Send className="size-4" />
              )}
            </Button>
          </div>
          <div className="mt-1.5 flex items-center justify-between px-0.5">
            <p className="text-[9px] text-slate-400">
              Enterで送信 / Shift + Enterで改行
            </p>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-[9px]">
                最大2000文字
              </Badge>
              <span className="text-[9px] tabular-nums text-slate-400">
                {input.length}/2000
              </span>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
