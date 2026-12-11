import { Injectable } from "@nestjs/common";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Request } from "express";
import sharp from "sharp";
import { bad } from "../common/http";
import { type Storage, storageFromEnv } from "./storage";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
/** Longest side of a stored picture, in pixels. */
export const MAX_IMAGE_SIDE = 1600;
/** Refuse images with more pixels than this before decoding them (a small file can unpack to gigabytes). */
const MAX_INPUT_PIXELS = 50_000_000;
/** How long a link to a private file works. */
export const PRIVATE_LINK_SEC = 15 * 60;

const TYPES = [
  { ext: "jpg", mime: "image/jpeg", is: (b: Buffer) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: "png", mime: "image/png", is: (b: Buffer) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { ext: "webp", mime: "image/webp", is: (b: Buffer) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP" },
] as const;

export const FILE_NAME = /^[a-f0-9]{32}\.(jpg|png|webp)$/;
const PRIVATE = "private/";

/** The API's public address, for links in answers: PUBLIC_API_URL, else the address the request came to. */
export function publicBase(req: Request): string {
  return process.env.PUBLIC_API_URL ?? `${req.protocol}://${req.get("host")}`;
}

/**
 * Uploaded pictures: menu photos, venue covers and chat photos (public, at /v1/files/<name>), and courier
 * documents (private: only through a signed link that works PRIVATE_LINK_SEC, given to the courier and admins).
 * Names are random; the file type is taken from its bytes. Every picture is re-encoded: turned upright, scaled to
 * MAX_IMAGE_SIDE at most, and stripped of metadata (EXIF can hold where and when a photo was taken).
 * Files live on this server's disk (UPLOAD_DIR) or, with several API servers, in an S3-compatible bucket
 * (S3_BUCKET): see storage.ts.
 */
@Injectable()
export class FilesService {
  readonly storage: Storage = storageFromEnv();
  private readonly secret = process.env.FILES_SIGNING_SECRET ?? process.env.JWT_SECRET ?? "dev-only-change-me";

  /** Store a picture; answers its name (public) or its key (`private/<name>`). */
  async saveImage(data: Buffer, opts: { private?: boolean } = {}): Promise<string> {
    if (data.length > MAX_UPLOAD_BYTES) throw bad("file_too_large", { maxBytes: MAX_UPLOAD_BYTES });
    const type = TYPES.find((t) => t.is(data));
    if (!type) throw bad("file_type_not_allowed", { allowed: TYPES.map((t) => t.mime) });
    const clean = await this.process(data, type.ext);
    const name = `${randomBytes(16).toString("hex")}.${type.ext}`;
    const key = opts.private ? PRIVATE + name : name;
    await this.storage.put(key, clean, type.mime);
    return key;
  }

  private async process(data: Buffer, ext: (typeof TYPES)[number]["ext"]): Promise<Buffer> {
    try {
      const img = sharp(data, { limitInputPixels: MAX_INPUT_PIXELS })
        .rotate()
        .resize({ width: MAX_IMAGE_SIDE, height: MAX_IMAGE_SIDE, fit: "inside", withoutEnlargement: true });
      if (ext === "jpg") return await img.jpeg({ quality: 82, mozjpeg: true }).toBuffer();
      if (ext === "png") return await img.png({ compressionLevel: 9 }).toBuffer();
      return await img.webp({ quality: 82 }).toBuffer();
    } catch {
      // Not decodable (corrupt, truncated or too many pixels) despite a valid signature.
      throw bad("file_type_not_allowed", { allowed: TYPES.map((t) => t.mime) });
    }
  }

  /** Whether a public picture of this name exists (chat messages may only point at uploaded ones). */
  async exists(name: string): Promise<boolean> {
    return FILE_NAME.test(name) && (await this.storage.has(name));
  }

  /** A public picture, or a private file by its key. */
  async read(key: string): Promise<{ data: Buffer; mime: string } | null> {
    const name = key.startsWith(PRIVATE) ? key.slice(PRIVATE.length) : key;
    if (!FILE_NAME.test(name)) return null;
    const type = TYPES.find((t) => t.ext === name.split(".").pop())!;
    const data = await this.storage.get(key);
    return data ? { data, mime: type.mime } : null;
  }

  async remove(key: string) {
    const name = key.startsWith(PRIVATE) ? key.slice(PRIVATE.length) : key;
    if (FILE_NAME.test(name)) await this.storage.remove(key).catch(() => undefined);
  }

  /** A link to a private file that works for PRIVATE_LINK_SEC. */
  signedUrl(base: string, key: string, now = Date.now()): string {
    const name = key.slice(PRIVATE.length);
    const exp = Math.floor(now / 1000) + PRIVATE_LINK_SEC;
    return `${base}/v1/files/private/${name}?exp=${exp}&sig=${this.sign(name, exp)}`;
  }

  /** Whether a private file's link is genuine and still valid. */
  verify(name: string, exp: string, sig: string, now = Date.now()): boolean {
    const e = Number(exp);
    if (!FILE_NAME.test(name) || !Number.isInteger(e) || e * 1000 < now) return false;
    const want = Buffer.from(this.sign(name, e));
    const got = Buffer.from(String(sig));
    return want.length === got.length && timingSafeEqual(want, got);
  }

  private sign(name: string, exp: number) {
    return createHmac("sha256", this.secret).update(`${PRIVATE}${name}:${exp}`).digest("base64url");
  }
}
