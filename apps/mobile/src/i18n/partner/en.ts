import type { PartnerDict } from "./ru";

const en: PartnerDict = {
  tabs: { orders: "Orders", menu: "Stop-list", couriers: "Couriers", profile: "Venue" },
  common: { call: "Call", cancel: "Cancel", retry: "Retry", items: "Items: {{n}}", minAgo: "{{n}} min ago" },
  stores: { title: "Choose a venue", none: "You are not linked to any venue", noneHint: "Ask the owner to add you as staff." },
  venue: { state: { draft: "Fill in the application", pending: "Being checked", changes: "A few things to fix", rejected: "Application declined" }, hint: { draft: "Details, photos, documents, bank details and the menu are filled in on the partner website. Orders show up here once you are approved.", pending: "A check usually takes 1–2 working days. We'll send you a notification.", changes: "See the notes on the partner website and send the application again.", rejected: "The reason is on the partner website. If you disagree, write to support." }, open: "Open the application on the website" },
  orders: {
    customer: "Customer",
    docsSoon: "Some of the venue's documents run out soon ({{n}}). Upload new ones in the venue dashboard on the web: the venue keeps working while they are checked.", docsExpired: "Some of the venue's documents have run out ({{n}}). Upload new ones in the venue dashboard on the web: the venue keeps working while they are checked.",
    noShow: "The customer didn't come", noShowTitle: "Order #{{n}} never collected?", noShowText: "The order closes as not handed over, and it counts against the customer's cash payments.", noShowConfirm: "Yes, they didn't come", noShowReason: "The customer didn't come for the order",
    open: "Open", closed: "Closed", closedHint: "The venue is closed: customers can't order",
    tabs: { new: "New", work: "Cooking", workShop: "Packing", ready: "Ready", done: "History" },
    empty: "Nothing here yet", newAlert: "New order #{{n}}",
    accept: "Accept", reject: "Reject", ready: "Ready — call a courier", readyPickup: "Ready for pickup", readyOwn: "Ready",
    handover: "Handed to customer", cancel: "Cancel order", assign: "Assign a courier", reassign: "Courier: {{name}}",
    courierWaiting: "Looking for a courier", courierOnWay: "Courier {{name}} is on the way", courierArrived: "Courier {{name}} is here",
    pickup: "Pickup", delivery: "Delivery", ownDelivery: "Own delivery", cash: "Cash", card: "Card",
    scheduled: "For {{time}}", preorders: "Pre-orders: {{n}}", preordersHint: "They move to New, with a sound, when it is time to cook. You can also accept them earlier.", releaseAt: "Moves to New at {{time}}", back: "Back to orders", changeFrom: "Change from {{amount}}", comment: "Comment",
    rejectTitle: "Why are you rejecting?", cancelTitle: "Why are you cancelling?",
    reasons: { busy: "Can't make it in time", closing: "Closing soon", noItems: "Items ran out", other: "Other reason" },
    statuses: { picked_up: "With the courier", delivered: "Handed over", failed_delivery: "Not delivered", rejected: "Rejected", cancelled: "Cancelled" },
    assignTitle: "Choose a courier", noCouriers: "The venue has no couriers of its own", online: "online", offline: "offline",
    cashOnHand: "{{amount}} on hand",
  },
  menu: {
    hint: "Turn an item off when it runs out: customers will see “Out of stock”.", search: "Search the menu",
    inStock: "In stock", outOfStock: "Out of stock", outCount: "On the stop-list: {{n}}",
  },
  couriers: {
    hint: "The venue's couriers hand you the cash they collected from customers. Confirm the amount you received.",
    platform: "Shaeen Adolt couriers deliver this venue's orders.", none: "The venue has no couriers of its own",
    online: "Online", offline: "Offline", openCash: "To hand in: {{amount}}", noCash: "No cash to hand in",
    accept: "Accept cash", confirmTitle: "Accept {{amount}}?", confirmText: "Confirm that {{name}} gave you this amount in cash.", confirm: "Yes, received",
    done: "Received {{amount}} from {{name}}",
  },
  profile: {
    switchStore: "Switch venue", today: "Today", orders: "Orders", revenue: "Revenue", avg: "Average order", rating: "Rating",
    balance: "Settlement with Shaeen Adolt", owesYou: "Shaeen Adolt owes you", youOwe: "You owe Shaeen Adolt", settled: "All settled",
    orderFood: "Order food for yourself", logout: "Sign out",
  },
};
export default en;
