import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { sendNotification, setVapidDetails } from "web-push";

const ALLOWED_PUSH_HOSTS = [
  "googleapis.com",
  "push.services.mozilla.com",
  "notify.windows.com",
  "push.apple.com",
] as const;

/**
 * Push endpoints must belong to a known push service. Without this check a
 * signed-in user could register an internal URL and make the server send
 * requests to it (SSRF).
 */
export function isAllowedPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  const host = url.hostname.toLowerCase();
  return ALLOWED_PUSH_HOSTS.some(
    (allowed) => host === allowed || host.endsWith(`.${allowed}`),
  );
}

export function getVapidPublicKey(): string {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? "";
}

export function isPushConfigured(): boolean {
  const subject = process.env.VAPID_SUBJECT?.trim() ?? "";
  return Boolean(
    getVapidPublicKey() &&
      process.env.VAPID_PRIVATE_KEY?.trim() &&
      (subject.startsWith("mailto:") || subject.startsWith("https://")),
  );
}

export type PushPayload = {
  title: string;
  body: string;
  url: string;
  tag: string;
};

type StoredSubscription = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

export async function sendPushToUser(
  supabase: SupabaseClient,
  userId: string,
  payload: PushPayload,
): Promise<void> {
  if (!isPushConfigured()) return;

  const subject = process.env.VAPID_SUBJECT?.trim() ?? "";
  if (!subject.startsWith("mailto:") && !subject.startsWith("https://")) {
    console.error("[sendPushToUser] VAPID_SUBJECT must be mailto: or https://");
    return;
  }

  setVapidDetails(
    subject,
    getVapidPublicKey(),
    process.env.VAPID_PRIVATE_KEY?.trim() ?? "",
  );

  const { data, error } = await supabase
    .from("push_subscriptions")
    .select("endpoint, p256dh, auth")
    .eq("user_id", userId);

  if (error) {
    console.error("[sendPushToUser:list]", error.code ?? "unknown");
    return;
  }

  const subscriptions = ((data ?? []) as StoredSubscription[]).filter(
    (subscription) => isAllowedPushEndpoint(subscription.endpoint),
  );
  if (subscriptions.length === 0) return;

  const results = await Promise.allSettled(
    subscriptions.map((subscription) =>
      sendNotification(
        {
          endpoint: subscription.endpoint,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth },
        },
        JSON.stringify(payload),
        { TTL: 60 * 60 },
      ),
    ),
  );

  const staleEndpoints: string[] = [];
  results.forEach((result, index) => {
    if (result.status === "fulfilled") return;
    const statusCode = (result.reason as { statusCode?: number })?.statusCode;
    if (statusCode === 404 || statusCode === 410) {
      staleEndpoints.push(subscriptions[index].endpoint);
    } else {
      console.error("[sendPushToUser]", statusCode ?? "unknown");
    }
  });

  if (staleEndpoints.length > 0) {
    await supabase
      .from("push_subscriptions")
      .delete()
      .eq("user_id", userId)
      .in("endpoint", staleEndpoints);
  }
}
