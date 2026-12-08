"use client";
import { useApp } from "@/lib/app";
import { Footer, Navbar } from "@/components/ui";


export default function Payment() {
  const { t, settings } = useApp();
  const steps = [
    [t("Choose a package", "தொகுப்பை தேர்வு செய்யுங்கள்"), t("SMC Student, VIP or VVIP.", "SMC Student, VIP அல்லது VVIP.")],
    [t("Message us on WhatsApp", "WhatsApp-ல் செய்தி அனுப்புங்கள்"), t("We share the bank or wallet details and any live offer or coupon.", "வங்கி விவரங்களும் தற்போதைய ஆஃபர், கூப்பனும் பகிரப்படும்.")],
    [t("Pay and send the receipt", "பணம் செலுத்தி ரசீதை அனுப்புங்கள்"), t("Send a screenshot of the payment.", "பணம் செலுத்தியதன் ஸ்கிரீன்ஷாட்டை அனுப்புங்கள்.")],
    [t("We verify and activate", "நாங்கள் சரிபார்த்து செயல்படுத்துவோம்"), t("You receive your Access ID (like GTH20260001) and password.", "உங்களுக்கு Access ID (எ.கா. GTH20260001) மற்றும் கடவுச்சொல் வழங்கப்படும்.")],
  ];
  return (<><Navbar /><main className="section max-w-3xl">
    <h1 className="h-display mb-8 text-5xl">{t("How to join", "எப்படி சேர்வது")}</h1>
    <ol className="space-y-4">{steps.map(([a, b], i) => <li key={i} className="glass p-5"><b className="text-gold-light">{i + 1}. {a}</b><p className="mt-1 text-white/70">{b}</p></li>)}</ol>
    <a className="btn btn-gold mt-8" href={`https://wa.me/${settings.whatsapp || ""}?text=${encodeURIComponent("Hello, I want to join a premium package")}`}>{t("Message on WhatsApp", "WhatsApp-ல் தொடர்பு கொள்ள")}</a>
  </main><Footer /></>);
}
