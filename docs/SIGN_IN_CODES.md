# Turning on sign-in codes (Prelude)

The code for this is in place; it needs a Prelude account. How it works: `apps/api/README.md`, "Sign-in codes".
Afghanistan (+93) gets WhatsApp first; if that can't deliver, Prelude moves on to its other channels, in an
order it picks (Telegram, SMS). Uzbekistan, Tajikistan, Kazakhstan, Kyrgyzstan, Turkmenistan and Turkey use the same
account with no further code; Prelude picks the channel there. Russia stays off.

## 1. Before the key: a real admin number

**Once the key is set, the placeholder numbers (`+998000000000` …) and `ADMIN_CODE` stop working**, because every
number then gets a real code. So first set the `ADMIN_PHONE` variable to a phone you hold, with its country
code, or nobody can open `/admin`. It may be a Russian number: the admin's gets codes through Prelude in any
country, while Russia stays off for everyone else.

## 2. The Prelude account

1. Sign up at https://prelude.so with the company's details and add a payment method.
2. Channels: turn on WhatsApp, Telegram and SMS for Afghanistan, and for each other launch country.
3. Template: text in Persian/Dari (`fa`), Uzbek, Tajik, Russian, Turkish and English. Languages without a text
   arrive in English. Put its id in the `PRELUDE_TEMPLATE_ID` variable.
4. Sender name (optional): without one, Prelude sends SMS through its own shared, registered senders. For the
   brand the app is published under, ask for a custom sender ID: SMS in Afghanistan (MTN), Uzbekistan (Ucell) and
   Turkey need it registered, about 2–3 weeks each.
5. Create an API key for the Verify API.

Ask Prelude's support before paying:

- Are WhatsApp and Telegram live for Afghanistan, and do they need our own WhatsApp Business account?
- Which Afghan operators does SMS reach (AWCC, Roshan, Etisalat, MTN/Atoma, Salaam), at what price each?
- Do their shared senders reach MTN Afghanistan, which refuses unregistered names, or do we need our own?
- What does a verification cost on top of the message?
- Is there a text in Dari and Pashto?
- Can we limit spending per day and per country? (Fake sign-ups that run up SMS costs are the main money risk.)

## 3. Switch it on

1. GitHub → Settings → Environments → `production` → add the **secret** `PRELUDE_API_KEY`.
2. Optional: Actions → **Prelude check** → Run workflow tells whether the key and `ADMIN_PHONE` are right, without deploying.
3. Run Deploy. It asks Prelude about the key first (no message is sent) and stops, with the server unchanged, if
   Prelude refuses it. The delivery webhook is set up by the deploy itself.
4. Sign in with a real Afghan number that has WhatsApp, then with one that has not, on each operator.
5. Locked out? Delete the secret `PRELUDE_API_KEY` and run Deploy again: `ADMIN_PHONE` then signs in with
   `ADMIN_CODE`.
6. Admin → overview shows per channel how many codes arrived, led to a sign-in, and what they cost.

To change which channel comes first, add a line to the `APP_ENV` secret and deploy again:

```
OTP_PREFERRED_CHANNELS=+93=whatsapp,+992=telegram
```
