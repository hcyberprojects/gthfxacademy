import { NextResponse } from "next/server";
import { adminDb } from "@/lib/server/supabase";
import { getFirebaseMessaging } from "@/lib/server/firebase-admin";


export async function POST(req: Request) {
  try {
    const { title, body } = await req.json();

    if (!title || !body) {
      return NextResponse.json(
        {
          success: false,
          message: "Title and body required",
        },
        {
          status: 400,
        }
      );
    }


    const { data: tokens, error } = await adminDb()
      .from("notification_tokens")
      .select("token");


    if (error) {
      throw error;
    }


    if (!tokens || tokens.length === 0) {
      return NextResponse.json({
        success: false,
        message: "No notification tokens found",
      });
    }


    const messages = tokens.map((item) => ({
      token: item.token,
      notification: {
        title,
        body,
      },
    }));


    const result = await getFirebaseMessaging().sendEach(messages);


    return NextResponse.json({
      success: true,
      sent: result.successCount,
      failed: result.failureCount,
    });


  } catch (error) {

    console.error("NOTIFICATION ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        error: String(error),
      },
      {
        status: 500,
      }
    );
  }
}
