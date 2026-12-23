import "server-only";
import crypto from "crypto";
import { z } from "zod";
import { canAccess, signalTiers } from "./access";
import { HttpError, clientIp, json, rateLimit, readJson } from "./http";
import { shapeCourse, shapeSettings, shapeSignal, shapeWebinar, COURSE_COLUMNS } from "./shape";
import { createUpload, signPdfGet, signVideoGet } from "./storage";
import { adminDb, currentProfile, publicUser, requireStaffUser, requireSuperUser, requireUser, revokeSessions, userDb, type Profile } from "./supabase";
import { sendPushNotification } from "./push-notification";

const uuid = z.string().uuid();
const tier = z.enum(["free", "smc", "vip", "vvip"]);
const staffRole = z.enum(["admin", "developer"]);
const stamp = z.string().refine((value) => !Number.isNaN(Date.parse(value)), "Invalid date").nullable().optional();
const text = (max: number) => z.string().max(max).nullable().optional();

function idOf(value: string) {
  const parsed = uuid.safeParse(value);
  if (!parsed.success) throw new HttpError(404, "Not found.");
  return parsed.data;
}

function authLimit(req: Request) {
  rateLimit(`auth:${clientIp(req)}`, 20, 15 * 60 * 1000, "Too many attempts. Try again in 15 minutes.");
}

