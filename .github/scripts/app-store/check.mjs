// Checks the way to the App Store and says what is left to do:
//   node check.mjs            the key, the bundle ID (registered here if it is not yet), the app's record, the push key
//                             (given to Expo here if the environment has one), TestFlight and the store page
//   node check.mjs --release  the same, and fails unless a build could be uploaded now
// Writes to the job summary. Setup: docs/APP_STORE.md.
import { appendFileSync, readFileSync } from "node:fs";
import { apple, findApp, missing } from "./api.mjs";
import { storePage } from "./page.mjs";
import { pushKey } from "./push-key.mjs";

const release = process.argv.includes("--release");
const app = JSON.parse(readFileSync("apps/mobile/app.json", "utf8")).expo;
const bundleId = app.ios.bundleIdentifier;
const say = (line) => {
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`);
};
let failed = false;
let team; // Apple's Team ID
const problem = (text) => {
  say(`- ❌ ${text}`);
  console.log(`::error::${text}`);
  failed = true;
};
const todo = (text) => (release ? problem(text) : say(`- ⏳ ${text}`));

say("### App Store check");
const none = missing();
if (none.length) problem(`Add to the production environment: ${none.join(", ")} (docs/APP_STORE.md, step 3)`);
else await store();
await push();
process.exit(failed ? 1 : 0);

async function store() {
  // Certificates are open only to a key with the Admin role, which the release needs.
  try {
    const { data } = await apple("/v1/certificates?filter[certificateType]=DISTRIBUTION,IOS_DISTRIBUTION&limit=50");
    say(`- ✅ The key works and may sign apps (${data.length} distribution certificate${data.length === 1 ? "" : "s"} in the account)`);
    // Apple allows few of them, and each release makes one for itself.
    if (data.length >= 3) todo("The account has no room for the certificate a release makes for itself: revoke one you don't use at https://developer.apple.com/account/resources/certificates/list");
  } catch (e) {
    if (e.status === 401) return problem(`Apple refuses the key: APP_STORE_KEY_ID, APP_STORE_ISSUER_ID and APP_STORE_KEY must belong to the same key, the one from step 3 (not the push key), and it must not be revoked. Apple says: ${e.message}`);
    if (e.status === 403) return problem(`The key may not sign apps: make a team key with the role Admin, and accept new agreements in App Store Connect → Business. Apple says: ${e.message}`);
    return problem(e.message);
  }

  try {
    const found = await apple(`/v1/bundleIds?filter[identifier]=${encodeURIComponent(bundleId)}&include=bundleIdCapabilities&limit=200`);
    let id = found.data.find((b) => b.attributes.identifier === bundleId);
    const isNew = !id;
    if (isNew) id = (await apple("/v1/bundleIds", { method: "POST", data: { type: "bundleIds", attributes: { identifier: bundleId, name: "Shaeen Adolt", platform: "IOS" } } })).data;
    team = id.attributes.seedId;
    const has = (id.relationships?.bundleIdCapabilities?.data ?? []).map((r) => found.included?.find((i) => i.id === r.id)?.attributes.capabilityType);
    if (!has.includes("PUSH_NOTIFICATIONS")) {
      await apple("/v1/bundleIdCapabilities", {
        method: "POST",
        data: { type: "bundleIdCapabilities", attributes: { capabilityType: "PUSH_NOTIFICATIONS", settings: [] }, relationships: { bundleId: { data: { type: "bundleIds", id: id.id } } } },
      }).catch((e) => {
        if (e.status !== 409) throw e; // it has it already
      });
    }
    say(`- ✅ Bundle ID \`${bundleId}\`: ${isNew ? "registered now" : "registered"}, with push notifications`);
  } catch (e) {
    problem(`Bundle ID ${bundleId}: ${e.message}. If another account has it, choose another in apps/mobile/app.json`);
  }

  try {
    const record = await findApp(bundleId);
    if (record) {
      say(`- ✅ App Store Connect has the app “${record.attributes.name}” (Apple ID ${record.id}, primary language ${record.attributes.primaryLocale})`);
      if (!release) {
        await testFlight(record.id).catch((e) => say(`- ⏳ TestFlight: ${e.message}`));
        await storePage(record, say);
      }
    }
    else todo(`App Store Connect has no app with the bundle ID ${bundleId} yet: create it by hand (docs/APP_STORE.md, step 5)`);
  } catch (e) {
    problem(e.message);
  }
}

/** The newest build and who may try it. Numbers only: the log is public. */
async function testFlight(id) {
  const { data, included } = await apple(`/v1/builds?filter[app]=${id}&sort=-uploadedDate&include=buildBetaDetail&limit=1`);
  if (!data.length) return say("- ⏳ TestFlight: no build yet");
  say(`- ✅ TestFlight: the newest build is ${data[0].attributes.version} (${data[0].attributes.processingState}, ${included?.find((i) => i.type === "buildBetaDetails")?.attributes.internalBuildState ?? "state unknown"})`);
  const groups = (await apple(`/v1/betaGroups?filter[app]=${id}&limit=50`)).data;
  if (!groups.length) say("- ⏳ TestFlight: no group of testers yet (docs/APP_STORE.md, step 8)");
  for (const [i, g] of groups.entries()) {
    const testers = (await apple(`/v1/betaGroups/${g.id}/betaTesters?limit=200`)).data;
    const states = Object.entries(Object.groupBy(testers, (t) => t.attributes.state ?? "state unknown")).map(([k, v]) => `${v.length} ${k}`);
    say(`- ${testers.length ? "✅" : "⏳"} TestFlight: ${g.attributes.isInternalGroup ? "internal" : "external"} group ${i + 1}${g.attributes.hasAccessToAllBuilds ? ", gets every build" : ""}: ${testers.length} testers${states.length ? ` (${states.join(", ")})` : ""}`);
  }
}

/** Notifications go through Expo, which needs a key of Apple's push service. Without one everything else works. */
async function push() {
  if (!process.env.EXPO_TOKEN) return say("- ⏳ Push notifications: not checked, EXPO_TOKEN is not set");
  try {
    const { id, isNew } = await pushKey(`@${app.owner}/${app.slug}`, bundleId, team);
    if (id) return say(`- ✅ Push notifications: Expo ${isNew ? "now has" : "has"} Apple's push key`);
    say(`- ⏳ Push notifications: Expo has no Apple push key for ${bundleId} (docs/APP_STORE.md, step 6). Without it iPhones get no notifications`);
  } catch (e) {
    say(`- ⏳ Push notifications: ${e.message}`);
    console.log(`::warning::Push notifications: ${e.message}`);
  }
}
