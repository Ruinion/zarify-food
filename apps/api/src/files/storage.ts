import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, NoSuchKey, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

/**
 * Where uploaded files live. Keys are `<random>.<ext>` for public pictures and `private/<random>.<ext>`
 * for documents only their owner and admins may see.
 */
export interface Storage {
  readonly kind: "disk" | "s3";
  put(key: string, data: Buffer, mime: string): Promise<void>;
  /** The file's bytes, or null if there is no such file. */
  get(key: string): Promise<Buffer | null>;
  has(key: string): Promise<boolean>;
  remove(key: string): Promise<void>;
}

/** This server's disk (UPLOAD_DIR). Right for one server, or several sharing a network disk. */
export class DiskStorage implements Storage {
  readonly kind = "disk";
  constructor(readonly dir: string) {}

  async put(key: string, data: Buffer) {
    const path = join(this.dir, key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, data, { flag: "wx" });
  }

  async get(key: string) {
    try {
      return await readFile(join(this.dir, key));
    } catch {
      return null;
    }
  }

  async has(key: string) {
    try {
      await access(join(this.dir, key));
      return true;
    } catch {
      return false;
    }
  }

  async remove(key: string) {
    await rm(join(this.dir, key), { force: true });
  }
}

/**
 * An S3-compatible bucket shared by all API servers: Amazon S3, Cloudflare R2, Yandex Object Storage,
 * MinIO and the like. The bucket stays private; the API serves the files.
 */
export class S3Storage implements Storage {
  readonly kind = "s3";
  private readonly s3: S3Client;

  constructor(
    readonly bucket: string,
    private readonly prefix: string,
    opts: { endpoint?: string; region?: string; forcePathStyle?: boolean; accessKeyId?: string; secretAccessKey?: string },
  ) {
    this.s3 = new S3Client({
      region: opts.region || "us-east-1",
      endpoint: opts.endpoint || undefined,
      forcePathStyle: opts.forcePathStyle,
      // Without keys, the AWS default chain (environment, instance role) is used.
      credentials: opts.accessKeyId && opts.secretAccessKey ? { accessKeyId: opts.accessKeyId, secretAccessKey: opts.secretAccessKey } : undefined,
      maxAttempts: 3,
    });
  }

  async put(key: string, data: Buffer, mime: string) {
    await this.s3.send(new PutObjectCommand({ Bucket: this.bucket, Key: this.prefix + key, Body: data, ContentType: mime, CacheControl: key.startsWith("private/") ? "private, no-store" : "public, max-age=31536000, immutable" }));
  }

  async get(key: string) {
    try {
      const r = await this.s3.send(new GetObjectCommand({ Bucket: this.bucket, Key: this.prefix + key }));
      return r.Body ? Buffer.from(await r.Body.transformToByteArray()) : null;
    } catch (e) {
      if (missing(e)) return null;
      throw e;
    }
  }

  async has(key: string) {
    try {
      await this.s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: this.prefix + key }));
      return true;
    } catch (e) {
      if (missing(e)) return false;
      throw e;
    }
  }

  async remove(key: string) {
    await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: this.prefix + key }));
  }
}

const missing = (e: unknown) =>
  e instanceof NoSuchKey || ["NoSuchKey", "NotFound"].includes((e as { name?: string }).name ?? "") || (e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404;

/** S3 when S3_BUCKET is set (or STORAGE=s3), else the disk. */
export function storageFromEnv(env = process.env): Storage {
  if (env.STORAGE === "s3" || (env.S3_BUCKET && env.STORAGE !== "disk")) {
    if (!env.S3_BUCKET) throw new Error("STORAGE=s3 needs S3_BUCKET");
    return new S3Storage(env.S3_BUCKET, env.S3_PREFIX ?? "", {
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      forcePathStyle: env.S3_FORCE_PATH_STYLE === "true" || env.S3_FORCE_PATH_STYLE === "1",
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    });
  }
  return new DiskStorage(resolve(env.UPLOAD_DIR ?? "uploads"));
}
