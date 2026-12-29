// Takes the App Store screenshots from the real app on an iPhone simulator:
//   node shoot.mjs <ShaeenAdolt.app> <demo.json> <folder for the pictures>
// Needs a booted simulator, Maestro in the PATH, and the API with the demo data (api.sh, demo.mjs).
// The app starts with its settings and cart already on the phone, signs in through its own screens, and is walked
// through seven screens in each language of the store listing.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../../..");
const [app, demoFile, out] = process.argv.slice(2).map((p) => resolve(p));
const demo = JSON.parse(readFileSync(demoFile, "utf8"));
const captions = JSON.parse(readFileSync(join(here, "captions.json"), "utf8"));
const BUNDLE = JSON.parse(readFileSync(join(root, "apps/mobile/app.json"), "utf8")).expo.ios.bundleIdentifier;
const SCHEME = "zarifyfood";

const run = (cmd, args, opts = {}) => (execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], ...opts }) ?? "").trim();
const simctl = (...args) => run("xcrun", ["simctl", ...args]);
const dict = async (file) => (await import(join(root, `apps/mobile/src/i18n/${file}.ts`))).default;
const texts = async (l) => ({ ...(await dict(l)), courier: await dict(`courier/${l}`) });
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** What the app keeps in its storage (AsyncStorage), written while it is not running. */
function store(values) {
  const dir = join(simctl("get_app_container", "booted", BUNDLE, "data"), "Library/Application Support", BUNDLE, "RCTAsyncLocalStorage_V1");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "manifest.json");
  const now = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  for (const [k, state] of Object.entries(values)) now[k] = JSON.stringify({ state, version: 0 });
  writeFileSync(file, JSON.stringify(now));
}

