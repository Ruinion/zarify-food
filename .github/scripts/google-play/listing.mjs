// Puts the store listing from docs/google-play into Google Play: name, short and full description, icon, feature
// graphic and phone screenshots for each language, plus the contact email and website.
//   node listing.mjs <package> [--dry-run]
// --dry-run only reads and checks the files. Google takes the changes as one edit: all of them or none, except
// that a language Google doesn't offer for listings is skipped and named in the summary.
import { appendFileSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { call, signIn, upload } from "./api.mjs";

const ROOT = new URL("../../../", import.meta.url).pathname;
const DOCS = join(ROOT, "docs/google-play");
/** Our language → Google Play's listing language. The first one is the listing's default language. */
const LANGUAGES = { en: "en-US", ru: "ru-RU", fa: "fa", uz: "uz" };
const CONTACT = { contactEmail: process.env.SUPPORT_EMAIL || "zashrafi@bk.ru", contactWebsite: process.env.WEB_URL || "https://shaeen-adolt.online" };

const [pkg, flag] = process.argv.slice(2);
const dryRun = flag === "--dry-run";
const out = [];
const say = (s) => {
  console.log(s);
  out.push(s);
};
const finish = (ok) => {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${out.join("\n")}\n`);
  process.exit(ok ? 0 : 1);
};

/** The three texts of listing/<lang>.md: the sections under its first three "## " headings, in order. */
function readTexts(lang) {
  const md = readFileSync(join(DOCS, "listing", `${lang}.md`), "utf8");
  const [title, shortDescription, fullDescription] = md.split(/^## .*$/m).slice(1, 4).map((s) => s.trim());
  const problems = [];
  if (!title || title.length > 30) problems.push(`name is ${title?.length ?? 0} characters (1–30)`);
  if (!shortDescription || shortDescription.length > 80) problems.push(`short description is ${shortDescription?.length ?? 0} characters (1–80)`);
  if (!fullDescription || fullDescription.length > 4000) problems.push(`full description is ${fullDescription?.length ?? 0} characters (1–4000)`);
  return { texts: { title, shortDescription, fullDescription }, problems };
}

/** The images of one language: the icon, its feature graphic and 2–8 phone screenshots, in file name order. */
function readImages(lang) {
  const shots = join(DOCS, "screenshots", lang);
  const images = {
    icon: [join(DOCS, "graphics/icon-512.png")],
    featureGraphic: [join(DOCS, `graphics/feature-graphic-${lang}.jpg`)],
    phoneScreenshots: existsSync(shots) ? readdirSync(shots).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort().map((f) => join(shots, f)) : [],
  };
  const problems = [];
  for (const [kind, files] of Object.entries(images)) for (const f of files) if (!existsSync(f)) problems.push(`${kind}: ${f.slice(ROOT.length)} is missing`);
  const n = images.phoneScreenshots.length;
  if (n < 2 || n > 8) problems.push(`${n} phone screenshots (Google Play takes 2–8)`);
  return { images, problems };
}

say(`### Store listing for \`${pkg}\`${dryRun ? " (check only)" : ""}`);
const plan = [];
for (const [lang, play] of Object.entries(LANGUAGES)) {
  const t = readTexts(lang);
  const i = readImages(lang);
  const problems = [...t.problems, ...i.problems];
  say(`- ${play}: "${t.texts.title}", ${i.images.phoneScreenshots.length} screenshots${problems.length ? ` — ${problems.join("; ")}` : ""}`);
  if (problems.length) finish(false);
  plan.push({ lang, play, ...t, ...i });
}
if (dryRun) finish(true);

const type = (f) => (f.endsWith(".png") ? "image/png" : "image/jpeg");
let g;
try {
  g = await signIn(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT ?? "");
} catch (e) {
  say(`- ${e.message}`);
  finish(false);
}
const edit = await call(g.token, "POST", `/applications/${pkg}/edits`, {});
if (edit.status === 404) {
  // Not an error of this repository: Google opens an app to its API only after its first bundle is uploaded by hand.
  say(`- Nothing uploaded: Google shows no app \`${pkg}\` yet. Create it in Play Console and upload the first bundle by hand (docs/GOOGLE_PLAY.md), then run this again.`);
  finish(true);
}
if (edit.status !== 200) {
  say(`- Google Play refused to open an edit (${edit.status}): ${edit.message}`);
  finish(false);
}
const id = edit.data.id;
const base = `/applications/${pkg}/edits/${id}`;
const fail = async (what, r) => {
  say(`- ${what}: Google answered ${r.status}: ${r.message}. Nothing was changed.`);
  await call(g.token, "DELETE", base);
  finish(false);
};

const details = await call(g.token, "PATCH", `${base}/details`, CONTACT);
if (details.status !== 200) await fail("Contact details", details);
say(`- Contact: ${CONTACT.contactEmail}, ${CONTACT.contactWebsite}`);

const skipped = [];
for (const p of plan) {
  const r = await call(g.token, "PUT", `${base}/listings/${p.play}`, { language: p.play, ...p.texts });
  if (r.status === 400 && /language/i.test(r.message)) {
    skipped.push(`${p.play} (${r.message})`);
    continue;
  }
  if (r.status !== 200) await fail(`Texts in ${p.play}`, r);
  for (const [kind, files] of Object.entries(p.images)) {
    const del = await call(g.token, "DELETE", `${base}/listings/${p.play}/${kind}`);
    if (del.status !== 200 && del.status !== 204) await fail(`Removing the old ${kind} in ${p.play}`, del);
    for (const f of files) {
      const up = await upload(g.token, `${base}/listings/${p.play}/${kind}`, readFileSync(f), type(f));
      if (up.status !== 200) await fail(`Uploading ${f.slice(ROOT.length)} as ${kind} in ${p.play}`, up);
    }
  }
  say(`- ${p.play}: texts, icon, feature graphic and ${p.images.phoneScreenshots.length} screenshots uploaded`);
}
if (skipped.length) say(`- Skipped, Google Play has no listing in: ${skipped.join("; ")}`);

// A new app's first changes can't be sent for review on their own: then they are saved for the next release.
let commit = await call(g.token, "POST", `${base}:commit`);
if (commit.status === 400 && /changesNotSentForReview/.test(commit.message)) {
  commit = await call(g.token, "POST", `${base}:commit?changesNotSentForReview=true`);
  if (commit.status === 200) say("- Saved in Play Console; it goes to Google's review with the next release you send.");
}
if (commit.status !== 200) await fail("Saving the edit", commit);
say("- Done: the store listing in Play Console now matches docs/google-play.");
finish(true);
