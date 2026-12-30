// Checks docs/app-store against App Store Connect's limits before anything is sent there.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const docs = "docs/app-store";
const LANGUAGES = ["en-US", "ru", "tr", "ar-SA"];
/** Texts only: the app has no Arabic, so the store shows the English pictures there. */
const NO_SCREENSHOTS = ["ar-SA"];
/** Characters; keywords are counted in bytes, where a Cyrillic or Arabic letter takes two. */
const LIMITS = { name: [2, 30], subtitle: [1, 30], promotional_text: [1, 170], description: [10, 4000], keywords: [2, 100], support_url: [8, 255], marketing_url: [8, 255], privacy_url: [8, 255] };
const SIZES = { "1320x2868": "6.9″", "1206x2622": "6.3″" };
const problems = [];

/** Width and height from a JPEG's frame header. */
function jpegSize(file) {
  const b = readFileSync(file);
  for (let i = 2; i < b.length; ) {
    if (b[i] !== 0xff) break;
    const marker = b[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return `${b.readUInt16BE(i + 7)}x${b.readUInt16BE(i + 5)}`;
    i += 2 + b.readUInt16BE(i + 2);
  }
  return "unknown size";
}

for (const l of LANGUAGES) {
  for (const [field, [min, max]] of Object.entries(LIMITS)) {
    const file = join(docs, "metadata", l, `${field}.txt`);
    const text = existsSync(file) ? readFileSync(file, "utf8").trim() : "";
    const n = field === "keywords" ? Buffer.byteLength(text) : [...text].length;
    if (n < min || n > max) problems.push(`${file}: ${n} ${field === "keywords" ? "bytes" : "characters"}, ${min} to ${max} allowed`);
    if (field.endsWith("_url") && !text.startsWith("https://")) problems.push(`${file}: not an https address`);
    if (field === "keywords" && /, /.test(text)) problems.push(`${file}: spaces after the commas waste the 100 bytes`);
  }
  if (NO_SCREENSHOTS.includes(l)) {
    console.log(`${l}: texts only`);
    continue;
  }
  const dir = join(docs, "screenshots", l);
  const count = {};
  for (const f of existsSync(dir) ? readdirSync(dir) : []) {
    const size = jpegSize(join(dir, f));
    if (!SIZES[size]) problems.push(`${dir}/${f}: ${size}, not a size of the App Store`);
    else count[size] = (count[size] ?? 0) + 1;
  }
  for (const [size, name] of Object.entries(SIZES)) if (!count[size] || count[size] > 10) problems.push(`${dir}: ${count[size] ?? 0} screenshots of ${name} (${size}), 1 to 10 needed`);
  console.log(`${l}: ${Object.entries(count).map(([s, n]) => `${n} × ${SIZES[s]}`).join(", ") || "no screenshots"}`);
}
const notes = readFileSync(join(docs, "review-notes.txt"), "utf8").trim();
if ([...notes].length > 4000) problems.push(`review-notes.txt: ${[...notes].length} characters, 4000 allowed`);
JSON.parse(readFileSync(join(docs, "age-rating.json"), "utf8"));

for (const p of problems) console.log(`::error::${p}`);
if (problems.length) process.exit(1);
console.log("All within Apple's limits");
