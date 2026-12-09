import type { PartnerDict } from "../ru";

const partner: PartnerDict = {
  nav: { orders: "Orders", menu: "Menu", hours: "Opening hours", staff: "Staff", couriers: "Couriers", reports: "Reports and payouts" },
  store: { choose: "Venue", open: "Open", closed: "Closed", closedHint: "Customers can't order", none: "You're not linked to any venue", noneHint: "Ask the owner to add you as staff." },
  roles: { owner: "Owner", manager: "Manager", cashier: "Cashier" },
  readOnly: "Only the owner or a manager can make changes.",
  orders: {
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
  staff: { add: "Add staff member", phone: "Phone", name: "Name", role: "Role", remove: "Remove", removeConfirm: "Remove {{name}} from staff?", you: "you", onlyOwner: "Only the owner can add or remove staff.", added: "Staff member added" },
  couriers: {
    hint: "Your own couriers hand you the cash they collect from customers. Confirm the amount you received.", platform: "Zarify couriers deliver this venue's orders.",
    none: "The venue has no couriers of its own. Ask Zarify to add them.", openCash: "To hand in: {{amount}}", noCash: "No cash to hand in",
    accept: "Accept cash", confirmTitle: "Accept {{amount}}?", confirmText: "Confirm that {{name}} gave you this amount in cash.", done: "Accepted {{amount}} from {{name}}",
  },
  reports: {
    today: "Today", week: "7 days", month: "30 days", from: "From", to: "To", orders: "Orders", delivered: "Delivered", cancelled: "Cancelled",
    revenue: "Revenue", commission: "Zarify commission ({{p}}%)", payout: "Payout", avg: "Average order", byDay: "By day", date: "Date",
    topItems: "Best sellers", quantity: "Qty", balance: "Settlement with Zarify", owesYou: "Zarify owes you", youOwe: "You owe Zarify", settled: "Settled",
    ledger: "Entries", noLedger: "No entries", order: "Order", noData: "No orders in this period", revenueHint: "Revenue is the item total of delivered orders.",
  },
};
export default partner;
