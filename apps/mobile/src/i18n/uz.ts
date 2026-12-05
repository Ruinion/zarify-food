import type { Dict } from "./ru";

// Draft translation — needs review by a native speaker before launch.
const uz: Dict = {
  tabs: { home: "Bosh sahifa", search: "Qidiruv", cart: "Savat", orders: "Buyurtmalar", profile: "Profil" },
  common: {
    back: "Orqaga", close: "Yopish", retry: "Qayta urinish", save: "Saqlash", cancel: "Bekor qilish", min: "daq",
    free: "Bepul", halal: "Halol", noAlcohol: "Alkogolsiz", outOfStock: "Mavjud emas", add: "Qo'shish",
    loading: "Yuklanmoqda…", error: "Xatolik yuz berdi", ratings: "baho", all: "Hammasi",
  },
  home: {
    deliverTo: "Yetkazish manzili", chooseAddress: "Yetkazish manzilini tanlang", searchPlaceholder: "Palov, somsa, Korzinka…",
    restaurants: "Restoranlar", shops: "Do'konlar", allRestaurants: "Barcha restoranlar", shopsNearby: "Yaqin do'konlar",
    fast: "Tez yetkazamiz", nothing: "Hech narsa topilmadi", nothingHint: "Filtrlarni olib tashlab ko'ring",
    bannerIftar: "Iftorlik setlari", bannerIftarSub: "Oldindan buyurtma bering — vaqtida yetkazamiz",
    bannerShop: "Mahsulotlar 30 daqiqada", bannerShopSub: "Yangi mahsulotlar uyingizga",
    bannerFirst: "Birinchi buyurtmaga −10%", bannerFirstSub: "Promokod ZARIFY10",
    bannerJuma: "Juma: −15% chegirma", bannerJumaSub: "Promokod JUMA15",
    activeOrder: "Buyurtma №{{n}}", closed: "Yopiq",
  },
  cats: { plov: "Palov", shashlik: "Shashlik", somsa: "Somsa", soup: "Sho'rvalar", burger: "Burgerlar", pizza: "Pitsa", bake: "Pishiriqlar", dessert: "Shirinliklar", coffee: "Qahva", iftar: "Iftor" },
  filters: { top: "★ 4.6+", fast: "⚡ Tez", free: "Bepul yetkazish", cheap: "$ Arzon", sort: "Saralash", rec: "Tavsiya etamiz", rating: "Reyting bo'yicha", time: "Yetkazish vaqti bo'yicha", price: "Avval arzonlari" },
  store: {
    delivery: "yetkazish", deliveryFee: "yetkazish", minOrder: "min. buyurtma", freeFrom: "{{amount}} dan bepul yetkazish",
    swapTitle: "Yangi savat boshlansinmi?", swapText: "Bir vaqtda faqat bitta joydan buyurtma berish mumkin. Savatda «{{name}}» mahsulotlari bor.",
    swapConfirm: "Tozalash va qo'shish", swapKeep: "Qoldirish", perKg: "/kg", toCart: "Savatga · {{amount}}",
  },
  search: { placeholder: "Taomlar, restoranlar, mahsulotlar", popular: "Ko'p qidiriladi", places: "Joylar", empty: "Hech narsa topilmadi" },
  cart: {
    title: "Savat", empty: "Savat bo'sh", emptyHint: "Restorandan taom yoki do'kondan mahsulot qo'shing", choose: "Tanlash",
    clear: "Tozalash", addMore: "+ Yana qo'shish", items: "Mahsulotlar", delivery: "Yetkazish", next: "Davom etish",
    freeHint: "Bepul yetkazish uchun yana {{amount}} qo'shing", minHint: "Minimal buyurtma {{min}} — yana {{missing}} yetmayapti",
  },
  checkout: {
    title: "Buyurtmani rasmiylashtirish", delivery: "Yetkazish", pickup: "Olib ketish", leaveAtDoor: "Eshik oldida qoldirish", leaveAtDoorHint: "Kuryer qo'ng'iroq qilib qoldiradi",
    addressDetails: "Podyezd, qavat va xonadonni kiriting", when: "Qachon", asap: "Imkon qadar tez · {{eta}} daq",
    ifMissing: "Mahsulot bo'lmasa", call: "Menga qo'ng'iroq qiling", replace: "O'xshashiga almashtiring", remove: "Buyurtmadan olib tashlang",
    payment: "To'lov", cash: "Kuryerga naqd", cashPickup: "Olishda to'lov", card: "Karta orqali", soon: "Tez orada",
    changeFrom: "Qaysi summadan qaytim kerak?", noChange: "Qaytimsiz", promo: "Promokod", promoEnter: "Promokodni kiriting", apply: "Qo'llash",
    tip: "Kuryerga choychaqa", tipHint: "Choychaqaning 100% kuryerga", noTip: "Yo'q", comment: "Buyurtmaga izoh", commentPh: "Masalan: piyozsiz, 5 daqiqa oldin qo'ng'iroq qiling",
    serviceFee: "Xizmat haqi", discount: "Chegirma", total: "Jami", place: "Buyurtma berish", byCash: "naqd", readyIn: "~{{min}} daqiqada tayyor",
  },
  order: {
    placed: "Tasdiqlash kutilmoqda", placedSub: "Buyurtma joyga yuborildi", cooking: "Buyurtmangiz tayyorlanmoqda", cookingShop: "Buyurtma yig'ilmoqda",
    ready: "Buyurtma tayyor", readyPickup: "Tayyor — olib ketishingiz mumkin", picked_up: "Kuryer yo'lda", delivered: "Yetkazildi",
    deliveredPickup: "Topshirildi", cancelled: "Buyurtma bekor qilindi", rejected: "Joy buyurtmani rad etdi", failed_delivery: "Yetkazib bo'lmadi",
    awaiting_payment: "To'lov kutilmoqda", eta: "Kutilgan vaqt: {{time}}", number: "Buyurtma №{{n}}", totalCash: "Jami, naqd",
    courier: "Zarify Food kuryeri", cancel: "Buyurtmani bekor qilish", cancelTitle: "Buyurtma bekor qilinsinmi?", cancelText: "Joy hali tayyorlashni boshlamadi — bekor qilish bepul.",
    cancelOnlyBefore: "Buyurtmani faqat tayyorlash boshlanguncha bekor qilish mumkin", reasons: { changed: "Fikrimdan qaytdim", long: "Uzoq kutish", mistake: "Xato buyurtma", other: "Boshqa" },
    rate: "Buyurtmani baholash", rateTitle: "Buyurtma qanday bo'ldi?", rateCourier: "Kuryer", send: "Yuborish", thanks: "Bahoingiz uchun rahmat!", yourRating: "Sizning bahoingiz",
    repeat: "Takrorlash", support: "Yordam", history: "Buyurtmalarim", noOrders: "Hali buyurtmalar yo'q", noOrdersHint: "Samarqand palovini tatib ko'rish vaqti",
    toRestaurants: "Restoranlarga", tags: { tasty: "Mazali", hot: "Issiq", fast: "Tez", polite: "Xushmuomala kuryer", pack: "Toza qadoq" },
    steps: { placed: "Yuborildi", cooking: "Tayyorlanmoqda", ready: "Tayyor", picked_up: "Yo'lda", delivered: "Yetkazildi" },
  },
  address: {
    title: "Yetkazish manzili", street: "Ko'cha va uy", entrance: "Podyezd", floor: "Qavat", flat: "Xonadon", intercom: "Domofon",
    comment: "Kuryerga izoh", commentPh: "Mo'ljal: masjid qarshisida", saveHome: "«Uy» sifatida saqlash", saveWork: "«Ish»",
    deliverHere: "Shu yerga yetkazish", myLocation: "Mening joylashuvim", home: "Uy", work: "Ish", saved: "Manzillarim", locationDenied: "Joylashuvga ruxsat yo'q",
  },
  login: {
    title: "Telefon raqami orqali kirish", subtitle: "Tasdiqlash kodini SMS orqali yuboramiz", getCode: "Kodni olish", terms: "Davom etib, xizmat shartlarini qabul qilasiz",
    codeTitle: "Kodni kiriting", codeSent: "{{phone}} raqamiga SMS yuborildi", resend: "Kodni qayta yuborish", resendIn: "{{s}} soniyadan so'ng qayta yuborish",
    nameTitle: "Sizga qanday murojaat qilaylik?", nameHint: "Ismingizni kuryer ko'radi", name: "Ism", continue: "Davom etish", devHint: "Test rejimi: kod 1234",
  },
  profile: {
    partnerMode: "Muassasa rejimi",
    courierMode: "Kuryer rejimi",
    guest: "Mehmon", guestHint: "Buyurtma berish uchun kiring", signIn: "Telefon orqali kirish", orders: "Buyurtmalarim", addresses: "Manzillarim",
    payment: "To'lov usuli", paymentValue: "Kuryerga naqd", language: "Til", theme: "Mavzu", support: "Yordam", logout: "Chiqish",
    themes: { registan: "Registon", emerald: "Zumrad", garnet: "Anor" },
  },
  errors: {
    generic: "Xatolik yuz berdi. Qayta urinib ko'ring.", network: "Server bilan aloqa yo'q", otp_invalid: "Noto'g'ri kod", otp_expired: "Kod eskirgan, yangisini so'rang",
    rate_limited: "So'rovlar juda ko'p. Bir necha daqiqadan keyin urinib ko'ring", otp_daily_limit: "Bugungi kodlar limiti tugadi. Ertaga urinib ko'ring", otp_too_soon: "Qayta yuborishdan oldin bir daqiqa kuting", store_closed: "Joy hozir yopiq", item_unavailable: "Ba'zi mahsulotlar mavjud emas",
    below_minimum_order: "Summa minimal buyurtmadan kam", promo_not_found: "Promokod topilmadi", promo_not_today: "Promokod bugun amal qilmaydi",
    address_required: "Yetkazish manzilini kiriting", change_from_less_than_total: "Qaytim summasi buyurtmadan kam", invalid_transition: "Bu amal hozir mavjud emas",
    card_payments_not_available: "Karta orqali to'lov tez orada",
    courier_offline: "Avval liniyaga chiqing", courier_not_active: "Kuryer hisobi faollashtirilmagan", courier_has_active_order: "Avval joriy buyurtmani yakunlang", courier_cash_limit_reached: "Naqd pul limiti tugadi: pulni topshiring", order_already_taken: "Buyurtmani boshqa kuryer oldi", offer_expired: "Taklif vaqti tugadi, buyurtma boshqa kuryerga berildi", order_not_offered: "Bu buyurtma siz uchun mavjud emas",
    courier_not_in_store: "Bu kuryer muassasada ishlamaydi", order_not_assignable: "Bu buyurtmaga endi kuryer tayinlab bo‘lmaydi", not_own_delivery_order: "Bu buyurtmani Zarify yetkazadi", amount_mismatch: "Summa topshiriladigan summaga mos emas", no_open_cash: "Topshiriladigan naqd pul yo‘q",
  },
};
export default uz;
