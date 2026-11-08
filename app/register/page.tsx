"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useApp } from "@/lib/app";
import { Logo } from "@/components/ui";

export default function Register() {
  const { t, setUser } = useApp(); const router = useRouter();
  const [f, setF] = useState({ name: "", email: "", password: "" }); const [err, setErr] = useState("");
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setErr("");
    try { setUser(await api("/auth/register", { method: "POST", body: f })); router.push("/dashboard"); } catch (x: any) { setErr(x.message); }
  };
  return (
    <main className="flex min-h-screen items-center justify-center p-5">
      <form onSubmit={go} className="glass w-full max-w-md space-y-4 p-8">
        <div className="flex justify-center"><Logo size={72} withText={false} /></div>
        <h1 className="h-display text-center text-3xl gold-text">{t("Create free account", "இலவச கணக்கு")}</h1>
        <input className="input" placeholder={t("Full name", "முழு பெயர்")} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
        <input className="input" type="email" placeholder="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required />
        <input className="input" type="password" minLength={8} placeholder={t("Password (8+ characters)", "கடவுச்சொல் (8+ எழுத்துகள்)")} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required />
        {err && <p role="alert" className="text-sm text-red-300">{err}</p>}
        <button className="btn btn-gold w-full">{t("Create account", "கணக்கை உருவாக்கு")}</button>
        <p className="text-center text-sm text-white/60"><Link href="/login" className="text-gold-light underline">{t("I already have an account", "ஏற்கனவே கணக்கு உள்ளது")}</Link></p>
      </form>
    </main>
  );
}
