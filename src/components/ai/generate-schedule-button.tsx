"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { generateScheduleProposalAction } from "@/lib/actions/ai";

export function GenerateScheduleButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleClick() {
    setLoading(true);
    try {
      const result = await generateScheduleProposalAction();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "調整案を作成しました");
      router.refresh();
    } catch {
      toast.error("調整案の作成に失敗しました。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button type="button" size="sm" onClick={handleClick} loading={loading}>
      <Sparkles className="size-3.5" />
      調整案を作成
    </Button>
  );
}
