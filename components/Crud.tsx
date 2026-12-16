"use client";
import { useEffect, useState } from "react";
import { api, uploadFile } from "@/lib/api";

export type Field = { k: string; label: string; type?: "text" | "number" | "date" | "bool" | "tiers" | "select" | "area" | "image"; options?: string[] };

// One reusable manager for every content collection (courses, FAQs, signals, coupons, reviews...)
export default function Crud({ name, fields, title }: { name: string; fields: Field[]; title: (i: any) => string }) {
  const [items, setItems] = useState<any[]>([]); const [f, setF] = useState<any>({}); const [msg, setMsg] = useState("");
  const load = () => api(`/admin/c/${name}`).then(setItems).catch((e) => setMsg(e.message));
  useEffect(() => { setF({}); load(); }, [name]);
  const set = (k: string, v: any) =>
  setF((prev: any) => ({ ...prev, [k]: v }));
  useEffect(() => {
  console.log("FORM STATE:", f);
}, [f]);
  const save = async () => { 
  try { 
    console.log("SENDING DATA:", f);
    await api(f._id ? `/admin/c/${name}/${f._id}` : `/admin/c/${name}`, { 
      method: f._id ? "PUT" : "POST", 
      body: { ...f }
    }); 
    setF({}); 
    setMsg("Saved."); 
    load(); 
  } catch (e: any) { 
    setMsg(e.message); 
  } 
};
  const del = async (id: string) => { if (confirm("Delete this item?")) { await api(`/admin/c/${name}/${id}`, { method: "DELETE" }); load(); } };
  const dt = (v: any) => (v ? new Date(v).toISOString().slice(0, 16) : "");

  return (
    <div className="space-y-6">
      <div className="glass grid gap-3 p-5 md:grid-cols-2">
        {fields.map((x) => (
          <label key={x.k} className={`text-sm text-white/70 ${x.type === "area" ? "md:col-span-2" : ""}`}>{x.label}
            {x.type === "bool" ? <input type="checkbox" className="ml-3 h-5 w-5 accent-[#D4AF37]" checked={!!f[x.k]} onChange={(e) => set(x.k, e.target.checked)} />
              : x.type === "tiers" ? <div className="mt-1 flex gap-4">{["smc", "vip", "vvip"].map((t) => <label key={t} className="flex items-center gap-1"><input type="checkbox" className="accent-[#D4AF37]" checked={(f[x.k] || []).includes(t)} onChange={(e) => set(x.k, e.target.checked ? [...(f[x.k] || []), t] : (f[x.k] || []).filter((y: string) => y !== t))} />{t}</label>)}<span className="text-xs text-white/40">(none = free)</span></div>
              : x.type === "select" ? <select className="input mt-1" value={f[x.k] || ""} onChange={(e) => set(x.k, e.target.value)}><option value=""></option>{x.options!.map((o) => <option key={o}>{o}</option>)}</select>
              : x.type === "area" ? <textarea className="input mt-1" rows={3} value={f[x.k] || ""} onChange={(e) => set(x.k, e.target.value)} />
              : x.type === "image" ? <div className="mt-1 flex flex-col gap-3">
  <input
    type="file"
    accept="image/png,image/jpeg,image/webp"
    onChange={async (e) => {
      const file = e.target.files?.[0];
      if (file) {
        try {
         const result = await uploadFile(file);

set(x.k, result.publicUrl);

console.log(result.publicUrl);
        } catch (er: any) {
          setMsg(er.message);
        }
      }
    }}
  />

  {f[x.k] && (
    <div className="flex items-center gap-3">
      <img
        src={f[x.k]}
        alt="Preview"
        className="h-20 w-20 rounded-lg border border-white/20 object-cover"
      />
      <span className="text-xs text-gold-light">
        uploaded ✓
      </span>
    </div>
  )}
</div>
              : x.type === "date" ? <input type="datetime-local" className="input mt-1" value={dt(f[x.k])} onChange={(e) => set(x.k, e.target.value ? new Date(e.target.value).toISOString() : null)} />
              : <input type={x.type === "number" ? "number" : "text"} className="input mt-1" value={f[x.k] ?? ""} onChange={(e) => set(x.k, x.type === "number" ? +e.target.value : e.target.value)} />}

          </label>))}
        <div className="flex items-center gap-3 md:col-span-2"><button className="btn btn-gold !py-2" onClick={save}>{f._id ? "Update" : "Add"}</button>{f._id && <button className="btn btn-line !py-2" onClick={() => setF({})}>Cancel</button>}<span className="text-sm text-gold-light">{msg}</span></div>
      </div>
      <ul className="space-y-2">{items.map((i) => (
        <li key={i._id} className="glass flex items-center justify-between gap-3 p-4"><span className="truncate">{title(i)}</span>
          <span className="flex shrink-0 gap-2"><button className="btn btn-line !px-4 !py-1 text-sm" onClick={() => { setF(i); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</button><button className="btn btn-line !px-4 !py-1 text-sm !border-red-400/50 !text-red-300" onClick={() => del(i._id)}>Delete</button></span></li>))}</ul>
    </div>
  );
}
