function num(value: unknown, fallback = 0) {
const n = typeof value === "number" ? value : Number(value);
return Number.isFinite(n) ? n : fallback;
}

function youtubeEmbedUrl(url: string | null) {
if (!url) return null;

try {
const parsed = new URL(url);

if (parsed.pathname.startsWith("/shorts/")) {
const id = parsed.pathname.split("/shorts/")[1];
return `https://www.youtube.com/embed/${id}`;
}

const videoId = parsed.searchParams.get("v");

if (videoId) {
return `https://www.youtube.com/embed/${videoId}`;
}

if (parsed.pathname.startsWith("/embed/")) {
return url;
}

return url;

} catch {
return url;
}
}

function videoKeyOf(lesson: any) {
// Uploaded video (R2) மட்டும்
const videos = lesson?.videos;

if (!videos) return null;

if (Array.isArray(videos)) {
return videos[0]?.object_key || null;
}

return videos.object_key || null;
}

function pdfKeyOf(lesson: any) {
return lesson?.pdf_path || lesson?.pdf_key || null;
}

export function shapeLesson(lesson: any, withKeys: boolean) {
const row: any = {
_id: lesson.id,
title: lesson.title,
titleTa: lesson.title_ta,
order: lesson.sort_order ?? 0,
};
if (withKeys) {
row.videoKey = videoKeyOf(lesson);
row.pdfKey = pdfKeyOf(lesson);
row.youtubeUrl = youtubeEmbedUrl(lesson.youtube_url || null);
}
return row;
}

export function shapeCourse(row: any, withKeys: boolean) {
const lessons = (row.lessons || [])
.slice()
.sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
.map((lesson: any) => shapeLesson(lesson, withKeys));
return {
_id: row.id,
title: row.title,
titleTa: row.title_ta,
description: row.description,
descriptionTa: row.description_ta,
thumbnail: row.thumbnail,
price: num(row.price),
discountPercent: num(row.discount_percent),
offerEndsAt: row.offer_ends_at,
tiers: row.tiers || [],
published: !!row.published,
lessons,
createdAt: row.created_at,
updatedAt: row.updated_at,
};
}

export function shapeSettings(row: any) {
if (!row) return {};

return {
_id: row.id,

logoUrl: row.logo_url,

whatsapp: row.whatsapp,
email: row.email,
phone: row.phone,
facebook: row.facebook,
instagram: row.instagram,
youtube: row.youtube,
telegram: row.telegram,

visionTitle: row.vision_title,
visionText: row.vision_text,

missionTitle: row.mission_title,
missionText: row.mission_text,

extraTitle: row.extra_title,
extraText: row.extra_text,
};
}

export function shapeSignal(row: any, locked = false) {
if (locked) return { _id: row.id, tier: row.tier, locked: true, createdAt: row.created_at };
return {
_id: row.id,
tier: row.tier,
pair: row.pair,
direction: row.direction,
entry: row.entry,
sl: row.sl,
tp: row.tp,
note: row.note,
createdAt: row.created_at,
};
}

export function shapeWebinar(
  row: any,
  opts: { link?: boolean; registrations?: string[]; registered?: boolean }
) {
  const out: any = {
    _id: row.id,
    title: row.title,
    titleTa: row.titleTa || row.title_ta,
    details: row.details,
    startsAt: row.startsAt || row.starts_at,
    imageUrl: row.imageUrl || row.image_url || null,
    createdAt: row.createdAt || row.created_at,
  };

  if (opts.link) out.link = row.link;
  if (opts.registrations) out.registrations = opts.registrations;
  if (typeof opts.registered === "boolean") out.registered = opts.registered;

  return out;
}

export const COURSE_COLUMNS = "*, lessons(*, videos(*))";

