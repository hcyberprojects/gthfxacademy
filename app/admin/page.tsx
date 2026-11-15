"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, uploadFile } from "@/lib/api";
import { useApp } from "@/lib/app";
import { Footer, Navbar } from "@/components/ui";
import Crud, { Field } from "@/components/Crud";

const TABS = ["Courses", "Lessons", "Students", "Payments", "Coupons", "Reviews", "Events", "Signals", "FAQs", "Announcements", "Settings", "Staff"];
const F: Record<string, { name: string; fields: Field[]; title: (i: any) => string }> = {
  Courses: { name: "courses", title: (i) => `${i.title}  ·  Rs.${i.price} -${i.discountPercent}%  ·  ${i.tiers.join("/") || "free"}`, fields: [
    { k: "title", label: "Title (English)" }, { k: "titleTa", label: "Title (Tamil)" }, { k: "description", label: "Description (English)", type: "area" }, { k: "descriptionTa", label: "Description (Tamil)", type: "area" },
    { k: "price", label: "Price (Rs.)", type: "number" }, { k: "discountPercent", label: "Discount %", type: "number" }, { k: "offerEndsAt", label: "Offer expires", type: "date" },
    { k: "tiers", label: "Packages with access", type: "tiers" }, { k: "thumbnail", label: "Thumbnail", type: "image" }, { k: "published", label: "Published", type: "bool" }] },
  Coupons: { name: "coupons", title: (i) => `${i.code} · ${i.percent}% · ${i.active ? "active" : "off"}`, fields: [{ k: "code", label: "Code" }, { k: "percent", label: "Percent", type: "number" }, { k: "expiresAt", label: "Expires", type: "date" }, { k: "active", label: "Active", type: "bool" }] },
  Reviews: { name: "reviews", title: (i) => `${i.approved ? "✅" : "⏳"} ${i.name} ${"★".repeat(i.rating)} ${i.text}`, fields: [{ k: "name", label: "Name" }, { k: "rating", label: "Rating", type: "number" }, { k: "text", label: "Text", type: "area" }, { k: "approved", label: "Approved (visible on website)", type: "bool" }] },
  Events: { 
  name: "webinars",
  title: (i) => `${i.title} · ${i.startsAt ? new Date(i.startsAt).toLocaleString() : ""} · ${i.registrations?.length || 0} registered`,
  fields: [
    { k: "title", label: "Title" },
    { k: "title_ta", label: "Title (Tamil)" },
    { k: "image_url", label: "Image", type: "image" },
    { k: "starts_at", label: "Starts", type: "date" },
    { k: "link", label: "Join link (shown only to registered users)" },
    { k: "details", label: "Details", type: "area" }
  ]
},
  Signals: { name: "signals", title: (i) => `[${i.tier}] ${i.pair} ${i.direction} ${i.entry}`, fields: [{ k: "tier", label: "Group", type: "select", options: ["free", "vip", "vvip"] }, { k: "pair", label: "Pair" }, { k: "direction", label: "Direction", type: "select", options: ["BUY", "SELL"] }, { k: "entry", label: "Entry" }, { k: "sl", label: "Stop loss" }, { k: "tp", label: "Take profit" }, { k: "note", label: "Note", type: "area" }] },
  FAQs: { name: "faqs", title: (i) => i.q, fields: [{ k: "q", label: "Question" }, { k: "qTa", label: "Question (Tamil)" }, { k: "a", label: "Answer", type: "area" }, { k: "aTa", label: "Answer (Tamil)", type: "area" }, { k: "order", label: "Order", type: "number" }] },
    Announcements:  {
    name: "announcements",
    title: (i) => i.title,
    fields: [
  { k: "title", label: "Title" },
  { k: "imageUrl", label: "Image", type: "image" },
  { k: "body", label: "Message", type: "area" },
  { 
    k: "audience",
    label: "Visible to",
    type: "select",
    options: ["anyone", "smc", "vip", "vvip"]
  }
]
  },
};

