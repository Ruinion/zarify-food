import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LOCALES, type Locale } from "@zarify/shared";
import { dictProblems } from "../src/rules";
import { ROOT } from "./helpers";

const APP = join(ROOT, "apps/mobile");
const config = JSON.parse(readFileSync(join(APP, "app.json"), "utf8")).expo as {
  name: string;
  locales: Record<string, string>;
  ios: { infoPlist?: Record<string, unknown> };
  plugins: (string | [string, Record<string, unknown>])[];
};

/** iOS permission prompts the app's plugins add, by the plugin option that sets their English text. */
const PROMPTS: Record<string, string> = {
  locationWhenInUsePermission: "NSLocationWhenInUseUsageDescription",
  locationAlwaysAndWhenInUsePermission: "NSLocationAlwaysAndWhenInUseUsageDescription",
  locationAlwaysPermission: "NSLocationAlwaysUsageDescription",
  photosPermission: "NSPhotoLibraryUsageDescription",
  cameraPermission: "NSCameraUsageDescription",
  microphonePermission: "NSMicrophoneUsageDescription",
  motionUsagePermission: "NSMotionUsageDescription",
  faceIDPermission: "NSFaceIDUsageDescription",
};
/** Prompts these plugins add with a stock English text ("Allow $(PRODUCT_NAME) to…") unless the option says otherwise. */
const STOCK: Record<string, string[]> = {
  "expo-location": ["locationWhenInUsePermission", "locationAlwaysAndWhenInUsePermission", "locationAlwaysPermission", "locationFullAccuracyPermission", "motionUsagePermission"],
  "expo-image-picker": ["photosPermission", "cameraPermission", "microphonePermission"],
  "expo-secure-store": ["faceIDPermission"],
};

describe("phone app store listing and system prompts", () => {
  const files = Object.fromEntries(LOCALES.map((l) => [l, JSON.parse(readFileSync(join(APP, config.locales[l] ?? `missing-${l}`), "utf8"))])) as Record<Locale, { ios: Record<string, string>; android: Record<string, string> }>;

  it("are localized for every language", () => {
    expect(Object.keys(config.locales).sort()).toEqual([...LOCALES].sort());
    for (const l of LOCALES) expect(existsSync(join(APP, config.locales[l]!))).toBe(true);
    // iOS shows the app in the device's language only if the app allows mixed localizations.
    expect(config.ios.infoPlist?.CFBundleAllowMixedLocalizations).toBe(true);
    expect(dictProblems(files)).toEqual([]);
  });

  it("translate every permission prompt the app asks for", () => {
    const asked = config.plugins
      .flatMap((p) => (Array.isArray(p) ? Object.entries(p[1]) : []))
      .filter(([option, value]) => option in PROMPTS && typeof value === "string")
      .map(([option]) => PROMPTS[option]!);
    expect(asked.length).toBeGreaterThan(0);
    for (const l of LOCALES) expect([l, asked.filter((key) => !files[l].ios[key])]).toEqual([l, []]);
    // App Review refuses stock texts: each prompt has our own, or is switched off.
    const options = Object.fromEntries(config.plugins.map((p) => (Array.isArray(p) ? p : [p, {}])));
    for (const [plugin, prompts] of Object.entries(STOCK)) expect([plugin, prompts.filter((o) => options[plugin]?.[o] === undefined)]).toEqual([plugin, []]);
    for (const l of LOCALES) expect([l, files[l].ios.CFBundleDisplayName, files[l].android.app_name]).toEqual([l, config.name, config.name]);
  });
});
