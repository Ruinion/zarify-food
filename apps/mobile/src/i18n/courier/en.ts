import type { CourierDict } from "./ru";

const en: CourierDict = {
  tabs: { work: "Work", cash: "Cash", earnings: "Earnings", profile: "Profile" },
  common: {
    back: "Back", close: "Close", retry: "Retry", cancel: "Cancel", loading: "Loading…", error: "Something went wrong",
    call: "Call", route: "Route", km: "{{n}} km", min: "min",
  },
  vehicles: { foot: "On foot", bike: "Bicycle", scooter: "Moped / scooter", car: "Car" },
  location: { notifTitle: "You're online", notifBody: "Zarify shares your location while you're online", foregroundOnly: "Your location is shared only while the app is open. Allow “Always” access so customers see you when it's closed" },
  work: {
    online: "Online", offline: "Offline", goOnline: "Go online", goOffline: "Go offline",
    offlineHint: "Go online to receive orders", skip: "Skip", offerFor: "For you · {{s}} s", waiting: "Looking for orders nearby…", waitingHint: "New orders will appear here automatically",
    offers: "Available orders", accept: "Take order", toStore: "to the venue", items: "Items: {{n}}",
    collect: "Collect from customer", tip: "tip {{amount}}", earn: "You earn", cashOnHand: "Cash on hand", cashLimit: "limit {{amount}}",
    limitReached: "Cash limit reached. Hand in your cash to take new cash orders.",
    activeOrder: "Current order", open: "Open", locationOff: "Location is off: orders are shown without distance",
    pending: "Your account is not activated yet", pendingHint: "We will let you know when you can go online.",
    storeCourier: "Courier of “{{name}}”",
  },
  order: {
    calling: "We're calling you now: answer, and we'll put you through to the customer. Neither of you sees the other's number.",
    you: "You",
    title: "Order #{{n}}",
    stepStore: "To the venue", stepCustomer: "To the customer", stepDone: "Delivered",
    arrived: "I'm here", pickedUp: "Picked up", delivered: "Handed over", problem: "Delivery problem",
    cooking: "The order is being prepared", ready: "The order is ready for pickup", waitHint: "Let the venue know you have arrived",
    arrivedAt: "You checked in at {{time}}",
    store: "Venue", customer: "Customer", items: "Order items",
    entrance: "entrance {{v}}", floor: "floor {{v}}", flat: "flat {{v}}", intercom: "intercom {{v}}",
    leaveAtDoor: "Leave at the door", comment: "Comment",
    collect: "Collect in cash", changeFrom: "Customer pays with {{from}}: change {{change}}", noChange: "No change needed",
    tipIncluded: "including {{amount}} tip",
    confirmTitle: "Order handed over?", confirmText: "Confirm you received {{amount}} in cash.", confirm: "Yes, received",
    failTitle: "What happened?", failText: "The order will be closed as not delivered. The venue and support will be notified.",
    reasons: { noAnswer: "Customer doesn't answer", wrongAddress: "Wrong address", refused: "Customer refused", other: "Other" },
    doneTitle: "Done!", doneText: "Order #{{n}} delivered. Thank you!", toWork: "Back to orders",
    failedText: "Order #{{n}} closed as not delivered.",
  },
  cash: {
    title: "Cash", toStore: "Hand in to “{{name}}”", toPlatform: "Hand in at the Zarify office",
    hint: "A staff member confirms the hand-in. After that the amount resets to zero.",
    open: "To hand in", onHand: "On hand now", limit: "Limit", byOrder: "By order", history: "Handed in before", empty: "No cash to hand in",
    order: "Order #{{n}}",
  },
  earnings: {
    bonus: "Bonus", owed: "Zarify owes you", owedHint: "Delivery pay, bonuses and card tips not paid out yet. Collect it at the hub or by transfer.", methods: { cash: "cash", transfer: "transfer", from_cash: "from cash handed in" },
    title: "Earnings", today: "Today", week: "7 days", all: "All time", deliveries: "Deliveries", pay: "Delivery pay", tip: "Tips",
    empty: "Completed deliveries will appear here", order: "#{{n}} · {{store}}",
  },
  docs: { title: "Documents", hint: "Photograph each document so the text is readable and nothing is cut off. An administrator checks them, usually within a day.", waiting: "Your documents are being checked. We'll let you know when you can go online.", allApproved: "All documents are approved.", privacy: "Only Zarify administrators see these photos.", kinds: { id_card: "ID card or passport", selfie: "Selfie", driver_license: "Driving licence", vehicle_registration: "Vehicle registration" }, how: { id_card: "The page with your photo and name", selfie: "Your face in good light, without sunglasses", driver_license: "The front of the licence", vehicle_registration: "The vehicle's registration certificate" }, statuses: { missing: "Not sent", pending: "Being checked", approved: "Approved", rejected: "Sent back", expired: "Expired" }, until: "Valid until {{date}}", reason: "Reason: {{reason}}", take: "Take a photo", retake: "Take again", choose: "Choose a photo", renew: "A document has expired. Send a new photo in your profile, under Documents.", pendingTodo: "Send photos of your documents: we check them before you start.", pendingReview: "Your documents are being checked. We'll let you know when you can go online.", upload: "Send documents", open: "Documents", someRejected: "Some were sent back: take new photos", someMissing: "Not all sent yet" },
  bonus: { peak: "Peak hours: +{{amount}} per delivery", weather: "Bad weather: +{{amount}} per delivery", until: "until {{time}}", hint: "The bonus counts for orders you take while it is on.", onOffer: "bonus +{{amount}}" },
  profile: {
    orderFood: "Order food for yourself",
    kind: "Type", kindPlatform: "Zarify courier", kindStore: "Courier of “{{name}}”", vehicle: "Vehicle",
    language: "Language", theme: "Theme", logout: "Sign out", themes: { registan: "Registan", emerald: "Emerald", garnet: "Garnet" },
  },
};
export default en;