function Lessons() {
  const [courses, setCourses] = useState<any[]>([]);
  const [cid, setCid] = useState("");
  const [l, setL] = useState<any>({ title: "" });
  const [msg, setMsg] = useState("");

  const load = () => api("/admin/c/courses").then(setCourses);

  useEffect(() => {
    load();
  }, []);

  const c = courses.find((x) => x._id === cid);

  const put = async (lessons: any[]) => {
     console.log("PUT LESSONS:", JSON.stringify(lessons, null, 2));

    await api(`/admin/c/courses/${cid}`, {
      method: "PUT",
      body: { lessons },
    });
    load();
  };

  return (
    <div className="space-y-5">

      <select
        className="input"
        value={cid}
        onChange={(e) => setCid(e.target.value)}
      >
        <option value="">Select a course…</option>
        {courses.map((x) => (
          <option key={x._id} value={x._id}>
            {x.title}
          </option>
        ))}
      </select>

      {c && (
        <>
          <div className="glass grid gap-3 p-5 md:grid-cols-2">

            <input
              className="input"
              placeholder="Lesson title"
              value={l.title || ""}
              onChange={(e) =>
                setL({ ...l, title: e.target.value })
              }
            />

            <input
              className="input"
              placeholder="Lesson title (Tamil)"
              value={l.titleTa || ""}
              onChange={(e) =>
                setL({ ...l, titleTa: e.target.value })
              }
            />

            <label className="text-sm text-white/70">
              YouTube Video URL
              <input
                className="input mt-1"
                placeholder="https://youtube.com/watch?v="
                value={l.videoUrl || ""}
                onChange={(e) =>
                  setL({ ...l, videoUrl: e.target.value })
                }
              />
            </label>

            <label className="text-sm text-white/70">
              Google Drive PDF URL
              <input
                className="input mt-1"
                placeholder="https://drive.google.com/"
                value={l.pdfUrl || ""}
                onChange={(e) =>
                  setL({ ...l, pdfUrl: e.target.value })
                }
              />
            </label>

            <button
              className="btn btn-gold !py-2"
              onClick={async () => {
                console.log("ADDING LESSON:", l);

               await put([
                 ...c.lessons,
                 {
                   title: l.title.trim(),
                   titleTa: l.titleTa || null,
                   videoUrl: l.videoUrl || null,
                   pdfUrl: l.pdfUrl || null,
                   order: c.lessons.length,
                },
              ]);

                setL({
                      title: "",
                      titleTa: "",
                      videoUrl: "",
                      pdfUrl: ""
                    });
                    setMsg("Lesson added.");
              }}
            >
              Add lesson
            </button>

            <span className="self-center text-sm text-gold-light">
              {msg}
            </span>

          </div>

          <ul className="space-y-2">
            {c.lessons.map((x: any, i: number) => (
              <li
                key={x._id}
                className="glass flex items-center justify-between p-4"
              >
                <span>
                  {i + 1}. {x.title}
                  {x.videoUrl ? " 🎬" : ""}
                  {x.pdfUrl ? " 📄" : ""}
                </span>

                <button
                  className="btn btn-line !px-4 !py-1 text-sm !text-red-300"
                  onClick={() =>
                    confirm("Delete lesson?") &&
                    put(
                      c.lessons.filter(
                        (y: any) => y._id !== x._id
                      )
                    )
                  }
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

    </div>
  );
}

function Students({ isSuper }: { isSuper: boolean }) {
  const [users, setUsers] = useState<any[]>([]); const [f, setF] = useState({ name: "", tier: "smc" }); const [out, setOut] = useState<any>(null);
  const load = () => api("/admin/users").then(setUsers); useEffect(() => { load(); }, []);
  return (<div className="space-y-5">
    <div className="glass flex flex-wrap gap-3 p-5"><input className="input !w-64" placeholder="Student name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <select className="input !w-40" value={f.tier} onChange={(e) => setF({ ...f, tier: e.target.value })}><option value="smc">SMC Student</option><option value="vip">VIP</option><option value="vvip">VVIP</option></select>
      <button className="btn btn-gold !py-2" onClick={async () => { setOut(await api("/admin/users", { method: "POST", body: f })); setF({ ...f, name: "" }); load(); }}>Create premium account</button></div>
    {out && <div className="glass border-gold p-5">Access ID: <b className="text-gold-light">{out.accessId}</b> · Password: <b className="text-gold-light">{out.password}</b><p className="text-xs text-white/50">{out.note}</p></div>}
    <ul className="space-y-2">{users.map((u) => (<li key={u._id} className="glass flex flex-wrap items-center gap-3 p-4"><span className="min-w-40 flex-1">{u.name} <span className="text-white/50">{u.accessId || u.email} · {u.role}</span></span>
      <select className="input !w-28 !py-1" value={u.tier} onChange={async (e) => { await api(`/admin/users/${u._id}`, { method: "PATCH", body: { tier: e.target.value } }); load(); }}>{["free", "smc", "vip", "vvip"].map((t) => <option key={t}>{t}</option>)}</select>
      <button className="btn btn-line !px-4 !py-1 text-sm" onClick={async () => { await api(`/admin/users/${u._id}`, { method: "PATCH", body: { active: !u.active } }); load(); }}>{u.active ? "Deactivate" : "Activate"}</button>
      <button className="btn btn-line !px-4 !py-1 text-sm" onClick={async () => { const r = await api(`/admin/users/${u._id}/reset`, { method: "POST" }); setOut({ accessId: u.accessId || u.email, password: r.password, note: "New password. Share it now." }); }}>Reset password</button>
      {isSuper && <button className="btn btn-line !px-4 !py-1 text-sm !text-red-300" onClick={async () => { if (confirm("Delete user?")) { await api(`/admin/users/${u._id}`, { method: "DELETE" }); load(); } }}>Delete</button>}</li>))}</ul></div>);
}

function Payments() {
  const [p, setP] = useState<any[]>([]); const load = () => api("/admin/c/payments").then(setP); useEffect(() => { load(); }, []);
  return <ul className="space-y-2">{p.length === 0 && <p className="text-white/60">No payment requests yet.</p>}{p.map((x) => (<li key={x._id} className="glass flex flex-wrap items-center justify-between gap-3 p-4">
    <span>{x.course || "Package"} {x.requestedTier && `→ ${x.requestedTier}`} · ref {x.reference || "-"} · <b>{x.status}</b></span>
    {x.status === "pending" && <span className="flex gap-2"><button className="btn btn-gold !px-4 !py-1 text-sm" onClick={async () => { await api(`/admin/payments/${x._id}/verify`, { method: "POST" }); load(); }}>Verify & upgrade</button>
      <button className="btn btn-line !px-4 !py-1 text-sm" onClick={async () => { await api(`/admin/c/payments/${x._id}`, { method: "PUT", body: { status: "rejected" } }); load(); }}>Reject</button></span>}</li>))}</ul>;
}

function SettingsPanel() {
  const [s, setS] = useState<any>({});
  const [msg, setMsg] = useState("");
  const { t } = useApp();

  useEffect(() => {
    api("/public/settings").then(setS);
  }, []);

  const keys = [
    "whatsapp",
    "email",
    "phone",
    "facebook",
    "instagram",
    "youtube",
    "telegram",
  ];

  return (
    <div className="glass grid gap-3 p-5 md:grid-cols-2">

      <label className="text-sm text-white/70 md:col-span-2">
        Logo (replace any time)

        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="mt-1 block"
          onChange={async(e)=>{
            const f=e.target.files?.[0];

            if(f){
              setS({
                ...s,
                logoUrl:(await uploadFile(f)).publicUrl
              });
            }
          }}
        />
      </label>


      <input
        className="input"
        placeholder="Vision Title"
        value={s.visionTitle || ""}
        onChange={(e)=>setS({...s,visionTitle:e.target.value})}
      />

      <textarea
        className="input"
        placeholder="Vision Description"
        value={s.visionText || ""}
        onChange={(e)=>setS({...s,visionText:e.target.value})}
      />


      <input
        className="input"
        placeholder="Mission Title"
        value={s.missionTitle || ""}
        onChange={(e)=>setS({...s,missionTitle:e.target.value})}
      />

      <textarea
        className="input"
        placeholder="Mission Description"
        value={s.missionText || ""}
        onChange={(e)=>setS({...s,missionText:e.target.value})}
      />


      <input
        className="input"
        placeholder="Extra Title"
        value={s.extraTitle || ""}
        onChange={(e)=>setS({...s,extraTitle:e.target.value})}
      />

      <textarea
        className="input"
        placeholder="Extra Description"
        value={s.extraText || ""}
        onChange={(e)=>setS({...s,extraText:e.target.value})}
      />


      {keys.map((k)=>(
        <label key={k} className="text-sm capitalize text-white/70">
          {k}

          <input
            className="input mt-1"
            value={s[k] || ""}
            onChange={(e)=>setS({...s,[k]:e.target.value})}
          />

        </label>
      ))}


      <button
        className="btn btn-gold !py-2"
        onClick={async()=>{
          try{

            const {
              _id,
              __v,
              createdAt,
              updatedAt,
              ...b
            } = s;

            await api("/admin/settings",{
              method:"PUT",
              body:b
            });

            setMsg("Saved successfully");

          }catch(e:any){
            setMsg(e.message);
          }
        }}
      >
        Save Settings
      </button>


      <span className="self-center text-sm text-gold-light">
        {msg || t("", "")}
      </span>


    </div>
  );
}

function Staff() {
  const [f, setF] = useState({ name: "", email: "", password: "", role: "admin" }); const [msg, setMsg] = useState("");
  return (<div className="glass grid gap-3 p-5 md:grid-cols-2">
    <input className="input" placeholder="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /><input className="input" placeholder="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
    <input className="input" type="password" placeholder="Password (10+ chars)" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
    <select className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option>admin</option><option>developer</option></select>
    <button className="btn btn-gold !py-2" onClick={async () => { try { await api("/admin/staff", { method: "POST", body: f }); setMsg("Staff added. Remove staff from the Students tab."); } catch (e: any) { setMsg(e.message); } }}>Add staff</button><span className="self-center text-sm text-gold-light">{msg}</span></div>);
}

export default function Admin() {
  const { user, loaded } = useApp(); const router = useRouter(); const [tab, setTab] = useState("Courses");
  useEffect(() => { if (loaded && (!user || user.role === "student")) router.push("/login"); }, [loaded, user]);
  if (!user || user.role === "student") return null;
  return (<><Navbar /><main className="section !py-10">
    <h1 className="h-display mb-6 text-4xl">Admin</h1>
    <div className="mb-8 flex flex-wrap gap-2">{TABS.filter((t) => t !== "Staff" || user.role === "superadmin").map((t) => <button key={t} onClick={() => setTab(t)} className={`btn !px-4 !py-2 text-sm ${tab === t ? "btn-gold" : "btn-line"}`}>{t}</button>)}</div>
    {F[tab] ? <Crud key={tab} {...F[tab]} /> : tab === "Lessons" ? <Lessons /> : tab === "Students" ? <Students isSuper={user.role === "superadmin"} /> : tab === "Payments" ? <Payments /> : tab === "Settings" ? <SettingsPanel /> : <Staff />}
  </main><Footer /></>);
}
