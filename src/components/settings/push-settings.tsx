"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BellRing,
  CheckCircle2,
  Info,
  Loader2,
  Smartphone,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) {
    output[index] = raw.charCodeAt(index);
  }
  return output;
}

export function PushSettings({
  publicKey,
  configured,
  pushEnabled,
}: {
  publicKey: string;
  configured: boolean;
  pushEnabled: boolean;
}) {
  const router = useRouter();
  const [supported, setSupported] = useState<boolean | null>(null);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [subscribed, setSubscribed] = useState(pushEnabled);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const detect = () => {
      if (cancelled) return;
      if (
        typeof window === "undefined" ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        setSupported(false);
        return;
      }
      setSupported(true);
      setPermission(Notification.permission);

      navigator.serviceWorker
        .getRegistration()
        .then(async (registration) => {
          const subscription =
            await registration?.pushManager.getSubscription();
          if (!cancelled) setSubscribed(Boolean(subscription));
        })
        .catch(() => undefined);
    };

    const timer = window.setTimeout(detect, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  async function handleSubscribe() {
    if (!configured) {
      toast.error("VAPIDキーが未設定のため、Web Pushは利用できません。");
      return;
    }
    if (!publicKey) {
      toast.error("NEXT_PUBLIC_VAPID_PUBLIC_KEY が未設定です。");
      return;
    }

    setBusy(true);
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") {
        toast.error("通知が許可されませんでした。ブラウザの設定から許可できます。");
        return;
      }

      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      const subscription =
        existing ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
        }));

      const json = subscription.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        toast.error("購読情報の取得に失敗しました。");
        return;
      }

      const response = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
        }),
      });
      if (!response.ok) {
        toast.error("購読情報の保存に失敗しました。");
        return;
      }

      setSubscribed(true);
      toast.success("Web Push通知を有効にしました");
      router.refresh();
    } catch {
      toast.error("Web Pushの設定に失敗しました。");
    } finally {
      setBusy(false);
    }
  }

  async function handleUnsubscribe() {
    setBusy(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        }).catch(() => undefined);
        await subscription.unsubscribe();
      }
      setSubscribed(false);
      toast.success("Web Push通知を解除しました");
      router.refresh();
    } catch {
      toast.error("購読の解除に失敗しました。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader className="items-center">
        <div>
          <CardTitle className="flex items-center gap-1.5">
            <BellRing className="size-4 text-indigo-500" />
            Web Push通知
          </CardTitle>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            アプリを閉じていても通知を受け取れます（対応環境）
          </p>
        </div>
        <Badge variant={subscribed ? "success" : "default"}>
          {subscribed ? "購読中" : "未購読"}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-3">
        <ul className="space-y-1.5 text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
          <li className="flex gap-1.5">
            <span className="mt-1.5 size-1 shrink-0 rounded-full bg-indigo-400" />
            学習開始・提出期限・未完了タスク・AIレポート完成などを通知します。
          </li>
          <li className="flex gap-1.5">
            <span className="mt-1.5 size-1 shrink-0 rounded-full bg-indigo-400" />
            通知の許可は、下のボタンを押したときだけブラウザに要求します。
          </li>
          <li className="flex gap-1.5">
            <span className="mt-1.5 size-1 shrink-0 rounded-full bg-indigo-400" />
            未対応のブラウザでもアプリ内通知（ベル）は利用できます。
          </li>
        </ul>

        {supported === null ? (
          <p className="flex items-center gap-1.5 text-[10px] text-slate-400">
            <Loader2 className="size-3 animate-spin" />
            対応状況を確認しています…
          </p>
        ) : !supported ? (
          <p className="flex items-start gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/60 p-2.5 text-[10px] leading-relaxed text-slate-500 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            このブラウザはWeb Pushに対応していません。アプリ内通知は引き続き利用できます。
          </p>
        ) : !configured ? (
          <p className="flex items-start gap-1.5 rounded-xl border border-amber-200/70 bg-amber-50/60 p-2.5 text-[10px] leading-relaxed text-amber-800 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-300">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            VAPIDキー（NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY /
            VAPID_SUBJECT）が未設定です。設定するとWeb Pushを有効にできます。
          </p>
        ) : permission === "denied" ? (
          <p className="flex items-start gap-1.5 rounded-xl border border-rose-200/70 bg-rose-50/60 p-2.5 text-[10px] leading-relaxed text-rose-700 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-300">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            通知がブロックされています。ブラウザのサイト設定から通知を許可してください。
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          {subscribed ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleUnsubscribe}
              loading={busy}
            >
              購読を解除
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={handleSubscribe}
              loading={busy}
              disabled={!supported || !configured}
            >
              <BellRing className="size-3.5" />
              通知を有効にする
            </Button>
          )}
          {subscribed ? (
            <span className="inline-flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="size-3" />
              この端末で通知を受け取ります
            </span>
          ) : null}
        </div>

        <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-400">
          <Smartphone className="mt-0.5 size-3.5 shrink-0" />
          iPhone / iPad はSafariで「ホーム画面に追加」したPWAでのみWeb Pushを受信できます。複数端末で購読するには、各端末でこの操作を行ってください。
        </p>
      </CardContent>
    </Card>
  );
}
