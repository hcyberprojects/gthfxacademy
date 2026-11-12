import { NextResponse } from "next/server";
import { adminDb, currentProfile } from "@/lib/server/supabase";


export async function POST(req: Request) {
  try {
    const { token } = await req.json();

    if (!token) {
      return NextResponse.json(
        { success: false, message: "Token missing" },
        { status: 400 }
      );
    }

    const profile = await currentProfile();

    if (!profile) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }


    const { error } = await adminDb()
      .from("notification_tokens")
      .upsert(
        {
          user_id: profile.id,
          token: token,
        },
        {
          onConflict: "token",
        }
      );


    if (error) {
      console.error("Supabase insert error:", error);

      return NextResponse.json(
        {
          success: false,
          message: error.message,
        },
        { status: 500 }
      );
    }


    console.log("Notification token saved:", profile.id);


    return NextResponse.json({
      success: true,
      message: "Token saved",
    });


  } catch (error) {

    console.error("API Error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Server error",
      },
      { status: 500 }
    );
  }
}