"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { api } from "./api";

type Ctx = { user: any; setUser: (u: any) => void; settings: any; lang: "en" | "ta"; setLang: (l: "en" | "ta") => void; t: (en: string, ta?: string) => string; loaded: boolean };
const AppCtx = createContext<Ctx>(null as any);
export const useApp = () => useContext(AppCtx);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any>(null);
  const [settings, setSettings] = useState<any>({});
  const [lang, setLangState] = useState<"en" | "ta">("en");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("gth-lang"); if (saved === "ta") setLangState("ta");
    Promise.all([api("/auth/me").then(setUser).catch(() => {}), api("/public/settings").then(setSettings).catch(() => {})]).finally(() => setLoaded(true));
  }, []);

  const setLang = (l: "en" | "ta") => { setLangState(l); localStorage.setItem("gth-lang", l); };
  const t = (en: string, ta?: string) => (lang === "ta" && ta ? ta : en);
  return <AppCtx.Provider value={{ user, setUser, settings, lang, setLang, t, loaded }}>{children}</AppCtx.Provider>;
}
