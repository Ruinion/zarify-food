# Publishing the Android app on Google Play

Everything the store needs is in the repository. A few steps are yours, because they need your accounts:
Google Play Console, Expo and Firebase. This guide goes through them in order.

| What | Where |
| --- | --- |
| App name, short and full description in en, ru, uz, fa, tr | [google-play/listing/](google-play/listing/) |
| Phone screenshots, 7 per language, 1080×1920 | [google-play/screenshots/](google-play/screenshots/) |
| Feature graphic 1024×500 per language, app icon 512×512 | [google-play/graphics/](google-play/graphics/) |
| Privacy policy (ru, en) | https://shaeen-adolt.online/privacy |
| Account deletion without the app | https://shaeen-adolt.online/delete-account |
| Account deletion in the app | Profile → Delete account (customer, courier and venue profiles) |
| Release build (.aab) | GitHub workflow **Android release (Google Play)** |
| Store listing upload (texts, icon, feature graphic, screenshots, contact) | GitHub workflow **Google Play store listing** |
| Key check (Expo, Google Play, Firebase) | GitHub workflow **Store access check** |

The package name is **`app.shaeen_adolt`** (`apps/mobile/app.json`). Google Play never lets you change it
after the first upload, so make sure it is the one you want before step 4.

## 1. Settings in GitHub

Repository → Settings → Environments → `production`:

| Name | Kind | Value |
| --- | --- | --- |
| `EXPO_TOKEN` | secret | expo.dev → Account settings → Access tokens → Create (step 2) |
| `REVIEW_CODE` | secret | 4 digits for Google's reviewers. **Not** your admin code: the deploy refuses the same code |
| `GOOGLE_SERVICES_JSON` | secret | the whole `google-services.json` from Firebase (step 3) |
| `LEGAL_OPERATOR` | variable | optional: the company or person named in the privacy policy (default "Shaeen Adolt") |
| `SUPPORT_EMAIL` | variable | optional: contact email on those pages (default zashrafi@bk.ru) |
| `GOOGLE_PLAY_SERVICE_ACCOUNT` | secret | optional, later: lets the workflow upload builds to Play itself (step 8) |

`ADMIN_CODE` and `ADMIN_PHONE` must be secrets, not variables: the deploy refuses variables, which its log would show.

Then run **Deploy** once, so the server picks up `REVIEW_CODE`, `LEGAL_OPERATOR` and `SUPPORT_EMAIL`.

### The review accounts

Google's reviewers sign in with these numbers and the code in `REVIEW_CODE`. They work also once real SMS
codes (Prelude) are on, and they never get the admin's code. They exist while the variable `TEST_USERS` is
`on` (the default):

| Phone | Role |
| --- | --- |
| +998 00 000 00 01 | customer |
| +998 00 000 00 02 | courier, approved, in Tashkent |
| +998 00 000 00 03 | owner of the venue "Shaeen Adolt Test Kitchen", in Tashkent |

## 2. Expo account

The app is built with Expo's EAS tools on GitHub's own machines (`eas build --local`), so no paid Expo plan is
needed. Expo keeps the app's upload key and counts the version code.

1. Sign up at https://expo.dev (an organization account is fine).
2. Account settings → Access tokens → Create token. Save it as the secret `EXPO_TOKEN`.

The upload key is made on the first build. Expo keeps it; you can download a copy at expo.dev → the project →
Credentials → Android. Google Play signs the app for users with its own key (Play App Signing), so a lost
upload key can be reset through Play Console support.

## 3. Firebase, for push notifications

Android delivers push notifications through Firebase Cloud Messaging. Without this step the app works, but
phones get no order notifications.

1. https://console.firebase.google.com → Add project (Google Analytics: not needed, turn it off).
2. Add app → Android → package name `app.shaeen_adolt` → Register → download `google-services.json`.
   Skip the "add the SDK" steps: the build does that.
3. Save the whole file content as the repository secret `GOOGLE_SERVICES_JSON` (the test APK uses it too).
4. After the first build (step 4): Firebase → Project settings → Service accounts → Generate new private key.
   Upload that JSON at expo.dev → the project → Credentials → Android → FCM V1 service account key.

