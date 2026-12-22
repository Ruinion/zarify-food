import type { CourierDict } from "./ru";

// Draft translation: to be reviewed by a native speaker.
const uz: CourierDict = {
  tabs: { work: "Ish", cash: "Naqd pul", earnings: "Daromad", profile: "Profil" },
  common: {
    back: "Orqaga", close: "Yopish", retry: "Qayta urinish", cancel: "Bekor qilish", loading: "Yuklanmoqda…", error: "Nimadir xato ketdi",
    call: "Qo‘ng‘iroq", route: "Yo‘nalish", km: "{{n}} km", min: "daq",
  },
  vehicles: { foot: "Piyoda", bike: "Velosiped", scooter: "Moped / skuter", car: "Avtomobil" },
  location: { notifTitle: "Siz liniyadasiz", notifBody: "Liniyada ekansiz, Shaeen Adolt joylashuvingizni uzatadi", foregroundOnly: "Joylashuv faqat ilova ochiq bo'lganda uzatiladi. Ilova yopiq bo'lganda ham mijozlar sizni ko'rishi uchun «Doim» ruxsatini bering" },
  work: {
    online: "Liniyada", offline: "Liniyada emas", goOnline: "Liniyaga chiqish", goOffline: "Liniyadan chiqish",
    offlineHint: "Buyurtmalarni olish uchun liniyaga chiqing", skip: "O'tkazib yuborish", offerFor: "Siz uchun · {{s}} s", waiting: "Yaqin atrofdagi buyurtmalar qidirilmoqda…", waitingHint: "Yangi buyurtmalar shu yerda avtomatik chiqadi",
    offers: "Mavjud buyurtmalar", accept: "Buyurtmani olish", toStore: "muassasagacha", items: "Mahsulotlar: {{n}}",
    collect: "Mijozdan olish", tip: "choychaqa {{amount}}", earn: "Daromadingiz", cashOnHand: "Qo‘ldagi naqd pul", cashLimit: "limit {{amount}}",
    limitReached: "Naqd pul limiti tugadi. Yangi naqd buyurtmalarni olish uchun pulni topshiring.",
    activeOrder: "Joriy buyurtma", open: "Ochish", locationOff: "Joylashuv o‘chiq: buyurtmalar masofasiz ko‘rsatiladi",
    pending: "Hisobingiz hali faollashtirilmagan", pendingHint: "Liniyaga chiqish mumkin bo‘lganda xabar beramiz.",
    storeCourier: "“{{name}}” kuryeri",
  },
  order: {
    calling: "Hozir sizga qo'ng'iroq qilamiz: javob bering, sizni mijoz bilan bog'laymiz. Bir-biringizning raqamingizni ko'rmaysiz.",
    you: "Siz",
    title: "Buyurtma №{{n}}",
    stepStore: "Muassasaga", stepCustomer: "Mijozga", stepDone: "Yetkazildi",
    arrived: "Yetib keldim", pickedUp: "Buyurtmani oldim", delivered: "Topshirdim", problem: "Yetkazishda muammo",
    cooking: "Buyurtma tayyorlanmoqda", ready: "Buyurtma tayyor, olib ketish mumkin", waitHint: "Muassasaga yetib kelganingizni bildiring",
    arrivedAt: "Siz {{time}} da belgilandingiz",
    store: "Muassasa", customer: "Mijoz", items: "Buyurtma tarkibi",
    entrance: "{{v}}-podyezd", floor: "{{v}}-qavat", flat: "{{v}}-xonadon", intercom: "domofon {{v}}",
    leaveAtDoor: "Eshik oldida qoldirish", comment: "Izoh",
    collect: "Naqd pulda olish", changeFrom: "Mijoz {{from}} bilan to‘laydi: qaytim {{change}}", noChange: "Qaytim kerak emas",
    tipIncluded: "{{amount}} choychaqa bilan",
    confirmTitle: "Buyurtma topshirildimi?", confirmText: "{{amount}} naqd pul olganingizni tasdiqlang.", confirm: "Ha, oldim",
    failTitle: "Nima bo‘ldi?", failText: "Buyurtma yetkazilmagan deb yopiladi. Muassasa va yordam xizmati xabardor qilinadi.",
    reasons: { noAnswer: "Mijoz javob bermayapti", wrongAddress: "Manzil noto‘g‘ri", refused: "Mijoz rad etdi", other: "Boshqa" },
    doneTitle: "Tayyor!", doneText: "Buyurtma №{{n}} yetkazildi. Rahmat!", toWork: "Buyurtmalarga",
    failedText: "Buyurtma №{{n}} yetkazilmagan deb yopildi.",
  },
  cash: {
    title: "Naqd pul", toStore: "“{{name}}” muassasasiga topshirish", toPlatform: "Shaeen Adolt ofisiga topshirish",
    hint: "Topshirishni xodim tasdiqlaydi. Shundan so‘ng summa nolga tushadi.",
    open: "Topshirish kerak", onHand: "Hozir qo‘lda", limit: "Limit", byOrder: "Buyurtmalar bo‘yicha", history: "Avval topshirilgan", empty: "Topshiriladigan naqd pul yo‘q",
    order: "Buyurtma №{{n}}",
  },
  earnings: {
    available: "So'rash mumkin: {{amount}}", request: "To'lov so'rash", requestTitle: "Rekvizitlaringizga to'lov", requestHint: "Shaeen Adolt uni {{account}} ga o'tkazadi. Pul yuborilgach, xabar keladi.", amount: "Summa", max: "Ko'pi bilan {{amount}}", send: "So'rash", requested: "So'rov yuborildi", account: "To'lov rekvizitlari", accountAdd: "Rekvizitlarni qo'shish", accountNeeded: "O'tkazmalarni olish uchun rekvizitlarni qo'shing", requests: "To'lov so'rovlari", cancel: "Bekor qilish", statuses: { requested: "Kutmoqda", sending: "Bankka yuborildi", paid: "To'landi", failed: "O'tmadi", cancelled: "Bekor qilingan" }, accountForm: { title: "To'lov rekvizitlari", lead: "Shaeen Adolt daromadingizni shu yerga o'tkazadi. Rekvizitlarni faqat siz va Shaeen Adolt administratorlari ko'radi.", kindBank: "Bank hisobi", kindPhone: "Telefon raqami orqali", holder: "Qabul qiluvchi, bankdagidek", bank: "Bank nomi", bankPhone: "Bank yoki hamyon", account: "Hisob raqami yoki IBAN", bankCode: "Bank kodi: BIK, MFO yoki SWIFT, kerak bo'lsa", phone: "Telefon raqami", phoneHint: "Mamlakat kodi bilan, masalan +998 90 123 45 67", invalid: "Ma'lumotlarni tekshiring: hisob raqami 6 dan 34 tagacha harf va raqam", note: "Allaqachon so'ralgan to'lovlar eski rekvizitlarga boradi", save: "Saqlash", saved: "Rekvizitlar saqlandi" },
    bonus: "Ustama", owed: "Shaeen Adolt sizga qarzdor", owedHint: "Hali to'lanmagan yetkazish haqi, ustamalar va karta orqali choychaqalar. Ofisda yoki o'tkazma orqali olish mumkin.", methods: { cash: "naqd", transfer: "o'tkazma", from_cash: "topshirilgan naqd puldan" },
    title: "Daromad", today: "Bugun", week: "7 kun", all: "Jami", deliveries: "Yetkazishlar", pay: "Yetkazish uchun", tip: "Choychaqa",
    empty: "Bajarilgan yetkazishlar shu yerda chiqadi", order: "№{{n}} · {{store}}",
  },
  docs: { title: "Hujjatlar", hint: "Har bir hujjatni matni o'qiladigan va hech narsasi kesilmagan holda suratga oling. Administrator ularni odatda bir kun ichida tekshiradi.", waiting: "Hujjatlar tekshirilmoqda. Liniyaga chiqish mumkin bo'lganda xabar beramiz.", allApproved: "Barcha hujjatlar tasdiqlangan.", privacy: "Bu suratlarni faqat Shaeen Adolt administratorlari ko'radi.", kinds: { id_card: "Pasport yoki ID-karta", selfie: "Selfi", driver_license: "Haydovchilik guvohnomasi", vehicle_registration: "Texpasport" }, how: { id_card: "Surat va ism yozilgan sahifa", selfie: "Yuzingiz, yaxshi yorug'likda, quyosh ko'zoynagisiz", driver_license: "Guvohnomaning old tomoni", vehicle_registration: "Transportni ro'yxatdan o'tkazish guvohnomasi" }, statuses: { missing: "Yuborilmagan", pending: "Tekshirilmoqda", approved: "Tasdiqlangan", rejected: "Qaytarilgan", expired: "Muddati o'tgan" }, until: "{{date}} gacha amal qiladi", reason: "Sabab: {{reason}}", take: "Suratga olish", retake: "Qayta suratga olish", choose: "Suratni tanlash", needed: "Yana bir hujjat yoki yangi surat kerak. Profildagi \"Hujjatlar\" bo'limida yuboring.", renew: "Hujjat muddati o'tdi. Yangi suratni profildagi \"Hujjatlar\" bo'limida yuboring.", pendingTodo: "Hujjatlaringiz suratlarini yuboring: ishni boshlashdan oldin ularni tekshiramiz.", pendingReview: "Hujjatlar tekshirilmoqda. Liniyaga chiqish mumkin bo'lganda xabar beramiz.", upload: "Hujjatlarni yuborish", open: "Hujjatlar", someRejected: "Ba'zilari qaytarildi: qayta suratga oling", someMissing: "Hammasi yuborilmagan" },
  bonus: { peak: "Gavjum soatlar: har yetkazish uchun +{{amount}}", weather: "Yomon ob-havo: har yetkazish uchun +{{amount}}", until: "{{time}} gacha", hint: "Ustama u amalda bo'lganda olingan buyurtmalar uchun hisoblanadi.", onOffer: "ustama +{{amount}}" },
  profile: {
    zone: "Ish hududi", zoneHint: "undagi buyurtmalar avval sizga taklif qilinadi",
    orderFood: "O‘zingizga ovqat buyurtma qilish",
    kind: "Turi", kindPlatform: "Shaeen Adolt kuryeri", kindStore: "“{{name}}” kuryeri", vehicle: "Transport",
    language: "Til", theme: "Mavzu", logout: "Chiqish", themes: { registan: "Registon", emerald: "Zumrad", garnet: "Anor" },
  },
};
export default uz;
