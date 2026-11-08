const BASE = "/api";

export async function api<T = any>(path: string, opts: { method?: string; body?: any; headers?: Record<string, string> } = {}): Promise<T> {
  const method = opts.method || "GET";
  const headers: Record<string, string> = { ...(opts.headers || {}) };
  if (method !== "GET") headers["Content-Type"] = headers["Content-Type"] || "application/json";
  if (method !== "GET") headers["X-GTH"] = headers["X-GTH"] || "1";
  const r = await fetch(BASE + path, {
    method,
    credentials: "include",
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Something went wrong.");
  return d;
}

// Browser -> private bucket directly (signed URL from our API)
export async function uploadFile(file: File) {
  const { key, uploadUrl, publicUrl } = await api("/admin/upload-url", { method: "POST", body: { filename: file.name, contentType: file.type, size: file.size } });
  const r = await fetch(uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
  if (!r.ok) throw new Error("Upload failed.");
  return { key, publicUrl };
}

export const finalPrice = (c: any) => {
  const live = c.discountPercent > 0 && (!c.offerEndsAt || new Date(c.offerEndsAt) > new Date());
  return live ? Math.round(c.price * (1 - c.discountPercent / 100)) : c.price;
};
