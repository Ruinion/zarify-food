# QA findings

Tested on 22 December 2026 against `main` at `20d4255`: the API, the phone app (its web build, in English) and the web panel.

**9 open defects, all low.** All 13 high and 20 medium ones are [fixed](#fixed). The main path works for every
role: ordering, delivery, cash, pickup, joining as a courier or a venue, and support.

- **High**: loses money, exposes private data, misleads customers or stops a role from doing its work.
- **Medium**: wrong in a less common case, or there is a way around it.
- **Low**: a small error or a confusing text.

Every defect below was reproduced by an automated test whose name starts with its id.

## Summary

| Id | Severity | Defect |
| --- | --- | --- |
| [SEC-07](#sec-07) | Low | Changing a role by API leaves a broken account |
| [SEC-08](#sec-08) | Low | The activity log misses some admin actions |
| [ORD-07](#ord-07) | Low | Very large amounts cause a server error |
| [ORD-08](#ord-08) | Low | Overlapping hours past midnight are accepted |
| [ORD-09](#ord-09) | Low | `?freeDelivery=false` returns only venues with free delivery |
| [UI-07](#ui-07) | Low | No waiting time shown when a code is asked for too soon |
| [UI-11](#ui-11) | Low | New venues show a rating of 0 |
| [UI-12](#ui-12) | Low | Couriers without documents read that one has expired |
| [UI-13](#ui-13) | Low | Clicking an order right after searching returns to the list |

## Low

<a id="sec-07"></a>
### SEC-07: Changing a role by API leaves a broken account

**What happens.** Making a user a courier with `PATCH /admin/users/:id` creates no courier record, so their app fails.

**Where.** `apps/api/src/admin/admin.controller.ts:431-437`

**How to resolve.** Allow only `admin` and `customer` there, and direct the others to their own forms.

<a id="sec-08"></a>
### SEC-08: The activity log misses some admin actions

**What happens.** Support assignments and changes an admin makes through a venue's pages are not recorded.

**Where.** `apps/api/src/admin/audit.interceptor.ts`

**How to resolve.** Apply the interceptor to every changing request made by an admin.

<a id="ord-07"></a>
### ORD-07: Very large amounts cause a server error

**What happens.** A price, minimum order or promo cap of 3,000,000,000 returns 500.

**Where.** `partner-manage.controller.ts:24`; `admin.controller.ts:329, 420`

**How to resolve.** Use one shared limit for amounts, as cities already do.

<a id="ord-08"></a>
### ORD-08: Overlapping hours past midnight are accepted

**What happens.** 18:00–02:00 together with 20:00–23:00 is saved.

**Where.** `packages/shared/src/hours.ts`

**How to resolve.** Add 24 hours to an end before its start when comparing.

<a id="ord-09"></a>
### ORD-09: `?freeDelivery=false` returns only venues with free delivery

**What happens.** The text “false” is read as true. The app does not send it today.

**Where.** `apps/api/src/catalog/catalog.controller.ts:21`

**How to resolve.** Accept only `true` and `false` as words.

<a id="ui-07"></a>
### UI-07: No waiting time shown when a code is asked for too soon

**What happens.** The app offers “Send the code again” at once, and pressing it does nothing visible.

**Where.** `apps/mobile/src/app/login.tsx`

**How to resolve.** Return the seconds left with `otp_too_soon` and start the countdown.

<a id="ui-11"></a>
### UI-11: New venues show a rating of 0

**What happens.** A venue nobody has rated looks like the worst one.

**Where.** `apps/mobile/src/ui/parts.tsx:44`; `store/[id].tsx`

**How to resolve.** Show “New” until there are ratings.

<a id="ui-12"></a>
### UI-12: Couriers without documents read that one has expired

**What happens.** A courier who now needs another document (for example, after changing to a car) is told “A document has expired” though none was ever sent.

**Where.** `apps/mobile/src/app/courier/(tabs)/index.tsx`

**How to resolve.** Use separate texts for missing and expired documents.

<a id="ui-13"></a>
### UI-13: Clicking an order right after searching returns to the list

**What happens.** On a slow connection, an admin who types a number and clicks the order within a third of a second is sent back to the list: the search rewrites the address while the order's page is loading, which cancels it.

**Where.** `apps/web/src/app/admin/orders/page.tsx:49-54`

**How to resolve.** Cancel the search timer when a row is opened, or keep the typed text in the address with `history.replaceState`.

## Fixed

Each has a test that keeps it fixed.

### High

- **UI-03: Customers outside Samarkand never see their city's venues.** The active city nearest the delivery address is used. Without an address the customer picks a city on the address screen, and an applicant courier picks one in the form. Changing the city clears the address and the cart.
- **PAY-02: New couriers in small-value currencies get no cash orders.** Every currency has a usual limit of about $100 (7,000 AFN, 1,200,000 UZS). A city can set its own (admin, city form), and an admin can still set one courier's. Couriers left at the old 10,000 now follow their city.
- **UI-02: Every venue and dish is labelled “Halal”.** The badge shows only for a venue marked halal whose certificate has not run out. “No alcohol” is gone.
- **PAY-03: A venue's discount is shown but never given.** The menu discount is now given: menu, cart and order use the reduced price of dishes and extras, and the crossed-out price is the real one. The venue pays for it: its subtotal and Zarify's commission are counted after the discount.
- **PAY-01: A venue can be paid twice for the same debt.** The balance check and the payment are one transaction that locks the venue, so one payment is recorded and the others are refused.
- **SEC-01: Venues receive couriers' bank account numbers.** Venue answers contain only the courier's id, name, phone and vehicle (plus status and cash to hand in, in the venue's own courier list).
- **SEC-02: A cashier can change prices.** The stop-list request takes only “available”. Prices change in the menu editor, which refuses cashiers.
- **ORD-01: Customers are not told that their order was declined.** The customer gets a push for a declined order and for one that could not be handed over, in 6 languages.
- **ORD-02: A venue cannot change the courier of its order.** A venue can change its courier until pickup. The new and the old courier are both told by push.
- **ORD-05: Admin order search by phone fails with a server error.** Digits too long for an order number are searched only as a phone.
- **UI-01: The first delivery time offered is often refused.** The API returns the hours a venue can take orders for, in its time zone, within its opening hours and at least 45 minutes ahead. The checkout refreshes them every minute.
- **UI-08: The next person on a phone sees the last person's orders.** Signing out, or being signed out by the server, clears loaded data, the cart and the address.
- **UI-10: A typed address cannot be used, with no explanation.** “Deliver here” always answers. It puts the pin on the typed street and asks to check it, or asks to move the map when the street is not found.

### Medium

- **SEC-03: Adding a courier can take an admin's or a venue's account away.** A phone with another role is refused. A new Zarify courier waits until their documents are approved, and no way around the check is left; a venue's own courier starts at once. Saving a courier again changes only the fields sent.
- **SEC-04: A venue owner can remove an admin's rights.** Removing someone from the staff makes them a customer only if they were venue staff; an admin stays an admin.
- **SEC-05: Public venue page returns internal data.** The venue page, the city list and a customer's orders return a fixed list of public fields. A courier also gets the venue's phone.
- **SEC-06: Orders can be given to a blocked courier.** Both ways of assigning refuse a blocked courier. Blocking someone takes them offline and passes the order offered to them to the next courier.
- **SEC-09: Older sign-in codes stay valid.** Signing in ends every earlier code of that phone.
- **SEC-10: The limit of five code tries can be bypassed.** The database counts the try before the code is checked: of any number of guesses sent at once, five are checked.
- **SEC-11: A venue owner can rename or take over any customer account.** Someone who already has an account gets an invitation, in the app and on the web panel, and joins when they accept. Their name is never changed. A new phone is added at once, as before.
- **PAY-04: A percent promo code without a cap gives nothing.** A maximum of 0 means no cap.
- **PAY-05: A Zarify free-delivery code is paid for by the venue.** The delivery fee a code waived is saved on the order, and Zarify owes it to a venue that delivers itself.
- **PAY-06: The “first order” code works on every order.** A code can be for the first order only, or for a number of uses per customer. ZARIFY10 is for the first order. Orders that were cancelled, declined or not delivered do not count.
- **PAY-07: A courier can be given an order in another city and currency.** A courier of another city is refused. Cash is counted and handed in one currency at a time.
- **ORD-03: A venue courier with two orders sees only one.** The courier's app lists every order they have, and the customer of each sees where the courier is.
- **ORD-04: Orders to any distance are accepted.** Each city has a maximum distance from the venue, 15 km unless the admin sets another. It applies while the city has no delivery zones.
- **ORD-06: A double tap places two orders.** The checkout sends one key for all its tries, and the API answers a repeated key with the order already placed.
- **ORD-10: Orders the venue ignores stay open for ever.** The venue is reminded after 3 minutes, the admins are alerted after 7, and after 15 the order is cancelled and the customer told. An order for later counts from when the venue gets it.
- **ORD-11: Ratings of popular venues stop moving.** Averages are kept exact and rounded only when shown. Existing ones are worked out again from the ratings when the update is installed, where all of a venue's or courier's ratings are in the database.
- **UI-04: The checkout suggests promo codes that may not work.** The checkout suggests, and the home screen shows, the codes the admin marked “show in the app”. The checkout leaves out those this customer cannot use.
- **UI-05: The cart's total is lower than the checkout's.** The cart shows the service fee and the total the checkout will ask for.
- **UI-06: A lost connection signs the web panel out.** Only the server's refusal signs out. Without a connection the panel says so and tries again every 5 seconds.
- **UI-09: Customers do not see why an order was declined or cancelled.** The order page shows the reason under the status: a usual one in the customer's language, anything else as it was written. The admin's cancel form says that the customer sees the text.

## Seen in the code, not tested

These came from reading the code. No test proves them, and some are business decisions.

- A failed delivery writes no payment: the courier earns nothing for the trip and the venue is not paid for the food. Decide who bears it.
- Anyone can ask for 10 codes for somebody else's number, which then cannot sign in for a day.
- Production uses one fixed admin code until the SMS provider is connected.
- “Call Zarify couriers if no own courier is free” can be switched on but nothing uses it.
- A promo code's maximum discount has no currency: 500 is $5.00 but only 5 AFN.
- Nobody is alerted when no courier is found for an order.
- A courier cannot give an order back before pickup.
- A weekday promo code is checked on the day of ordering, not the day of delivery.
- The venue's “today” starts at midnight UTC, not in the city's time zone.
- Order lists stop at 100–200 rows with no next page.

## What was tested

| Role | Journeys in the browser (`e2e/tests/journeys`) |
| --- | --- |
| Customer | First visit, address, cart, sign-up at checkout, tracking, chat, rating; pickup; cancelling; declined order and repeat; one venue per cart, favourites, minimum order; promo code; support; signing out |
| Zarify courier | Applying with documents, one sent back; going online, taking an offer, arrival, pickup, delivery, earnings; nobody at the door |
| Venue's own courier | Assigned by the venue, delivery, cash handed in to the venue |
| Owner, manager, cashier | Web board and phone; menu, stop-list, staff, closing, pickup never collected; what a cashier may not do |
| Venue applicant | Application, documents, menu, review, approval, visible to customers |
| Admin | Order search, assigning, cancelling, cash hand-in, courier and venue review, promo codes, blocking, payment to a venue, support |

| API tests (`apps/api/test`) | |
| --- | --- |
| `access.e2e.test.ts` | Every route against every role; other people's orders, chats and addresses |
| `lifecycle.e2e.test.ts` | Every action from every order status; the money adds up for each way an order can end; simultaneous actions |
| `known-defects.e2e.test.ts` | The defects above that are in the API, open and fixed |

**Not tested:** native iOS and Android builds (camera, push, background location), real SMS and calls, Yandex Maps, production itself,
load, accessibility, browsers other than Chromium.

**Open work.** [Pull request 12](https://github.com/ruinion/zarify-food/pull/12) was not run. Read against this list, it does not have the fixes above. It changes many of the same files, so the two need merging.

## Running the tests

```bash
pnpm test                                                        # all API and unit tests
pnpm -F @zarify/e2e exec playwright test --project=journeys --no-deps   # journeys only
QA_STRICT=1 pnpm -F @zarify/api exec vitest run known-defects           # shows each API defect as a failure
```

The tests of known defects describe the correct behaviour and **pass while the defect is open**, so CI stays green. When a defect is
fixed its test fails and asks to be turned into an ordinary one: replace `knownDefect(...)` with `it(...)` or `test(...)` and move the
finding to “Fixed” here.
