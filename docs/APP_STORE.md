# Publishing the iPhone app in the App Store

The app, the texts and the workflows that build and upload it are in the repository. Some steps are yours, because they need
your Apple account: they are marked **You**. You don't need a Mac: Expo's or GitHub's build the app.

**Already have a paid Apple developer account? Start at step 3.**

| What | Where |
| --- | --- |
| Name, subtitle, keywords, promotional text, description in English, Russian, Turkish | [app-store/metadata/](app-store/metadata/) |
| Screenshots, 7 per language, for 6.9″ and 6.3″ iPhones | [app-store/screenshots/](app-store/screenshots/) |
| Notes for Apple's reviewers | [app-store/review-notes.txt](app-store/review-notes.txt) |
| Age rating answers | [app-store/age-rating.json](app-store/age-rating.json) |
| App Privacy answers | step 9 below |
| App icon | inside the build; there is nothing to upload |
| Privacy policy | https://shaeen-adolt.online/privacy |
| Support page | https://shaeen-adolt.online/support |
| Account deletion | in the app: Profile → Delete account; without it: https://shaeen-adolt.online/delete-account |

| Workflow | What it does |
| --- | --- |
| **App Store check** | says what is still missing: key, bundle ID, app, push key, TestFlight testers. Uploads nothing |
| **iOS release (App Store)** | builds, signs and sends the app to TestFlight |
| **App Store listing** | puts texts, screenshots, categories, age rating and review notes into App Store Connect. Submits nothing |
| **App Store screenshots** | takes the screenshots with the real app on one of Expo's Macs and frames them; needs no Apple account |
| **iOS check** | builds the app unsigned and takes the same screenshots on GitHub's Macs; needs no Apple account |

GitHub shows the **Run workflow** buttons (Actions → the workflow → Run workflow) only once these files are on the
branch `main`. A first test in TestFlight works without that: steps 4 and 7 say how. The support page is live only after the
branch is merged and **Deploy** has run: do both before step 9.

**The bundle ID is `app.shaeen-adolt`** (`apps/mobile/app.json`; Apple allows no underscore, so it differs from
Android's `app.shaeen_adolt`). It is decided and can never change after the first upload.

| Step | Who | How long |
| --- | --- | --- |
| 1. D-U-N-S number | You | days, up to about two weeks |
| 2. Apple Developer Program | You | days: Apple checks the organization |
| 3. Key for GitHub | You | 10 minutes |
| 4. Register the bundle ID | workflow, or you | 2 minutes |
| 5. Create the app | You | 5 minutes |
| 6. Push notifications | You | 10 minutes |
| 7. Build and TestFlight | workflow | see the step |
| 8. Try it on an iPhone | You | an hour |
| 9. The store page | workflow, then you | 30 minutes |
| 10. Submit | You | review usually takes a day or a few |

## 1. D-U-N-S number (You)

Apple enrolls an organization only with a D-U-N-S number: a free number for companies from Dun & Bradstreet.

1. Look it up: https://developer.apple.com/enroll/duns-lookup/. Your company may have one already.
2. If not, ask for one on the same page. Give the legal name and address exactly as in the company's registration papers.

## 2. Apple Developer Program (You)

You need:

- a legal entity (not a trade name or a branch), with its D-U-N-S number;
- the right to sign contracts for it: you are the owner or a director, or have it in writing;
- a work email **on the organization's own domain** (for example `name@shaeen-adolt.online`; a mail.ru, bk.ru or
  gmail address is refused) and a public website on that domain;
- an Apple Account with two-factor authentication;
- a card for 99 USD a year.

Then:

1. Make a mailbox on your domain if there is none, and use it for the Apple Account: https://account.apple.com.
2. https://developer.apple.com/programs/enroll/ → Start your enrollment → entity type **Company / Organization**.
3. Fill in the form. Apple may call or write to check it.
4. After the approval: accept the agreement and pay.

