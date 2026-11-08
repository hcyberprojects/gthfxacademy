 "use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useApp } from "@/lib/app";
import { Footer, Navbar } from "@/components/ui";
import SecureVideo from "@/components/SecureVideo";

export default function CoursePage() {
  const { id } = useParams<{ id: string }>(); const { user, loaded, t, lang } = useApp(); const router = useRouter();
  const [c, setC] = useState<any>(null); const [cur, setCur] = useState<any>(null); const [err, setErr] = useState("");
  useEffect(() => { if (loaded && !user) router.push("/login"); }, [loaded, user]);
  useEffect(() => { if (user) api(`/me/courses/${id}`).then((x) => { setC(x); setCur(x.lessons?.[0] || null); }).catch((e) => setErr(e.message)); }, [id, user]);

  const done = async () => { if (!cur) return; try { await api("/me/progress", { method: "POST", body: { courseId: id, lessonId: cur._id } }); setC({ ...c, done: Array.from(new Set([...(c.done || []), cur._id])) }); } catch (e: any) { setErr(e.message); } };
  const openPdf = async () => { if (!cur) return; try { const m = await api(`/me/media/${id}/${cur._id}/pdf`); window.open(m.url, "_blank", "noopener"); } catch (e: any) { setErr(e.message); } };
  const name = (x: any) => (lang === "ta" && x.titleTa ? x.titleTa : x.title);

  return (<><Navbar /><main className="section !py-10">
    <Link href="/dashboard" className="text-sm text-gold-light">← {t("Back", "பின்செல்")}</Link>
    {err && <p className="glass mt-6 p-6">{err}</p>}
    {c && <>
      <h1 className="h-display my-4 text-4xl">{name(c)}</h1>
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          {cur && console.log("CURRENT LESSON:", cur)}

{cur && console.log("CURRENT LESSON:", JSON.stringify(cur, null, 2))}

{cur ? (
  <SecureVideo
    courseId={id}
    lessonId={cur._id}
    youtubeUrl={cur.youtubeUrl}
    onEnded={done}
  />
) : (
  <p className="glass p-6">
    {t("No lessons yet.", "இன்னும் பாடங்கள் இல்லை.")}
  </p>
)}
          {cur && <div className="flex flex-wrap items-center gap-3"><h2 className="h-display text-2xl">{name(cur)}</h2>
            <button className="btn btn-gold !py-2 text-sm" onClick={done}>{c.done.includes(cur._id) ? "✓ " + t("Completed", "முடிந்தது") : t("Mark complete", "முடிந்ததாக குறி")}</button>
            <button className="btn btn-line !py-2 text-sm" onClick={openPdf}>PDF</button></div>}
        </div>
        <ol className="glass max-h-[70vh] space-y-1 overflow-auto p-3">{c.lessons.map((l: any, i: number) => (
          <li key={l._id}><button onClick={() => setCur(l)} className={`w-full rounded-lg px-3 py-2 text-left text-sm transition ${cur?._id === l._id ? "bg-gold/20 text-gold-light" : "hover:bg-white/5"}`}>
            {c.done.includes(l._id) ? "✓" : i + 1}. {name(l)}</button></li>))}</ol>
      </div></>}
  </main><Footer /></>);
}
