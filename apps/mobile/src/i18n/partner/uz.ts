import type { PartnerDict } from "./ru";

// Draft translation: to be reviewed by a native speaker.
const uz: PartnerDict = {
  tabs: { orders: "Buyurtmalar", menu: "Stop-list", couriers: "Kuryerlar", profile: "Muassasa" },
  common: { call: "Qo‘ng‘iroq", cancel: "Bekor qilish", retry: "Qayta urinish", items: "Mahsulotlar: {{n}}", minAgo: "{{n}} daqiqa oldin" },
  stores: { title: "Muassasani tanlang", none: "Siz hech qaysi muassasaga biriktirilmagansiz", noneHint: "Egasidan sizni xodim sifatida qo‘shishni so‘rang." },
  venue: { state: { draft: "Arizani to'ldiring", pending: "Ariza tekshiruvda", changes: "Ba'zi narsalarni tuzatish kerak", rejected: "Ariza rad etildi" }, hint: { draft: "Ma'lumotlar, rasmlar, hujjatlar, rekvizitlar va menyu saytdagi hamkor kabinetida to'ldiriladi. Buyurtmalar tasdiqlangandan keyin shu yerda chiqadi.", pending: "Tekshiruv odatda 1–2 ish kuni davom etadi. Xabar yuboramiz.", changes: "Izohlarni saytdagi hamkor kabinetida ko'ring va arizani qayta yuboring.", rejected: "Sababi saytdagi hamkor kabinetida. Rozi bo'lmasangiz, qo'llab-quvvatlash xizmatiga yozing." }, open: "Arizani saytda ochish" },
  orders: {
    customer: "Mijoz",
    docsSoon: "Muassasa hujjatlarining muddati tez orada tugaydi ({{n}}). Yangilarini saytdagi muassasa kabinetiga yuklang: ular tekshirilayotganda muassasa ishlaydi.", docsExpired: "Muassasa hujjatlarining muddati tugagan ({{n}}). Yangilarini saytdagi muassasa kabinetiga yuklang: ular tekshirilayotganda muassasa ishlaydi.",
    noShow: "Mijoz kelmadi", noShowTitle: "Mijoz №{{n}} buyurtmani olmadimi?", noShowText: "Buyurtma topshirilmagan sifatida yopiladi, bu mijozning naqd to'lovlarida hisobga olinadi.", noShowConfirm: "Ha, kelmadi", noShowReason: "Mijoz buyurtma uchun kelmadi",
    open: "Ochiq", closed: "Yopiq", closedHint: "Muassasa yopiq: mijozlar buyurtma bera olmaydi",
    tabs: { new: "Yangi", work: "Tayyorlanmoqda", workShop: "Yig‘ilmoqda", ready: "Tayyor", done: "Tarix" },
    empty: "Hozircha bo‘sh", newAlert: "Yangi buyurtma №{{n}}",
    accept: "Qabul qilish", reject: "Rad etish", ready: "Tayyor — kuryer chaqirish", readyPickup: "Olib ketishga tayyor", readyOwn: "Tayyor",
    handover: "Mijozga berildi", cancel: "Buyurtmani bekor qilish", assign: "Kuryer tayinlash", reassign: "Kuryer: {{name}}",
    courierWaiting: "Kuryer qidirilmoqda", courierOnWay: "Kuryer {{name}} yo‘lda", courierArrived: "Kuryer {{name}} yetib keldi",
    pickup: "Olib ketish", delivery: "Yetkazish", ownDelivery: "O‘z yetkazishi", cash: "Naqd", card: "Karta",
    scheduled: "{{time}} ga", preorders: "Oldindan buyurtmalar: {{n}}", preordersHint: "Tayyorlash vaqti kelganda ovoz bilan «Yangi»ga o'tadi. Oldinroq ham qabul qilish mumkin.", releaseAt: "{{time}} da «Yangi»ga o'tadi", back: "Buyurtmalarga qaytish", changeFrom: "{{amount}} dan qaytim", comment: "Izoh",
    rejectTitle: "Nega rad etyapsiz?", cancelTitle: "Nega bekor qilyapsiz?",
    reasons: { busy: "Ulgurmaymiz", closing: "Tez orada yopilamiz", noItems: "Mahsulotlar tugadi", other: "Boshqa sabab" },
    statuses: { picked_up: "Kuryerga berildi", delivered: "Berildi", failed_delivery: "Yetkazilmadi", rejected: "Rad etildi", cancelled: "Bekor qilindi" },
    assignTitle: "Kuryerni tanlang", noCouriers: "Muassasaning o‘z kuryerlari yo‘q", online: "liniyada", offline: "liniyada emas",
    cashOnHand: "qo‘lda {{amount}}",
  },
  menu: {
    hint: "Mahsulot tugasa, uni o‘chiring: mijozlar “Mavjud emas” deb ko‘rishadi.", search: "Menyudan qidirish",
    inStock: "Mavjud", outOfStock: "Mavjud emas", outCount: "Stop-listda: {{n}}",
  },
  couriers: {
    hint: "Muassasa kuryerlari mijozlardan olgan naqd pulni sizga topshiradi. Olgan summangizni tasdiqlang.",
    platform: "Bu muassasa buyurtmalarini Shaeen Adolt kuryerlari yetkazadi.", none: "Muassasaning o‘z kuryerlari yo‘q",
    online: "Liniyada", offline: "Liniyada emas", openCash: "Topshirish kerak: {{amount}}", noCash: "Topshiriladigan naqd pul yo‘q",
    accept: "Naqd pulni qabul qilish", confirmTitle: "{{amount}} qabul qilinsinmi?", confirmText: "{{name}} sizga shu summani naqd topshirganini tasdiqlang.", confirm: "Ha, oldim",
    done: "{{name}} dan {{amount}} qabul qilindi",
  },
  profile: {
    switchStore: "Muassasani almashtirish", today: "Bugun", orders: "Buyurtmalar", revenue: "Tushum", avg: "O‘rtacha chek", rating: "Reyting",
    balance: "Shaeen Adolt bilan hisob-kitob", owesYou: "Shaeen Adolt sizga qarzdor", youOwe: "Siz Shaeen Adolt’ga qarzdorsiz", settled: "Hisob-kitob yopilgan",
    orderFood: "O‘zingizga ovqat buyurtma qilish", logout: "Chiqish",
  },
};
export default uz;
