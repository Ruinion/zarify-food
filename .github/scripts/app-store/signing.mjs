// Signing files for a build on Expo's Macs: node signing.mjs <folder for them>
// Makes a distribution certificate and an App Store profile with Apple's key, and writes for eas-cli
// apps/mobile/credentials.json and the settings of this run in apps/mobile/eas.json. The certificate's id goes to
// <folder>/certificate-id: the workflow revokes it at the end, so there are no signing files to keep.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { apple, findApp } from "./api.mjs";

const PROFILE = "Shaeen Adolt App Store";
const dir = resolve(process.argv[2]);
const mobile = "apps/mobile";
const app = JSON.parse(readFileSync(`${mobile}/app.json`, "utf8")).expo;
const bundleId = app.ios.bundleIdentifier;
const file = (name) => join(dir, name);
const openssl = (args, env = {}) => execFileSync("openssl", args, { env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
mkdirSync(dir, { recursive: true, mode: 0o700 });

openssl(["req", "-new", "-newkey", "rsa:2048", "-nodes", "-keyout", file("key.pem"), "-out", file("request.pem"), "-subj", "/CN=Shaeen Adolt release"]);
const { data: certificate } = await apple("/v1/certificates", {
  method: "POST",
  data: { type: "certificates", attributes: { certificateType: "DISTRIBUTION", csrContent: readFileSync(file("request.pem"), "utf8") } },
});
writeFileSync(file("certificate-id"), certificate.id);
writeFileSync(file("certificate.cer"), Buffer.from(certificate.attributes.certificateContent, "base64"));
openssl(["x509", "-inform", "DER", "-in", file("certificate.cer"), "-out", file("certificate.pem")]);
const password = randomBytes(18).toString("hex");
// -legacy: macOS's keychain does not read the newer encryption of OpenSSL 3.
openssl(["pkcs12", "-export", "-legacy", "-inkey", file("key.pem"), "-in", file("certificate.pem"), "-name", "Shaeen Adolt", "-out", file("distribution.p12"), "-passout", "env:P12"], { P12: password });

const ids = await apple(`/v1/bundleIds?filter[identifier]=${encodeURIComponent(bundleId)}&limit=200`);
const id = ids.data.find((b) => b.attributes.identifier === bundleId).id; // check.mjs has registered it
// The last run's profile went out of use with its certificate.
for (const old of (await apple(`/v1/profiles?filter[name]=${encodeURIComponent(PROFILE)}&limit=200`)).data)
  if (old.attributes.name === PROFILE) await apple(`/v1/profiles/${old.id}`, { method: "DELETE" });
const { data: profile } = await apple("/v1/profiles", {
  method: "POST",
  data: {
    type: "profiles",
    attributes: { name: PROFILE, profileType: "IOS_APP_STORE" },
    relationships: { bundleId: { data: { type: "bundleIds", id } }, certificates: { data: [{ type: "certificates", id: certificate.id }] } },
  },
});
writeFileSync(file("app-store.mobileprovision"), Buffer.from(profile.attributes.profileContent, "base64"));
writeFileSync(file("AuthKey.p8"), `${process.env.APP_STORE_KEY.trim()}\n`, { mode: 0o600 });

writeFileSync(`${mobile}/credentials.json`, JSON.stringify({ ios: { provisioningProfilePath: file("app-store.mobileprovision"), distributionCertificate: { path: file("distribution.p12"), password } } }));
const eas = JSON.parse(readFileSync(`${mobile}/eas.json`, "utf8"));
eas.cli.appVersionSource = "local"; // the workflow has put the build number in app.json
const { autoIncrement: _, ...production } = eas.build.production;
eas.build.production = {
  ...production,
  credentialsSource: "local",
  pnpm: JSON.parse(readFileSync("package.json", "utf8")).packageManager.replace(/^pnpm@/, "").split("+")[0],
  // Expo's Macs know nothing of this runner's environment.
  env: Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith("EXPO_PUBLIC_"))),
};
eas.submit.production.ios = {
  ascAppId: (await findApp(bundleId)).id,
  ascApiKeyPath: file("AuthKey.p8"),
  ascApiKeyIssuerId: process.env.APP_STORE_ISSUER_ID.trim(),
  ascApiKeyId: process.env.APP_STORE_KEY_ID.trim(),
};
writeFileSync(`${mobile}/eas.json`, `${JSON.stringify(eas, null, 2)}\n`);
console.log(`Certificate ${certificate.id} and profile “${PROFILE}” are ready`);
