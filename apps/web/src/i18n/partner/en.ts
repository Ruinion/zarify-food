import type { PartnerDict } from "../ru";

const partner: PartnerDict = {
  nav: { documents: "Documents", application: "Application", orders: "Orders", menu: "Menu", hours: "Opening hours", staff: "Staff", couriers: "Couriers", reports: "Reports and payouts" },
  store: { notVerified: "Customers see the venue after the check", choose: "Venue", open: "Open", closed: "Closed", closedHint: "Customers can't order", none: "You're not linked to any venue", noneHint: "Ask the owner to add you as staff." },
  roles: { owner: "Owner", manager: "Manager", cashier: "Cashier" },
  readOnly: "Only the owner or a manager can make changes.",
  orders: {
    customer: "Customer", callCustomer: "Call", calling: "We're calling your phone now: answer, and we'll put you through to the customer. Neither of you sees the other's number.",
    noShow: "The customer didn't come", noShowConfirm: "The customer never collected order #{{n}}? The order will close as not handed over.", noShowReason: "The customer didn't come for the order",
    columns: { new: "New", work: "Preparing", workShop: "Packing", ready: "Ready" }, history: "History", preorders: "Pre-orders", preordersHint: "Orders for a later time. They move to New, with a sound, when it is time to cook; you can also accept them earlier.", releaseAt: "Moves to New at {{time}}", board: "Current",
    empty: "Nothing here", newAlert: "New order No. {{n}}", soundOn: "Sound on", soundOff: "Turn sound on",
    accept: "Accept", reject: "Reject", ready: "Ready — call a courier", readyPickup: "Ready for pickup", readyOwn: "Ready",
    handover: "Handed to customer", cancel: "Cancel", assign: "Assign courier", reassign: "Courier: {{name}}",
    courierWaiting: "Looking for a courier", courierOnWay: "Courier {{name}} is on the way", courierArrived: "Courier {{name}} is here",
    pickup: "Pickup", delivery: "Delivery", ownDelivery: "Own courier", cash: "Cash", changeFrom: "Change from {{amount}}",
    scheduled: "Scheduled: {{time}}", rejectTitle: "Why reject order No. {{n}}?", cancelTitle: "Why cancel order No. {{n}}?",
    reasons: { busy: "Can't make it in time", closing: "Closing soon", noItems: "Out of ingredients", other: "Other reason" },
    assignTitle: "Courier for order No. {{n}}", noCouriers: "The venue has no couriers of its own", online: "Online", offline: "Offline",
    cashOnHand: "Holding: {{amount}}",
  },
  menu: {
    options: { title: "Sizes and extras", edit: "Add-ons", hint: "Choices on the dish: a size, extras, a sauce. An option's price adds to the dish's price. Fill in the names in every language; Russian shows where there is no translation.", group: "Group name", option: "Option", price: "extra charge", min: "At least", max: "At most", addGroup: "Group", addOption: "Option", removeGroup: "Delete group", removeOption: "Delete option", empty: "No add-ons yet. Add a group: for example, a portion size or extras.", nameRequired: "Fill in every name in Russian: it shows where there is no translation.", weightNote: "Items sold by weight have no add-ons: they are removed when you save.", rule: { exactly: "Required, pick: {{n}}", upTo: "Optional, up to {{n}}", range: "Pick {{min}} to {{max}}" } },
    addCategory: "New category", category: "Category", renameCategory: "Rename", deleteCategory: "Delete category",
    deleteCategoryConfirm: "Delete category “{{name}}”?", emptyCategory: "No dishes in this category",
    addItem: "Add", newItem: "New item", editItem: "Item", deleteItem: "Delete item", deleteItemConfirm: "Remove “{{name}}” from the menu?",
    name: "Name", description: "Description", weight: "Weight or volume", weightHint: "E.g. 450 g, 0.5 l", price: "Price", unit: "Sold",
    units: { pcs: "per piece", kg: "by weight (price per kg)" }, image: "Photo", upload: "Upload photo", uploading: "Uploading…", imageHint: "Upload a JPEG, PNG or WebP up to 10 MB, or paste an https://… link",
    emoji: "Emoji", available: "In stock", inStock: "Yes", outOfStock: "No", moveUp: "Up", moveDown: "Down", search: "Search the menu",
    required: "required", optional: "optional", empty: "The menu is empty: add a category",
    saved: "Saved", deleted: "Deleted",
  },
  hours: {
    title: "Opening hours", alwaysOpen: "Open 24/7", hint: "Local time ({{tz}}). Outside these hours customers can't order. For a break, use two intervals on one day.",
    days: { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" },
    opens: "{{day}}, interval {{n}}, start", closes: "{{day}}, interval {{n}}, end", removeInterval: "Remove interval",
    closed: "Closed", addInterval: "+ interval", copyToAll: "Use Monday for every day", fridayBreak: "Friday prayer break 12:30–13:30", saved: "Opening hours saved",
  },
  staff: { invited: "Invitation sent", waiting: "has not answered the invitation yet", withdraw: "Withdraw", inviteHint: "Someone who already has a Shaeen Adolt account gets an invitation and joins once they accept it, in the app or here when signing in.", add: "Add staff member", phone: "Phone", name: "Name", role: "Role", remove: "Remove", removeConfirm: "Remove {{name}} from staff?", you: "you", onlyOwner: "Only the owner can add or remove staff.", added: "Staff member added" },
  couriers: {
    hint: "Your own couriers hand you the cash they collect from customers. Confirm the amount you received.", platform: "Shaeen Adolt couriers deliver this venue's orders.",
    none: "The venue has no couriers of its own. Ask Shaeen Adolt to add them.", openCash: "To hand in: {{amount}}", noCash: "No cash to hand in",
    accept: "Accept cash", confirmTitle: "Accept {{amount}}?", confirmText: "Confirm that {{name}} gave you this amount in cash.", done: "Accepted {{amount}} from {{name}}",
  },
  reports: {
    today: "Today", week: "7 days", month: "30 days", from: "From", to: "To", orders: "Orders", delivered: "Delivered", cancelled: "Cancelled",
    revenue: "Revenue", commission: "Shaeen Adolt commission ({{p}}%)", payout: "Payout", avg: "Average order", byDay: "By day", date: "Date",
    topItems: "Best sellers", quantity: "Qty", balance: "Settlement with Shaeen Adolt", owesYou: "Shaeen Adolt owes you", youOwe: "You owe Shaeen Adolt", settled: "Settled",
    ledger: "Entries", noLedger: "No entries", order: "Order", noData: "No orders in this period", revenueHint: "Revenue is the item total of delivered orders.",
  },
  application: { renewHint: "When a document runs out or changes, upload a new one. The old one stays in effect while it is checked.", title: "Application to join", ownerOnly: "Only the owner can change the application.", sentToast: "Application sent for checking", state: { draft: "Fill in the application", pending: "Being checked", changes: "A few things to fix", approved: "Your venue is approved", rejected: "Application declined" }, stateHint: { draft: "Send the application once every section is filled in. Customers can't see the venue yet.", pending: "A check usually takes 1–2 working days. You can keep adding to the menu.", changes: "Fix the items with notes and send the application again.", approved: "Customers can see the venue. Turn on orders when you are ready.", rejected: "If you disagree, write to Shaeen Adolt support." }, fixN: "Items with notes: {{n}}", send: "Send for checking", resend: "Send again", fillIn: "Still to fill in: {{list}}", name: "Name", cuisine: "Cuisine", goods: "What you sell", address: "Address", point: "Point on the map", pointSet: "Point chosen. To correct it, move the map or click the entrance", pointHint: "Find the address or move the map so the pin stands on the entrance; couriers will know where to go", pointSearch: "Street and number", notFound: "Nothing found; try a more exact address", phone: "Venue phone", phoneHint: "For couriers and support", cover: "Cover picture", coverHint: "Customers see it in the list of venues. JPEG, PNG or WebP up to 10 MB", halal: "Halal", photosHint: "Photos help us see that the venue is open. Customers don't see them.", docsHint: "Photograph or scan each whole document so the text is readable. Only Shaeen Adolt staff see them.", dateFirst: "Give the expiry date first", legalNameHint: "As on the registration certificate", taxIdHint: "9 to 12 digits", bankCodeHint: "Not needed for an IBAN", accountHint: "Shaeen Adolt pays your takings into this account", menuCount: "Items with a price: {{n}}, at least {{min}} needed", menuHint: "Add at least 3 items with a price and a photo. You can add more after approval.", openMenu: "Open the menu" },
};
export default partner;
