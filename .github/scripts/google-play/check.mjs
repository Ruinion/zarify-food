// Checks that the Google Play key works: node check.mjs <package>. Changes nothing in Play Console (the edit it
// opens to look is deleted again). Writes its findings to the job summary; fails when the key can't be used.
import { appendFileSync } from "node:fs";
import { call, signIn } from "./api.mjs";

const pkg = process.argv[2];
const out = [];
const say = (s) => {
  console.log(s);
  out.push(s);
};
let ok = true;

try {
  const g = await signIn(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT ?? "");
  say(`- Google sign-in: OK, as \`${g.email}\` (Google Cloud project \`${g.project}\`)`);

  const edit = await call(g.token, "POST", `/applications/${pkg}/edits`, {});
  if (edit.status === 200) {
    say(`- Google Play: OK, the app \`${pkg}\` is there and this account can change it`);
    const tracks = await call(g.token, "GET", `/applications/${pkg}/edits/${edit.data.id}/tracks`);
    for (const t of tracks.data.tracks ?? []) {
      const rel = (t.releases ?? []).map((r) => `${r.name ?? (r.versionCodes ?? []).join(",")} (${r.status})`).join("; ");
      say(`  - track ${t.track}: ${rel || "no releases"}`);
    }
    await call(g.token, "DELETE", `/applications/${pkg}/edits/${edit.data.id}`);
  } else if (/has not been used|is disabled|SERVICE_DISABLED/i.test(edit.message)) {
    ok = false;
    say(`- Google Play: the API is off in the Google Cloud project \`${g.project}\`: enable "Google Play Android Developer API" there (APIs & Services → Library). Google says: ${edit.message}`);
  } else if (edit.status === 404) {
    say(`- Google Play: signed in, but Google shows no app \`${pkg}\` to this account. That is expected until the app is created in Play Console and its first bundle uploaded by hand.`);
  } else if (edit.status === 401 || edit.status === 403) {
    ok = false;
    say(`- Google Play refused (${edit.status}): ${edit.message}. Invite \`${g.email}\` in Play Console → Users and permissions, with Admin. A new invitation can take up to a day to start working.`);
  } else {
    ok = false;
    say(`- Google Play answered ${edit.status}: ${edit.message}`);
  }

  // With the developer account's id, Google can also confirm the invitation and its rights.
  const dev = process.env.PLAY_DEVELOPER_ID;
  if (dev) {
    const users = await call(g.token, "GET", `/developers/${dev}/users?pageSize=100`);
    if (users.status === 200) {
      const me = (users.data.users ?? []).find((u) => u.email?.toLowerCase() === g.email.toLowerCase());
      say(me
        ? `- Play Console invitation: found, rights: ${(me.developerAccountPermissions ?? []).join(", ") || "app-level only"}`
        : "- Play Console invitation: this account is not in Users and permissions");
    } else {
      say(`- Play Console users (developer ${dev}): Google answered ${users.status}: ${users.message}`);
    }
  }
} catch (e) {
  ok = false;
  say(`- ${e.message}`);
}

if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${out.join("\n")}\n`);
process.exitCode = ok ? 0 : 1;