## 4. Build the app bundle

Start the workflow **Android release (Google Play)** in either of two ways:

- **With a tag**, from any branch: GitHub → Releases → Draft a new release → Choose a tag → type
  `android-v1.0.0` → Target: the branch with this work → Publish release. (A tag starting with `android-v`
  starts the build.)
- **With the button** Actions → Android release (Google Play) → Run workflow. GitHub shows that button
  once the workflow file is on the default branch.

The build takes about 30–45 minutes. Its summary shows the package, the version, the permissions and the EAS
project id. The bundle holds code for ARM phones (arm64-v8a and armeabi-v7a), like the test APK; set in
`gradleCommand` in `apps/mobile/eas.json`. The Expo project is `@appmakerstech/shaeen-adolt`; its id is saved in `apps/mobile/app.json`.

Download the bundle from the run's Artifacts. GitHub hands it over as a .zip; inside is the `.aab` file.

For each later release, raise `version` in `apps/mobile/app.json` (what users see, e.g. 1.0.1) and use a new
tag (`android-v1.0.1`). The version code goes up by itself.

## 5. Create the app in Play Console

Play Console → Create app:

- App name: **Shaeen Adolt: Food Delivery**; default language: **English (United States) – en-US**
- App or game: App; Free or paid: Free
- Accept the declarations.

Your organization account doesn't have to run a closed test with 12 testers for 14 days before production
(that rule is for personal accounts).

### First upload: internal testing

Test and release → Testing → Internal testing:

1. Testers → Create email list → add your team's Google accounts → Save. Copy the "join on the web" link.
2. Create new release → Play App Signing: accept "Use Google-generated key".
3. Upload the `.aab` → release name 1.0.0 → release notes, e.g. "First test version" → Next → Save → Send for
   review / Roll out.

Testers open the link, accept, and install from Google Play. Internal testing usually goes out within
minutes.

## 6. App content (Policy → App content)

Answer each form. Suggested answers:

**Privacy policy**: `https://shaeen-adolt.online/privacy`

**Ads**: No, my app does not contain ads.

**App access**: All or some functionality is restricted → Add instructions:

> Sign in with a phone number. Enter the number, tap Get code, then enter the code.
> Customer: +998 00 000 00 01. Courier: +998 00 000 00 02. Venue owner: +998 00 000 00 03.
> Code for all three: (the 4 digits of REVIEW_CODE).
> To try a full order: as the customer, choose Tashkent and order from "Shaeen Adolt Test Kitchen"
> (pay in cash). As the venue owner, accept and mark it ready. As the courier, tap Go online, take the
> order and deliver it.

**Content rating**: start the questionnaire and pick the category closest to a shopping or utility app
(not Game, not Social). Violence, fear, sexuality,
language, gambling: No. Controlled substances: No, unless venues on the app sell alcohol or tobacco.
Users can interact or exchange content (chat with the courier and support): Yes. Shares the user's current
location with other users: Yes (the courier's position, shown to the customer). Digital purchases: No (the
app sells food and goods delivered in person).

**Target audience**: 18 and over only. Not designed to appeal to children.

**News app**: No. **Government app**: No. **Financial features**: My app doesn't provide any financial
features. **Health**: No health features.

**Advertising ID**: No, unless the build summary's permission list shows `AD_ID`.

**Foreground service permissions**: the app declares `FOREGROUND_SERVICE_LOCATION`. Choose the location
use case and describe it:

> Couriers who deliver orders tap "Go online". While they are online, a foreground service with a visible
> notification sends their location so the customer can see the courier coming and nearby orders can be
> offered. It stops when the courier goes offline. Customers never start it.

Google asks for a video link (YouTube, unlisted is fine). The workflow **Google Play permission video** records it on an
Android emulator (first run **Android test APK** with `emulator` on) and keeps it under Artifacts. It shows, as a video
from your own phone would: the courier signs in →
taps Go online → the notification "You're online: Shaeen Adolt shares your location while you're online"
appears → switches to another app, the notification
stays → as the customer, the order page shows the courier on the map → the courier goes offline and the
notification disappears.

