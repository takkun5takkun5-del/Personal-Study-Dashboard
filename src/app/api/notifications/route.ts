import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { listNotifications, markNotificationsRead } from "@/lib/data/ai";
import { syncNotificationsForUser } from "@/lib/notifications/sync";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const supabase = await createServerSupabaseClient();
  try {
    await syncNotificationsForUser(supabase, user.id);
  } catch (error) {
    console.error(
      "[notifications:sync]",
      error instanceof Error ? error.name : "unknown",
    );
  }

  const items = await listNotifications(user.id, 20);
  return NextResponse.json(
    { items, unread: items.filter((item) => !item.read_at).length },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let ids: string[] | undefined;
  try {
    const body = (await request.json()) as { ids?: unknown };
    if (Array.isArray(body?.ids)) {
      ids = body.ids
        .filter((value): value is string => typeof value === "string")
        .slice(0, 50);
    }
  } catch {
    // Treat an invalid body as "mark all as read".
  }

  await markNotificationsRead(user.id, ids);
  return NextResponse.json({ ok: true });
}
