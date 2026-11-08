"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useApp } from "@/lib/app";
import { api } from "@/lib/api";

// Logo comes from admin settings (logoUrl) and falls back to /logo.png -> replace it any time, no code change.
export function Logo({ size = 44, withText = true }: { size?: number; withText?: boolean }) {
  const { settings } = useApp();
  return (
    <span className="flex items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={settings.logoUrl || "/logo.png"} alt="GTH logo" width={size} height={size} style={{ height: size, width: size }} className="rounded-full object-cover ring-1 ring-gold/50" />
      {withText && <span className="h-display text-xl gold-text">GTH Trading Academy</span>}
    </span>
  );
}

export function Navbar() {
  const { user, setUser, lang, setLang, t } = useApp();
  const router = useRouter();
  const logout = async () => { await api("/auth/logout", { method: "POST" }); setUser(null); router.push("/"); };
  const links: [string, string, string][] = [["/#courses", "Courses", "படிப்புகள்"], ["/#webinar", "Webinar", "வெபினார்"], ["/#signals", "Signals", "சிக்னல்கள்"], ["/#faq", "FAQ", "கேள்விகள்"], ["/#contact", "Contact", "தொடர்பு"]];
  return (
    <header className="sticky top-0 z-30 border-b border-gold/15 bg-ink/70 backdrop-blur-xl">
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
        <Link href="/"><Logo /></Link>
        <div className="hidden gap-6 text-sm md:flex">{links.map(([h, en, ta]) => <a key={h} href={h} className="text-white/80 transition hover:text-gold-light">{t(en, ta)}</a>)}</div>
        <div className="flex items-center gap-2">
          <button onClick={() => setLang(lang === "en" ? "ta" : "en")} className="btn btn-line !px-4 !py-2 text-sm" aria-label="Switch language">{lang === "en" ? "தமிழ்" : "EN"}</button>
          {user ? (<>
            <Link href={["superadmin", "admin", "developer"].includes(user.role) ? "/admin" : "/dashboard"} className="btn btn-gold !px-4 !py-2 text-sm">{t("Dashboard", "டாஷ்போர்டு")}</Link>
            <button onClick={logout} className="hidden text-sm text-white/70 hover:text-white sm:block">{t("Log out", "வெளியேறு")}</button>
          </>) : <Link href="/login" className="btn btn-gold !px-4 !py-2 text-sm">{t("Log in", "உள்நுழை")}</Link>}
        </div>
      </nav>
    </header>
  );
}

export function Footer() {
  const { settings: s, t } = useApp();
  return (
    <footer className="border-t border-gold/15 py-10 text-center text-sm text-white/60">
      <p>© {new Date().getFullYear()} GTH Trading Academy</p>
      <p className="mx-auto mt-3 max-w-2xl px-5">{t("Trading carries a risk of loss. Our content is education, not financial advice.", "ட்ரேடிங்கில் நஷ்ட அபாயம் உண்டு. எங்கள் உள்ளடக்கம் கல்வி மட்டுமே, முதலீட்டு ஆலோசனை அல்ல.")}</p>
      {s.email && <p className="mt-2">{s.email}</p>}
    </footer>
  );
}

export const Stars = ({ n }: { n: number }) => <span className="text-gold" aria-label={`${n} of 5`}>{"★".repeat(n)}<span className="text-white/20">{"★".repeat(5 - n)}</span></span>;
export const Lock = () => <span className="rounded-full bg-gold/15 px-3 py-1 text-xs text-gold-light">🔒 Premium</span>;
