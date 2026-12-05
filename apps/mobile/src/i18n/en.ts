import type { Dict } from "./ru";

const en: Dict = {
  tabs: { home: "Home", search: "Search", cart: "Cart", orders: "Orders", profile: "Profile" },
  common: {
    back: "Back", close: "Close", retry: "Retry", save: "Save", cancel: "Cancel", min: "min",
    free: "Free", halal: "Halal", noAlcohol: "No alcohol", outOfStock: "Out of stock", add: "Add",
    loading: "Loading…", error: "Something went wrong", ratings: "ratings", all: "All",
  },
  home: {
    deliverTo: "Deliver to", chooseAddress: "Choose a delivery address", searchPlaceholder: "Plov, somsa, Korzinka…",
    restaurants: "Restaurants", shops: "Shops", allRestaurants: "All restaurants", shopsNearby: "Shops nearby",
    fast: "Fast delivery", nothing: "Nothing found", nothingHint: "Try removing filters",
    bannerIftar: "Iftar sets for sunset", bannerIftarSub: "Order ahead — we'll deliver on time",
    bannerShop: "Groceries in 30 minutes", bannerShopSub: "Fresh food to your door",
    bannerFirst: "−10% on your first order", bannerFirstSub: "Promo code ZARIFY10",
    bannerJuma: "Juma: −15% on Fridays", bannerJumaSub: "Promo code JUMA15",
    activeOrder: "Order #{{n}}", closed: "Closed",
  },
  cats: { plov: "Plov", shashlik: "Shashlik", somsa: "Somsa", soup: "Soups", burger: "Burgers", pizza: "Pizza", bake: "Bakery", dessert: "Desserts", coffee: "Coffee", iftar: "Iftar" },
  filters: { top: "★ 4.6+", fast: "⚡ Fast", free: "Free delivery", cheap: "$ Cheap", sort: "Sort", rec: "Recommended", rating: "By rating", time: "By delivery time", price: "Cheapest first" },
  store: {
    delivery: "delivery", deliveryFee: "delivery", minOrder: "min. order", freeFrom: "Free delivery from {{amount}}",
    swapTitle: "Start a new cart?", swapText: "You can order from one place at a time. Your cart already has items from “{{name}}”.",
    swapConfirm: "Clear and add", swapKeep: "Keep cart", perKg: "/kg", toCart: "Go to cart · {{amount}}",
  },
  search: { placeholder: "Dishes, restaurants, products", popular: "Popular searches", places: "Places", empty: "Nothing found" },
  cart: {
    title: "Cart", empty: "Your cart is empty", emptyHint: "Add dishes from a restaurant or products from a shop", choose: "Browse",
    clear: "Clear", addMore: "+ Add more", items: "Items", delivery: "Delivery", next: "Next",
    freeHint: "Add {{amount}} more for free delivery", minHint: "Minimum order is {{min}} — {{missing}} to go",
  },
  checkout: {
    title: "Checkout", delivery: "Delivery", pickup: "Pickup", leaveAtDoor: "Leave at the door", leaveAtDoorHint: "The courier will call and leave the order",
    addressDetails: "Add entrance, floor and flat", when: "When", asap: "As soon as possible · {{eta}} min",
    ifMissing: "If an item is missing", call: "Call me", replace: "Replace with similar", remove: "Remove it",
    payment: "Payment", cash: "Cash to the courier", cashPickup: "Pay on collection", card: "Card online", soon: "Soon",
    changeFrom: "Change from which amount?", noChange: "Exact amount", promo: "Promo code", promoEnter: "Enter promo code", apply: "Apply",
    tip: "Tip for the courier", tipHint: "The courier gets 100% of tips", noTip: "None", comment: "Order comment", commentPh: "E.g. no onions, call 5 minutes before",
    serviceFee: "Service fee", discount: "Discount", total: "Total", place: "Place order", byCash: "cash", readyIn: "ready in ~{{min}} min",
  },
  order: {
    placed: "Waiting for confirmation", placedSub: "Your order was sent to the venue", cooking: "Cooking your order", cookingShop: "Packing your order",
    ready: "Order is ready", readyPickup: "Ready — you can collect it", picked_up: "Courier is on the way", delivered: "Delivered",
    deliveredPickup: "Collected", cancelled: "Order cancelled", rejected: "The venue declined the order", failed_delivery: "Delivery failed",
    awaiting_payment: "Waiting for payment", eta: "Expected at {{time}}", number: "Order #{{n}}", totalCash: "Total, cash",
    courier: "Zarify Food courier", cancel: "Cancel order", cancelTitle: "Cancel the order?", cancelText: "The venue hasn't started cooking — cancelling is free.",
    cancelOnlyBefore: "Orders can be cancelled only before cooking starts", reasons: { changed: "Changed my mind", long: "Takes too long", mistake: "Ordered by mistake", other: "Other" },
    rate: "Rate the order", rateTitle: "How was your order?", rateCourier: "Courier", send: "Send", thanks: "Thanks for your rating!", yourRating: "Your rating",
    repeat: "Order again", support: "Support", history: "My orders", noOrders: "No orders yet", noOrdersHint: "A good time to try Samarkand plov",
    toRestaurants: "To restaurants", tags: { tasty: "Tasty", hot: "Hot", fast: "Fast", polite: "Polite courier", pack: "Neat packaging" },
    steps: { placed: "Sent", cooking: "Cooking", ready: "Ready", picked_up: "On the way", delivered: "Delivered" },
  },
  address: {
    title: "Delivery address", street: "Street and building", entrance: "Entrance", floor: "Floor", flat: "Flat", intercom: "Intercom",
    comment: "Note for the courier", commentPh: "Landmark: opposite the mosque", saveHome: "Save as “Home”", saveWork: "“Work”",
    deliverHere: "Deliver here", myLocation: "My location", home: "Home", work: "Work", saved: "My addresses", locationDenied: "No access to location",
  },
  login: {
    title: "Sign in with your phone", subtitle: "We'll text you a confirmation code", getCode: "Get code", terms: "By continuing you accept the terms of service",
    codeTitle: "Enter the code", codeSent: "Sent an SMS to {{phone}}", resend: "Send the code again", resendIn: "Resend in {{s}} s",
    nameTitle: "What's your name?", nameHint: "The courier will see it", name: "Name", continue: "Continue", devHint: "Test mode: code 1234",
  },
  profile: {
    courierMode: "Courier mode",
    guest: "Guest", guestHint: "Sign in to place orders", signIn: "Sign in with phone", orders: "My orders", addresses: "My addresses",
    payment: "Payment method", paymentValue: "Cash to the courier", language: "Language", theme: "Theme", support: "Support", logout: "Sign out",
    themes: { registan: "Registan", emerald: "Emerald", garnet: "Garnet" },
  },
  errors: {
    generic: "Something went wrong. Please try again.", network: "Can't reach the server", otp_invalid: "Wrong code", otp_expired: "The code has expired, request a new one",
    otp_too_soon: "Wait a minute before requesting again", store_closed: "The venue is closed now", item_unavailable: "Some items are out of stock",
    below_minimum_order: "Below the minimum order", promo_not_found: "Promo code not found", promo_not_today: "This promo code isn't valid today",
    address_required: "Add a delivery address", change_from_less_than_total: "Change amount is less than the total", invalid_transition: "This action isn't available now",
    card_payments_not_available: "Card payments are coming soon",
    courier_offline: "Go online first", courier_not_active: "Courier account is not activated", courier_has_active_order: "Finish your current order first", courier_cash_limit_reached: "Cash limit reached: hand in your cash", order_already_taken: "Another courier already took this order", order_not_offered: "This order is not available to you",
  },
};
export default en;
