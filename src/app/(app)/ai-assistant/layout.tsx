import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requireUser } from "@/lib/auth";
import { getAiSettings } from "@/lib/data/ai";
import { getProviderStatus } from "@/lib/ai/provider";
import { AiTabs } from "@/components/ai/ai-tabs";
import { AiStatusBanner } from "@/components/ai/ai-status-banner";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "AI学習パートナー",
    template: "%s | AI学習パートナー",
  },
};

export default async function AiAssistantLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await requireUser();
  const settings = await getAiSettings(user.id);
  const status = getProviderStatus();

  return (
    <div className="space-y-4">
      <AiTabs />
      <AiStatusBanner status={status} provider={settings.provider} />
      {children}
    </div>
  );
}
