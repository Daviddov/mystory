/**
 * R2MediaStore: media files in one private Cloudflare R2 bucket, through R2's
 * S3-compatible API. Chosen by getMediaStore() whenever the R2 env vars are set
 * (see r2Config()); the database stays in Supabase.
 *
 * WHY R2. The free Supabase plan allows 1 GB of storage and 5 GB of egress a
 * month, and the books' audio and video clips outgrew both. R2's free tier is
 * 10 GB of storage, and R2 charges nothing for egress.
 *
 * A media path is the object key as is ("books/<bookId>/page-01.mp3"). Unlike
 * the Supabase store there is a single bucket; nothing depends on the old
 * split by file type.
 *
 * The bucket is PRIVATE. Browsers ask the site's own /media route, which
 * checks who may see the file and then redirects to a presigned URL from
 * signedUrl(). Uploads and signing use an R2 API token scoped to the bucket.
 */
import { AwsClient } from "aws4fetch";
import type { MediaObject, MediaStore } from "./types";
import { contentTypeForPath, mediaUrl, normalizeMediaPath } from "./url";

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

/** Reads the R2 settings from the environment; null unless all four are set. */
export function r2Config(env: Record<string, string | undefined> = process.env): R2Config | null {
  const value = (name: string) => env[name]?.trim() || undefined;
  const accountId = value("R2_ACCOUNT_ID");
  const accessKeyId = value("R2_ACCESS_KEY_ID");
  const secretAccessKey = value("R2_SECRET_ACCESS_KEY");
  const bucket = value("R2_BUCKET");
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) return null;
  return { accountId, accessKeyId, secretAccessKey, bucket };
}

const DELETE_CONCURRENCY = 8;

/** Percent-encodes each segment of a key, keeping the slashes (S3 path style). */
function encodeKey(key: string): string {
  return key.split("/").map(encodeURIComponent).join("/");
}

function xmlValues(xml: string, tag: string): string[] {
  const found: string[] = [];
  const pattern = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "g");
  for (let match = pattern.exec(xml); match; match = pattern.exec(xml)) found.push(decodeXml(match[1]));
  return found;
}

function decodeXml(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

export class R2MediaStore implements MediaStore {
  readonly kind = "r2" as const;
  private readonly client: AwsClient;
  private readonly bucketUrl: string;

  constructor(
    config: R2Config,
    private readonly fetchImpl: typeof fetch = (input, init) => fetch(input, init),
  ) {
    this.client = new AwsClient({
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      service: "s3",
      region: "auto",
    });
    this.bucketUrl = `https://${config.accountId}.r2.cloudflarestorage.com/${encodeURIComponent(config.bucket)}`;
  }

  private objectUrl(key: string): string {
    return `${this.bucketUrl}/${encodeKey(key)}`;
  }

  private async send(url: string, init: RequestInit = {}): Promise<Response> {
    const signed = await this.client.sign(url, init);
    return this.fetchImpl(signed);
  }

  async put(mediaPath: string, bytes: Uint8Array, contentType: string) {
    const normalized = normalizeMediaPath(mediaPath);
    const response = await this.send(this.objectUrl(normalized), {
      method: "PUT",
      body: bytes as BodyInit,
      headers: {
        "Content-Type": contentType || contentTypeForPath(normalized),
        // Files are replaced in place (a re-recorded page keeps its name), so
        // browsers must revalidate instead of replaying a stale copy.
        "Cache-Control": "no-cache",
      },
    });
    if (!response.ok) throw new Error(`[r2] upload ${normalized}: HTTP ${response.status}`);
    return { path: normalized, url: this.url(normalized) };
  }

  async get(mediaPath: string): Promise<MediaObject | null> {
    const normalized = normalizeMediaPath(mediaPath);
    const response = await this.send(this.objectUrl(normalized));
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`[r2] download ${normalized}: HTTP ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    const modified = response.headers.get("last-modified");
    return {
      bytes,
      contentType: response.headers.get("content-type") || contentTypeForPath(normalized),
      size: bytes.byteLength,
      mtimeMs: modified ? Date.parse(modified) || undefined : undefined,
    };
  }

  async delete(mediaPath: string): Promise<void> {
    const normalized = normalizeMediaPath(mediaPath);
    const response = await this.send(this.objectUrl(normalized), { method: "DELETE" });
    // S3 answers 204 whether or not the object existed.
    if (!response.ok && response.status !== 404) throw new Error(`[r2] delete ${normalized}: HTTP ${response.status}`);
  }

  async deletePrefix(prefix: string): Promise<void> {
    const keys = await this.list(prefix);
    for (let i = 0; i < keys.length; i += DELETE_CONCURRENCY) {
      await Promise.all(keys.slice(i, i + DELETE_CONCURRENCY).map((key) => this.delete(key)));
    }
  }

  /** Every key under the folder "<prefix>/", sorted. */
  async list(prefix: string): Promise<string[]> {
    const folder = `${normalizeMediaPath(prefix)}/`;
    const found: string[] = [];
    let token: string | undefined;
    do {
      const query = new URLSearchParams({ "list-type": "2", prefix: folder, "max-keys": "1000" });
      if (token) query.set("continuation-token", token);
      const response = await this.send(`${this.bucketUrl}?${query}`);
      if (!response.ok) throw new Error(`[r2] list ${folder}: HTTP ${response.status}`);
      const xml = await response.text();
      found.push(...xmlValues(xml, "Key"));
      token = xmlValues(xml, "IsTruncated")[0] === "true" ? xmlValues(xml, "NextContinuationToken")[0] : undefined;
    } while (token);
    return found.sort();
  }

  /** Size in bytes of a stored file, or null when it does not exist. */
  async size(mediaPath: string): Promise<number | null> {
    const normalized = normalizeMediaPath(mediaPath);
    const head = await this.send(this.objectUrl(normalized), { method: "HEAD" });
    if (head.status === 404) return null;
    if (!head.ok) throw new Error(`[r2] head ${normalized}: HTTP ${head.status}`);
    return Number(head.headers.get("content-length"));
  }

  /** The site's own /media route: it authorises the request, then redirects to a presigned URL. */
  url(mediaPath: string): string {
    return mediaUrl(normalizeMediaPath(mediaPath));
  }

  /**
   * A presigned GET URL that stops working after `expiresInSeconds`. Call it
   * only for a request that was already authorised. Null when the file is
   * missing (checked with a HEAD request, like the Supabase store's signing).
   */
  async signedUrl(mediaPath: string, expiresInSeconds: number): Promise<string | null> {
    const normalized = normalizeMediaPath(mediaPath);
    const head = await this.send(this.objectUrl(normalized), { method: "HEAD" });
    if (head.status === 404) return null;
    if (!head.ok) throw new Error(`[r2] sign ${normalized}: HTTP ${head.status}`);
    const expires = Math.max(1, Math.min(7 * 24 * 3600, Math.round(expiresInSeconds)));
    const signed = await this.client.sign(`${this.objectUrl(normalized)}?X-Amz-Expires=${expires}`, {
      method: "GET",
      aws: { signQuery: true },
    });
    return signed.url;
  }
}

export function createR2MediaStore(): MediaStore {
  const config = r2Config();
  if (!config) throw new Error("R2 is not configured.");
  return new R2MediaStore(config);
}
