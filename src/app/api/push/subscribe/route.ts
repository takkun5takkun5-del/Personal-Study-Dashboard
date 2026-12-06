import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  deletePushSubscription,
  savePushSubscription,
} from "@/lib/data/ai";
import { isAllowedPushEndpoint } from "@/lib/notifications/push";

export const dynamic = "force-dynamic";

const subscriptionSchema = z.object({
  endpoint: z.string().url().max(2000),
  keys: z.object({
    p256dh: z.string().min(10).max(500),
    auth: z.string().min(10).max(500),
  }),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }

  const parsed = subscriptionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid subscription" }, { status: 400 });
  }
  if (!isAllowedPushEndpoint(parsed.data.endpoint)) {
    return NextResponse.json(
      { error: "unsupported push endpoint" },
      { status: 400 },
    );
  }

  const saved = await savePushSubscription(
    user.id,
    {
      endpoint: parsed.data.endpoint,
      p256dh: parsed.data.keys.p256dh,
      auth: parsed.data.keys.auth,
    },
    request.headers.get("user-agent"),
  );
  if (!saved) {
    return NextResponse.json({ error: "save failed" }, { status: 500 });
  }

  const supabase = await createServerSupabaseClient();
  await supabase
    .from("ai_settings")
    .upsert(
      {
        user_id: user.id,
        push_enabled: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let endpoint = "";
  try {
    const body = (await request.json()) as { endpoint?: unknown };
    endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
  } catch {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }

  if (!endpoint) {
    return NextResponse.json({ error: "endpoint required" }, { status: 400 });
  }

  await deletePushSubscription(user.id, endpoint);

  const supabase = await createServerSupabaseClient();
  const { count } = await supabase
    .from("push_subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);

  await supabase
    .from("ai_settings")
    .upsert(
      {
        user_id: user.id,
        push_enabled: (count ?? 0) > 0,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );

  return NextResponse.json({ ok: true });
}
