import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const STAFF = ["superadmin", "admin", "developer"];

export async function middleware(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.next();

  let response = NextResponse.next({ request });
  try {
    const supabase = createServerClient(url, key, {
      cookieOptions: { path: "/", sameSite: "lax", secure: process.env.NODE_ENV === "production", httpOnly: true },
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(list) {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });
    const { data } = await supabase.auth.getUser();
    if (request.nextUrl.pathname.startsWith("/admin")) {
      if (!data.user) return redirectLogin(request);
      const { data: profile } = await supabase.from("profiles").select("role, active").eq("id", data.user.id).maybeSingle();
      if (!profile?.active || !STAFF.includes(profile.role)) return redirectLogin(request);
    }
  } catch {
    if (request.nextUrl.pathname.startsWith("/admin")) return redirectLogin(request);
  }
  return response;
}

function redirectLogin(request: NextRequest) {
  const login = request.nextUrl.clone();
  login.pathname = "/login";
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
