"use client";
// D183: upload dengan PROGRESS. fetch() tidak menyediakan event progress
// upload (hanya download stream) — XHR upload.onprogress satu-satunya
// jalur bawaan browser. Dipakai ChatView (lampiran composer) + FileTab
// (upload dokumen) supaya file besar (mis. .glb 31 MB) terlihat statusnya,
// bukan "diam tanpa umpan balik".
import { apiUrl, getAuthToken } from "./api";

export interface UploadScope {
  /** D89: scope upload — session (lampiran chat) atau project (Files). */
  session?: string;
  project?: string;
  /** D92: mode image (canvas design assets) — ekstensi gambar saja. */
  kind?: "image";
}

/** Query string murni (diuji unit tanpa XHR). */
export function buildUploadQuery(name: string, scope: UploadScope): string {
  const q = new URLSearchParams({ name });
  if (scope.session) q.set("session", scope.session);
  if (scope.project) q.set("project", scope.project);
  if (scope.kind) q.set("kind", scope.kind);
  return q.toString();
}

/** Map respons API (400/413) ke pesan English singkat yang bisa ditampilkan
 *  user. Fastify 413 body: { statusCode, error, message } — bukan { error }
 *  bentuk route, jadi 413 dipetakan eksplisit supaya tidak tampil
 *  "Payload Too Large" teknis tanpa konteks limit. */
export function mapUploadError(status: number, body: { error?: string; message?: string }): string {
  if (status === 413) return "file too large (max 64 MB)";
  return body.error ?? body.message ?? "upload failed";
}

export interface UploadResult {
  path: string;
}

/** POST /api/uploads via XHR + progress. */
export function uploadFile(opts: {
  name: string;
  data: ArrayBuffer;
  scope: UploadScope;
  onProgress?: (loaded: number, total: number) => void;
}): Promise<UploadResult> {
  return new Promise<UploadResult>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", apiUrl(`/api/uploads?${buildUploadQuery(opts.name, opts.scope)}`));
    const token = getAuthToken();
    if (token) xhr.setRequestHeader("authorization", `Bearer ${token}`);
    xhr.responseType = "text";
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) opts.onProgress?.(e.loaded, e.total);
    };
    xhr.onload = () => {
      let body: { path?: string; error?: string; message?: string } = {};
      try {
        body = JSON.parse(xhr.responseText) as typeof body;
      } catch {
        /* body non-JSON → fallback pesan generik */
      }
      if (xhr.status >= 200 && xhr.status < 300 && body.path) {
        resolve({ path: body.path });
      } else {
        reject(new Error(mapUploadError(xhr.status, body)));
      }
    };
    xhr.onerror = () => reject(new Error("network error"));
    xhr.onabort = () => reject(new Error("upload cancelled"));
    xhr.send(opts.data);
  });
}
