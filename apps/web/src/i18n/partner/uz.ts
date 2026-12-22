import type { PartnerDict } from "../ru";

// Draft translation: to be reviewed by a native speaker.
const partner: PartnerDict = {
  nav: { documents: "Hujjatlar", application: "Ariza", orders: "Buyurtmalar", menu: "Menyu", hours: "Ish vaqti", staff: "Xodimlar", couriers: "Kuryerlar", reports: "Hisobotlar va to'lovlar" },
  store: { notVerified: "Mijozlar muassasani tekshiruvdan keyin ko'radi", choose: "Muassasa", open: "Ochiq", closed: "Yopiq", closedHint: "Mijozlar buyurtma bera olmaydi", none: "Siz hech qaysi muassasaga bog'lanmagansiz", noneHint: "Egasidan sizni xodim sifatida qo'shishni so'rang." },
  roles: { owner: "Egasi", manager: "Menejer", cashier: "Kassir" },
  readOnly: "O'zgartirishni faqat egasi yoki menejer qila oladi.",
  orders: {
    customer: "Mijoz", callCustomer: "Qo'ng'iroq qilish", calling: "Hozir telefoningizga qo'ng'iroq qilamiz: javob bering, sizni mijoz bilan bog'laymiz. Bir-biringizning raqamini ko'rmaysiz.",
    noShow: "Mijoz kelmadi", noShowConfirm: "Mijoz №{{n}} buyurtmani olib ketmadimi? Buyurtma topshirilmagan sifatida yopiladi.", noShowReason: "Mijoz buyurtma uchun kelmadi",
    columns: { new: "Yangi", work: "Tayyorlanmoqda", workShop: "Yig'ilmoqda", ready: "Tayyor" }, history: "Tarix", preorders: "Oldindan buyurtmalar", preordersHint: "Vaqtga belgilangan buyurtmalar. Tayyorlash vaqti kelganda ular ovoz bilan «Yangi»ga o'tadi; oldinroq ham qabul qilish mumkin.", releaseAt: "{{time}} da «Yangi»ga o'tadi", board: "Joriy",
    empty: "Bo'sh", newAlert: "Yangi buyurtma №{{n}}", soundOn: "Ovoz yoqilgan", soundOff: "Ovozni yoqish",
    accept: "Qabul qilish", reject: "Rad etish", ready: "Tayyor — kuryer chaqirish", readyPickup: "Berishga tayyor", readyOwn: "Tayyor",
    handover: "Mijozga berildi", cancel: "Bekor qilish", assign: "Kuryer tayinlash", reassign: "Kuryer: {{name}}",
    courierWaiting: "Kuryer qidirilmoqda", courierOnWay: "Kuryer {{name}} yo'lda", courierArrived: "Kuryer {{name}} yetib keldi",
    pickup: "Olib ketish", delivery: "Yetkazish", ownDelivery: "O'z kuryeri", cash: "Naqd", changeFrom: "{{amount}} dan qaytim",
    scheduled: "Belgilangan vaqt: {{time}}", rejectTitle: "№{{n}} buyurtmani nega rad etasiz?", cancelTitle: "№{{n}} buyurtmani nega bekor qilasiz?",
    reasons: { busy: "Vaqtida tayyorlay olmaymiz", closing: "Tez orada yopilamiz", noItems: "Mahsulot tugadi", other: "Boshqa sabab" },
    assignTitle: "№{{n}} buyurtma uchun kuryer", noCouriers: "Muassasaning o'z kuryerlari yo'q", online: "Liniyada", offline: "Liniyada emas",
    cashOnHand: "Qo'lida: {{amount}}",
  },
  menu: {
    options: { title: "O'lchamlar va qo'shimchalar", edit: "Qo'shimchalar", hint: "Taom uchun tanlovlar: o'lcham, qo'shimchalar, sous. Variant narxi taom narxiga qo'shiladi. Nomlarni har bir tilda to'ldiring; tarjima bo'lmasa, ruscha ko'rsatiladi.", group: "Guruh nomi", option: "Variant", price: "qo'shimcha to'lov", min: "Kamida", max: "Ko'pi bilan", addGroup: "Guruh", addOption: "Variant", removeGroup: "Guruhni o'chirish", removeOption: "Variantni o'chirish", empty: "Hali qo'shimchalar yo'q. Guruh qo'shing: masalan, porsiya o'lchami yoki qo'shimchalar.", nameRequired: "Barcha nomlarni rus tilida to'ldiring: tarjima bo'lmasa, ular ko'rsatiladi.", weightNote: "Vazn bo'yicha sotiladigan mahsulotlarda qo'shimchalar bo'lmaydi: saqlaganda ular o'chiriladi.", rule: { exactly: "Majburiy, tanlash: {{n}}", upTo: "Ixtiyoriy, ko'pi bilan {{n}}", range: "{{min}} dan {{max}} gacha tanlash" } },
    addCategory: "Yangi kategoriya", category: "Kategoriya", renameCategory: "Nomini o'zgartirish", deleteCategory: "Kategoriyani o'chirish",
    deleteCategoryConfirm: "«{{name}}» kategoriyasi o'chirilsinmi?", emptyCategory: "Kategoriyada taom yo'q",
    addItem: "Qo'shish", newItem: "Yangi pozitsiya", editItem: "Pozitsiya", deleteItem: "Pozitsiyani o'chirish", deleteItemConfirm: "«{{name}}» menyudan o'chirilsinmi?",
    name: "Nomi", description: "Tavsif", weight: "Og'irligi yoki hajmi", weightHint: "Masalan: 450 g, 0,5 l", price: "Narxi", unit: "Sotiladi",
    units: { pcs: "donalab", kg: "tortib (narx 1 kg uchun)" }, image: "Rasm", upload: "Rasm yuklash", uploading: "Yuklanmoqda…", imageHint: "10 MB gacha JPEG, PNG yoki WebP yuklang yoki https://… havolani qo'ying",
    emoji: "Emoji", available: "Mavjud", inStock: "Bor", outOfStock: "Yo'q", moveUp: "Yuqoriga", moveDown: "Pastga", search: "Menyudan qidirish",
    required: "majburiy", optional: "ixtiyoriy", empty: "Menyu bo'sh: kategoriya qo'shing",
    saved: "Saqlandi", deleted: "O'chirildi",
  },
  hours: {
    title: "Ish vaqti", alwaysOpen: "Kecha-kunduz", hint: "Mahalliy vaqt ({{tz}}). Bu vaqtdan tashqari mijozlar buyurtma bera olmaydi. Tanaffus uchun bir kunda ikkita oraliq qo'ying.",
    days: { mon: "Dushanba", tue: "Seshanba", wed: "Chorshanba", thu: "Payshanba", fri: "Juma", sat: "Shanba", sun: "Yakshanba" },
    opens: "{{day}}, {{n}}-oraliq, boshlanishi", closes: "{{day}}, {{n}}-oraliq, tugashi", removeInterval: "Oraliqni o'chirish",
    closed: "Dam olish", addInterval: "+ oraliq", copyToAll: "Hamma kunlarga dushanbadagidek", fridayBreak: "Juma namozi tanaffusi 12:30–13:30", saved: "Ish vaqti saqlandi",
  },
  staff: { invited: "Taklif yuborildi", waiting: "taklifga hali javob bermagan", withdraw: "Bekor qilish", inviteHint: "Shaeen Adolt akkaunti bor odam taklif oladi va uni ilovada yoki shu yerda kirishda qabul qilgach qo'shiladi.", add: "Xodim qo'shish", phone: "Telefon", name: "Ism", role: "Roli", remove: "Olib tashlash", removeConfirm: "{{name}} xodimlardan olib tashlansinmi?", you: "siz", onlyOwner: "Xodimlarni faqat egasi qo'sha va olib tashlay oladi.", added: "Xodim qo'shildi" },
  couriers: {
    hint: "O'z kuryerlaringiz mijozlardan olgan naqd pulni sizga topshiradi. Olingan summani tasdiqlang.", platform: "Bu muassasa buyurtmalarini Shaeen Adolt kuryerlari yetkazadi.",
    none: "Muassasaning o'z kuryerlari yo'q. Shaeen Adoltdan qo'shishni so'rang.", openCash: "Topshirish kerak: {{amount}}", noCash: "Topshiriladigan naqd pul yo'q",
    accept: "Naqd pulni qabul qilish", confirmTitle: "{{amount}} qabul qilinsinmi?", confirmText: "{{name}} bu summani sizga naqd berganini tasdiqlang.", done: "{{name}}dan {{amount}} qabul qilindi",
  },
  reports: {
    today: "Bugun", week: "7 kun", month: "30 kun", from: "Dan", to: "Gacha", orders: "Buyurtmalar", delivered: "Yetkazildi", cancelled: "Bekor qilingan",
    revenue: "Tushum", commission: "Shaeen Adolt komissiyasi ({{p}}%)", payout: "To'lanadi", avg: "O'rtacha chek", byDay: "Kunlar bo'yicha", date: "Sana",
    topItems: "Ommabop", quantity: "Soni", balance: "Shaeen Adolt bilan hisob-kitob", owesYou: "Shaeen Adolt sizga qarzdor", youOwe: "Siz Shaeen Adolt'ga qarzdorsiz", settled: "Hisob yopilgan",
    ledger: "Yozuvlar", noLedger: "Yozuvlar yo'q", order: "Buyurtma", noData: "Bu davrda buyurtma yo'q", revenueHint: "Tushum — yetkazilgan buyurtmalardagi taomlar summasi.",
  },
  application: { renewHint: "Hujjat muddati tugayotganda yoki unda nimadir o'zgarganda yangisini yuklang. U tekshirilayotganda eskisi amal qiladi.", title: "Ulanish uchun ariza", ownerOnly: "Arizani faqat egasi o'zgartira oladi.", sentToast: "Ariza tekshiruvga yuborildi", state: { draft: "Arizani to'ldiring", pending: "Ariza tekshiruvda", changes: "Ba'zi narsalarni tuzatish kerak", approved: "Muassasa tasdiqlandi", rejected: "Ariza rad etildi" }, stateHint: { draft: "Barcha bo'limlar to'ldirilgach, arizani yuboring. Hozircha mijozlar muassasani ko'rmaydi.", pending: "Tekshiruv odatda 1–2 ish kuni davom etadi. Hozircha menyuni to'ldirishingiz mumkin.", changes: "Izohli bandlarni tuzating va arizani qayta yuboring.", approved: "Mijozlar muassasani ko'radi. Tayyor bo'lganingizda buyurtma qabul qilishni yoqing.", rejected: "Rozi bo'lmasangiz, Shaeen Adolt qo'llab-quvvatlash xizmatiga yozing." }, fixN: "Izohli bandlar: {{n}}", send: "Tekshiruvga yuborish", resend: "Qayta yuborish", fillIn: "To'ldirish qoldi: {{list}}", name: "Nomi", cuisine: "Oshxona", goods: "Nima sotasiz", address: "Manzil", point: "Xaritadagi nuqta", pointSet: "Nuqta tanlandi. Tuzatish uchun xaritani suring yoki kirish joyini bosing", pointHint: "Manzilni toping yoki belgi kirish joyida turishi uchun xaritani suring: kuryerlar qayerga borishni biladi", pointSearch: "Ko'cha va uy", notFound: "Hech narsa topilmadi, manzilni aniqlashtiring", phone: "Muassasa telefoni", phoneHint: "Kuryerlar va qo'llab-quvvatlash uchun", cover: "Muqova", coverHint: "Mijozlar uni muassasalar ro'yxatida ko'radi. JPEG, PNG yoki WebP, 10 MB gacha", halal: "Halol", photosHint: "Rasmlar muassasa ishlayotganiga ishonch hosil qilishga yordam beradi. Mijozlar ularni ko'rmaydi.", docsHint: "Matn o'qilishi uchun hujjatlarni to'liq suratga oling yoki skanerlang. Ularni faqat Shaeen Adolt xodimlari ko'radi.", dateFirst: "Avval amal qilish muddatini kiriting", legalNameHint: "Ro'yxatdan o'tganlik guvohnomasidagidek", taxIdHint: "9–12 ta raqam", bankCodeHint: "IBAN uchun kerak emas", accountHint: "Shaeen Adolt tushumni shu hisobga o'tkazadi", menuCount: "Narxli pozitsiyalar: {{n}}, kamida {{min}} ta kerak", menuHint: "Narxi va rasmi bilan kamida 3 ta pozitsiya qo'shing. Menyuni tasdiqlangandan keyin ham to'ldirish mumkin.", openMenu: "Menyuni ochish" },
};
export default partner;
