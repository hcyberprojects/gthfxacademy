import type { Config } from "tailwindcss";
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: { extend: {
    colors: { gold: { DEFAULT: "#D4AF37", light: "#F3DC8B", deep: "#9C7A1B" }, navy: { DEFAULT: "#0B1B3F", 2: "#10275A" }, ink: "#04060C" },
    fontFamily: { display: ["var(--font-display)", "serif"], body: ["var(--font-body)", "var(--font-tamil)", "sans-serif"] },
  } },
  plugins: [],
} satisfies Config;
