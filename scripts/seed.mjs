import fs from "fs";
import { createClient } from "@supabase/supabase-js";

function load(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match || process.env[match[1]]) continue;
    process.env[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
  }
}

load(".env.local");
load(".env");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD || "";

if (!url || !service || !email || password.length < 10) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAIL, and ADMIN_PASSWORD (10+ characters) in web/.env.local.");
  process.exit(1);
}

const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
const { data: listed, error: listError } = await db.auth.admin.listUsers({ page: 1, perPage: 200 });
if (listError) {
  console.error(listError.message);
  process.exit(1);
}
if (listed.users.some((user) => user.email?.toLowerCase() === email)) {
  console.log("Superadmin already exists.");
} else {
  const { data, error } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role: "superadmin", tier: "free" },
    user_metadata: { name: "GTH Admin", public_email: email },
  });
  if (error || !data.user) {
    console.error(error?.message || "Could not create the superadmin.");
    process.exit(1);
  }
  const { error: profileError } = await db.from("profiles").upsert({
    id: data.user.id,
    name: "GTH Admin",
    email,
    role: "superadmin",
    tier: "free",
    active: true,
  });
  if (profileError) {
    console.error(profileError.message);
    process.exit(1);
  }
  console.log("Superadmin created.");
}
