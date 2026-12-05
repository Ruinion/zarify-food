import { Injectable } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { bad } from "../common/http";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
/** Longest side of a stored picture, in pixels. */
export const MAX_IMAGE_SIDE = 1600;
/** Refuse images with more pixels than this before decoding them (a small file can unpack to gigabytes). */
const MAX_INPUT_PIXELS = 50_000_000;

const TYPES = [
  { ext: "jpg", mime: "image/jpeg", is: (b: Buffer) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: "png", mime: "image/png", is: (b: Buffer) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { ext: "webp", mime: "image/webp", is: (b: Buffer) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP" },
] as const;

export const FILE_NAME = /^[a-f0-9]{32}\.(jpg|png|webp)$/;

/**
 * Uploaded pictures (menu photos, venue covers, chat photos), kept on local disk under UPLOAD_DIR (default ./uploads)
 * and served by the API at /v1/files/<name>. Names are random; the file type is taken from its bytes.
 * Every picture is re-encoded: turned upright, scaled to MAX_IMAGE_SIDE at most, and stripped of metadata
 * (EXIF can hold where and when a photo was taken).
 * For several API servers, put UPLOAD_DIR on shared storage or swap this for S3-compatible storage.
 */
@Injectable()
export class FilesService {
  readonly dir = resolve(process.env.UPLOAD_DIR ?? "uploads");

  async saveImage(data: Buffer): Promise<string> {
    if (data.length > MAX_UPLOAD_BYTES) throw bad("file_too_large", { maxBytes: MAX_UPLOAD_BYTES });
    const type = TYPES.find((t) => t.is(data));
    if (!type) throw bad("file_type_not_allowed", { allowed: TYPES.map((t) => t.mime) });
    const clean = await this.process(data, type.ext);
    await mkdir(this.dir, { recursive: true });
    const name = `${randomBytes(16).toString("hex")}.${type.ext}`;
    await writeFile(join(this.dir, name), clean, { flag: "wx" });
    return name;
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

  async exists(name: string): Promise<boolean> {
    if (!FILE_NAME.test(name)) return false;
    try {
      await access(join(this.dir, name));
      return true;
    } catch {
      return false;
    }
  }

  async read(name: string): Promise<{ data: Buffer; mime: string } | null> {
    if (!FILE_NAME.test(name)) return null;
    const ext = name.split(".").pop();
    const type = TYPES.find((t) => t.ext === ext)!;
    try {
      return { data: await readFile(join(this.dir, name)), mime: type.mime };
    } catch {
      return null;
    }
  }
}
