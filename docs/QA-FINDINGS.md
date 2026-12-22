# QA findings

Tested on 22 December 2026 against `main` at `20d4255`: the API, the phone app (its web build, in English) and the web panel.

**42 open defects: 13 high, 20 medium, 9 low.** The main path works for every role: ordering,
delivery, cash, pickup, joining as a courier or a venue, and support. The high ones should be fixed before a launch
in a new city.

- **High**: loses money, exposes private data, misleads customers or stops a role from doing its work.
- **Medium**: wrong in a less common case, or there is a way around it.
- **Low**: a small error or a confusing text.

Every defect below was reproduced by an automated test whose name starts with its id.

## Fix first

1. **Before opening another city**: UI-03, PAY-02, UI-01, UI-10.
2. **False claims to customers**: UI-02, PAY-03.
3. **Money and private data**: PAY-01, SEC-01, SEC-02, UI-08.
4. **Daily work of venues and support**: ORD-01, ORD-02, ORD-05.

## Summary

| Id | Severity | Defect |
| --- | --- | --- |
| [UI-03](#ui-03) | High | Customers outside Samarkand never see their city's venues |
| [PAY-02](#pay-02) | High | New couriers in small-value currencies get no cash orders |
| [UI-02](#ui-02) | High | Every venue and dish is labelled “Halal” |
| [PAY-03](#pay-03) | High | A venue's discount is shown but never given |
| [PAY-01](#pay-01) | High | A venue can be paid twice for the same debt |
| [SEC-01](#sec-01) | High | Venues receive couriers' bank account numbers |
| [SEC-02](#sec-02) | High | A cashier can change prices |
| [ORD-01](#ord-01) | High | Customers are not told that their order was declined |
| [ORD-02](#ord-02) | High | A venue cannot change the courier of its order |
| [ORD-05](#ord-05) | High | Admin order search by phone fails with a server error |
| [UI-01](#ui-01) | High | The first delivery time offered is often refused |
| [UI-08](#ui-08) | High | The next person on a phone sees the last person's orders |
| [UI-10](#ui-10) | High | A typed address cannot be used, with no explanation |
| [SEC-03](#sec-03) | Medium | Adding a courier can take an admin's or a venue's account away |
| [SEC-04](#sec-04) | Medium | A venue owner can remove an admin's rights |
| [SEC-05](#sec-05) | Medium | Public venue page returns internal data |
| [SEC-06](#sec-06) | Medium | Orders can be given to a blocked courier |
| [SEC-09](#sec-09) | Medium | Older sign-in codes stay valid |
| [SEC-10](#sec-10) | Medium | The limit of five code tries can be bypassed |
| [SEC-11](#sec-11) | Medium | A venue owner can rename or take over any customer account |
| [PAY-04](#pay-04) | Medium | A percent promo code without a cap gives nothing |
| [PAY-05](#pay-05) | Medium | A Zarify free-delivery code is paid for by the venue |
| [PAY-06](#pay-06) | Medium | The “first order” code works on every order |
| [PAY-07](#pay-07) | Medium | A courier can be given an order in another city and currency |
| [ORD-03](#ord-03) | Medium | A venue courier with two orders sees only one |
| [ORD-04](#ord-04) | Medium | Orders to any distance are accepted |
| [ORD-06](#ord-06) | Medium | A double tap places two orders |
| [ORD-10](#ord-10) | Medium | Orders the venue ignores stay open for ever |
| [ORD-11](#ord-11) | Medium | Ratings of popular venues stop moving |
| [UI-04](#ui-04) | Medium | The checkout suggests promo codes that may not work |
| [UI-05](#ui-05) | Medium | The cart's total is lower than the checkout's |
| [UI-06](#ui-06) | Medium | A lost connection signs the web panel out |
| [UI-09](#ui-09) | Medium | Customers do not see why an order was declined or cancelled |
| [SEC-07](#sec-07) | Low | Changing a role by API leaves a broken account |
| [SEC-08](#sec-08) | Low | The activity log misses some admin actions |
| [ORD-07](#ord-07) | Low | Very large amounts cause a server error |
| [ORD-08](#ord-08) | Low | Overlapping hours past midnight are accepted |
| [ORD-09](#ord-09) | Low | `?freeDelivery=false` returns only venues with free delivery |
| [UI-07](#ui-07) | Low | No waiting time shown when a code is asked for too soon |
| [UI-11](#ui-11) | Low | New venues show a rating of 0 |
| [UI-12](#ui-12) | Low | Couriers without documents read that one has expired |
| [UI-13](#ui-13) | Low | Clicking an order right after searching returns to the list |

## High

<a id="ui-03"></a>
### UI-03: Customers outside Samarkand never see their city's venues

**What happens.** The app always asks for Samarkand's venues: the city is a constant and no screen changes it. With an address in another active city, the home screen still lists Samarkand and leaves out that city's venue. This blocks a launch in Afghanistan or any second city.

**Where.** `apps/mobile/src/lib/state.ts:32`

**How to resolve.** Add a city choice on first start and in the profile (from `GET /cities`). Default it to the active city nearest the address or location. Clear the address and cart when the city changes.

<a id="pay-02"></a>
### PAY-02: New couriers in small-value currencies get no cash orders

**What happens.** Every courier starts with a cash limit of 10,000 minor units, whatever the currency. That is $100 but only 100 AFN or 100 UZS. In a Kabul-like city an approved, online courier was not offered a 350 AFN lunch. All orders are cash, so nothing is delivered until an admin raises each limit by hand.

**Where.** `apps/api/prisma/schema.prisma:407`; `assertCashCapacity` in `orders.service.ts`; dispatch

**How to resolve.** Store a default courier cash limit per city, next to the tariff, and copy it when a courier is approved. Raise the limit of existing couriers in a migration.

<a id="ui-02"></a>
### UI-02: Every venue and dish is labelled “Halal”

**What happens.** The badge on the venue page and in every dish sheet is fixed text. A venue saved as not halal still shows it. The dish sheet also always says “No alcohol”. For these markets this is a false claim about food.

**Where.** `apps/mobile/src/app/store/[id].tsx:74`; `apps/mobile/src/ui/parts.tsx:195`

**How to resolve.** Show the badge only when `store.halal` is true and its certificate has not run out. Remove “No alcohol” until the menu has such a field.

<a id="pay-03"></a>
### PAY-03: A venue's discount is shown but never given

**What happens.** With “Menu discount 15%” set, the app crosses out a higher, made-up price and charges the ordinary one. The API never uses `discountPercent`. Customers are shown a discount that does not exist.

**Where.** `apps/mobile/src/app/store/[id].tsx:101`; `packages/shared/src/pricing.ts`

**How to resolve.** Decide what the field means. Either apply the percent in the API's pricing and show the real old price, or remove the field and the crossed-out price.

<a id="pay-01"></a>
### PAY-01: A venue can be paid twice for the same debt

**What happens.** Four identical payout requests sent at once were all recorded, and the balance went from what Zarify owed to −$25.50. The balance is read first and the payment written later, with nothing between them. A double click or two admins can do this.

**Where.** `apps/api/src/admin/admin.controller.ts:369-386`

**How to resolve.** Check the balance and write the entry in one transaction that locks the venue's row (`SELECT … FOR UPDATE`). Also accept an idempotency key from the form.

<a id="sec-01"></a>
### SEC-01: Venues receive couriers' bank account numbers

**What happens.** The order data sent to a venue includes the courier's whole database row: bank account and holder, cash limit and location. Any cashier can read it in the browser's network tab. The venue's courier list returns too much as well.

**Where.** `apps/api/src/store/store.controller.ts:98`; `apps/api/src/orders/orders.service.ts:293`; `partner/stores/:id/couriers`

**How to resolve.** Return named fields only: name, phone, online, vehicle, arrival. Add a test that no partner answer contains `payout` fields.

<a id="sec-02"></a>
### SEC-02: A cashier can change prices

**What happens.** The full edit refuses cashiers, but the stop-list request (`PATCH …/items/:id`) also accepts a price. A cashier set a $15.00 dish to $0.01.

**Where.** `apps/api/src/store/store.controller.ts:118-125`

**How to resolve.** Accept only `available` there, or require owner or manager when a price is sent.

<a id="ord-01"></a>
### ORD-01: Customers are not told that their order was declined

**What happens.** When the venue declines an order, the customer gets no push. The same applies to a failed delivery. Someone who has closed the app keeps waiting for food.

**Where.** `apps/api/src/orders/orders.service.ts:414-426`

**How to resolve.** Send a push for `rejected` and `failed_delivery` with the reason, in all 6 languages.

<a id="ord-02"></a>
### ORD-02: A venue cannot change the courier of its order

**What happens.** The “Courier: …” button opens a list where every choice fails with “Courier can only be changed before pickup”, although the order has not been picked up. If the courier falls ill, only an admin can help.

**Where.** `apps/api/src/orders/orders.service.ts:508-512` (updates only orders with `courierId: null`)

**How to resolve.** Drop the `courierId: null` condition for cooking and ready orders, compare with the courier that was read, and tell the old courier by push.

<a id="ord-05"></a>
### ORD-05: Admin order search by phone fails with a server error

**What happens.** Typing a customer's phone digits returns error 500, because the digits are also searched as an order number that does not fit the column. The search box says it takes a phone.

**Where.** `apps/api/src/admin/admin.controller.ts:118-126`

**How to resolve.** Search by number only when the value is at most 2,147,483,647.

<a id="ui-01"></a>
### UI-01: The first delivery time offered is often refused

**What happens.** From half past every hour the first slot starts in less than 30 minutes, which the API refuses. “Place order” goes grey and the reason is far down the page. The slots also use the phone's clock and time zone and ignore the venue's opening hours.

**Where.** `apps/mobile/src/app/checkout.tsx:16-25`; `apps/api/src/orders/orders.service.ts:179`

**How to resolve.** Have the API return the available slots for the venue, in the city's time zone and within its opening hours. As a quick fix, skip slots that start in under 45 minutes.

<a id="ui-08"></a>
### UI-08: The next person on a phone sees the last person's orders

**What happens.** After signing out and signing in with another number, the Orders tab shows the previous person's orders. The address and the cart also stay on the phone.

**Where.** `apps/mobile/src/lib/state.ts:108` (`signOut`); `apps/mobile/src/app/_layout.tsx:14`

**How to resolve.** On sign-out clear the query cache, the cart and the address. Do the same when the API answers 401. The web panel already clears its cache.

<a id="ui-10"></a>
### UI-10: A typed address cannot be used, with no explanation

**What happens.** A new customer who types the street finds “Deliver here” disabled, although a pin already stands on the map. The point only counts after the map is moved, and nothing says so. This is an early step of a first order.

**Where.** `apps/mobile/src/app/address.tsx:86`

**How to resolve.** Keep the button active. When pressed without a point, look the typed street up, or ask to move the pin with a visible message.

## Medium

<a id="sec-03"></a>
### SEC-03: Adding a courier can take an admin's or a venue's account away

**What happens.** Entering the phone of an admin or venue staff in “Add courier” turns that account into a courier. The new courier is active by default without any document check, and saving again without a vehicle erases it.

**Where.** `apps/api/src/admin/admin.controller.ts:212-236`

**How to resolve.** Refuse phones that have another role (`user_has_other_role`), create Zarify couriers as pending, and change only the fields sent.

<a id="sec-04"></a>
### SEC-04: A venue owner can remove an admin's rights

**What happens.** If an admin is also on a venue's staff list, the owner removing them makes the admin an ordinary customer.

**Where.** `apps/api/src/store/partner-manage.controller.ts:261`; `apps/api/src/admin/admin.controller.ts:360`

**How to resolve.** Reset the role only when it is `store_staff`.

<a id="sec-05"></a>
### SEC-05: Public venue page returns internal data

**What happens.** Anyone can read a venue's internal review notes, partner id and private phone through the public API. A customer's orders carry the same fields.

**Where.** `apps/api/src/catalog/catalog.controller.ts:104`; `apps/api/src/orders/orders.service.ts:85`

**How to resolve.** Return a fixed list of public fields in both places.

<a id="sec-06"></a>
### SEC-06: Orders can be given to a blocked courier

**What happens.** Assigning by hand checks the courier's status but not whether the user is blocked. A blocked person cannot open the app, so the order is stuck.

**Where.** `apps/api/src/orders/orders.service.ts:505-506, 534-535`

**How to resolve.** Check `user.blocked` in both assignments, and set the courier offline when a user is blocked.

<a id="sec-09"></a>
### SEC-09: Older sign-in codes stay valid

**What happens.** After signing in with a newer code, the earlier one still works until it expires.

**Where.** `apps/api/src/auth/auth.service.ts:91-94, 118`

**How to resolve.** On success mark all open codes of that phone as used.

<a id="sec-10"></a>
### SEC-10: The limit of five code tries can be bypassed

**What happens.** Of 40 guesses sent at once, 20 were checked. In production the limit of 20 requests per 15 minutes per address reduces the risk, but a 4-digit code leaves little margin.

**Where.** `apps/api/src/auth/auth.service.ts:95, 115`

**How to resolve.** Count the try before checking, in one statement: `UPDATE … SET attempts = attempts + 1 WHERE id = … AND attempts < 5`.

<a id="sec-11"></a>
### SEC-11: A venue owner can rename or take over any customer account

**What happens.** Adding a customer's phone to the staff list changes that person's name and role without asking them.

**Where.** `apps/api/src/store/partner-manage.controller.ts:225-241`

**How to resolve.** Send an invitation the person accepts in the app. Never overwrite an existing name.

<a id="pay-04"></a>
### PAY-04: A percent promo code without a cap gives nothing

**What happens.** The form says “0 means no cap”, but the pricing treats 0 as a maximum discount of 0. A new 20% code created with the default gives $0.

**Where.** `packages/shared/src/pricing.ts:77`

**How to resolve.** Treat 0 as no cap in the pricing.

<a id="pay-05"></a>
### PAY-05: A Zarify free-delivery code is paid for by the venue

**What happens.** A venue that delivers itself loses its delivery fee when the customer uses a Zarify code (it kept $3.82 instead of $4.42).

**Where.** Settlement on delivery in `apps/api/src/orders/orders.service.ts`; `packages/shared/src/pricing.ts`

**How to resolve.** Record the waived fee as Zarify's debt to the venue, or limit such codes to venues Zarify delivers for.

<a id="pay-06"></a>
### PAY-06: The “first order” code works on every order

**What happens.** The home banner offers ZARIFY10 for the first order, but nothing limits its use.

**Where.** Promo check in `apps/api/src/orders/orders.service.ts:164`

**How to resolve.** Add “first order only” and “uses per customer” to promo codes and check them when quoting and ordering.

<a id="pay-07"></a>
### PAY-07: A courier can be given an order in another city and currency

**What happens.** Assigning by hand does not compare cities. The courier's cash on hand then adds up different currencies, and handing in fails with “Cash in different currencies”.

**Where.** `adminAssign` in `apps/api/src/orders/orders.service.ts`; `apps/api/src/orders/cash.service.ts:22-34, 65`

**How to resolve.** Refuse couriers of another city, and count cash per currency.

<a id="ord-03"></a>
### ORD-03: A venue courier with two orders sees only one

**What happens.** A venue can give a courier a second order, but the courier's app shows one.

**Where.** `apps/api/src/orders/orders.service.ts` (`assignOwnCourier`; `findFirst` in the courier's data)

**How to resolve.** Either refuse the second order, as for Zarify couriers, or show a list in the courier's app.

<a id="ord-04"></a>
### ORD-04: Orders to any distance are accepted

**What happens.** In a city without delivery zones, an address in Moscow was priced for delivery from Samarkand.

**Where.** Quote in `apps/api/src/orders/orders.service.ts`

**How to resolve.** Add a maximum delivery distance per city (for example 15 km) that applies when no zone is set.

<a id="ord-06"></a>
### ORD-06: A double tap places two orders

**What happens.** The same order sent twice at once is created twice. A retry on a bad connection has the same effect.

**Where.** `POST /orders`

**How to resolve.** Send an idempotency key from the checkout and keep it unique per customer.

<a id="ord-10"></a>
### ORD-10: Orders the venue ignores stay open for ever

**What happens.** After 6 hours without an answer the order is still “Waiting for confirmation”, and nobody has been told.

**Where.** `apps/api/src/orders/orders.service.ts` (`releaseDue`)

**How to resolve.** Remind the venue after 3 minutes, alert the admins after 7, and cancel with a push to the customer after 15.

<a id="ord-11"></a>
### ORD-11: Ratings of popular venues stop moving

**What happens.** The average is stored rounded to 0.1 and updated from that. 200 one-star ratings left a venue at 4.8, where 4.4 is correct. Courier ratings use the same method.

**Where.** `rate` in `apps/api/src/orders/orders.service.ts`

**How to resolve.** Store the sum and the count, or recompute from the ratings table. Round only for display. Recompute existing ratings once.

<a id="ui-04"></a>
### UI-04: The checkout suggests promo codes that may not work

**What happens.** ZARIFY10, DOSTAVKA and JUMA15 are fixed text. A code switched off by the admin is still suggested.

**Where.** `apps/mobile/src/app/checkout.tsx`; banners in `apps/mobile/src/app/(tabs)/index.tsx`

**How to resolve.** Load the suggested codes and the banners from the API.

<a id="ui-05"></a>
### UI-05: The cart's total is lower than the checkout's

**What happens.** The cart leaves out the service fee ($5.99 against $6.28).

**Where.** `apps/mobile/src/app/(tabs)/cart.tsx`

**How to resolve.** Show the service fee in the cart and use the quote's total.

<a id="ui-06"></a>
### UI-06: A lost connection signs the web panel out

**What happens.** If the first request fails while the page loads, the panel shows the sign-in page. A venue on weak internet may miss orders.

**Where.** `apps/web/src/lib/auth.tsx` (`.catch(() => setUser(null))`)

**How to resolve.** Sign out only on 401. Otherwise show “no connection” and retry.

<a id="ui-09"></a>
### UI-09: Customers do not see why an order was declined or cancelled

**What happens.** The venue chooses a reason, but the order page never shows it.

**Where.** `apps/mobile/src/app/order/[id].tsx`

**How to resolve.** Show `cancelReason` under the status. Send a reason code so it can be translated.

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

**What happens.** A courier added by an admin is told “A document has expired” though none was ever sent.

**Where.** `apps/mobile/src/app/courier/(tabs)/index.tsx`

**How to resolve.** Use separate texts for missing and expired documents.

<a id="ui-13"></a>
### UI-13: Clicking an order right after searching returns to the list

**What happens.** On a slow connection, an admin who types a number and clicks the order within a third of a second is sent back to the list: the search rewrites the address while the order's page is loading, which cancels it.

**Where.** `apps/web/src/app/admin/orders/page.tsx:49-54`

**How to resolve.** Cancel the search timer when a row is opened, or keep the typed text in the address with `history.replaceState`.

## Seen in the code, not tested

These came from reading the code. No test proves them, and some are business decisions.

- A failed delivery writes no payment: the courier earns nothing for the trip and the venue is not paid for the food. Decide who bears it.
- Anyone can ask for 10 codes for somebody else's number, which then cannot sign in for a day.
- Production uses one fixed admin code until the SMS provider is connected.
- “Call Zarify couriers if no own courier is free” can be switched on but nothing uses it.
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
| `known-defects.e2e.test.ts` | The defects above that are in the API |

**Not tested:** native iOS and Android builds (camera, push, background location), real SMS and calls, Yandex Maps, production itself,
load, accessibility, browsers other than Chromium.

**Open work.** [Pull request 12](https://github.com/ruinion/zarify-food/pull/12) was not run. Read against this list, it still has UI-01, UI-02,
UI-03, UI-04, UI-08 and UI-10, and its API changes do not touch the causes of the money and access defects.

## Running the tests

```bash
pnpm test                                                        # all API and unit tests
pnpm -F @zarify/e2e exec playwright test --project=journeys --no-deps   # journeys only
QA_STRICT=1 pnpm -F @zarify/api exec vitest run known-defects           # shows each API defect as a failure
```

The tests of known defects describe the correct behaviour and **pass while the defect is open**, so CI stays green. When a defect is
fixed its test fails and asks to be turned into an ordinary one: replace `knownDefect(...)` with `it(...)` or `test(...)` and mark the
finding closed here.
