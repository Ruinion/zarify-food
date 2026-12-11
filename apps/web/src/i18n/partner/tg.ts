import type { PartnerDict } from "../ru";

// Draft translation: to be reviewed by a native speaker.
const partner: PartnerDict = {
  nav: { orders: "Фармоишҳо", menu: "Меню", hours: "Соатҳои корӣ", staff: "Кормандон", couriers: "Курерҳо", reports: "Ҳисоботҳо ва пардохтҳо" },
  store: { choose: "Муассиса", open: "Кушода", closed: "Баста", closedHint: "Мизоҷон фармоиш дода наметавонанд", none: "Шумо ба ягон муассиса пайваст нестед", noneHint: "Аз соҳиб хоҳиш кунед, ки шуморо ба кормандон илова кунад." },
  roles: { owner: "Соҳиб", manager: "Менеҷер", cashier: "Хазинадор" },
  readOnly: "Тағйир доданро соҳиб ё менеҷер метавонад.",
  orders: {
    columns: { new: "Нав", work: "Тайёр мешаванд", workShop: "Ҷамъ мешаванд", ready: "Тайёр" }, history: "Таърих", preorders: "Пешфармоишҳо", preordersHint: "Фармоишҳо ба вақти муайян. Вақте ки вақти тайёр кардан расад, худашон бо садо дар «Нав» пайдо мешаванд; пештар ҳам қабул кардан мумкин аст.", releaseAt: "Ба «Нав» соати {{time}}", board: "Ҷорӣ",
    empty: "Холӣ", newAlert: "Фармоиши нав №{{n}}", soundOn: "Садо фаъол аст", soundOff: "Фаъол кардани садо",
    accept: "Қабул кардан", reject: "Рад кардан", ready: "Тайёр — курерро даъват кунед", readyPickup: "Барои супоридан тайёр", readyOwn: "Тайёр",
    handover: "Ба мизоҷ супорида шуд", cancel: "Бекор кардан", assign: "Таъин кардани курер", reassign: "Курер: {{name}}",
    courierWaiting: "Курер меҷӯем", courierOnWay: "Курер {{name}} дар роҳ аст", courierArrived: "Курер {{name}} расид",
    pickup: "Худ гирифтан", delivery: "Расонидан", ownDelivery: "Курери худӣ", cash: "Нақд", changeFrom: "Бақия аз {{amount}}",
    scheduled: "Ба вақти: {{time}}", rejectTitle: "Чаро фармоиши №{{n}}-ро рад мекунед?", cancelTitle: "Чаро фармоиши №{{n}}-ро бекор мекунед?",
    reasons: { busy: "Тайёр карда наметавонем", closing: "Ба наздикӣ мепӯшем", noItems: "Маҳсулот тамом шуд", other: "Сабаби дигар" },
    assignTitle: "Курер барои фармоиши №{{n}}", noCouriers: "Муассиса курерҳои худро надорад", online: "Дар хат", offline: "Берун аз хат",
    cashOnHand: "Дар даст: {{amount}}",
  },
  menu: {
    addCategory: "Категорияи нав", category: "Категория", renameCategory: "Иваз кардани ном", deleteCategory: "Нест кардани категория",
    deleteCategoryConfirm: "Категорияи «{{name}}» нест шавад?", emptyCategory: "Дар категория хӯрок нест",
    addItem: "Илова", newItem: "Мавқеи нав", editItem: "Мавқеъ", deleteItem: "Нест кардани мавқеъ", deleteItemConfirm: "«{{name}}» аз меню нест шавад?",
    name: "Ном", description: "Тавсиф", weight: "Вазн ё ҳаҷм", weightHint: "Масалан: 450 г, 0,5 л", price: "Нарх", unit: "Фурӯхта мешавад",
    units: { pcs: "донагӣ", kg: "бо вазн (нарх барои 1 кг)" }, image: "Сурат", upload: "Боргузории сурат", uploading: "Бор мекунем…", imageHint: "JPEG, PNG ё WebP то 10 МБ бор кунед ё пайванди https://… гузоред",
    emoji: "Эмодзи", available: "Мавҷуд", inStock: "Ҳаст", outOfStock: "Нест", moveUp: "Болотар", moveDown: "Поёнтар", search: "Ҷустуҷӯ дар меню",
    required: "ҳатмӣ", optional: "ихтиёрӣ", empty: "Меню холӣ аст: категория илова кунед",
    saved: "Нигоҳ дошта шуд", deleted: "Нест карда шуд",
  },
  hours: {
    title: "Соатҳои корӣ", alwaysOpen: "Шабонарӯзӣ", hint: "Вақти маҳаллӣ ({{tz}}). Берун аз ин соатҳо мизоҷон фармоиш дода наметавонанд. Танаффус — ин ду фосила дар як рӯз аст.",
    days: { mon: "Душанбе", tue: "Сешанбе", wed: "Чоршанбе", thu: "Панҷшанбе", fri: "Ҷумъа", sat: "Шанбе", sun: "Якшанбе" },
    opens: "{{day}}, фосилаи {{n}}, оғоз", closes: "{{day}}, фосилаи {{n}}, анҷом", removeInterval: "Нест кардани фосила",
    closed: "Рӯзи истироҳат", addInterval: "+ фосила", copyToAll: "Барои ҳамаи рӯзҳо мисли душанбе", fridayBreak: "Танаффус барои намози ҷумъа 12:30–13:30", saved: "Соатҳои корӣ нигоҳ дошта шуданд",
  },
  staff: { add: "Илова кардани корманд", phone: "Телефон", name: "Ном", role: "Нақш", remove: "Хориҷ кардан", removeConfirm: "{{name}} аз кормандон хориҷ шавад?", you: "шумо", onlyOwner: "Кормандонро танҳо соҳиб илова ё хориҷ карда метавонад.", added: "Корманд илова шуд" },
  couriers: {
    hint: "Курерҳои худӣ пули нақди аз мизоҷон гирифтаро ба шумо месупоранд. Маблағи гирифташударо тасдиқ кунед.", platform: "Фармоишҳои ин муассисаро курерҳои Zarify мебаранд.",
    none: "Муассиса курерҳои худро надорад. Аз Zarify хоҳиш кунед, ки онҳоро илова кунад.", openCash: "Барои супоридан: {{amount}}", noCash: "Пули нақди супоридан нест",
    accept: "Қабули пули нақд", confirmTitle: "{{amount}} қабул шавад?", confirmText: "Тасдиқ кунед, ки {{name}} ин маблағро ба шумо нақд дод.", done: "{{amount}} аз {{name}} қабул шуд",
  },
  reports: {
    today: "Имрӯз", week: "7 рӯз", month: "30 рӯз", from: "Аз", to: "То", orders: "Фармоишҳо", delivered: "Расонида шуд", cancelled: "Бекоркуниҳо",
    revenue: "Даромад", commission: "Комиссияи Zarify ({{p}}%)", payout: "Барои пардохт", avg: "Чеки миёна", byDay: "Аз рӯи рӯзҳо", date: "Сана",
    topItems: "Маъмул", quantity: "Миқдор", balance: "Ҳисоб бо Zarify", owesYou: "Zarify ба шумо қарздор аст", youOwe: "Шумо ба Zarify қарздоред", settled: "Ҳисоб баста шуд",
    ledger: "Ҳаракатҳо", noLedger: "Ҳаракат нест", order: "Фармоиш", noData: "Дар ин давра фармоиш нест", revenueHint: "Даромад — маблағи хӯрокҳо дар фармоишҳои расонидашуда.",
  },
};
export default partner;