The app does **not** ask for background location ("Allow all the time"), so there is no background location
declaration to fill in. The release workflow fails if a build ever asks for it.

**Data safety**: the app collects the data below. All of it is encrypted in transit (HTTPS). Users can ask
for deletion: Yes, with the URL `https://shaeen-adolt.online/delete-account`. No data is used for ads or
sold.

| Data type | Collected | Shared | Required | Purposes |
| --- | --- | --- | --- | --- |
| Personal info: Name | Yes | Yes (venue and courier of the order) | Optional | App functionality, Account management |
| Personal info: Phone number | Yes | Yes (venue and courier, unless calls go through Shaeen Adolt) | Required | App functionality, Account management, Fraud prevention |
| Personal info: Address | Yes | Yes (venue and courier of the order) | Required for delivery | App functionality |
| Personal info: Other info (courier ID documents) | Yes | No | Couriers only | Account management, Fraud prevention |
| Financial info: Purchase history | Yes | Yes (the venue sees its orders) | Required | App functionality |
| Financial info: Other (courier and venue payout details) | Yes | No | Couriers and venues only | App functionality |
| Location: Precise location | Yes | Yes (the courier's position, to the customer) | Optional for customers | App functionality |
| Messages: Other in-app messages | Yes | No | Optional | App functionality, Customer support |
| Photos and videos: Photos (chat photos, courier documents) | Yes | No | Optional | App functionality, Account management |
| App activity: Other user-generated content (ratings, reviews) | Yes | No | Optional | App functionality |
| Device or other IDs (push notification token) | Yes | No | Optional | App functionality (notifications) |

"Shared" follows Google's definition: data the venue and the courier get to fulfil an order is listed as
shared to be safe. Service providers that work for us (Selectel servers, Prelude SMS, Twilio calls, Expo and
Firebase notifications, map providers) don't count as sharing.

## 7. Store listing (Grow users → Store presence → Main store listing)

Run the workflow **Google Play store listing** once the app is created and its first bundle uploaded: it puts
the name, descriptions, icon, feature graphic and screenshots in English (default), Russian, Persian and Uzbek
into Play Console, with the contact email and website, and says in its summary what it did. If Google Play
offers no listing in a language (Uzbek may be one), it skips that language and names it; phones in that
language then show the English listing. A Turkish listing is ready in the same folders but not uploaded.

By hand instead: fill in English, then Manage translations → add the other languages and paste each one's
text from [google-play/listing/](google-play/listing/).

- App icon: `graphics/icon-512.png`
- Feature graphic: `graphics/feature-graphic-<language>.jpg`
- Phone screenshots: all 7 from `screenshots/<language>/`, in their order
- Category: **Food & Drink**. Tags: Food delivery, Grocery delivery.
- Contact details: email zashrafi@bk.ru, website https://shaeen-adolt.online

Then Release → Production → Countries / regions: choose where you deliver (for example Uzbekistan and
Afghanistan).

## 8. Go to production

Before the production release:

- **Real sign-in codes**: set `PRELUDE_API_KEY` (docs/DEPLOY.md). Without it only the admin and the test
  numbers can sign in, so the public couldn't use the app.
- Check the answers in App content and the store listing (Publishing overview shows what is missing).

Then Release → Production → Create new release → "Add from library" → choose the bundle you tested →
Roll out. Google reviews a new app in a few days, sometimes up to a week or more; Publishing overview
shows the status.

Later, to skip the manual upload: create a Google Cloud service account, invite it in Play Console
(Users and permissions) with release rights, save its JSON key as the secret `GOOGLE_PLAY_SERVICE_ACCOUNT`,
and run the workflow with **submit** ticked: the bundle goes to internal testing as a draft.

## How the screenshots were made

From the app's web build with demo data (fictional venue names, Samarkand, cash in so'm), in a 360×640
phone window at 3× scale, then framed with a caption per language. To make new ones, open the app the same
way with a demo database and take the same seven screens: home, venue list, menu, cart, order, courier,
language.
