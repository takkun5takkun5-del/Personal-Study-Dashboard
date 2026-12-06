import type { Metadata } from "next";
import { Target } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { listTestPlans } from "@/lib/data/ai";
import { PlannerForm } from "@/components/ai/planner-form";
import { TestPlanCard } from "@/components/ai/test-plan-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "テスト逆算プランナー",
};

export default async function PlannerPage() {
  const user = await requireUser();
  const plans = await listTestPlans(user.id, 10);

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Test Planner"
        title="テスト逆算プランナー"
        description="テスト日と出題範囲から、前日までの学習計画を作成します。計画はプレビューされ、承認した項目だけがカレンダーに追加されます。"
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <Target className="size-4 text-indigo-500" />
            テスト情報を入力
          </CardTitle>
        </CardHeader>
        <CardContent>
          <PlannerForm />
        </CardContent>
      </Card>

      <div>
        <h2 className="mb-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
          生成した計画
        </h2>
        {plans.length === 0 ? (
          <EmptyState
            icon={<Target className="size-5" />}
            title="計画はまだありません"
            description="上のフォームからテスト情報を入力すると、AIが逆算プランを作成します。"
          />
        ) : (
          <div className="space-y-3">
            {plans.map((plan) => (
              <TestPlanCard key={plan.id} plan={plan} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
