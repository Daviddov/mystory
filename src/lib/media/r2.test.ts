/**
 * R2MediaStore against a fake S3 endpoint: request shapes, signing, listing
 * with pagination, and how missing files are reported. Nothing here talks to R2.
 */
import { describe, expect, it } from "vitest";
import { R2MediaStore, r2Config, type R2Config } from "./r2";

const CONFIG: R2Config = { accountId: "acc123", accessKeyId: "AKID", secretAccessKey: "SECRET", bucket: "media" };
const BASE = "https://acc123.r2.cloudflarestorage.com/media";

interface Call {
  method: string;
  url: string;
  headers: Headers;
  body?: Uint8Array;
}

function fakeR2(objects: Map<string, { bytes: Uint8Array; type: string }>, pageSize = 1000) {
  const calls: Call[] = [];
  const fetchImpl = (async (input: RequestInfo | URL) => {
    const request = input as Request;
    const url = new URL(request.url);
    const body = request.body ? new Uint8Array(await request.arrayBuffer()) : undefined;
    calls.push({ method: request.method, url: request.url, headers: request.headers, body });
    expect(request.headers.get("authorization")).toMatch(/^AWS4-HMAC-SHA256 Credential=AKID\//);
    if (url.searchParams.get("list-type") === "2") {
      const prefix = url.searchParams.get("prefix") ?? "";
      const keys = [...objects.keys()].filter((key) => key.startsWith(prefix)).sort();
      const start = Number(url.searchParams.get("continuation-token") ?? 0);
      const page = keys.slice(start, start + pageSize);
      const more = start + pageSize < keys.length;
      const xml =
        `<ListBucketResult>${page.map((key) => `<Contents><Key>${key.replace(/&/g, "&amp;")}</Key></Contents>`).join("")}` +
        `<IsTruncated>${more}</IsTruncated>${more ? `<NextContinuationToken>${start + pageSize}</NextContinuationToken>` : ""}</ListBucketResult>`;
      return new Response(xml, { status: 200 });
    }
    const key = decodeURIComponent(url.pathname.replace(/^\/media\//, ""));
    const found = objects.get(key);
    switch (request.method) {
      case "PUT":
        objects.set(key, { bytes: body!, type: request.headers.get("content-type") ?? "" });
        return new Response(null, { status: 200 });
      case "DELETE":
        objects.delete(key);
        return new Response(null, { status: 204 });
      case "HEAD":
        return new Response(null, { status: found ? 200 : 404 });
      default:
        if (!found) return new Response("<Error><Code>NoSuchKey</Code></Error>", { status: 404 });
        return new Response(found.bytes as BodyInit, {
          status: 200,
          headers: { "Content-Type": found.type, "Last-Modified": "Sun, 13 Dec 2026 10:00:00 GMT" },
        });
    }
  }) as typeof fetch;
  return { calls, fetchImpl };
}

describe("r2Config", () => {
  it("needs all four variables", () => {
    const env = { R2_ACCOUNT_ID: "a", R2_ACCESS_KEY_ID: "b", R2_SECRET_ACCESS_KEY: "c", R2_BUCKET: "d" };
    expect(r2Config(env)).toEqual({ accountId: "a", accessKeyId: "b", secretAccessKey: "c", bucket: "d" });
    expect(r2Config({ ...env, R2_BUCKET: " " })).toBeNull();
    expect(r2Config({})).toBeNull();
  });
});

describe("R2MediaStore", () => {
  it("uploads, downloads and deletes an object under its media path", async () => {
    const objects = new Map<string, { bytes: Uint8Array; type: string }>();
    const { calls, fetchImpl } = fakeR2(objects);
    const store = new R2MediaStore(CONFIG, fetchImpl);

    const saved = await store.put("books/bk_1/page-01.mp3", new Uint8Array([1, 2, 3]), "audio/mpeg");
    expect(saved).toEqual({ path: "books/bk_1/page-01.mp3", url: "/media/books/bk_1/page-01.mp3" });
    expect(calls[0].url).toBe(`${BASE}/books/bk_1/page-01.mp3`);
    expect(calls[0].headers.get("content-type")).toBe("audio/mpeg");
    expect(calls[0].headers.get("cache-control")).toBe("no-cache");

    const object = await store.get("books/bk_1/page-01.mp3");
    expect(object?.bytes).toEqual(new Uint8Array([1, 2, 3]));
    expect(object?.contentType).toBe("audio/mpeg");
    expect(object?.size).toBe(3);
    expect(object?.mtimeMs).toBe(Date.parse("2026-12-13T10:00:00Z"));

    await store.delete("books/bk_1/page-01.mp3");
    expect(await store.get("books/bk_1/page-01.mp3")).toBeNull();
    await expect(store.delete("books/bk_1/page-01.mp3")).resolves.toBeUndefined();
  });

  it("lists a folder across pages, sorted, and deletes it", async () => {
    const objects = new Map<string, { bytes: Uint8Array; type: string }>();
    for (const name of ["c.png", "a.png", "b.mp3", "sub/d.webp"]) objects.set(`books/bk_1/${name}`, { bytes: new Uint8Array([0]), type: "" });
    objects.set("books/bk_10/x.png", { bytes: new Uint8Array([0]), type: "" });
    const { fetchImpl } = fakeR2(objects, 2);
    const store = new R2MediaStore(CONFIG, fetchImpl);

    // "books/bk_1/" must not match "books/bk_10/".
    expect(await store.list("books/bk_1")).toEqual([
      "books/bk_1/a.png",
      "books/bk_1/b.mp3",
      "books/bk_1/c.png",
      "books/bk_1/sub/d.webp",
    ]);
    await store.deletePrefix("books/bk_1");
    expect([...objects.keys()]).toEqual(["books/bk_10/x.png"]);
  });

  it("presigns an existing object and reports a missing one as null", async () => {
    const objects = new Map([["books/bk_1/p.mp3", { bytes: new Uint8Array([9]), type: "audio/mpeg" }]]);
    const { fetchImpl } = fakeR2(objects);
    const store = new R2MediaStore(CONFIG, fetchImpl);

    const signed = new URL((await store.signedUrl("books/bk_1/p.mp3", 600))!);
    expect(signed.origin + signed.pathname).toBe(`${BASE}/books/bk_1/p.mp3`);
    expect(signed.searchParams.get("X-Amz-Expires")).toBe("600");
    expect(signed.searchParams.get("X-Amz-Algorithm")).toBe("AWS4-HMAC-SHA256");
    expect(signed.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
    expect(signed.searchParams.get("X-Amz-Credential")).toMatch(/^AKID\/\d{8}\/auto\/s3\/aws4_request$/);

    expect(await store.signedUrl("books/bk_1/missing.mp3", 600)).toBeNull();
  });

  it("rejects an unsafe path before any request", async () => {
    const { calls, fetchImpl } = fakeR2(new Map());
    const store = new R2MediaStore(CONFIG, fetchImpl);
    await expect(store.get("../secret")).rejects.toThrow();
    expect(calls).toHaveLength(0);
  });
});
