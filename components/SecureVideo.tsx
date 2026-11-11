"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

// Streams from a 5-minute signed URL. Moving watermark shows WHO is watching (deters sharing).
// Browsers can't be made 100% download-proof; for stronger protection use a DRM host (see README).
export default function SecureVideo({ 
  courseId, 
  lessonId, 
  youtubeUrl,
  onEnded 
}: { 
  courseId: string; 
  lessonId: string; 
  youtubeUrl?: string | null;
  onEnded?: () => void 
}) {
  const [m, setM] = useState<any>(null); const [err, setErr] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    let alive = true;
    let timer: any;
    let savedTime = 0;
    let shouldResume = false;
    const load = async () => {
      try {
        const current = videoRef.current;
        if (current) {
          savedTime = current.currentTime || savedTime;
          shouldResume = !current.paused;
        }
        const next = await api(`/me/media/${courseId}/${lessonId}/video`);
        if (!alive) return;
        setM(next); setErr("");
        setTimeout(() => {
          const v = videoRef.current;
          if (v && savedTime > 0) {
            try { v.currentTime = savedTime; } catch {}
            if (shouldResume) void v.play().catch(() => {});
          }
        }, 0);
      } catch (e: any) {
        if (alive) setErr(e.message || "Video failed to load.");
      }
    };
    setM(null); setErr("");
    load();
    timer = setInterval(load, 4 * 60 * 1000);
    return () => { alive = false; if (timer) clearInterval(timer); };
  }, [courseId, lessonId]);
  if (youtubeUrl) {
  const videoId =
    youtubeUrl.includes("youtu.be")
      ? youtubeUrl.split("youtu.be/")[1]
      : youtubeUrl.split("v=")[1]?.split("&")[0];

  return (
  <div className="relative overflow-hidden rounded-2xl bg-black">
    <iframe
      className="aspect-video w-full"
      src={`https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1&controls=1&disablekb=1`}
      title="Course video"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      allowFullScreen
    />
  </div>
);
}

if (err) return <p className="glass p-6 text-red-300">{err}</p>;
if (!m) return <div className="glass aspect-video animate-pulse" />;

return (
  <div className="relative overflow-hidden rounded-2xl bg-black" onContextMenu={(e) => e.preventDefault()}>
    <video ref={videoRef} src={m.url} controls controlsList="nodownload noplaybackrate" disablePictureInPicture playsInline className="aspect-video w-full" onEnded={onEnded} />
    <span className="wm pointer-events-none absolute left-0 top-0 select-none text-xs font-semibold text-white/35">{m.watermark}</span>
  </div>
);
}
