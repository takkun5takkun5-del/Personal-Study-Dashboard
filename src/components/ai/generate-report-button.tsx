"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { generateReportAction } from "@/lib/actions/ai";

export function GenerateReportButton({
  date,
  force = false,
  size = "sm",
}: {
  date?: string;
  force?: boolean;
  size?: "sm" | "md";
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleClick() {
    setLoading(true);
    try {
      const result = await generateReportAction(date, force);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "レポートを作成しました");
      router.refresh();
    } catch {
      toast.error("レポートの生成に失敗しました。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button
      type="button"
      variant={force ? "secondary" : "primary"}
      size={size}
      onClick={handleClick}
      loading={loading}
    >
      {force ? (
        <RefreshCw className="size-3.5" />
      ) : (
        <Sparkles className="size-3.5" />
      )}
      {force ? "再生成" : "今日のレポートを生成"}
    </Button>
  );
}
