import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { HttpError } from "./http";

type Env = { url: string; anon: string; service: string };

function readEnv(): Env {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  const missing = [
    !url && "NEXT_PUBLIC_SUPABASE_URL",
    !anon && "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    !service && "SUPABASE_SERVICE_ROLE_KEY",
  ].filter(Boolean);
  if (missing.length) {
    console.error("Missing env:", missing.join(", "));
    throw new HttpError(500, "Server is not configured.");
  }
  return { url, anon, service };
}

let adminClient: SupabaseClient | null = null;

export function adminDb() {
  if (adminClient) return adminClient;
  const env = readEnv();
  adminClient = createClient(env.url, env.service, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return adminClient;
}

export function userDb() {
  const env = readEnv();
  const store = cookies();
  return createServerClient(env.url, env.anon, {
    cookieOptions: {
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
    },
    cookies: {
      getAll() {
        return store.getAll();
      },
      setAll(list) {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch (err) {
          console.error("Could not set auth cookies:", err instanceof Error ? err.message : err);
        }
      },
    },
  });
}

export type Profile = {
  id: string;
  name: string;
  email: string | null;
  gth_id: string | null;
  role: string;
  tier: string;
  active: boolean;
};

export function publicUser(p: Profile) {
  return { id: p.id, name: p.name, email: p.email, accessId: p.gth_id, role: p.role, tier: p.tier };
}

export async function currentProfile(): Promise<Profile | null> {
  const session = userDb();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) return null;
  const { data: profile } = await adminDb().from("profiles").select("*").eq("id", data.user.id).maybeSingle();
  if (!profile || !profile.active) return null;
  return profile as Profile;
}

export async function requireUser() {
  const profile = await currentProfile();
  if (!profile) throw new HttpError(401, "Please log in.");
  return profile;
}

export async function requireStaffUser() {
  const profile = await requireUser();
  if (!["superadmin", "admin", "developer"].includes(profile.role)) throw new HttpError(403, "Staff only.");
  return profile;
}

export async function requireSuperUser() {
  const profile = await requireUser();
  if (profile.role !== "superadmin") throw new HttpError(403, "Super admin only.");
  return profile;
}

export async function revokeSessions(userId: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !service) return;
  const response = await fetch(`${url}/auth/v1/admin/users/${userId}/sessions`, {
    method: "DELETE",
    headers: { apikey: service, Authorization: `Bearer ${service}` },
  });
  if (!response.ok) console.error("Could not revoke sessions:", response.status);
}
