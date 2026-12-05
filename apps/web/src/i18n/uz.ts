import type { Dict } from "./ru";
import partner from "./partner/uz";

// Draft translation: to be reviewed by a native speaker.
const uz: Dict = {
  app: { edit: "Tahrirlash", title: "Zarify", loading: "Yuklanmoqda…", retry: "Qayta urinish", save: "Saqlash", cancel: "Bekor qilish", close: "Yopish", saved: "Saqlandi", search: "Qidirish", all: "Hammasi", none: "—", yes: "Ha", no: "Yo'q", back: "Orqaga", language: "Til" },
  nav: { dashboard: "Umumiy", orders: "Buyurtmalar", couriers: "Kuryerlar", stores: "Muassasalar", promos: "Promokodlar", support: "Qo'llab-quvvatlash", logout: "Chiqish" },
  support: {
    title: "Qo'llab-quvvatlash", empty: "Hozircha murojaat yo'q", threads: "Murojaatlar", pick: "Chapdan murojaatni tanlang", reply: "Javob (yuborish uchun Ctrl+Enter)", send: "Yuborish",
    roles: { customer: "Mijoz", courier: "Kuryer", staff: "Muassasa" },
  },
  login: {
    title: "Zarify'ga kirish", phone: "Telefon", phoneHint: "Xalqaro formatda, masalan +998901234567",
    getCode: "Kod olish", code: "SMS kodi", codeSent: "Kod {{phone}} raqamiga yuborildi", signIn: "Kirish", changePhone: "Boshqa raqam",
    notAdmin: "Bu raqamda kirish huquqi yo'q: muassasa xodimi yoki administrator sifatida kiring.",
  },
  errors: {
    category_not_empty: "Avval kategoriyadagi taomlarni o'chiring yoki ko'chiring", category_not_found: "Kategoriya topilmadi", item_not_found: "Pozitsiya topilmadi", hours_overlap: "Oraliqlar ustma-ust tushadi", hours_invalid: "Vaqt noto'g'ri (SS:DD, boshi ≠ oxiri)", last_owner: "Muassasada egasi qolishi kerak", range_invalid: "Davr — 92 kundan oshmasin", not_store_staff: "Siz bu muassasa xodimi emassiz", not_own_delivery_order: "Bu buyurtmani Zarify kuryeri yetkazadi", courier_not_in_store: "Bu sizning muassasangiz kuryeri emas", generic: "Nimadir xato ketdi", network: "Server bilan aloqa yo'q", not_found: "Topilmadi", already_exists: "Allaqachon mavjud",
    invalid_reference: "Noto'g'ri havola", phone_invalid: "Telefon raqami noto'g'ri", otp_invalid: "Kod noto'g'ri",
    otp_expired: "Kod eskirdi, yangisini so'rang", rate_limited: "So'rovlar juda ko'p. Bir necha daqiqadan keyin urinib ko'ring", otp_daily_limit: "Bugungi kodlar limiti tugadi. Ertaga urinib ko'ring", already_has_role: "Foydalanuvchida boshqa rol bor", no_pending_application: "Ko'rib chiqilayotgan ariza yo'q", chat_closed: "Chat yopiq", chat_not_found: "Chat topilmadi", file_too_large: "Fayl 5 MB dan katta", file_type_not_allowed: "Faqat JPEG, PNG yoki WebP", file_required: "Faylni tanlang", otp_too_soon: "Qayta yuborishdan oldin kuting", user_blocked: "Foydalanuvchi bloklangan",
    role_not_allowed: "Ruxsat yo'q", unauthorized: "Qayta kiring", invalid_token: "Qayta kiring", validation_error: "Maydonlarni tekshiring",
    code_invalid: "Kod: 3–20 lotin harfi va raqam", percent_required: "Chegirma foizini kiriting",
    courier_not_eligible: "Bu kuryer ushbu muassasa buyurtmasini olib bora olmaydi", courier_has_active_order: "Kuryerda allaqachon buyurtma bor",
    courier_not_active: "Kuryer faol emas", offer_expired: "Kuryerga taklif muddati tugadi", courier_cash_limit_reached: "Kuryerda naqd pul juda ko'p",
    invalid_transition: "Bu amal hozir mavjud emas", order_not_assignable: "Kuryerni faqat buyurtma topshirilgunga qadar almashtirish mumkin",
    not_delivery_order: "Bu olib ketish buyurtmasi", store_required: "Muassasani tanlang", order_changed_concurrently: "Buyurtma o'zgardi, sahifani yangilang",
    user_has_other_role: "Foydalanuvchining boshqa roli bor (kuryer yoki admin)", amount_exceeds_balance: "Summa qarzdan katta",
    no_open_cash: "Topshiriladigan naqd pul yo'q", amount_mismatch: "Summa kuryer qarziga mos emas", mixed_currencies: "Naqd pul turli valyutalarda",
    cash_changed_concurrently: "Ma'lumotlar o'zgardi, sahifani yangilang",
  },
  status: {
    awaiting_payment: "To'lov kutilmoqda", placed: "Yangi", cooking: "Tayyorlanmoqda", ready: "Tayyor", picked_up: "Kuryerda",
    delivered: "Yetkazildi", failed_delivery: "Yetkazilmadi", rejected: "Rad etildi", cancelled: "Bekor qilindi", active: "Faol",
  },
  dashboard: {
    today: "Bugun", orders: "Buyurtmalar", delivered: "Yetkazildi", revenue: "Tushum", noOrders: "Bugun hali buyurtma yo'q",
    active: "Jarayondagi buyurtmalar", couriersOnline: "Liniyadagi kuryerlar", couriersPending: "Tekshiruvda",
    storesOpen: "Ochiq muassasalar", courierCash: "Zarify kuryerlaridagi naqd pul", noCash: "Barcha naqd pul topshirilgan", open: "Ochish",
  },
  orders: {
    heading: "Buyurtma № {{n}}", title: "Buyurtmalar", searchHint: "Raqam, mijoz telefoni yoki ismi", store: "Muassasa", number: "№", created: "Yaratilgan", customer: "Mijoz",
    courier: "Kuryer", total: "Summa", empty: "Buyurtmalar yo'q", page: "{{page}}-sahifa, jami {{pages}}", prev: "Oldingi", next: "Keyingi",
    delivery: "Yetkazish", pickup: "Olib ketish", own: "o'z kuryeri", platform: "Zarify kuryeri", cash: "Naqd", card: "Karta",
    items: "Tarkibi", subtotal: "Mahsulotlar", deliveryFee: "Yetkazish", serviceFee: "Xizmat haqi", discount: "Chegirma", tip: "Choychaqa",
    changeFrom: "{{amount}} dan qaytim", promo: "Promokod", comment: "Izoh", address: "Manzil", scheduled: "Belgilangan vaqt",
    entrance: "{{v}}-kirish", floor: "{{v}}-qavat", flat: "{{v}}-xonadon", intercom: "domofon {{v}}",
    timeline: "Tarix", ledger: "Hisob-kitob", rating: "Baho", ratingFood: "Taom", ratingCourier: "Kuryer", cancelReason: "Bekor qilish sababi",
    actors: { customer: "mijoz", store: "muassasa", courier: "kuryer", admin: "admin", system: "tizim" },
    cancel: "Buyurtmani bekor qilish", cancelTitle: "№{{n}} buyurtma bekor qilinsinmi?", reason: "Sabab", cancelled: "Buyurtma bekor qilindi",
    assign: "Kuryer tayinlash", reassign: "Kuryerni almashtirish", unassign: "Kuryerni olib tashlash", assignTitle: "№{{n}} buyurtma uchun kuryer",
    noCandidates: "Liniyada bo'sh kuryer yo'q", assigned: "Kuryer tayinlandi", unassigned: "Kuryer olib tashlandi", noCourier: "Tayinlanmagan",
  },
  parties: { customer: "Mijoz", store: "Muassasa", courier: "Kuryer", platform: "Zarify" },
  reasons: {
    cash_collected: "Kuryerdagi naqd pul", platform_fees: "Zarify yetkazishi va haqi", store_payout: "Muassasaga to'lanadi",
    commission: "Zarify komissiyasi", courier_pay: "Kuryer haqi", tip: "Choychaqa", payout_paid: "Muassasaga to'lov", store_payment_received: "Muassasadan to'lov",
  },
  couriers: {
    approved: "Kuryer tasdiqlandi", title: "Kuryerlar", add: "Kuryer qo'shish", edit: "Kuryer", name: "Ism", phone: "Telefon", kind: "Turi", platform: "Zarify", store: "Muassasaning o'zi",
    storeLabel: "Muassasa", status: "Holati", statuses: { pending: "Tekshiruvda", active: "Faol", blocked: "Bloklangan" },
    vehicles: { foot: "Piyoda", bike: "Velosiped", scooter: "Moped / skuter", car: "Avtomobil" }, vehicle: "Transport", cashLimit: "Naqd pul limiti", online: "Liniyada", offline: "Liniyada emas", cash: "Naqd", activeOrders: "Buyurtmalar",
    approve: "Tasdiqlash", block: "Bloklash", unblock: "Blokdan chiqarish", handIn: "Naqd pulni qabul qilish", noCash: "—",
    handInTitle: "{{name}}dan {{amount}} qabul qilinsinmi?", handInText: "Kuryer butun summani naqd topshirganini tasdiqlang. Buyurtmalar: {{n}}.",
    handInDone: "{{amount}} qabul qilindi", onlyPlatform: "O'z kuryerlarining naqd pulini muassasa qabul qiladi.", empty: "Kuryerlar yo'q",
    filter: { all: "Hammasi", pending: "Tekshiruvda", platform: "Zarify", store: "Muassasalar" },
  },
  stores: {
    title: "Muassasalar", name: "Nomi", type: { restaurant: "Restoran", shop: "Do'kon" }, open: "Ochiq", closed: "Yopiq",
    deliveryMode: "Yetkazish", modes: { platform: "Zarify kuryerlari", own: "O'z kuryerlari" }, fallback: "O'z kuryeri bo'lmasa, Zarify kuryerini chaqirish",
    minOrder: "Min. buyurtma", commission: "Komissiya, %", rating: "Reyting", staff: "Xodimlar", couriers: "O'z kuryerlari", balance: "Hisob-kitob",
    owesStore: "Zarify muassasaga qarzdor", storeOwes: "Muassasa Zarifyga qarzdor", settled: "Hisob yopilgan",
    settings: "Sozlamalar", addStaff: "Xodim qo'shish", roles: { owner: "Egasi", manager: "Menejer", cashier: "Kassir" }, role: "Roli",
    remove: "Olib tashlash", removeConfirm: "{{name}} xodimlardan olib tashlansinmi?", noStaff: "Xodimlar yo'q",
    payment: "To'lovni yozish", paymentTo: "Zarify muassasaga to'ladi", paymentFrom: "Muassasa Zarifyga to'ladi", amount: "Summa",
    paymentDone: "To'lov yozildi", ledger: "Hisob-kitob yozuvlari", noLedger: "Yozuvlar yo'q", date: "Sana", order: "Buyurtma", reason: "Asos",
    address: "Manzil", empty: "Muassasalar yo'q",
  },
  promos: {
    title: "Promokodlar", add: "Yangi promokod", code: "Kod", codeHint: "3–20 lotin harfi va raqam", name: "Nomi (ruscha)",
    nameEn: "Nomi (inglizcha)", nameUz: "Nomi (o'zbekcha)", nameFa: "Nomi (forscha)",
    kind: "Turi", kinds: { percent: "Foizli chegirma", free_delivery: "Bepul yetkazish" }, percent: "Chegirma, %", maxDiscount: "Maks. chegirma",
    maxDiscountHint: "0 — cheklovsiz; buyurtma valyutasida", weekday: "Hafta kuni", anyDay: "Istalgan kun", active: "Faol", empty: "Promokodlar yo'q", created: "Promokod yaratildi",
  },
  weekdays: ["Ya", "Du", "Se", "Cho", "Pa", "Ju", "Sha"],
  partner,
};
export default uz;
