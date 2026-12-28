// Builds the iPhone app on Expo's Macs and waits for it: node expo-build.mjs <file for the build's id> <file for the .ipa>
// Needs eas-cli, EXPO_TOKEN, and signing.mjs before it. Shows the errors of the build's log when it fails.
import { execFileSync } from "node:child_process";
import { appendFileSync, writeFileSync } from "node:fs";

const [idFile, ipaFile] = process.argv.slice(2);
const eas = (...args) => {
  // What it says goes to the log as it comes; the JSON is on stdout.
  const out = execFileSync("eas", args, { cwd: "apps/mobile", encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1 << 26 });
  return JSON.parse(out);
};
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));

const [started] = eas("build", "--platform", "ios", "--profile", "production", "--non-interactive", "--no-wait", "--json");
writeFileSync(idFile, started.id);
console.log(`Build ${started.id} is with Expo: expo.dev → the project → Builds`);

let build = started;
let last = "";
let misses = 0;
while (!["FINISHED", "ERRORED", "CANCELED"].includes(build.status)) {
  await sleep(30);
  try {
    build = eas("build:view", started.id, "--json");
    misses = 0;
  } catch (e) {
    if (++misses > 10) throw e; // five minutes without an answer
    continue;
  }
  const now = `${build.status}${build.queuePosition ? `, number ${build.queuePosition} in the queue` : ""}`;
  if (now !== last) console.log(`${new Date().toISOString().slice(11, 16)} ${now}`);
  last = now;
}
if (build.status !== "FINISHED") {
  console.log(`::error::The build ended as ${build.status}: ${build.error?.message ?? "no reason given"}`);
  await showErrors(build.logFileUrls ?? build.logFiles ?? []);
  process.exit(1);
}
const res = await fetch(build.artifacts.applicationArchiveUrl ?? build.artifacts.buildUrl);
if (!res.ok) throw new Error(`The .ipa could not be downloaded (${res.status})`);
writeFileSync(ipaFile, Buffer.from(await res.arrayBuffer()));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `- ✅ Built on Expo's Macs: build ${started.id}\n`);

/** The log is a line of JSON for each line of text. */
async function showErrors(urls) {
  const lines = [];
  for (const url of urls) {
    const text = await fetch(url).then((r) => (r.ok ? r.text() : ""), () => "");
    for (const line of text.split("\n")) {
      try {
        const { msg, phase } = JSON.parse(line);
        if (msg) lines.push(`${phase ?? ""} | ${msg}`);
      } catch {}
    }
  }
  const errors = lines.filter((l) => /error[: ]|fatal|failed|\*\* /i.test(l));
  for (const l of [...errors.slice(0, 40), "…", ...lines.slice(-25)]) console.log(l.slice(0, 500));
}
