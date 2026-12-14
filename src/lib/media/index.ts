/**
 * Media storage entry point. Server only.
 *
 *   const store = await getMediaStore();
 *   const { path } = await store.put(bookMediaPath(book.id, "page-1.png"), bytes, "image/png");
 *   // save `path` in page.image, render with mediaUrl(path)
 */
import "server-only";
import { dataDir, isSupabaseConfigured } from "../config";
import { LocalMediaStore } from "./local";
import { r2Config } from "./r2";
import type { MediaStore } from "./types";

export * from "./types";
export * from "./url";
export { LocalMediaStore } from "./local";

interface MediaGlobal {
  __mystoryMedia?: { key: string; store: Promise<MediaStore> };
}

const globalRef = globalThis as unknown as MediaGlobal;

/**
 * R2 when its env vars are set (media moved there from Supabase Storage on
 * 2026-12-14), else Supabase Storage, else files under the data folder.
 */
export function getMediaStore(): Promise<MediaStore> {
  const r2 = r2Config();
  const key = r2 ? `r2:${r2.accountId}/${r2.bucket}` : isSupabaseConfigured() ? "supabase" : `local:${dataDir()}`;
  const cached = globalRef.__mystoryMedia;
  if (cached && cached.key === key) return cached.store;

  const store: Promise<MediaStore> = r2
    ? import("./r2").then((mod) => mod.createR2MediaStore())
    : isSupabaseConfigured()
      ? import("./supabase").then((mod) => mod.createSupabaseMediaStore())
      : Promise.resolve(new LocalMediaStore(dataDir()));
  globalRef.__mystoryMedia = { key, store };
  store.catch(() => {
    if (globalRef.__mystoryMedia?.store === store) globalRef.__mystoryMedia = undefined;
  });
  return store;
}
