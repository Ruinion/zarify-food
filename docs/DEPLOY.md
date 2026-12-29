# Production on Selectel

One cloud server runs everything: the API, the web panel (`/admin`, `/partner`), PostgreSQL, Redis and Caddy
(HTTPS with automatic Let's Encrypt certificates). GitHub Actions creates the server and deploys to it:

- **Infrastructure** (`.github/workflows/infra.yml`, `infra/terraform`): network, public IP, server, disks.
  Run by hand: `plan` shows what would change, `apply` makes it. A change that would delete or replace
  something stops unless `allow_destroy` is ticked; the data disk and the IP refuse to be deleted at all.
- **Deploy** (`.github/workflows/deploy.yml`, `deploy/`): sends the chosen branch to the server, builds the
  images there, applies database migrations, restarts, and checks the site from outside.

Credentials live only in GitHub (environment `production`). The database password, `JWT_SECRET` and the other
internal secrets are generated on the server on the first deploy and never leave it (`/srv/zarify/env`).

Everything that must survive is on a separate data disk mounted at `/srv/zarify`: database, Redis, uploaded
files, generated secrets, TLS certificates. The server itself can be rebuilt without losing data. Every night
the database and new uploads are copied to the ops bucket (`backups/`, database dumps kept 30 days).

The site runs on `https://shaeen-adolt.online` (also `www.`) and the API on `https://api.shaeen-adolt.online`.
At the domain registrar, point A records for `shaeen-adolt.online`, `www.shaeen-adolt.online` and
`api.shaeen-adolt.online` at the server IP; Caddy then gets the certificates by itself. Variables `WEB_DOMAIN` and
`API_DOMAIN` override the names. The earlier domain `shaeen-adolt.shop` (with `www.` and `api.`) is still served
while its DNS points at the server; the variable `OLD_DOMAINS` (space-separated, or `none`) changes that list. The `sslip.io` names made from the IP (for IP `1.2.3.4`: `https://1-2-3-4.sslip.io`
and `https://api.1-2-3-4.sslip.io`) keep working beside them, so app builds made against them still connect.

## Setup

### 1. Selectel control panel

1. **Project.** Create a cloud project, e.g. `zarify-prod`. Note its **project ID** and your **account
   number** (top right of the panel).
2. **Pool** (where the server runs). Recommended: `uz-1` (Tashkent). It is the closest to Uzbekistan,
   Tajikistan and Afghanistan, and Uzbek law wants Uzbek users' personal data stored in Uzbekistan. If the
   project cannot create cloud servers there, use a Russian pool such as `ru-9`.
3. **Service user.** IAM → Service users → Add service user. Name e.g. `zarify-terraform`, a long password.
   Role **member**, scope **Project** → `zarify-prod` (not the whole account).
4. **Bucket.** In the project: Products → S3 → Buckets → Create bucket, type **private**, **virtual-hosted**
   addressing, any free name, e.g. `zarify-ops-7f3k`. Pool: preferably the server's country (`uz-2` for
   Tashkent). It holds the infrastructure state and the backups; the workflows find its pool themselves.
5. **S3 keys.** IAM → Service users → `zarify-terraform` → S3 keys → add a key for `zarify-prod`. Copy
   the Access key and the Secret key (the secret is shown once).
6. Make sure the account has money on its balance.

### 2. Deploy key (on your computer)

```bash
ssh-keygen -t ed25519 -C zarify-deploy -f zarify-deploy
```

Press Enter twice (no passphrase). This makes `zarify-deploy` (private) and `zarify-deploy.pub` (public).
Keep the private file safe: with it you can also log in yourself (`ssh -i zarify-deploy deploy@<IP>`).

### 3. GitHub

Repository → Settings → Environments → New environment → `production`.

**Environment secrets**

| Name | Value |
|---|---|
| `SELECTEL_PASSWORD` | the service user's password |
| `S3_ACCESS_KEY` | Access key from step 1.5 |
| `S3_SECRET_KEY` | Secret key from step 1.5 |
| `DEPLOY_SSH_KEY` | the whole private file `zarify-deploy`, with its `BEGIN`/`END` lines |
| `PRELUDE_API_KEY` | Prelude API key. Without it production sends no sign-in codes: only `ADMIN_PHONE` can sign in, with its code read from the server's log (below) |
| `ADMIN_PHONE` | your phone with `+`, e.g. `+998901234567`: made an admin on every deploy. A secret, so that no log shows it. Unset: the placeholder `+998000000000`, refused once `ADMIN_CODE` or `PRELUDE_API_KEY` is set |