async function loadCourse(id: string) {
  const { data, error } = await adminDb().from("courses").select(COURSE_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new HttpError(500, "Server error.");
  return data;
}

async function enrolledIds(userId: string) {
  const { data } = await adminDb().from("enrollments").select("course_id").eq("user_id", userId).eq("active", true);
  return new Set((data || []).map((row) => row.course_id as string));
}

async function progressMap(userId: string) {
  const { data } = await adminDb().from("progress").select("course_id, done_lesson_ids").eq("user_id", userId);
  const map = new Map<string, string[]>();
  (data || []).forEach((row) => map.set(row.course_id, row.done_lesson_ids || []));
  return map;
}

function card(row: any, done: number) {
  const course = shapeCourse(row, false);
  const lessonCount = course.lessons.length;
  const { lessons: _lessons, ...rest } = course;
  return { ...rest, lessonCount, done };
}

async function registrationsFor(ids: string[]) {
  const map = new Map<string, string[]>();
  if (ids.length === 0) return map;
  const { data } = await adminDb().from("webinar_registrations").select("webinar_id, user_id").in("webinar_id", ids);
  (data || []).forEach((row) => {
    const list = map.get(row.webinar_id) || [];
    list.push(row.user_id);
    map.set(row.webinar_id, list);
  });
  return map;
}

const lessonInput = z.object({
  _id: z.string().uuid().optional(),
  title: z.string().min(1).max(200),
  titleTa: z.string().max(200).optional().nullable(),

  videoKey: z.string().max(500).optional().nullable(),

  youtubeUrl: z.string().max(1000).optional().nullable(),
  videoUrl: z.string().max(1000).optional().nullable(),

  pdfKey: z.string().max(500).optional().nullable(),
  pdfUrl: z.string().max(1000).optional().nullable(),

  order: z.number().int().min(0).max(10000).optional(),
});

const courseFields = {
  title: z.string().min(1).max(200),
  titleTa: text(200),
  description: text(4000),
  descriptionTa: text(4000),
  thumbnail: text(1000),
  price: z.number().min(0).max(100000000).optional(),
  discountPercent: z.number().int().min(0).max(100).optional(),
  offerEndsAt: stamp,
  tiers: z.array(tier).max(4).optional(),
  published: z.boolean().optional(),
};

function coursePatch(input: any) {
  const patch: Record<string, unknown> = {};
  if (input.title !== undefined) patch.title = input.title;
  if (input.titleTa !== undefined) patch.title_ta = input.titleTa || null;
  if (input.description !== undefined) patch.description = input.description || null;
  if (input.descriptionTa !== undefined) patch.description_ta = input.descriptionTa || null;
  if (input.thumbnail !== undefined) patch.thumbnail = input.thumbnail || null;
  if (input.price !== undefined) patch.price = input.price;
  if (input.discountPercent !== undefined) patch.discount_percent = input.discountPercent;
  if (input.offerEndsAt !== undefined) patch.offer_ends_at = input.offerEndsAt || null;
  if (input.tiers !== undefined) patch.tiers = input.tiers;
  if (input.published !== undefined) patch.published = input.published;
  return patch;
}

async function upsertAuthUser(opts: {
  email: string;
  password: string;
  name: string;
  role: string;
  tier: string;
  gthId?: string | null;
  publicEmail?: string | null;
}) {
  const { data, error } = await adminDb().auth.admin.createUser({
    email: opts.email,
    password: opts.password,
    email_confirm: true,
    app_metadata: { role: opts.role, tier: opts.tier },
    user_metadata: { name: opts.name, gth_id: opts.gthId || "", public_email: opts.publicEmail || "" },
  });
  if (error || !data.user) {
    const message = error?.message || "";
    if (/already/i.test(message)) throw new HttpError(409, "Already exists.");
    console.error(message);
    throw new HttpError(400, "Could not create the account.");
  }
  const { error: profileError } = await adminDb().from("profiles").upsert({
    id: data.user.id,
    name: opts.name,
    email: opts.publicEmail || null,
    gth_id: opts.gthId || null,
    role: opts.role,
    tier: opts.tier,
    active: true,
  });
  if (profileError) {
    console.error(profileError.message);
    throw new HttpError(500, "Could not create the profile.");
  }
  return data.user.id;
}

async function signIn(email: string, password: string) {
  const { data, error } = await userDb().auth.signInWithPassword({ email, password });
  if (error || !data.user) throw new HttpError(401, "Wrong ID or password, or account is inactive.");
  const { data: profile } = await adminDb().from("profiles").select("*").eq("id", data.user.id).maybeSingle();
  if (!profile || !profile.active) {
    await userDb().auth.signOut();
    throw new HttpError(401, "Wrong ID or password, or account is inactive.");
  }
  return profile as Profile;
}

async function register(req: Request) {
  authLimit(req);
  const body = z.object({
    name: z.string().trim().min(2).max(60),
    email: z.string().trim().email().max(200),
    password: z.string().min(8).max(100),
  }).parse(await readJson(req));
  const email = body.email.toLowerCase();
  await upsertAuthUser({ email, password: body.password, name: body.name, role: "student", tier: "free", publicEmail: email });
  const profile = await signIn(email, body.password);
  return json(publicUser(profile));
}

async function login(req: Request) {
  authLimit(req);
  const body = z.object({
    identifier: z.string().trim().min(3).max(100),
    password: z.string().min(1).max(100),
    deviceId: z.string().optional(),
  }).parse(await readJson(req));
  let email = "";
  if (body.identifier.includes("@")) email = body.identifier.toLowerCase();
  else {
    const { data } = await adminDb().from("profiles").select("id").eq("gth_id", body.identifier.toUpperCase()).maybeSingle();
    if (!data) throw new HttpError(401, "Wrong ID or password, or account is inactive.");
    const user = await adminDb().auth.admin.getUserById(data.id);
    email = user.data.user?.email || "";
    if (!email) throw new HttpError(401, "Wrong ID or password, or account is inactive.");
  }
    const profile = await signIn(email, body.password);

  const { data: current } = await adminDb()
    .from("profiles")
    .select("device_ids")
    .eq("id", profile.id)
    .maybeSingle();

  const devices = current?.device_ids || [];

  if (body.deviceId && !devices.includes(body.deviceId)) {
    if (devices.length >= 2) {
      throw new HttpError(403, "Maximum 2 devices allowed.");
    }

    await adminDb()
      .from("profiles")
      .update({
        device_ids: [...devices, body.deviceId]
      })
      .eq("id", profile.id);
  }

  return json(publicUser(profile));
}

async function logout() {
  await userDb().auth.signOut();
  return json({ ok: true });
}

async function me() {
  const profile = await currentProfile();
  if (!profile) throw new HttpError(401, "Please log in.");
  return json(publicUser(profile));
}

async function home() {
  const db = adminDb();
  const since = new Date(Date.now() - 864e5).toISOString();
  const [settings, courses, faqs, webinars, reviews, signals] = await Promise.all([
    db.from("settings").select("*").eq("id", 1).maybeSingle(),
    db.from("courses").select(COURSE_COLUMNS).eq("published", true).order("created_at", { ascending: true }),
    db.from("faqs").select("*").order("sort_order", { ascending: true }),
    db.from("webinars")
.select("id, title, title_ta, details, starts_at, link, image_url, created_at")
.order("starts_at", { ascending: true }).limit(3),
    db.from("reviews").select("*").eq("approved", true).order("created_at", { ascending: false }).limit(12),
    db.from("signals").select("*").order("created_at", { ascending: false }).limit(6),
  ]);
  return json({
    settings: shapeSettings(settings.data),
    courses: (courses.data || []).map((row) => card(row, 0)),
    faqs: (faqs.data || []).map((row) => ({ _id: row.id, q: row.q, a: row.a, qTa: row.q_ta, aTa: row.a_ta, order: row.sort_order })),
    webinars: (webinars.data || []).map((row) => shapeWebinar(row, {})),
    reviews: (reviews.data || []).map((row) => ({ _id: row.id, name: row.name, rating: row.rating, text: row.text, approved: row.approved })),
    signals: (signals.data || []).map((row) => shapeSignal(row, row.tier !== "free")),
  });
}

async function settings() {
  const { data } = await adminDb().from("settings").select("*").eq("id", 1).maybeSingle();
  return json(shapeSettings(data));
}

async function validateCoupon(req: Request) {
  const body = z.object({ code: z.string().trim().min(2).max(30) }).parse(await readJson(req));
  const { data } = await adminDb().from("coupons").select("*").eq("code", body.code.toUpperCase()).eq("active", true).maybeSingle();
  if (!data || (data.expires_at && new Date(data.expires_at) < new Date())) throw new HttpError(404, "Invalid or expired coupon.");
  return json({ percent: data.percent });
}

async function submitReview(req: Request) {
  const user = await requireUser();
  const body = z.object({ rating: z.number().int().min(1).max(5), text: z.string().trim().min(5).max(600) }).parse(await readJson(req));
  const { error } = await adminDb().from("reviews").insert({ name: user.name, rating: body.rating, text: body.text, approved: false });
  if (error) throw new HttpError(500, "Server error.");
  return json({ ok: true, message: "Thanks! Your review will appear after approval." });
}

async function myCourses() {
  const user = await requireUser();
  const [{ data }, mine, progress] = await Promise.all([
    adminDb().from("courses").select(COURSE_COLUMNS).eq("published", true).order("created_at", { ascending: true }),
    enrolledIds(user.id),
    progressMap(user.id),
  ]);
  const courses = (data || [])
    .filter((row) => canAccess(user, { tiers: row.tiers, published: row.published }, mine.has(row.id)))
    .map((row) => {
      const lessonIds = new Set((row.lessons || []).map((lesson: any) => lesson.id));
      const done = (progress.get(row.id) || []).filter((id) => lessonIds.has(id)).length;
      return card(row, done);
    });
  return json(courses);
}

async function myCourse(_req: Request, params: Record<string, string>) {
  const user = await requireUser();
  const id = idOf(params.id);
  const row = await loadCourse(id);
  if (!row) throw new HttpError(404, "Not found.");
  const mine = await enrolledIds(user.id);
  if (!canAccess(user, { tiers: row.tiers, published: row.published }, mine.has(row.id))) {
    throw new HttpError(403, "This course is locked for your package.");
  }
  const progress = await progressMap(user.id);
  const course = shapeCourse(row, true);
  const lessonIds = new Set(course.lessons.map((lesson: any) => lesson._id));
  return json({ ...course, done: (progress.get(row.id) || []).filter((lessonId) => lessonIds.has(lessonId)) });
}

async function media(_req: Request, params: Record<string, string>) {
  const user = await requireUser();
  if (params.kind !== "video" && params.kind !== "pdf") throw new HttpError(404, "Not found.");
  const courseId = idOf(params.courseId);
  const lessonId = idOf(params.lessonId);
  const row = await loadCourse(courseId);
  if (!row) throw new HttpError(404, "Not found.");
  const mine = await enrolledIds(user.id);
  if (!canAccess(user, { tiers: row.tiers, published: row.published }, mine.has(row.id))) throw new HttpError(403, "Locked.");
  const lesson = (row.lessons || []).find(
  (item: any) => item.id === lessonId || item._id === lessonId
);
  if (!lesson) throw new HttpError(404, "Not found.");
  const course = shapeCourse({ ...row, lessons: [lesson] }, true);
  const shaped = course.lessons[0];

if (params.kind === "video" && shaped.youtubeUrl) {
  return json({
    url: shaped.youtubeUrl,
    expiresIn: 300,
    watermark: user.gth_id || user.email || user.name
  });
}

const url = params.kind === "pdf"
  ? shaped.pdfKey
  : shaped.videoKey;

if (!url) throw new HttpError(404, "Not found.");
  return json({ url, expiresIn: 300, watermark: user.gth_id || user.email || user.name });
}

async function saveProgress(req: Request) {
  const user = await requireUser();
  const body = z.object({ courseId: uuid, lessonId: uuid }).parse(await readJson(req));
  const row = await loadCourse(body.courseId);
  if (!row) throw new HttpError(404, "Not found.");
  const lesson = (row.lessons || []).find((item: any) => item.id === body.lessonId);
  if (!lesson) throw new HttpError(404, "Not found.");
  const mine = await enrolledIds(user.id);
  if (!canAccess(user, { tiers: row.tiers, published: row.published }, mine.has(row.id))) throw new HttpError(403, "Locked.");
  const existing = (await progressMap(user.id)).get(body.courseId) || [];
  const done = Array.from(new Set([...existing, body.lessonId]));
  const { error } = await adminDb().from("progress").upsert(
    { user_id: user.id, course_id: body.courseId, done_lesson_ids: done },
    { onConflict: "user_id,course_id" },
  );
  if (error) throw new HttpError(500, "Server error.");
  return json({ ok: true });
}

async function mySignals() {
  const user = await requireUser();
  const allowed = signalTiers(user);
  const { data } = await adminDb().from("signals").select("*").in("tier", allowed).order("created_at", { ascending: false }).limit(50);
  return json((data || []).map((row) => shapeSignal(row, false)));
}

async function myAnnouncements() {
  const user = await requireUser();

  const { data: profile } = await adminDb()
    .from("profiles")
    .select("tier")
    .eq("id", user.id)
    .single();

  const tier = profile?.tier || "free";

  const { data } = await adminDb()
    .from("announcements")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(20);

  const allowed = (audience: string) => {
    if (audience === "anyone") return true;
    if (audience === "smc") return ["smc", "vip", "vvip"].includes(tier);
    if (audience === "vip") return ["vip", "vvip"].includes(tier);
    if (audience === "vvip") return tier === "vvip";
    return false;
  };

  return json(
    (data || [])
      .filter((row) => allowed(row.audience))
      .map((row) => ({
        _id: row.id,
        title: row.title,
        body: row.body,
        audience: row.audience,
        createdAt: row.created_at
      }))
  );
}

async function myWebinars() {
  const user = await requireUser();
  const since = new Date(Date.now() - 864e5).toISOString();
  const { data } = await adminDb().from("webinars").select("*").gte("starts_at", since).order("starts_at", { ascending: true });
  const regs = await registrationsFor((data || []).map((row) => row.id));
  return json((data || []).map((row) => {
    const registered = (regs.get(row.id) || []).includes(user.id);
    return shapeWebinar(row, { registered, link: registered });
  }));
}

async function registerWebinar(_req: Request, params: Record<string, string>) {
  const user = await requireUser();
  const id = idOf(params.id);
  const { data } = await adminDb().from("webinars").select("id").eq("id", id).maybeSingle();
  if (!data) throw new HttpError(404, "Not found.");
  const { error } = await adminDb().from("webinar_registrations").upsert({ webinar_id: id, user_id: user.id });
  if (error) throw new HttpError(500, "Server error.");
  return json({ ok: true });
}

async function submitPayment(req: Request) {
  const user = await requireUser();
  const body = z.object({
    course: z.string().max(100).optional(),
    requestedTier: z.enum(["smc", "vip", "vvip"]).optional(),
    coupon: z.string().max(30).optional(),
    reference: z.string().max(100).optional(),
  }).parse(await readJson(req));
  const { error } = await adminDb().from("payments").insert({
    user_id: user.id,
    course: body.course || null,
    requested_tier: body.requestedTier || null,
    coupon: body.coupon || null,
    reference: body.reference || null,
    status: "pending",
  });
  if (error) throw new HttpError(500, "Server error.");
  return json({ ok: true });
}

const META = new Set(["_id", "id", "__v", "createdAt", "updatedAt", "lessonCount", "done"]);

async function adminList(_req: Request, params: Record<string, string>) {
  await requireStaffUser();
  return json(await listCollection(params.n));
}

async function listCollection(name: string) {
  const db = adminDb();
  if (name === "courses") {
    const { data, error } = await db.from("courses").select(COURSE_COLUMNS).order("created_at", { ascending: false });
    if (error) throw new HttpError(500, "Server error.");
    return (data || []).map((row) => shapeCourse(row, true));
  }
  if (name === "faqs") {
    const { data } = await db.from("faqs").select("*").order("created_at", { ascending: false });
    return (data || []).map((row) => ({ _id: row.id, q: row.q, a: row.a, qTa: row.q_ta, aTa: row.a_ta, order: row.sort_order, createdAt: row.created_at }));
  }
  if (name === "webinars") {
    const { data } = await db.from("webinars").select("*").order("created_at", { ascending: false });
    const regs = await registrationsFor((data || []).map((row) => row.id));
    return (data || []).map((row) => shapeWebinar(row, { link: true, registrations: regs.get(row.id) || [] }));
  }
  if (name === "signals") {
    const { data } = await db.from("signals").select("*").order("created_at", { ascending: false });
    return (data || []).map((row) => shapeSignal(row, false));
  }
  if (name === "announcements") {
    const { data } = await db.from("announcements").select("*").order("created_at", { ascending: false });
   return (data || []).map((row) => ({
  _id: row.id,
  title: row.title,
  body: row.body,
  imageUrl: row.image_url,
  audience: row.audience,
  createdAt: row.created_at
}));
  }
  if (name === "coupons") {
    const { data } = await db.from("coupons").select("*").order("created_at", { ascending: false });
    return (data || []).map((row) => ({ _id: row.id, code: row.code, percent: row.percent, expiresAt: row.expires_at, active: row.active, createdAt: row.created_at }));
  }
  if (name === "reviews") {
    const { data } = await db.from("reviews").select("*").order("created_at", { ascending: false });
    return (data || []).map((row) => ({ _id: row.id, name: row.name, rating: row.rating, text: row.text, approved: row.approved, createdAt: row.created_at }));
  }
  if (name === "payments") {
    const { data } = await db.from("payments").select("*").order("created_at", { ascending: false });
    return (data || []).map(shapePayment);
  }
  throw new HttpError(404, "Not found.");
}

function shapePayment(row: any) {
  return {
    _id: row.id,
    user: row.user_id,
    course: row.course,
    requestedTier: row.requested_tier,
    amount: row.amount,
    coupon: row.coupon,
    reference: row.reference,
    status: row.status,
    createdAt: row.created_at,
  };
}

async function adminCreate(req: Request, params: Record<string, string>) {
  await requireStaffUser();

  if (params.n === "payments") {
    throw new HttpError(405, "Use student payment submission.");
  }

  const body = await readJson(req);

  const id = await insertCollection(params.n, body);

  try {
    await sendPushNotification(
      "New Update 🔔",
      `${params.n} added in GTH Academy`
    );
  } catch {
    console.error("Could not send push notifications for a new admin item.");
  }

  const rows = await listCollection(params.n);

  return json(rows.find((row: any) => row._id === id) || { _id: id });
}

async function insertCollection(name: string, body: any) {
  console.log("INSERT:", name, body);
  const db = adminDb();
  if (name === "courses") {
    const input = z.object(courseFields).parse(body);
    const { data, error } = await db.from("courses").insert({
      title: input.title,
      title_ta: input.titleTa || null,
      description: input.description || null,
      description_ta: input.descriptionTa || null,
      thumbnail: input.thumbnail || null,
      price: input.price ?? 0,
      discount_percent: input.discountPercent ?? 0,
      offer_ends_at: input.offerEndsAt || null,
      tiers: input.tiers || [],
      published: input.published ?? true,
    }).select("id").single();
    if (error || !data) throw new HttpError(400, "Could not save.");
    return data.id as string;
  }
  if (name === "faqs") {
    const input = z.object({ q: z.string().min(1).max(400), a: z.string().min(1).max(4000), qTa: z.string().max(400).optional().nullable(), aTa: z.string().max(4000).optional().nullable(), order: z.number().int().optional().nullable() }).parse(body);
    const { data, error } = await db.from("faqs").insert({ q: input.q, a: input.a, q_ta: input.qTa || null, a_ta: input.aTa || null, sort_order: input.order ?? null }).select("id").single();
    if (error || !data) throw new HttpError(400, "Could not save.");
    return data.id as string;
  }
  if (name === "webinars") {
    const input = z.object({ title: z.string().min(1).max(200), titleTa: z.string().max(200).optional().nullable(), details: z.string().max(4000).optional().nullable(), startsAt: stamp, link: z.string().max(500).optional().nullable(),  imageUrl: z.string().max(500).optional().nullable() }).parse(body);
    const { data, error } = await db.from("webinars").insert({ title: input.title, title_ta: input.titleTa || null, details: input.details || null, starts_at: input.startsAt || null, link: input.link || null, image_url: input.imageUrl || null }).select("id").single();
    if (error || !data) throw new HttpError(400, "Could not save.");
    return data.id as string;
  }
  if (name === "signals") {
    if (body.tier === "") delete body.tier;
    if (body.direction === "") body.direction = null;
    const input = z.object({ tier: z.enum(["free", "vip", "vvip"]).optional(), pair: z.string().min(1).max(40), direction: z.enum(["BUY", "SELL"]).optional().nullable(), entry: z.string().max(40).optional().nullable(), sl: z.string().max(40).optional().nullable(), tp: z.string().max(40).optional().nullable(), note: z.string().max(600).optional().nullable() }).parse(body);
    const { data, error } = await db.from("signals").insert({ tier: input.tier || "free", pair: input.pair, direction: input.direction || null, entry: input.entry || null, sl: input.sl || null, tp: input.tp || null, note: input.note || null }).select("id").single();
    if (error || !data) throw new HttpError(400, "Could not save.");
    return data.id as string;
  }
  if (name === "announcements") {
    const input = z.object({
      title: z.string().min(1).max(200),
      body: z.string().max(4000).optional().nullable(),
      imageUrl: z.string().max(500).optional().nullable(),
      audience: z.enum(["anyone", "smc", "vip", "vvip"]).optional()
    }).parse(body);

    const { data, error } = await db.from("announcements").insert({
      title: input.title,
      body: input.body || null,
      image_url: input.imageUrl || null,
      audience: input.audience || "anyone"
    }).select("id").single();
    
    if (error || !data) throw new HttpError(400, "Could not save.");
    return data.id as string;
}

  if (name === "coupons") {
    const input = z.object({ code: z.string().trim().min(2).max(30), percent: z.number().int().min(1).max(100), expiresAt: stamp, active: z.boolean().optional() }).parse(body);
    const { data, error } = await db.from("coupons").insert({ code: input.code.toUpperCase(), percent: input.percent, expires_at: input.expiresAt || null, active: input.active ?? true }).select("id").single();
    if (error) throw new HttpError(error.code === "23505" ? 409 : 400, error.code === "23505" ? "Already exists." : "Could not save.");
    return data!.id as string;
  }
  if (name === "reviews") {
    const input = z.object({ name: z.string().min(1).max(80), rating: z.number().int().min(1).max(5), text: z.string().min(1).max(600), approved: z.boolean().optional() }).parse(body);
    const { data, error } = await db.from("reviews").insert({ name: input.name, rating: input.rating, text: input.text, approved: input.approved ?? false }).select("id").single();
    if (error || !data) throw new HttpError(400, "Could not save.");
    return data.id as string;
  }
  throw new HttpError(404, "Not found.");
}

async function adminUpdate(req: Request, params: Record<string, string>) {
  await requireStaffUser();

  const id = idOf(params.id);
  const body = await readJson(req);

  if (params.n === "payments") {
    z.object({
      status: z.literal("rejected"),
    }).parse(body);

    const { data } = await adminDb()
      .from("payments")
      .update({ status: "rejected" })
      .eq("id", id)
      .eq("status", "pending")
      .select("*")
      .maybeSingle();

    if (!data) {
      throw new HttpError(409, "Payment is not pending.");
    }

    return json(shapePayment(data));
  }

  if (params.n === "courses") {

    const keys = Object.keys(body).filter(k => !META.has(k));

    if (keys.length === 1 && keys[0] === "lessons") {

      const lessons = z.array(lessonInput).max(500).parse(body.lessons);

      const { error } = await adminDb().rpc("replace_lessons", {
        p_course: id,
        p_lessons: lessons,
      });

      if (error) {
        console.error(error);
        throw new HttpError(400, error.message);
      }

    } else {

      const input = z.object({
        ...Object.fromEntries(
          Object.entries(courseFields).map(([k, v]) => [
            k,
            (v as z.ZodTypeAny).optional(),
          ])
        ),
        lessons: z.array(z.unknown()).optional(),
      }).parse(body);

      const patch = coursePatch(input);

      if (Object.keys(patch).length) {

        const { data, error } = await adminDb()
          .from("courses")
          .update(patch)
          .eq("id", id)
          .select("id")
          .maybeSingle();

        if (error || !data) {
          throw new HttpError(404, "Not found.");
        }
      }
    }

    const row = await loadCourse(id);

    if (!row) {
      throw new HttpError(404, "Not found.");
    }

    return json(shapeCourse(row, true));
  }

  await updateSimple(params.n, id, body);

  const rows = await listCollection(params.n);

  return json(
    rows.find((r: any) => r._id === id) || { ok: true }
  );
}
async function updateSimple(name: string, id: string, body: any) {
  const db = adminDb();
  let error: { message: string; code?: string } | null = null;
  let updated = false;
  if (name === "faqs") {
    const input = z.object({ q: z.string().min(1).max(400).optional(), a: z.string().min(1).max(4000).optional(), qTa: z.string().max(400).optional().nullable(), aTa: z.string().max(4000).optional().nullable(), order: z.number().int().optional().nullable() }).parse(body);
    const patch: any = {};
    if (input.q !== undefined) patch.q = input.q;
    if (input.a !== undefined) patch.a = input.a;
    if (input.qTa !== undefined) patch.q_ta = input.qTa || null;
    if (input.aTa !== undefined) patch.a_ta = input.aTa || null;
    if (input.order !== undefined) patch.sort_order = input.order;
    const res = await db.from("faqs").update(patch).eq("id", id).select("id").maybeSingle();
    error = res.error;
    updated = !!res.data;
  } else if (name === "webinars") {
    const input = z.object({ title: z.string().min(1).max(200).optional(), titleTa: z.string().max(200).optional().nullable(), details: z.string().max(4000).optional().nullable(), startsAt: stamp, link: z.string().max(500).optional().nullable(), imageUrl: z.string().max(500).optional().nullable() }).parse(body);
    const patch: any = {};
    if (input.title !== undefined) patch.title = input.title;
    if (input.titleTa !== undefined) patch.title_ta = input.titleTa || null;
    if (input.details !== undefined) patch.details = input.details || null;
    if (input.startsAt !== undefined) patch.starts_at = input.startsAt || null;
    if (input.link !== undefined) patch.link = input.link || null;
    if (input.imageUrl !== undefined) patch.image_url = input.imageUrl || null;
    const res = await db.from("webinars").update(patch).eq("id", id).select("id").maybeSingle();
    error = res.error;
    updated = !!res.data;
  } else if (name === "signals") {
    if (body.tier === "") delete body.tier;
    if (body.direction === "") body.direction = null;
    const input = z.object({ tier: z.enum(["free", "vip", "vvip"]).optional(), pair: z.string().min(1).max(40).optional(), direction: z.enum(["BUY", "SELL"]).optional().nullable(), entry: z.string().max(40).optional().nullable(), sl: z.string().max(40).optional().nullable(), tp: z.string().max(40).optional().nullable(), note: z.string().max(600).optional().nullable() }).parse(body);
    const patch: any = {};
    if (input.tier !== undefined) patch.tier = input.tier;
    if (input.pair !== undefined) patch.pair = input.pair;
    if (input.direction !== undefined) patch.direction = input.direction;
    if (input.entry !== undefined) patch.entry = input.entry || null;
    if (input.sl !== undefined) patch.sl = input.sl || null;
    if (input.tp !== undefined) patch.tp = input.tp || null;
    if (input.note !== undefined) patch.note = input.note || null;
    const res = await db.from("signals").update(patch).eq("id", id).select("id").maybeSingle();
    error = res.error;
    updated = !!res.data;
 } else if (name === "announcements") {
    const input = z.object({
      title: z.string().min(1).max(200).optional(),
      body: z.string().max(4000).optional().nullable(),
      imageUrl: z.string().max(500).optional().nullable(),
      audience: z.enum(["anyone", "smc", "vip", "vvip"]).optional()
    }).parse(body);

    const patch: any = {};

    if (input.title !== undefined) patch.title = input.title;
    if (input.body !== undefined) patch.body = input.body || null;
    if (input.imageUrl !== undefined) patch.image_url = input.imageUrl || null;
    if (input.audience !== undefined) patch.audience = input.audience;

    const res = await db
      .from("announcements")
      .update(patch)
      .eq("id", id)
      .select("id")
      .maybeSingle();

    error = res.error;
    updated = !!res.data;
  } else if (name === "coupons") {
    const input = z.object({ code: z.string().trim().min(2).max(30).optional(), percent: z.number().int().min(1).max(100).optional(), expiresAt: stamp, active: z.boolean().optional() }).parse(body);
    const patch: any = {};
    if (input.code !== undefined) patch.code = input.code.toUpperCase();
    if (input.percent !== undefined) patch.percent = input.percent;
    if (input.expiresAt !== undefined) patch.expires_at = input.expiresAt || null;
    if (input.active !== undefined) patch.active = input.active;
    const res = await db.from("coupons").update(patch).eq("id", id).select("id").maybeSingle();
    error = res.error;
    updated = !!res.data;
  } else if (name === "reviews") {
    const input = z.object({ name: z.string().min(1).max(80).optional(), rating: z.number().int().min(1).max(5).optional(), text: z.string().min(1).max(600).optional(), approved: z.boolean().optional() }).parse(body);
    const patch: any = {};
    if (input.name !== undefined) patch.name = input.name;
    if (input.rating !== undefined) patch.rating = input.rating;
    if (input.text !== undefined) patch.text = input.text;
    if (input.approved !== undefined) patch.approved = input.approved;
    const res = await db.from("reviews").update(patch).eq("id", id).select("id").maybeSingle();
    error = res.error;
    updated = !!res.data;
  } else throw new HttpError(404, "Not found.");
  if (error) throw new HttpError(error.code === "23505" ? 409 : 400, error.code === "23505" ? "Already exists." : "Could not save.");
  if (!updated) throw new HttpError(404, "Not found.");
}

async function adminDelete(_req: Request, params: Record<string, string>) {
  await requireStaffUser();
  if (params.n === "payments") throw new HttpError(405, "Payments are managed by verification flow.");
  const id = idOf(params.id);
  const table = ({ courses: "courses", faqs: "faqs", webinars: "webinars", signals: "signals", announcements: "announcements", coupons: "coupons", reviews: "reviews" } as Record<string, string>)[params.n];
  if (!table) throw new HttpError(404, "Not found.");
  const { error } = await adminDb().from(table).delete().eq("id", id);
  if (error) throw new HttpError(400, "Could not delete.");
  return json({ ok: true });
}

function shapeAccount(row: any) {
  return { _id: row.id, name: row.name, email: row.email, accessId: row.gth_id, role: row.role, tier: row.tier, active: row.active };
}

async function listUsers() {
  await requireStaffUser();
  const { data, error } = await adminDb().from("profiles").select("*").order("created_at", { ascending: false });
  if (error) throw new HttpError(500, "Server error.");
  return json((data || []).map(shapeAccount));
}

async function createStudent(req: Request) {
  await requireStaffUser();
  const body = z.object({ name: z.string().trim().min(2).max(60), tier: z.enum(["smc", "vip", "vvip"]) }).parse(await readJson(req));
  const { data: accessId, error } = await adminDb().rpc("next_gth_id");
  if (error || typeof accessId !== "string") throw new HttpError(500, "Could not generate an Access ID.");
  const password = crypto.randomBytes(9).toString("base64url").slice(0, 12);
  const domain = (process.env.STUDENT_EMAIL_DOMAIN || "students.gth.academy").trim().replace(/^@/, "");
  const email = `${accessId.toLowerCase()}@${domain}`;
  await upsertAuthUser({ email, password, name: body.name, role: "student", tier: body.tier, gthId: accessId, publicEmail: null });
  return json({ accessId, password, note: "Share these now. The password cannot be shown again." });
}

async function patchUser(req: Request, params: Record<string, string>) {
  const actor = await requireStaffUser();
  const id = idOf(params.id);
  const body = z.object({ tier: tier.optional(), active: z.boolean().optional() }).parse(await readJson(req));
  const { data: target } = await adminDb().from("profiles").select("*").eq("id", id).maybeSingle();
  if (!target) throw new HttpError(404, "Not found.");
  if (target.role !== "student" && actor.role !== "superadmin") throw new HttpError(403, "Super admin only.");
  if (body.active === false && target.id === actor.id) throw new HttpError(403, "You cannot deactivate your own account.");
  const patch: any = {};
  if (body.tier !== undefined) patch.tier = body.tier;
  if (body.active !== undefined) patch.active = body.active;
  const { data, error } = await adminDb().from("profiles").update(patch).eq("id", id).select("*").single();
  if (error || !data) throw new HttpError(400, "Could not save.");
  if (body.active === false) await revokeSessions(id);
  return json(shapeAccount(data));
}

async function deleteUser(_req: Request, params: Record<string, string>) {
  const actor = await requireSuperUser();
  const id = idOf(params.id);
  if (id === actor.id) throw new HttpError(403, "You cannot delete your own account.");
  const { data: target } = await adminDb().from("profiles").select("role").eq("id", id).maybeSingle();
  if (!target) throw new HttpError(404, "Not found.");
  if (target.role === "superadmin") {
    const { count } = await adminDb().from("profiles").select("id", { count: "exact", head: true }).eq("role", "superadmin");
    if ((count || 0) <= 1) throw new HttpError(400, "Cannot delete the last super admin.");
  }
  const { error } = await adminDb().auth.admin.deleteUser(id);
  if (error) throw new HttpError(400, "Could not delete.");
  return json({ ok: true });
}

async function resetPassword(_req: Request, params: Record<string, string>) {
  const actor = await requireStaffUser();
  const id = idOf(params.id);
  const { data: target } = await adminDb().from("profiles").select("role").eq("id", id).maybeSingle();
  if (!target) throw new HttpError(404, "Not found.");
  if (target.role !== "student" && actor.role !== "superadmin") throw new HttpError(403, "Super admin only.");
  const password = crypto.randomBytes(9).toString("base64url").slice(0, 12);
  const { error } = await adminDb().auth.admin.updateUserById(id, { password });
  if (error) throw new HttpError(400, "Could not reset the password.");
  await revokeSessions(id);
  return json({ password });
}

async function createStaff(req: Request) {
  await requireSuperUser();
  const body = z.object({
    name: z.string().trim().min(2).max(60),
    email: z.string().trim().email(),
    password: z.string().min(10).max(100),
    role: staffRole,
  }).parse(await readJson(req));
  await upsertAuthUser({
    email: body.email.toLowerCase(),
    password: body.password,
    name: body.name,
    role: body.role,
    tier: "free",
    publicEmail: body.email.toLowerCase(),
  });
  return json({ ok: true });
}

async function verifyPayment(_req: Request, params: Record<string, string>) {
  await requireStaffUser();
  const id = idOf(params.id);
  const { data: payment } = await adminDb().from("payments").select("*").eq("id", id).maybeSingle();
  if (!payment) throw new HttpError(404, "Not found.");
  if (payment.status !== "pending") throw new HttpError(409, "Payment is not pending.");
  const { data, error } = await adminDb().from("payments").update({ status: "verified" }).eq("id", id).eq("status", "pending").select("*").maybeSingle();
  if (error || !data) throw new HttpError(409, "Payment is not pending.");
  if (data.user_id && data.requested_tier) {
    await adminDb().from("profiles").update({ tier: data.requested_tier }).eq("id", data.user_id);
  }
  return json(shapePayment(data));
}

async function saveSettings(req: Request) {
  await requireStaffUser();
 const fields = [
  "logoUrl",
  "whatsapp",
  "email",
  "phone",
  "facebook",
  "instagram",
  "youtube",
  "telegram",
  "visionTitle",
  "visionText"
] as const;
  const body = z.object(Object.fromEntries(fields.map((key) => [key, z.string().max(300).nullable().optional()]))).parse(await readJson(req));
  const row = {
    id: 1,
    logo_url: body.logoUrl ?? null,
    whatsapp: body.whatsapp ?? null,
    email: body.email ?? null,
    phone: body.phone ?? null,
    facebook: body.facebook ?? null,
    instagram: body.instagram ?? null,
    youtube: body.youtube ?? null,
    telegram: body.telegram ?? null,
    vision_title: body.visionTitle ?? null,
    vision_text: body.visionText ?? null,
  };
  const { data, error } = await adminDb().from("settings").upsert(row).select("*").single();
  if (error || !data) throw new HttpError(400, "Could not save.");
  await adminDb().from("contacts").upsert({
    id: 1,
    whatsapp: row.whatsapp,
    email: row.email,
    phone: row.phone,
    facebook: row.facebook,
    instagram: row.instagram,
    youtube: row.youtube,
    telegram: row.telegram,
  });
  return json(shapeSettings(data));
}

async function uploadUrl(req: Request) {
  await requireStaffUser();
  const body = z.object({
    filename: z.string().min(1).max(120),
    contentType: z.string().min(1).max(100),
    size: z.number().int().positive(),
  }).parse(await readJson(req));
  return json(await createUpload(body.filename, body.contentType, body.size));
}

async function listEnrollments(req: Request) {
  await requireStaffUser();
  const userId = new URL(req.url).searchParams.get("userId");
  let query = adminDb().from("enrollments").select("*").order("created_at", { ascending: false });
  if (userId) query = query.eq("user_id", idOf(userId));
  const { data, error } = await query;
  if (error) throw new HttpError(500, "Server error.");
  return json((data || []).map((row) => ({ _id: row.id, userId: row.user_id, courseId: row.course_id, active: row.active })));
}

async function saveEnrollment(req: Request) {
  await requireStaffUser();
  const body = z.object({ userId: uuid, courseId: uuid, active: z.boolean().optional() }).parse(await readJson(req));
  const { data: course } = await adminDb().from("courses").select("id").eq("id", body.courseId).maybeSingle();
  const { data: profile } = await adminDb().from("profiles").select("id").eq("id", body.userId).maybeSingle();
  if (!course || !profile) throw new HttpError(404, "Not found.");
  const { data, error } = await adminDb().from("enrollments").upsert(
    { user_id: body.userId, course_id: body.courseId, active: body.active ?? true },
    { onConflict: "user_id,course_id" },
  ).select("*").single();
  if (error || !data) throw new HttpError(400, "Could not save.");
  return json({ _id: data.id, userId: data.user_id, courseId: data.course_id, active: data.active });
}

export async function dispatch(req: Request, params: Record<string, string>) {
  const key = `${req.method} ${params._pattern}`;
  switch (key) {
    case "POST auth/register": return register(req);
    case "POST auth/login": return login(req);
    case "POST auth/logout": return logout();
    case "GET auth/me": return me();
    case "GET public/home": return home();
    case "GET public/settings": return settings();
    case "POST public/coupons/validate": return validateCoupon(req);
    case "POST public/reviews": return submitReview(req);
    case "GET me/courses": return myCourses();
    case "GET me/courses/:id": return myCourse(req, params);
    case "GET me/media/:courseId/:lessonId/:kind": return media(req, params);
    case "POST me/progress": return saveProgress(req);
    case "GET me/signals": return mySignals();
    case "GET me/announcements": return myAnnouncements();
    case "GET me/webinars": return myWebinars();
    case "POST me/webinars/:id/register": return registerWebinar(req, params);
    case "POST me/payments": return submitPayment(req);
    case "GET admin/c/:n": return adminList(req, params);
    case "POST admin/c/:n": return adminCreate(req, params);
    case "PUT admin/c/:n/:id": return adminUpdate(req, params);
    case "DELETE admin/c/:n/:id": return adminDelete(req, params);
    case "GET admin/users": return listUsers();
    case "POST admin/users": return createStudent(req);
    case "PATCH admin/users/:id": return patchUser(req, params);
    case "DELETE admin/users/:id": return deleteUser(req, params);
    case "POST admin/users/:id/reset": return resetPassword(req, params);
    case "POST admin/staff": return createStaff(req);
    case "POST admin/payments/:id/verify": return verifyPayment(req, params);
    case "PUT admin/settings": return saveSettings(req);
    case "POST admin/upload-url": return uploadUrl(req);
    case "GET admin/enrollments": return listEnrollments(req);
    case "POST admin/enrollments": return saveEnrollment(req);
    default: return json({ error: "Not found." }, 404);
  }
}