If your country can't be chosen on the form, write to Apple before going on:
https://developer.apple.com/contact/. Enrolling as an **Individual** also works technically, but the store then shows
that person's own name as the seller.

## 3. A key for GitHub (You)

With it the workflows register the app, sign it and upload it.

1. https://appstoreconnect.apple.com → **Users and Access** → **Integrations** → App Store Connect API →
   **Team Keys**. The first time: Request Access → accept.
2. **Generate API Key** (+): name `GitHub`, access **Admin**. A weaker role can't make signing certificates.
3. Copy the **Issuer ID** (above the list) and the **Key ID**. Download the key, an `AuthKey_….p8` file. Apple lets
   you download it only once: keep it safe.
4. GitHub → the repository → Settings → Environments → `production` → Add environment secret:

| Secret | Value |
| --- | --- |
| `APP_STORE_KEY_ID` | the Key ID, 10 characters |
| `APP_STORE_ISSUER_ID` | the Issuer ID, like `57246542-96fe-1a63-e053-0824d011072a` |
| `APP_STORE_KEY` | everything in the `.p8` file, with its first and last lines (`-----BEGIN PRIVATE KEY-----` …) |

Three more are there already from Google Play: `EXPO_TOKEN`, `REVIEW_CODE` (the reviewers' sign-in code) and the
optional variables `LEGAL_OPERATOR` and `SUPPORT_EMAIL` ([GOOGLE_PLAY.md](GOOGLE_PLAY.md), step 1). Don't send any of these
in a chat or put them in a file of this repository: it is public.

## 4. Register the bundle ID

Actions → **App Store check** → Run workflow. It checks the key and registers `app.shaeen-adolt` with push notifications.
Its summary lists what is still open; run it again any time.

By hand, while the button is not there yet: https://developer.apple.com/account/resources/identifiers/list → **+** →
**App IDs** → Continue → **App** → Continue → Description `Shaeen Adolt`, Bundle ID **Explicit** `app.shaeen-adolt`, tick
**Push Notifications** in the list → Continue → **Register**.

## 5. Create the app in App Store Connect (You)

Apple lets only a person do this. https://appstoreconnect.apple.com → **Apps** → **+** → **New App**:

- Platforms: **iOS**
- Name: `Shaeen Adolt`. If it is taken, choose another one of up to 30 characters and put it in
  `docs/app-store/metadata/en-US/name.txt` too
- Primary Language: **English (U.S.)**
- Bundle ID: the one with `app.shaeen-adolt`
- SKU: `shaeen-adolt` (only you see it)
- User Access: Full Access

## 6. Push notifications (You)

Without this the app works, but iPhones get no order notifications.

1. https://developer.apple.com/account/resources/authkeys/list → **+** → name `Expo push` → tick **Apple Push
   Notifications service (APNs)** → Configure → environment **Sandbox & Production**, **Team Scoped** → Save → Continue →
   Register.
2. Download the `.p8` file (again, only once) and note its Key ID.
3. GitHub → the repository → Settings → Environments → `production` → add two more secrets:

| Secret | Value |
| --- | --- |
| `APPLE_PUSH_KEY_ID` | this key's Key ID |
| `APPLE_PUSH_KEY` | everything in this key's `.p8` file, with its first and last lines |

The release in step 7 gives the key to Expo, which sends the notifications, and its summary says so. **App Store check** does it too,
without a build: with the button under Actions, or from any branch with a tag such as `app-store-check-1`. There is nothing to
fill in on Expo's website: its iOS page asks for a distribution certificate and a password too, which are for builds and which
the release makes for itself.

This key is another one than in step 3. Both files end in `.p8`: don't mix them up.

Once Expo has the key, the two secrets are no longer needed; they are only there to pass it on.

## 7. Build it and send it to TestFlight

Start **iOS release (App Store)** in either of two ways:

- **With a tag**, from any branch: GitHub → Releases → Draft a new release → Choose a tag → type `ios-v1.0.0` → Create new tag →
  Target: the branch with this work → Publish release.
- **With the button** Actions → iOS release (App Store) → Run workflow.

It first checks the key, the bundle ID and the app in App Store Connect, and stops at once if one is missing. Then it builds, signs,
uploads, and waits until Apple has processed the build. The build is then in App Store Connect → the app → **TestFlight**.

It builds on **Expo's Macs**, in the project where the push key is. Expo's free plan has a limited number of builds a month, which wait
in a slower queue; at the limit new builds stop until the next month, and nothing is charged. On a paid Expo plan each build uses
its credit. Expo gets the signing files of this build and, for the upload, the key from step 3.

The other way is **GitHub's Macs**, where the key stays with GitHub: choose `github` under Run workflow, or end the tag with
`-github` (`ios-v1.0.0-github`). They are free, but can be short: if the run ends with "The job was not acquired by Runner", open it →
**Re-run jobs** → Re-run failed jobs, or take Expo's.

The signing certificate is made for each run and taken back at its end, so there are no signing files to keep; apps already in the
store are not affected.

For each later release, raise `version` in `apps/mobile/app.json` (what users see, such as 1.0.1). The build number goes up by
itself.

## 8. Try it on an iPhone (You)

1. App Store Connect → the app → **TestFlight** → Internal Testing → **+** → group `Team`, with automatic distribution.
   Add yourself. (Others need an account in your team first: Users and Access → +, up to 100 people.)
   Take care that it is an **internal** group: a group under External Testing gets no invitation before Apple has reviewed the
   build. **App Store check** shows how many testers each group has, and whether they are invited.
2. On the iPhone install **TestFlight** from the App Store and open the invitation.
3. Go through one whole order with the three test accounts ([GOOGLE_PLAY.md](GOOGLE_PLAY.md), "The review accounts"):

- [ ] Sign in as the customer, choose Tashkent, order from "Shaeen Adolt Test Kitchen"
- [ ] As the venue owner: the order comes with a notification; accept it, mark it ready
- [ ] As the courier: Go online, allow location, take the order, switch to another app: the customer still sees the
      courier move
- [ ] Chat between customer and courier, and the report button at the top of the chat
- [ ] Take a photo and choose one from the library in the support chat
- [ ] Change the language; look at Farsi (right to left)
- [ ] Make a new account with your own number, then Profile → Delete account

The simulator can't show notifications from Apple, the camera or real movement, so this is the only check of those.

## 9. The store page

1. Actions → **App Store listing** → Run workflow. It fills in the texts and screenshots in three languages, categories (Food &
   Drink, Shopping), age rating, copyright, and the notes and sign-in for the reviewers.
   It also sets the app's name in each language to the one in `docs/app-store/metadata/…/name.txt`.
   Uzbek, Farsi and Tajik are not languages of the App Store: phones in them show the English page, which has a short Persian text
   for Afghanistan. The app itself has all six. Texts in Arabic wait in `docs/app-store/not-published/`: the stores of Afghanistan,
   Uzbekistan, Tajikistan and Russia don't show Arabic, and the app has none. To publish them, move the folder to `metadata/`.
   After a change of the texts alone, tick **Only the texts**: screenshots, age rating and the reviewers' sign-in stay as they are.
2. The rest is **yours**, in App Store Connect → the app:

**App Review Information** (on the page of version 1.0.0): your first and last name and a phone number Apple can call. While
they are empty, the workflow takes the ones you gave for TestFlight (Test Information); what you type here it leaves alone.
Without either, it leaves out the reviewers' sign-in and says so: fill them in and run it again.

**App Privacy** → Privacy Policy URL is filled in → **Get Started** → "Yes, we collect data from this app". Tick the types below.
For each one: used for **App Functionality** only; **linked** to the user's identity: **Yes**; used for **tracking**: **No**.

| Group | Data type | What it is in the app |
| --- | --- | --- |
| Contact Info | Name | the profile |
| Contact Info | Phone Number | sign-in |
| Contact Info | Physical Address | where to deliver |
| Financial Info | Other Financial Info | payout details of couriers and venues |
| Location | Precise Location | the courier's position; a customer's when they tap "My location" |
| User Content | Emails or Text Messages | chat between customer and courier |
| User Content | Photos or Videos | chat photos, courier documents, venue pictures |
| User Content | Customer Support | chat with support |
| User Content | Other User Content | order comments and ratings |
| Identifiers | User ID | the account |
| Identifiers | Device ID | the push notification address |
| Purchases | Purchase History | orders |
| Other Data | Other Data Types | courier documents: vehicle, licence, ID |

Then **Publish**. Apple's key can't fill this form, and the app can't be submitted without it.

**App Information** → Age Rating: open it once and look through the answers (chat, content from users and shared location: yes; everything
else: none). Change the answer on alcohol and tobacco if venues will sell them. Content Rights: "Yes, it contains third-party
content" and you have the rights: the venues give their photos and names.

**Pricing and Availability**: price **0 (Free)**; Availability → **Specific countries or regions** → only those where you deliver
(for example Uzbekistan and Afghanistan). You can add more later.

**Business** (top menu) → **Digital Services Act**: Apple asks every developer whether they are a *trader* in the EU. If the app is not
offered in the EU, say so. If it is, a company that sells there is normally a trader, and its address, phone and email appear on
the store page. This is a legal statement: decide it with whoever advises the company. The Paid Apps agreement and bank
details are not needed: the app is free and food is paid for in cash.

## 10. Submit (You)

Before you do:

- [ ] **Real sign-in codes work.** Set `PRELUDE_API_KEY` ([DEPLOY.md](DEPLOY.md)) and sign in with an ordinary number. Without it
      only the test numbers can sign in: a reviewer who tries their own number, and every real customer, is stuck.
- [ ] There are open venues in the countries you chose. Apple rejects apps that look like a demo.
- [ ] https://shaeen-adolt.online/support and https://shaeen-adolt.online/privacy open.
- [ ] `TEST_USERS` is on (the default) and the reviewers' code still works. Leave both alone until the review is over.
- [ ] Someone watches the support chat during the review.

Then App Store Connect → the app → version 1.0.0 → **Build** → **+** → pick the build you tested → Save → **Add for Review** →
**Submit to App Review**. Apple writes to the account's email. After the approval the app waits for you:
press **Release This Version**. It appears in the store within a day.

## If Apple rejects it

It happens to many first versions. Read the message in App Store Connect → App Review, answer there, and submit again. Likely ones for this
app:

| Guideline | What they say | What to do |
| --- | --- | --- |
| 2.1 | can't sign in, or needs more information | check the code with +998 00 000 00 01 yourself; point to the notes |
| 2.5.4 | background location not justified | explain that couriers share their position while online, and attach a screen recording from an iPhone of Go online → another app → the customer's map → Go offline |
| 5.1.1 | why a permission is needed | the texts are in `apps/mobile/locales/` and `app.json`: make the one they name more exact |
| 1.2 | content from users needs moderation | point to the report button in the chat and to the support team, who can block accounts |
| 2.3 | screenshots don't match | take new ones (below) and run **App Store listing** again |
| 3.1.1 | asks about in-app purchase | goods delivered in person are paid outside it: 3.1.3(e) |

## How the screenshots were made

The workflow **App Store screenshots** takes them with the real iPhone app on a simulator, against its own API with demo data:
made-up venue names, Samarkand, cash in so'm. The seven screens are home, venue list, menu, cart, order, the courier's order and
language. Each gets a frame and a caption from `.github/scripts/app-store/screenshots/captions.json`. A run counts as one iOS
build of your Expo plan. **iOS check** does the same on GitHub's Macs, which can be short.

After a change of the app's look: Actions → **App Store screenshots** → Run workflow (before the files are on `main`: publish a
tag such as `app-store-screenshots-1`, as in step 7) → download the artifact `app-store-screenshots` from the finished run → put
its folders into `docs/app-store/screenshots/` → run **App Store listing**.