/** A build on Expo's free plan ends after 45 minutes, with nothing kept: past this time nothing is tried again. */
const LATE = Date.now() + 22 * 60_000;
/** Runs a Maestro flow, which leaves its pictures in `out`; once more if it fails. `prepare` puts the app in order for it. */
function flow(name, prepare, steps) {
  const file = join(out, `${name}.yaml`);
  writeFileSync(file, `appId: ${BUNDLE}\n---\n${steps.join("\n")}\n`);
  for (let attempt = 1; ; attempt++) {
    prepare();
    const started = Date.now();
    try {
      run("maestro", ["test", "--debug-output", join(out, "debug"), "--flatten-debug-output", file], { stdio: "inherit", cwd: out, timeout: 8 * 60_000 });
      // Maestro 2 puts them into debug/<flow>, or debug/<flow>-2 for the second attempt; older ones right into `out`.
      for (const dir of existsSync(join(out, "debug")) ? readdirSync(join(out, "debug")) : []) {
        const pictures = join(out, "debug", dir, "takeScreenshot");
        if ((dir === name || dir === `${name}-${attempt}`) && existsSync(pictures)) cpSync(pictures, out, { recursive: true });
      }
      console.log(`${name}: done in ${Math.round((Date.now() - started) / 1000)} s`);
      return true;
    } catch (e) {
      console.log(`::warning::${name}, attempt ${attempt}: ${e.message}`);
      // What was on the screen when it went wrong.
      try { simctl("io", "booted", "screenshot", join(out, `failed-${name}-${attempt}.png`)); } catch { /* the simulator is gone */ }
      if (attempt === 2 || Date.now() > LATE) return false;
    }
  }
}
const q = (s) => JSON.stringify(s);
/** Waits: for what appears late (pictures, map tiles) there is nothing in particular to wait for. */
const pause = (ms) => `- extendedWaitUntil: { visible: "never on the screen", timeout: ${ms}, optional: true }`;
const open = (path) => [`- openLink: ${q(`${SCHEME}://${path}`)}`, `- tapOn: { text: "Open", optional: true, retryTapIfNoChange: false }`];
const shot = (lang, name) => [`- takeScreenshot: ${q(`${lang}/${name}`)}`];

function clock() {
  const time = run("date", ["+%H:%M"]);
  simctl("status_bar", "booted", "override", "--time", time, "--dataNetwork", "wifi", "--wifiMode", "active", "--wifiBars", "3", "--cellularMode", "active", "--cellularBars", "4", "--operatorName", "", "--batteryState", "charged", "--batteryLevel", "100");
}

function install() {
  try { simctl("uninstall", "booted", BUNDLE); } catch { /* not installed yet */ }
  simctl("keychain", "booted", "reset");
  simctl("install", "booted", app);
  // What a customer and a courier would have allowed.
  simctl("privacy", "booted", "grant", "location-always", BUNDLE);
  simctl("location", "booted", "set", `${demo.between.lat},${demo.between.lng}`);
}

const en = await texts("en");
const signIn = (digits, landsOn) => [
  "- launchApp",
  pause(4000),
  ...open("/login"),
  `- extendedWaitUntil: { visible: { id: "phone" }, timeout: 60000 }`,
  `- tapOn: { id: "phone" }`,
  `- inputText: ${q(digits)}`,
  // The button is above the number pad, which has no key to close it.
  ...shot("check", "sign-in"),
  `- tapOn: ${q(en.login.getCode)}`,
  `- extendedWaitUntil: { visible: ${q(escape(en.login.codeTitle))}, timeout: 30000 }`,
  `- inputText: "1234"`,
  `- extendedWaitUntil: { visible: ${q(landsOn)}, timeout: 30000 }`,
];

mkdirSync(join(out, "check"), { recursive: true });
for (const l of Object.keys(captions)) mkdirSync(join(out, l), { recursive: true });

const signedOut = (settings, more = {}) => () => {
  install();
  store({ settings, ...more });
  clock();
};
/** Starts the app anew, still signed in. */
const again = (settings, more = {}) => () => {
  simctl("terminate", "booted", BUNDLE);
  store({ settings, ...more });
  clock();
};

if (!flow("sign-in-customer", signedOut(demo.customer, { cart: demo.cart }), signIn("901234567", `.*${escape(demo.customer.address.street)}.*`))) throw new Error("The customer could not sign in");

for (const [lang, c] of Object.entries(captions)) {
  const t = await texts(c.app);
  flow(`customer-${lang}`, again({ ...demo.customer, locale: c.app }, { cart: demo.cart }), [
    "- launchApp",
    `- extendedWaitUntil: { visible: ${q(`.*${escape(t.home.activeOrder.replace("{{n}}", "").trim())}.*`)}, timeout: 60000 }`,
    pause(6000),
    ...shot(lang, "home"),
    `- scrollUntilVisible: { element: ${q(escape(t.home.allRestaurants))}, direction: DOWN, speed: 20, centerElement: true, timeout: 30000 }`,
    pause(4000),
    ...shot(lang, "venues"),
    ...open("/store/karimbek"),
    `- extendedWaitUntil: { visible: "Golden Plov House.*", timeout: 30000 }`,
    pause(6000),
    ...shot(lang, "menu"),
    ...open("/cart"),
    `- extendedWaitUntil: { visible: ".*Golden Plov House.*", timeout: 30000 }`,
    pause(4000),
    ...shot(lang, "cart"),
    ...open(`/order/${demo.orderId}`),
    `- extendedWaitUntil: { visible: ".*Azamat.*", timeout: 30000 }`,
    pause(9000),
    ...shot(lang, "order"),
    ...open("/profile"),
    `- extendedWaitUntil: { visible: ".*Dilnoza.*", timeout: 30000 }`,
    `- tapOn: ${q(`${escape(t.profile.language)}([ ,].*)?`)}`,
    `- extendedWaitUntil: { visible: "O'zbekcha.*", timeout: 15000 }`,
    pause(2000),
    ...shot(lang, "language"),
  ]);
}

// What only an iPhone shows: the keyboard, a sheet over a sheet, the photo library after a sheet. Not for the store, and
// the store's pictures don't wait for it: look at the folder "check".
const checks = () => flow("check", again({ ...demo.customer, locale: "en" }, { cart: demo.cart }), [
  "- launchApp",
  pause(5000),
  ...open(demo.otherDish),
  `- extendedWaitUntil: { visible: ${q(escape(en.store.options.add))}, timeout: 30000 }`,
  `- tapOn: "\\\\+"`,
  ...shot("check", "dish"),
  `- tapOn: ${q(escape(en.store.options.add))}`,
  `- extendedWaitUntil: { visible: ${q(escape(en.store.swapTitle))}, timeout: 10000 }`,
  ...shot("check", "dish-of-another-venue"),
  `- tapOn: ${q(escape(en.store.swapConfirm))}`,
  `- extendedWaitUntil: { visible: ${q(`${escape(en.store.toCart.split("·")[0])}.*`)}, timeout: 10000 }`,
  ...shot("check", "dish-in-cart"),
  `- tapOn: ${q(`${escape(en.store.toCart.split("·")[0])}.*`)}`,
  ...open("/support/chat"),
  `- extendedWaitUntil: { visible: { id: "chat-input" }, timeout: 30000 }`,
  `- tapOn: { id: "chat-attach" }`,
  `- tapOn: ${q(escape(en.chat.gallery))}`,
  pause(5000),
  ...shot("check", "photo-library"),
  `- tapOn: { text: "Cancel|Close", optional: true }`,
  `- tapOn: { id: "chat-input" }`,
  `- inputText: "Hello"`,
  ...shot("check", "chat"),
]);
if (Date.now() < LATE) checks();

// The courier's side, on a phone of their own.
if (!flow("sign-in-courier", signedOut({ ...demo.customer, address: null }), signIn("222222222", escape(en.courier.work.online)))) throw new Error("The courier could not sign in");
for (const [lang, c] of Object.entries(captions)) {
  const t = await texts(c.app);
  flow(`courier-${lang}`, again({ ...demo.customer, address: null, locale: c.app }), ["- launchApp", `- extendedWaitUntil: { visible: ${q(escape(t.courier.work.online))}, timeout: 60000 }`, ...open(`/courier/order/${demo.orderId}`), `- extendedWaitUntil: { visible: ".*Dilnoza.*", timeout: 30000 }`, pause(9000), ...shot(lang, "courier")]);
}

// Every picture is there.
const missing = Object.keys(captions).flatMap((l) => ["home", "venues", "menu", "cart", "order", "courier", "language"].filter((n) => !existsSync(join(out, l, `${n}.png`))).map((n) => `${l}/${n}`));
if (missing.length) throw new Error(`No picture of ${missing.join(", ")}; there is ${readdirSync(out).join(", ")}`);