**Environment variables**

| Name | Value |
|---|---|
| `SELECTEL_ACCOUNT_ID` | account number |
| `SELECTEL_PROJECT_ID` | project ID |
| `SELECTEL_USERNAME` | `zarify-terraform` |
| `SELECTEL_POOL` | `uz-1` (or the pool you chose) |
| `OPS_BUCKET` | the bucket's name |
| `DEPLOY_SSH_PUBLIC_KEY` | the one line from `zarify-deploy.pub` |

Optional, any time later (then run Deploy again):

| Name | Kind | What |
|---|---|---|
| `API_DOMAIN`, `WEB_DOMAIN` | variables | e.g. `api.zarify.uz` and `zarify.uz`, once their DNS A records point at the server IP |
| `PRELUDE_TEMPLATE_ID` | variable | Prelude template |
| `OTP_PROVIDER_RU` | variable | sign-in with Russian numbers: `prelude` (the default) or `off`; see [SIGN_IN_CODES.md](SIGN_IN_CODES.md) |
| `YANDEX_MAPS_JS_KEY`, `YANDEX_GEOCODER_KEY` | secrets | Yandex maps for cities set to Yandex |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` + `CALLS_FROM` | secrets + variable | masked calls |
| `EXPO_ACCESS_TOKEN` | secret | only if push security is on in Expo |
| `OSM_TILE_URL`, `NOMINATIM_URL`, `OSRM_URL` | variables | your own map, address and route servers |
| `ADMIN_CODE` | secret | before Prelude: a fixed 4-digit sign-in code for `ADMIN_PHONE`, instead of reading it from the log. Anyone who knows the number and the code is admin, so for testing only. Only as a secret: the deploy refuses a variable, which its log would show |
| `APP_ENV` | secret | any other API setting, one `KEY=value` per line (see `apps/api/.env.example`) |
| `S3_ENDPOINT`, `S3_REGION` | variables | only if the workflows cannot find the bucket themselves: Endpoint (with `https://`) and Region from the bucket's Connection tab |
| `SELECTEL_SEGMENT` | variable | availability zone, default `<pool>a` |

To approve every run yourself, add yourself under **Required reviewers** in the environment.

### 4. Run

The workflows show up under Actions once this is merged into `main`. Then:

1. Actions → **Infrastructure** → Run workflow → `plan`. Check the plan, then run again with `apply`. The
   summary shows the server's IP.
2. Actions → **Deploy** → Run workflow (branch `main`). The first run takes 10–15 minutes: the server
   finishes its setup, downloads the packages and builds. The summary has the links.
3. Open `https://<web>/login`, sign in with `ADMIN_PHONE`, and create the cities in `/admin`. The demo seed
   is not loaded in production. Until `PRELUDE_API_KEY` is set no code is sent: use `ADMIN_CODE` if it is
   set, or read the code on the server:

   ```bash
   ssh -i zarify-deploy deploy@<IP> 'sudo docker logs zarify-api-1 2>&1 | grep "Shaeen Adolt:" | tail -n 1'
   ```

   This stops by itself once the Prelude key is set and Deploy has run.

The mobile app is built separately: set `EXPO_PUBLIC_API_URL=https://<api>/v1` and
`EXPO_PUBLIC_WEB_URL=https://<web>` for its production build.

## Day to day

- **Deploy a change:** run Deploy on the branch. Migrations run before the new version starts.
- **Roll back:** run Deploy on an older branch or tag. Migrations are not undone, so roll back only to a
  version that works with the current database.
- **Bigger server:** it starts at the smallest working size (2 CPU, 4 GB, 30 GB system and 20 GB data
  disks). Change `vcpus` / `ram_mb` / disk sizes in `infra/terraform/variables.tf`, run Infrastructure
  `apply`. CPU and memory change in place (a short restart); disks grow online but never shrink. With more
  memory, raise Postgres's `shared_buffers` in `deploy/compose.yml` to about a quarter of it.
- **Logs:** `ssh deploy@<IP>`, then `sudo docker logs -f zarify-api-1` (or `zarify-web-1`, `zarify-postgres`,
  `zarify-caddy`).
- **Backups:** `sudo systemctl start zarify-backup` runs one now; `journalctl -u zarify-backup` shows how
  they went. Restore a dump:
  `sudo docker exec -i zarify-postgres pg_restore -U zarify -d zarify --clean --if-exists < db-....dump`.
