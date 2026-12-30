// What the store page still needs before the version can be sent to App Review. Reads only, and says yes or no, never
// what a person typed: the log is public. App Privacy and the Digital Services Act can't be read with a key.
import { existsSync, readFileSync } from "node:fs";
import { apple } from "./api.mjs";

export async function storePage(app, say) {
  const id = app.id;
  const line = (ok, yes, no) => say(`- ${ok ? "✅" : "⏳"} ${ok ? yes : no}`);
  // One answer that can't be read must not hide the others.
  const part = async (name, read) => {
    try {
      await read();
    } catch (e) {
      say(`- ⏳ ${name}: ${e.status === 404 ? "not set yet" : e.message}`);
    }
  };

  await part("Version", async () => {
    const { data, included = [] } = await apple(`/v1/apps/${id}/appStoreVersions?filter[platform]=IOS&include=build,appStoreReviewDetail&limit=5`);
    const version = data.toSorted((a, b) => b.attributes.createdDate.localeCompare(a.attributes.createdDate))[0];
    if (!version) return say("- ⏳ Version: none yet (docs/APP_STORE.md, step 9)");
    const { versionString, appVersionState, releaseType } = version.attributes;
    say(`- Version ${versionString}: ${appVersionState}, released ${releaseType === "MANUAL" ? "when you press Release This Version" : `by itself (${releaseType})`}`);
    const of = (type, name) => included.find((i) => i.type === type && i.id === version.relationships[name]?.data?.id)?.attributes;
    const build = of("builds", "build");
    line(build, `Build ${build?.version} is added to the version`, "No build is added to the version yet");
    const review = of("appStoreReviewDetails", "appStoreReviewDetail");
    line(review?.contactFirstName && review.contactLastName && review.contactPhone && review.contactEmail, "The reviewers have a contact", "App Review Information: the contact is not complete");
    line(review?.demoAccountRequired && review.demoAccountName && review.demoAccountPassword && review.notes, "The reviewers have a sign-in and notes", "App Review Information: the sign-in or the notes are missing");
  });
  await part("Texts", async () => {
    const { data } = await apple(`/v1/apps/${id}/appStoreVersions?filter[platform]=IOS&include=appStoreVersionLocalizations&limit=1`);
    const texts = (await apple(`/v1/appStoreVersions/${data[0].id}/appStoreVersionLocalizations?limit=50`)).data.map((t) => t.attributes);
    const plain = (text) => (text ?? "").replaceAll("\r\n", "\n").trim();
    for (const t of texts) {
      const file = (name) => `docs/app-store/metadata/${t.locale}/${name}.txt`;
      const empty = Object.entries({ description: "description", keywords: "keywords", supportUrl: "support URL" }).filter(([field]) => !plain(t[field])).map(([, name]) => name);
      if (empty.length) say(`- ⏳ Texts in ${t.locale}: ${empty.join(", ")} empty. Apple takes no version with an unfinished language: fill it in or delete the language`);
      if (!existsSync(file("description"))) {
        if (!empty.length) say(`- Texts in ${t.locale}: filled in by hand, not in docs/app-store/metadata`);
        continue;
      }
      const other = Object.entries({ description: "description", keywords: "keywords", promotionalText: "promotional_text" })
        .filter(([field, name]) => plain(t[field]) !== plain(readFileSync(file(name), "utf8")))
        .map(([, name]) => name);
      say(`- ${other.length ? "⏳" : "✅"} Texts in ${t.locale}: ${other.length ? `${other.join(", ")} differ from docs/app-store/metadata` : "the same as in docs/app-store/metadata"}`);
    }
  });
  await part("Age rating", async () => {
    const { data } = await apple(`/v1/apps/${id}/appInfos?limit=10`);
    const info = data.find((i) => i.attributes.state !== "READY_FOR_DISTRIBUTION") ?? data[0];
    const rating = info?.attributes.appStoreAgeRating;
    line(rating, `Age rating: ${rating}`, "Age rating: not set yet");
    if (!rating) return;
    const answers = (await apple(`/v1/appInfos/${info.id}/ageRatingDeclaration`)).data.attributes;
    say(`  - answered other than “no”: ${Object.entries(answers).filter(([, v]) => v && v !== "NONE").map(([k, v]) => (v === true ? k : `${k} ${v}`)).join(", ")}`);
  });
  await part("Content rights", async () => {
    const { data } = await apple(`/v1/apps/${id}?fields[apps]=contentRightsDeclaration`);
    line(data.attributes.contentRightsDeclaration, `Content rights: ${data.attributes.contentRightsDeclaration}`, "Content rights: not answered yet");
  });
  await part("Price", async () => {
    const { data } = await apple(`/v1/apps/${id}/appPriceSchedule`);
    const { included = [] } = await apple(`/v1/appPriceSchedules/${data.id}/manualPrices?include=appPricePoint&limit=50`);
    const prices = included.filter((i) => i.type === "appPricePoints").map((i) => Number(i.attributes.customerPrice));
    line(prices.length && prices.every((p) => p === 0), "Price: free", prices.length ? `Price: ${prices.join(", ")}, not free` : "Price: not set yet");
  });
  await part("Countries", async () => {
    const { data } = await apple(`/v1/apps/${id}/appAvailabilityV2`);
    const open = [];
    for (let path = `/v2/appAvailabilities/${data.id}/territoryAvailabilities?include=territory&limit=50`; path; ) {
      const page = await apple(path);
      open.push(...page.data.filter((t) => t.attributes.available).map((t) => t.relationships.territory.data.id));
      const next = page.links?.next && new URL(page.links.next);
      path = next ? next.pathname + next.search : null;
    }
    line(open.length, `Countries: ${open.length > 20 ? `${open.length}, ${open.includes("RUS") ? "with" : "without"} Russia` : open.join(", ")}`, "Countries: none chosen yet");
  });
  await part("Review", async () => {
    const { data } = await apple(`/v1/reviewSubmissions?filter[app]=${id}&filter[platform]=IOS&limit=20`);
    say(`- App Review: ${data.length ? data.map((r) => r.attributes.state).join(", ") : "nothing submitted yet"}`);
  });
  say("- Look yourself: App Privacy must say “Published”, and Business → Digital Services Act must be answered");
}
