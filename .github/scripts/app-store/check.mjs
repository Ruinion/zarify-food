// Checks the way to the App Store and says what is left to do:
//   node check.mjs            the key, the bundle ID (registered here if it is not yet), the app's record, the push key
//   node check.mjs --release  the same, and fails unless a build could be uploaded now
// Writes to the job summary. Setup: docs/APP_STORE.md.
import { appendFileSync, readFileSync } from "node:fs";
import { apple, findApp, missing } from "./api.mjs";

const release = process.argv.includes("--release");
const app = JSON.parse(readFileSync("apps/mobile/app.json", "utf8")).expo;
const bundleId = app.ios.bundleIdentifier;
const say = (line) => {
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`);
};
let failed = false;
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
    if (e.status === 401) return problem(`Apple refuses the key: check APP_STORE_KEY_ID and APP_STORE_ISSUER_ID, and that the key is not revoked. Apple says: ${e.message}`);
    if (e.status === 403) return problem(`The key may not sign apps: make a team key with the role Admin, and accept new agreements in App Store Connect → Business. Apple says: ${e.message}`);
    return problem(e.message);
  }

  try {
    const found = await apple(`/v1/bundleIds?filter[identifier]=${encodeURIComponent(bundleId)}&include=bundleIdCapabilities&limit=200`);
    let id = found.data.find((b) => b.attributes.identifier === bundleId);
    const isNew = !id;
    if (isNew) id = (await apple("/v1/bundleIds", { method: "POST", data: { type: "bundleIds", attributes: { identifier: bundleId, name: "Shaeen Adolt", platform: "IOS" } } })).data;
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
    if (record) say(`- ✅ App Store Connect has the app “${record.attributes.name}” (Apple ID ${record.id}, primary language ${record.attributes.primaryLocale})`);
    else todo(`App Store Connect has no app with the bundle ID ${bundleId} yet: create it by hand (docs/APP_STORE.md, step 5)`);
  } catch (e) {
    problem(e.message);
  }
}

/** Notifications go through Expo, which needs a key of Apple's push service. Without one everything else works. */
async function push() {
  if (!process.env.EXPO_TOKEN) return say("- ⏳ Push notifications: not checked, EXPO_TOKEN is not set");
  const query = "query($name: String!) { app { byFullName(fullName: $name) { iosAppCredentials { appleAppIdentifier { bundleIdentifier } pushKey { keyIdentifier } } } } }";
  try {
    const res = await fetch("https://api.expo.dev/graphql", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.EXPO_TOKEN}` },
      body: JSON.stringify({ query, variables: { name: `@${app.owner}/${app.slug}` } }),
    });
    const json = await res.json();
    if (!json.data) throw new Error(json.errors?.[0]?.message ?? String(res.status));
    const key = json.data.app.byFullName.iosAppCredentials.find((c) => c.appleAppIdentifier.bundleIdentifier === bundleId)?.pushKey;
    say(key ? `- ✅ Push notifications: Expo has Apple's push key ${key.keyIdentifier}` : `- ⏳ Push notifications: Expo has no Apple push key for ${bundleId} (docs/APP_STORE.md, step 6). Without it iPhones get no notifications`);
  } catch (e) {
    say(`- ⏳ Push notifications: Expo could not be asked (${e.message})`);
  }
}
