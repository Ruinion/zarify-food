# Design audit

Checked on 22 December 2026: every screen of the phone app (customer, courier, venue) and of the web panel (admin,
venue, public pages).

How: each screen was opened in a browser, photographed and measured by a script that looks for text cut off or outside
its box, contrast below 4.5:1, controls too small to tap and pages that scroll sideways. The pictures were then
looked at one by one. Phone app: its web build in Russian at 390 and 320 px, and in Farsi at 390 px. Web panel: in
Russian at 1400 and 390 px.

**47 problems found, all changed in the code.** What a browser cannot show is [listed below](#to-check-on-a-real-phone).

- **High**: a person cannot finish what they came for, or loses something by accident.
- **Medium**: hard to read, understand or tap.
- **Low**: looks untidy.

## Phone app

### High

- **M-01: Dead ends.** A missing venue or order, or a lost connection, left an endless spinner or an empty screen, and a failed search said “nothing found”. These screens now say what happened, with a way back and a “Retry” button where trying again can help.
- **M-02: Clearing the cart and signing out happened at one tap.** Both now ask first.
- **M-03: Checkout without an address.** The order button did nothing. It now leads to the address screen.
- **M-04: A promo code could not be removed.** The promo sheet now has a button for it.
- **M-05: No way back from a scrolled venue page.** The categories slid under the phone's status bar. They now stay below it, next to a back button.
- **M-06: Venue staff without a venue could not sign out.** Their profile stayed on a spinner. It now opens.
- **M-07: The keyboard covered fields in sheets and at sign-in.** They now move above it.
- **M-08: The sign-in screen was wider than the phone.** Country codes now wrap.

### Medium

- **M-09: Low contrast.** Grey text, red text, white on gold, the gold logo on white, chat times, the numbers on the tabs, disabled buttons and the emerald theme's buttons. The colours in `packages/shared/src/theme.ts` are now held to 4.5:1 by a test.
- **M-10: Small tap targets.** Buttons, chips, steppers and icons are at least 40 px high.
- **M-11: The address form.** Four narrow fields in one row are now two by two, the “save as” buttons are even, and a saved address is not written twice.
- **M-12: Checkout times.** A wall of buttons is now one row that scrolls. Times after midnight say “tomorrow”.
- **M-13: The dish sheet had two “Add to cart” buttons, the lower one cut off.** One stays at the bottom, under − and +; once the dish is in the cart, it leads to the cart.
- **M-14: Venue facts were cut off.** Rating, time, delivery and minimum order are now a row that scrolls.
- **M-15: Banners looked tappable but were not.** Only those that lead somewhere act as buttons.
- **M-16: A courier with an order could not go offline and was not told why.** The reason is now under the button.
- **M-17: Icons shrank or vanished beside long text.** They keep their size.
- **M-18: Small phones (320 px).** Dish names in the cart, amounts on cards, the pickup button, the courier's buttons and screen titles no longer break or get cut off.
- **M-19: Farsi.** Order numbers and the “+” of phone numbers were on the wrong side, lists had a Latin comma, a sentence that starts with a Latin name ran left to right, and in the web build hearts and labels were not mirrored.
- **M-20: The phone's clock and battery were dark on the dark headers.** They are light there.
- **M-21: Secondary buttons and chosen tabs were hard to see** on grey and on the dark headers. They have their own colours.
- **M-22: The browser's black frame around the text being typed.** The field itself is outlined.

### Low

- **M-23:** Uneven padding in list cards, and white strips above and below maps.
- **M-24:** The support row had no arrow.
- **M-25:** The old price stuck to the new one.
- **M-26:** Home categories out of line, and an empty “Fast delivery” heading.
- **M-27:** Large “Repeat” buttons in the order list.
- **M-28:** Uneven buttons for change, tips and the venue's tabs.
- **M-29:** “× 3” on its own line, and “kg” not translated.
- **M-30:** Chat input and buttons out of line, and the payout sheet without padding.
- **M-31:** Order tracking: uneven spacing and “…” as a placeholder. Screen readers now read the rating stars.
- **M-32:** Venue cards: the delivery price was cut off and labels ran under the heart.
- **M-33:** The emerald theme had a blue tint.

## Web panel

### High

- **W-01: On a phone the menu filled the whole first screen.** It is now a bar at the top with a button that opens the sections.
- **W-02: Pages scrolled sideways on a phone**: a courier, a venue's application, documents and menu. They now fit.
- **W-03: Tall dialogs hid “Save”.** Their buttons stay at the bottom.

### Medium

- **W-04: Wide tables were cut off.** They scroll inside their frame, with a shadow where there is more.
- **W-05: The couriers table** had 10 columns and rows of three lines. It has 8 and fits a laptop.
- **W-06: The cities table** squeezed the tariff into eight lines.
- **W-07: Support on a phone** showed the list and the conversation one under the other. It shows one at a time, with a way back.
- **W-08: Dish editor and options:** the delete button wrapped onto a line of its own, and language tabs were cut off.
- **W-09: Reports without sales** showed an empty chart and a table with only its header. They say there is no data.
- **W-10: Small targets and narrow filters on a phone.** Buttons are 40–44 px high and filters take the full width.
- **W-11: The activity log** showed internal ids in the list. They are under “Details”.

### Low

- **W-12:** Page headers: actions floated in the middle, and links back looked different on every page.
- **W-13:** Status labels stretched to the full width, text off centre in wide buttons, icons stuck to numbers.
- **W-14:** Frames inside frames in forms, and colours that did not come from the theme.

## To check on a real phone

These changes are in the code, but a browser cannot show them:

- the keyboard moving sheets, sign-in and chat up (M-07);
- the light status bar on dark headers (M-20) and the space around the notch on the venue page (M-05).
