import { getFirebaseMessaging } from "@/lib/server/firebase-admin";
import { adminDb } from "@/lib/server/supabase";

export async function sendPushNotification(
  title: string,
  body: string
) {
  const { data: tokens } = await adminDb()
    .from("notification_tokens")
    .select("token");

  if (!tokens || tokens.length === 0) return;

  await getFirebaseMessaging().sendEach(
    tokens.map((item) => ({
      token: item.token,
      notification: {
        title,
        body,
      },
    }))
  );
}
