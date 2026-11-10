"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, finalPrice } from "@/lib/api";
import { useApp } from "@/lib/app";
import { Footer, Lock, Logo, Navbar, Stars } from "@/components/ui";

export default function Home() {
  const { t, lang, user, settings } = useApp();
  const [d, setD] = useState<any>({ courses: [], faqs: [], webinars: [], reviews: [], signals: [] });
  const [rv, setRv] = useState({ rating: 5, text: "" });
  const [msg, setMsg] = useState("");
  useEffect(() => { api("/public/home").then(setD).catch(() => {}); }, []);

  const wa = (text: string) => `https://wa.me/${settings.whatsapp || ""}?text=${encodeURIComponent(text)}`;
  const free = d.courses.filter((c: any) => !c.tiers.length), premium = d.courses.filter((c: any) => c.tiers.length);
  const submitReview = async () => { try { const r = await api("/public/reviews", { method: "POST", body: rv }); setMsg(r.message); setRv({ rating: 5, text: "" }); } catch (e: any) { setMsg(e.message); } };

  const Card = ({ c }: { c: any }) => (
    <article className="glass overflow-hidden">
      <div className="relative h-40 bg-gradient-to-br from-navy-2 to-ink">
        {c.thumbnail && /* eslint-disable-next-line @next/next/no-img-element */ <img src={c.thumbnail} alt="" className="h-full w-full object-cover" />}
        {c.tiers.length > 0 && <div className="absolute right-3 top-3"><Lock /></div>}
      </div>
      <div className="space-y-2 p-5">
        <h3 className="h-display text-2xl">{lang === "ta" && c.titleTa ? c.titleTa : c.title}</h3>
        <p className="text-sm text-white/70">{lang === "ta" && c.descriptionTa ? c.descriptionTa : c.description}</p>
        <div className="flex items-end justify-between pt-2">
          <div>
            {c.price > 0 ? (<>
              <span className="text-xl font-bold text-gold-light">Rs. {finalPrice(c).toLocaleString()}</span>
              {finalPrice(c) < c.price && <><s className="ml-2 text-sm text-white/40">{c.price.toLocaleString()}</s><span className="ml-2 rounded bg-gold/20 px-2 text-xs text-gold-light">-{c.discountPercent}%</span></>}
            </>) : <span className="text-xl font-bold text-gold-light">{t("Free", "இலவசம்")}</span>}
          </div>
          {c.price > 0
            ? <a className="btn btn-gold !px-4 !py-2 text-sm" href={wa(`Hello, I want to join: ${c.title}`)}>{t("Join on WhatsApp", "WhatsApp-ல் சேர")}</a>
            : <Link className="btn btn-line !px-4 !py-2 text-sm" href={user ? "/dashboard" : "/register"}>{t("Start free", "இலவசமாக தொடங்கு")}</Link>}
        </div>
      </div>
    </article>
  );

  return (<>
    <Navbar />
    <main>
      {/* HERO: the logo's orbiting globe is the brand moment */}
      <section className="section grid items-center gap-12 md:grid-cols-2">
        <div>
          <h1 className="h-display text-5xl leading-[1.05] md:text-7xl">{t("Trade with discipline. Learn with clarity.", "ஒழுக்கத்துடன் ட்ரேடிங் செய்யுங்கள். தெளிவுடன் கற்றுக்கொள்ளுங்கள்.")}</h1>
          <p className="mt-6 max-w-lg text-lg text-white/75">{t("GTH Trading Academy teaches rule-based forex trading in Tamil and English: market structure, risk management and the mindset behind consistent decisions.", "GTH Trading Academy, ஃபோரெக்ஸ் ட்ரேடிங்கை தமிழிலும் ஆங்கிலத்திலும் கற்றுத்தருகிறது: மார்க்கெட் ஸ்ட்ரக்சர், ரிஸ்க் மேனேஜ்மென்ட், மனநிலை.")}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#courses" className="btn btn-gold">{t("Explore courses", "படிப்புகளை பார்க்க")}</a>
            <Link href="/register" className="btn btn-line">{t("Create free account", "இலவச கணக்கு உருவாக்கு")}</Link>
          </div>
        </div>
        <div className="relative mx-auto aspect-square w-full max-w-md">
          <div className="orbit absolute inset-0 rounded-full border border-dashed border-gold/40" />
          <div className="orbit absolute inset-8 rounded-full border border-gold/20" style={{ animationDirection: "reverse" }} />
          <div className="absolute inset-14"><Logo size={400} withText={false} /></div>
        </div>
      </section>

      <section className="section !pt-0">
        <div className="glass p-8 md:p-12">
          <h2 className="h-display text-4xl">{t("Our mission", "எங்கள் நோக்கம்")}</h2>
          <p className="mt-4 max-w-3xl text-white/75">{t("Make serious trading education accessible in our own language, with real examples, honest risk talk, and a community that supports each student from first lesson to funded-level discipline.", "தீவிரமான ட்ரேடிங் கல்வியை நம் மொழியில், உண்மையான உதாரணங்களுடன், நேர்மையான ரிஸ்க் விளக்கத்துடன் அனைவருக்கும் கொண்டு சேர்ப்பதே எங்கள் நோக்கம்.")}</p>
        </div>
      </section>

      <section id="courses" className="section">
        <h2 className="h-display mb-8 text-4xl">{t("Free courses", "இலவச படிப்புகள்")}</h2>
        <div className="grid gap-6 md:grid-cols-2">{free.map((c: any) => <Card key={c._id} c={c} />)}</div>
        <h2 className="h-display mb-8 mt-16 text-4xl">{t("Premium courses", "பிரீமியம் படிப்புகள்")}</h2>
        <div className="grid gap-6 md:grid-cols-2">{premium.map((c: any) => <Card key={c._id} c={c} />)}</div>
        <p className="mt-6 text-sm text-white/60">{t("Payment is by contact: message us on WhatsApp, pay, and we send your Access ID.", "பணம் செலுத்த WhatsApp-ல் தொடர்பு கொள்ளுங்கள். உறுதி செய்த பின் Access ID வழங்கப்படும்.")} <Link href="/payment" className="text-gold-light underline">{t("How it works", "எப்படி?")}</Link></p>
      </section>

      <section id="webinar" className="section">
        <h2 className="h-display mb-8 text-4xl">{t("Free weekly webinar", "வாராந்திர இலவச வெபினார்")}</h2>
        {d.webinars.length === 0 && <p className="text-white/60">{t("The next webinar will be announced here.", "அடுத்த வெபினார் விரைவில் அறிவிக்கப்படும்.")}</p>}
        <div className="grid gap-6 md:grid-cols-2">{d.webinars.map((w: any) => (
          <div key={w._id} className="glass p-6">
            <h3 className="h-display text-2xl">{lang === "ta" && w.titleTa ? w.titleTa : w.title}</h3>
            {w.imageUrl && (
  <img
    src={w.imageUrl}
    alt={w.title}
    className="mb-3 h-48 w-full rounded-xl object-cover"
  />
)}<p className="mt-1 text-gold-light">{w.startsAt && new Date(w.startsAt).toLocaleString()}</p>
            <p className="mt-2 text-sm text-white/70">{w.details}</p>
            <Link href={user ? "/dashboard" : "/register"} className="btn btn-gold mt-4 !py-2 text-sm">{t("Register", "பதிவு செய்")}</Link>
          </div>))}</div>
      </section>

      <section id="signals" className="section">
        <h2 className="h-display mb-8 text-4xl">{t("Trading signals", "ட்ரேடிங் சிக்னல்கள்")}</h2>
        <div className="grid gap-4 md:grid-cols-3">{d.signals.map((s: any) => s.locked ? (
          <div key={s._id} className="glass relative overflow-hidden p-5">
            <div className="select-none blur-sm"><b>EURUSD BUY</b><p>Entry 0.0000 · SL 0.0000 · TP 0.0000</p></div>
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-ink/50"><span className="text-2xl">🔒</span><span className="mt-1 text-sm text-gold-light">{s.tier.toUpperCase()} {t("members only", "உறுப்பினர்களுக்கு மட்டும்")}</span></div>
          </div>) : (
          <div key={s._id} className="glass p-5">
            <b className="text-gold-light">{s.pair} {s.direction}</b>
            <p className="mt-1 text-sm text-white/75">Entry {s.entry} · SL {s.sl} · TP {s.tp}</p><p className="mt-1 text-xs text-white/50">{s.note}</p>
          </div>))}</div>
        <p className="mt-4 text-sm text-white/60">{t("Free signals for everyone. VIP and VVIP groups unlock premium signals.", "இலவச சிக்னல்கள் அனைவருக்கும். VIP, VVIP குழுக்களுக்கு பிரீமியம் சிக்னல்கள்.")}</p>
      </section>

      <section className="section">
        <h2 className="h-display mb-8 text-4xl">{t("Student reviews", "மாணவர் கருத்துகள்")}</h2>
        <div className="grid gap-6 md:grid-cols-3">{d.reviews.map((r: any) => (
          <div key={r._id} className="glass p-5"><Stars n={r.rating} /><p className="mt-2 text-sm text-white/80">{r.text}</p><p className="mt-3 text-sm text-gold-light">{r.name}</p></div>))}</div>
        {user ? (
          <div className="glass mt-8 max-w-xl space-y-3 p-5">
            <select className="input" value={rv.rating} onChange={(e) => setRv({ ...rv, rating: +e.target.value })}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}</select>
            <textarea className="input" rows={3} maxLength={600} placeholder={t("Share your experience", "உங்கள் அனுபவத்தை பகிருங்கள்")} value={rv.text} onChange={(e) => setRv({ ...rv, text: e.target.value })} />
            <button className="btn btn-gold" onClick={submitReview}>{t("Submit review", "கருத்தை அனுப்பு")}</button>{msg && <p className="text-sm text-gold-light">{msg}</p>}
          </div>) : <p className="mt-6 text-sm text-white/60">{t("Log in to leave a review.", "கருத்து எழுத உள்நுழையுங்கள்.")}</p>}
      </section>

      <section id="faq" className="section">
        <h2 className="h-display mb-8 text-4xl">FAQ</h2>
        <div className="space-y-3">{d.faqs.map((f: any) => (
          <details key={f._id} className="glass p-5"><summary className="cursor-pointer font-semibold">{lang === "ta" && f.qTa ? f.qTa : f.q}</summary><p className="mt-3 text-white/75">{lang === "ta" && f.aTa ? f.aTa : f.a}</p></details>))}</div>
      </section>

      <section id="contact" className="section">
        <div className="glass p-8 md:p-12">
          <h2 className="h-display text-4xl">{t("Contact us", "தொடர்பு கொள்ள")}</h2>
          <div className="mt-6 flex flex-wrap gap-3">
            {settings.whatsapp && <a className="btn btn-gold" href={wa("Hello GTH Trading Academy")}>WhatsApp</a>}
            {settings.email && <a className="btn btn-line" href={`mailto:${settings.email}`}>{settings.email}</a>}
            {settings.phone && <a className="btn btn-line" href={`tel:${settings.phone}`}>{settings.phone}</a>}
            {["facebook", "instagram", "youtube", "telegram"].filter((k) => settings[k]).map((k) => <a key={k} className="btn btn-line capitalize" href={settings[k]} target="_blank" rel="noopener noreferrer">{k}</a>)}
          </div>
        </div>
      </section>
    </main>
    <Footer />
  </>);
}
