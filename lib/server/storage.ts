import "server-only";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { HttpError } from "./http";
import { adminDb } from "./supabase";

const IMAGE_LIMIT = 5 * 1024 * 1024;
const PDF_LIMIT = 20 * 1024 * 1024;
const VIDEO_LIMIT = 2 * 1024 * 1024 * 1024;

const TYPES: Record<string, "video" | "pdf" | "public"> = {
  "video/mp4": "video",
  "video/webm": "video",
  "application/pdf": "pdf",
  "image/png": "public",
  "image/jpeg": "public",
  "image/webp": "public",
};

function r2() {
  const accountId = process.env.R2_ACCOUNT_ID?.trim() || "";
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim() || "";
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim() || "";
  const bucket = process.env.R2_BUCKET_NAME?.trim() || "";
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    console.error("Missing R2 env for private video storage.");
    throw new HttpError(500, "Video storage is not configured.");
  }
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
  return { client, bucket };
}

export async function signVideoGet(key: string) {
  if (!key.startsWith("video/") || key.includes("..")) throw new HttpError(404, "Not found.");
  const { client, bucket } = r2();
  const url = await getSignedUrl(
    client,
    new GetObjectCommand({ Bucket: bucket, Key: key, ResponseContentDisposition: "inline" }),
    { expiresIn: 300 },
  );
  return url;
}

export async function signPdfGet(key: string) {
  if (!key.startsWith("pdf/") || key.includes("..")) throw new HttpError(404, "Not found.");
  const { data, error } = await adminDb().storage.from("documents").createSignedUrl(key, 300);
  if (error || !data?.signedUrl) {
    console.error(error?.message || "Could not sign PDF.");
    throw new HttpError(500, "Could not open this file.");
  }
  return data.signedUrl;
}

export async function createUpload(filename: string, contentType: string, size: number) {
  const folder = TYPES[contentType];
  if (!folder) throw new HttpError(400, "File type not allowed.");
  const cap = folder === "video" ? VIDEO_LIMIT : folder === "pdf" ? PDF_LIMIT : IMAGE_LIMIT;
  if (!Number.isFinite(size) || size <= 0 || size > cap) throw new HttpError(400, "File is too large.");
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
  const key = `${folder}/${crypto.randomUUID()}-${safe}`;

  if (folder === "video") {
    const { client, bucket } = r2();
    const uploadUrl = await getSignedUrl(
      client,
      new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType, ContentLength: size }),
      { expiresIn: 600 },
    );
    return { key, uploadUrl };
  }

  const bucket = folder === "pdf" ? "documents" : "images";
  const { data, error } = await adminDb().storage.from(bucket).createSignedUploadUrl(key);
  if (error || !data?.signedUrl) {
    console.error(error?.message || "Could not sign upload.");
    throw new HttpError(500, "Could not start the upload.");
  }
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const publicUrl = folder === "public" && supabaseUrl
    ? `${supabaseUrl}/storage/v1/object/public/images/${key}`
    : undefined;
  return { key, uploadUrl: data.signedUrl, publicUrl };
}
