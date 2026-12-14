import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import {
  getAiSettings,
  listConversations,
  listMessages,
  listScheduleProposals,
} from "@/lib/data/ai";
import { resolveProvider } from "@/lib/ai/provider";
import { ChatWorkspace } from "@/components/ai/chat-workspace";
import { PageHeader } from "@/components/ui/page-header";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "チャット",
};

export default async function AiAssistantPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const [conversations, settings] = await Promise.all([
    listConversations(user.id),
    getAiSettings(user.id),
  ]);

  const selectedId =
    typeof params.c === "string" &&
    conversations.some((conversation) => conversation.id === params.c)
      ? params.c
      : (conversations[0]?.id ?? null);

  const messages = selectedId
    ? await listMessages(user.id, selectedId, 60)
    : [];
  const provider = resolveProvider(settings.provider);
  const proposals = await listScheduleProposals(user.id, 5);
  const pendingProposals = proposals.filter((p) => p.status === "pending");

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="AI Partner"
        title="AI学習パートナー"
        description="あなたの予定・実績・振り返りをもとに、今日やることや計画の相談ができます。会話はアカウントごとに保存されます。"
      />
      <ChatWorkspace
        key={selectedId ?? "empty"}
        conversations={conversations}
        selectedId={selectedId}
        initialMessages={messages}
        providerLabel={provider?.label ?? "AI未設定"}
        pendingProposal={pendingProposals[0] ?? null}
      />
    </div>
  );
}
