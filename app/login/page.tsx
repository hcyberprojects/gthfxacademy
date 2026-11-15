"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useApp } from "@/lib/app";
import { Logo } from "@/components/ui";

export default function Login() {
  const { t, setUser } = useApp(); const router = useRouter();
  const [f, setF] = useState({ identifier: "", password: "" }); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr("");
    try { let deviceId = localStorage.getItem("device_id");

if (!deviceId) {
  deviceId = crypto.randomUUID();
  localStorage.setItem("device_id", deviceId);
}

const u = await api("/auth/login", {
  method: "POST",
  body: { ...f, deviceId }
}); 

setUser(u); router.push(["superadmin", "admin", "developer"].includes(u.role) ? "/admin" : "/dashboard"); }
    catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <main className="flex min-h-screen items-center justify-center p-5">
      <form onSubmit={go} className="glass w-full max-w-md space-y-4 p-8">
        <div className="flex justify-center"><Link href="/"><Logo size={72} withText={false} /></Link></div>
        <h1 className="h-display text-center text-3xl gold-text">{t("Welcome back", "மீண்டும் வருக")}</h1>
        <input className="input" placeholder={t("Email or Access ID (GTH2026…)", "மின்னஞ்சல் அல்லது Access ID (GTH2026…)")} value={f.identifier} onChange={(e) => setF({ ...f, identifier: e.target.value })} autoComplete="username" required />
        <input className="input" type="password" placeholder={t("Password", "கடவுச்சொல்")} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="current-password" required />
        {err && <p role="alert" className="text-sm text-red-300">{err}</p>}
        <button className="btn btn-gold w-full" disabled={busy}>{busy ? "…" : t("Log in", "உள்நுழை")}</button>
        <p className="text-center text-sm text-white/60">{t("New here?", "புதியவரா?")} <Link href="/register" className="text-gold-light underline">{t("Create a free account", "இலவச கணக்கு உருவாக்கு")}</Link></p>
      </form>
    </main>
  );
}
