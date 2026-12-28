// Waits until Apple has processed an upload: node processed.mjs <build number>. Fails if Apple refuses it.
import { appendFileSync, readFileSync } from "node:fs";
import { apple, findApp } from "./api.mjs";

const number = process.argv[2];
const app = JSON.parse(readFileSync("apps/mobile/app.json", "utf8")).expo;
const { id } = await findApp(app.ios.bundleIdentifier);
const pause = Number(process.env.PAUSE_SECONDS ?? 60);
for (let i = 0; i < 60; i++) {
  if (i) await new Promise((r) => setTimeout(r, pause * 1000));
  try {
    const { data } = await apple(`/v1/builds?filter[app]=${id}&filter[version]=${encodeURIComponent(number)}&filter[preReleaseVersion.version]=${app.version}&limit=1`);
    const state = data[0]?.attributes.processingState ?? "not listed yet";
    console.log(`${new Date().toISOString().slice(11, 16)} ${state}`);
    if (state === "VALID") {
      const line = `- ✅ In TestFlight: version ${app.version}, build ${number}`;
      console.log(line);
      if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`);
      process.exit(0);
    }
    if (state === "FAILED" || state === "INVALID") {
      console.log(`::error::Apple did not accept build ${number} (${state}). The reason is in its email to the account, and in App Store Connect → TestFlight`);
      process.exit(1);
    }
  } catch (e) {
    console.log(e.message); // a passing fault of the network or of Apple: ask again
  }
}
console.log(`::error::After an hour Apple is still processing build ${number}: look in App Store Connect → TestFlight, and at Apple's emails`);
process.exit(1);
