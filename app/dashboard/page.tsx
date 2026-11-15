"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useApp } from "@/lib/app";
import { Footer, Logo, Navbar } from "@/components/ui";
import NotificationButton from "@/components/notifications/NotificationButton";

export default function Dashboard() {
  const { user, loaded, t, lang, settings } = useApp(); const router = useRouter();
  const [courses, setCourses] = useState<any[]>([]), [signals, setSignals] = useState<any[]>([]), [news, setNews] = useState<any[]>([]), [webinars, setWebinars] = useState<any[]>([]), [err, setErr] = useState("");
  const load = async () => {
    try {
      setErr("");
      const [c, s, n, w] = await Promise.all([api("/me/courses"), api("/me/signals"), api("/me/announcements"), api("/me/webinars")]);
      setCourses(c); setSignals(s); setNews(n); setWebinars(w);
    } catch (e: any) {
      setErr(e.message);
    }
  };
  useEffect(() => { if (loaded && !user) router.push("/login"); if (user) load(); }, [loaded, user]);
  if (!user) return null;
  const reg = async (id: string) => { await api(`/me/webinars/${id}/register`, { method: "POST" }); load(); };

 return (
<>
  <Navbar />

  <main className="section !py-10 space-y-10">

    <div className="flex justify-end">
      <NotificationButton />
    </div>


    <div className="glass flex items-center gap-5 p-6">
      <Logo size={64} withText={false} />

      <div>
        <h1 className="h-display text-3xl">
          {t("Hello", "வணக்கம்")}, {user.name}
        </h1>

        <p className="text-sm text-white/60">
          {user.accessId && <>
            ID: <b className="text-gold-light">{user.accessId}</b> ·
          </>}

          {t("Package", "தொகுப்பு")}: 
          <b className="uppercase text-gold-light">
            {user.tier}
          </b>
        </p>
      </div>

      {user.tier === "free" &&
        <a
          href={`https://wa.me/${settings.whatsapp || ""}?text=Hello, I want to upgrade`}
          className="btn btn-gold ml-auto hidden !py-2 text-sm sm:inline-flex"
        >
          {t("Upgrade", "மேம்படுத்து")}
        </a>
      }

    </div>

    {err && <p className="glass p-4 text-red-300">{err}</p>}

    <section><h2 className="h-display mb-4 text-3xl">{t("My courses", "என் படிப்புகள்")}</h2>
      <div className="grid gap-5 md:grid-cols-2">{courses.map((c) => { const pct = c.lessonCount ? Math.round((c.done / c.lessonCount) * 100) : 0; return (
        <Link key={c._id} href={`/dashboard/course/${c._id}`} className="glass block p-5">
          <h3 className="h-display text-2xl">{lang === "ta" && c.titleTa ? c.titleTa : c.title}</h3>
          <p className="mt-1 text-sm text-white/60">{c.done}/{c.lessonCount} {t("lessons", "பாடங்கள்")}</p>
          <div className="mt-3 h-2 rounded-full bg-white/10"><div className="h-2 rounded-full bg-gradient-to-r from-gold-deep to-gold-light transition-all duration-700" style={{ width: pct + "%" }} /></div>
        </Link>); })}</div></section>

    <section><h2 className="h-display mb-4 text-3xl">{t("Events", "வெபினார்கள்")}</h2>
      <div className="grid gap-4 md:grid-cols-2">{webinars.map((w) => (
        <div key={w._id} className="glass p-5"><b>{w.title}</b><p className="text-sm text-gold-light">{w.startsAt && new Date(w.startsAt).toLocaleString()}</p>
          {w.registered ? (w.link ? <a className="btn btn-gold mt-3 !py-2 text-sm" href={w.link} target="_blank" rel="noopener noreferrer">{t("Join", "இணை")}</a> : <p className="mt-2 text-sm">{t("Registered", "பதிவு செய்யப்பட்டது")}</p>) : <button className="btn btn-line mt-3 !py-2 text-sm" onClick={() => reg(w._id)}>{t("Register", "பதிவு செய்")}</button>}</div>))}</div></section>

    <section><h2 className="h-display mb-4 text-3xl">{t("Signals", "சிக்னல்கள்")}</h2>
      <div className="grid gap-4 md:grid-cols-3">{signals.map((s) => (
        <div key={s._id} className="glass p-5"><span className="text-xs uppercase text-gold-light">{s.tier}</span><p className="font-bold">{s.pair} {s.direction}</p><p className="text-sm text-white/70">Entry {s.entry} · SL {s.sl} · TP {s.tp}</p><p className="text-xs text-white/50">{s.note}</p></div>))}</div></section>

    <section><h2 className="h-display mb-4 text-3xl">{t("Announcements", "அறிவிப்புகள்")}</h2>
<div className="space-y-3">
  {news.map((n) => (
    <div key={n._id} className="glass p-5">

      {n.imageUrl && (
        <img
          src={n.imageUrl}
          alt={n.title}
          className="mb-4 w-full rounded-xl"
        />
      )}

      <b>{n.title}</b>
      <p className="text-sm text-white/70">{n.body}</p>

    </div>
  ))}
  </div></section>
  </main><Footer /></>);
}
