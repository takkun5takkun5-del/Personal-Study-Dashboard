"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bot, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { generateScheduleProposalAction } from "@/lib/actions/ai";

export function GenerateScheduleButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [showInstruction, setShowInstruction] = useState(false);

  async function handleClick() {
    setLoading(true);
    try {
      const result = await generateScheduleProposalAction(
        instruction.trim() ? instruction.trim() : undefined,
      );
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "調整案を作成しました");
      setInstruction("");
      router.refresh();
    } catch {
      toast.error("調整案の作成に失敗しました。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => setShowInstruction((value) => !value)}
          aria-expanded={showInstruction}
        >
          <Bot className="size-3.5" />
          エージェントに指示
        </Button>
        <Button type="button" size="sm" onClick={handleClick} loading={loading}>
          <Sparkles className="size-3.5" />
          {instruction.trim() ? "指示どおりに変更案を作成" : "調整案を作成"}
        </Button>
      </div>
      {showInstruction ? (
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <label
            htmlFor="agent-instruction"
            className="text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            AIエージェントへの指示
          </label>
          <textarea
            id="agent-instruction"
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            rows={3}
            maxLength={500}
            placeholder="例: 明日の数学を金曜の夜に移して。金曜に英語の単語学習30分を追加して。昨日の未完了タスクは削除して。"
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-indigo-300 focus:ring-2 focus:ring-indigo-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-indigo-400/50 dark:focus:ring-indigo-400/20"
          />
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            エージェントはカレンダーとタスク一覧を読んで、追加・移動・削除・完了の変更案を作ります。反映は下の調整案で承認したときだけです。
          </p>
        </div>
      ) : null}
    </div>
  );
}
