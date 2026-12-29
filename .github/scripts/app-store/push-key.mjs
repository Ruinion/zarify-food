// Apple's push key in Expo, which sends the notifications. Expo's website asks for signing files along with it, which a
// release makes for itself, so the key goes there from here: the production environment has it as APPLE_PUSH_KEY_ID and
// APPLE_PUSH_KEY, the text of the .p8 file (docs/APP_STORE.md, step 6). The calls are the ones eas-cli makes.
import { createPrivateKey } from "node:crypto";

const API = process.env.EXPO_API ?? "https://api.expo.dev/graphql";

async function expo(query, variables) {
  const res = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.EXPO_TOKEN}` },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || json?.errors?.length || !json?.data) throw new Error(`Expo says: ${json?.errors?.[0]?.message ?? res.status}`);
  return json.data;
}

const secret = (name) => process.env[name]?.trim() ?? "";

/** The push key of the environment, or null without one. */
function given() {
  const [keyIdentifier, text] = [secret("APPLE_PUSH_KEY_ID"), secret("APPLE_PUSH_KEY")];
  if (!keyIdentifier && !text) return null;
  const wrong = [];
  if (!keyIdentifier) wrong.push("APPLE_PUSH_KEY_ID is missing: the ID of the key from step 6");
  else if (keyIdentifier === secret("APP_STORE_KEY_ID")) wrong.push("APPLE_PUSH_KEY_ID is the key from step 3; notifications need the one from step 6");
  else if (!/^[A-Z0-9]{10}$/.test(keyIdentifier)) wrong.push("APPLE_PUSH_KEY_ID is not a Key ID: 10 capital letters and digits");
  if (!text) wrong.push("APPLE_PUSH_KEY is missing: the text of that key's .p8 file");
  else if (text === secret("APP_STORE_KEY")) wrong.push("APPLE_PUSH_KEY is the file of the key from step 3; notifications need the one from step 6");
  else if (/^[A-Z0-9]{10}$/.test(text)) wrong.push("APPLE_PUSH_KEY holds a Key ID; it needs the text of the .p8 file");
  else {
    try {
      createPrivateKey(`${text}\n`);
    } catch {
      wrong.push("APPLE_PUSH_KEY is not a key: paste the whole .p8 file, with the lines BEGIN PRIVATE KEY and END PRIVATE KEY");
    }
  }
  if (wrong.length) throw new Error(wrong.join(". "));
  return { keyIdentifier, keyP8: `${text}\n` };
}

/**
 * Sees to it that Expo sends the app's notifications with the environment's push key. Returns the key's ID and whether it
 * went there now; an ID of null when there is no key, neither there nor here. `team` is Apple's Team ID.
 */
export async function pushKey(fullName, bundleId, team) {
  const { app } = await expo(
    `query($fullName: String!, $bundleId: String!) { app { byFullName(fullName: $fullName) {
      id
      ownerAccount { id appleAppIdentifiers(bundleIdentifier: $bundleId) { id } applePushKeysPaginated(first: 100) { edges { node { id keyIdentifier } } } }
      iosAppCredentials { id appleAppIdentifier { bundleIdentifier } pushKey { keyIdentifier } }
    } } }`,
    { fullName, bundleId },
  );
  const project = app.byFullName;
  const account = project.ownerAccount;
  let credentials = project.iosAppCredentials.find((c) => c.appleAppIdentifier.bundleIdentifier === bundleId);
  const there = credentials?.pushKey?.keyIdentifier ?? null;
  if (there && !secret("APPLE_PUSH_KEY_ID")) return { id: there, isNew: false }; // Expo keeps the one it has
  const key = given();
  if (!key || key.keyIdentifier === there) return { id: there, isNew: false };
  if (!team) throw new Error("the Team ID is not known: the key from step 3 has to work first");

  const appleTeamId = await teamId(account.id, team);
  let pushKeyId = account.applePushKeysPaginated.edges.find((e) => e.node.keyIdentifier === key.keyIdentifier)?.node.id;
  pushKeyId ??= (
    await expo(
      "mutation($input: ApplePushKeyInput!, $accountId: ID!) { applePushKey { createApplePushKey(applePushKeyInput: $input, accountId: $accountId) { id } } }",
      { input: { ...key, appleTeamId }, accountId: account.id },
    )
  ).applePushKey.createApplePushKey.id;

  if (!credentials) {
    let appleAppIdentifierId = account.appleAppIdentifiers[0]?.id;
    appleAppIdentifierId ??= (
      await expo(
        "mutation($input: AppleAppIdentifierInput!, $accountId: ID!) { appleAppIdentifier { createAppleAppIdentifier(appleAppIdentifierInput: $input, accountId: $accountId) { id } } }",
        { input: { bundleIdentifier: bundleId, appleTeamId }, accountId: account.id },
      )
    ).appleAppIdentifier.createAppleAppIdentifier.id;
    credentials = (
      await expo(
        "mutation($input: IosAppCredentialsInput!, $appId: ID!, $identifier: ID!) { iosAppCredentials { createIosAppCredentials(iosAppCredentialsInput: $input, appId: $appId, appleAppIdentifierId: $identifier) { id } } }",
        { input: { appleTeamId }, appId: project.id, identifier: appleAppIdentifierId },
      )
    ).iosAppCredentials.createIosAppCredentials;
  }
  await expo("mutation($id: ID!, $pushKeyId: ID!) { iosAppCredentials { setPushKey(id: $id, pushKeyId: $pushKeyId) { id } } }", { id: credentials.id, pushKeyId });
  return { id: key.keyIdentifier, isNew: true };
}

async function teamId(accountId, identifier) {
  const { appleTeam } = await expo("query($accountId: ID!, $identifier: String!) { appleTeam { byAppleTeamIdentifier(accountId: $accountId, identifier: $identifier) { id } } }", { accountId, identifier });
  if (appleTeam.byAppleTeamIdentifier) return appleTeam.byAppleTeamIdentifier.id;
  const made = await expo("mutation($input: AppleTeamInput!, $accountId: ID!) { appleTeam { createAppleTeam(appleTeamInput: $input, accountId: $accountId) { id } } }", { input: { appleTeamIdentifier: identifier }, accountId });
  return made.appleTeam.createAppleTeam.id;
}
