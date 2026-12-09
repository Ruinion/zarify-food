import type { PartnerDict } from "./ru";

// Draft translation: to be reviewed by a native speaker.
const tg: PartnerDict = {
  tabs: { orders: "Фармоишҳо", menu: "Рӯйхати манъ", couriers: "Курерҳо", profile: "Муассиса" },
  common: { call: "Занг задан", cancel: "Бекор кардан", retry: "Такрор", items: "Мавқеъҳо: {{n}}", minAgo: "{{n}} дақ пеш" },
  stores: { title: "Муассисаро интихоб кунед", none: "Шумо ба ягон муассиса пайваст нестед", noneHint: "Аз соҳиб хоҳиш кунед, ки шуморо ба кормандон илова кунад." },
  orders: {
    open: "Кушода", closed: "Баста", closedHint: "Муассиса баста аст: мизоҷон фармоиш дода наметавонанд",
    tabs: { new: "Нав", work: "Тайёр мешаванд", workShop: "Ҷамъ мешаванд", ready: "Тайёр", done: "Таърих" },
    empty: "Ҳоло ин ҷо холӣ аст", newAlert: "Фармоиши нав №{{n}}",
    accept: "Қабул кардан", reject: "Рад кардан", ready: "Тайёр — курерро даъват кунед", readyPickup: "Барои супоридан тайёр", readyOwn: "Тайёр",
    handover: "Ба мизоҷ супорида шуд", cancel: "Бекор кардани фармоиш", assign: "Таъин кардани курер", reassign: "Курер: {{name}}",
    courierWaiting: "Курер меҷӯем", courierOnWay: "Курер {{name}} ба назди шумо меояд", courierArrived: "Курер {{name}} расид",
    pickup: "Худ гирифтан", delivery: "Расонидан", ownDelivery: "Расонидани худӣ", cash: "Нақд", card: "Корт",
    scheduled: "Ба соати {{time}}", preorders: "Пешфармоишҳо: {{n}}", preordersHint: "Вақте ки вақти тайёр кардан расад, бо садо дар «Нав» пайдо мешаванд. Пештар ҳам қабул кардан мумкин аст.", releaseAt: "Ба «Нав» соати {{time}}", back: "Бозгашт ба фармоишҳо", changeFrom: "Бақия аз {{amount}}", comment: "Шарҳ",
    rejectTitle: "Чаро рад мекунед?", cancelTitle: "Чаро бекор мекунед?",
    reasons: { busy: "Тайёр карда наметавонем", closing: "Ба наздикӣ мепӯшем", noItems: "Мавқеъҳо тамом шуданд", other: "Сабаби дигар" },
    statuses: { picked_up: "Ба курер супорида шуд", delivered: "Супорида шуд", failed_delivery: "Нарасонида шуд", rejected: "Рад шуд", cancelled: "Бекор шуд" },
    assignTitle: "Курерро интихоб кунед", noCouriers: "Муассиса курерҳои худро надорад", online: "дар хат", offline: "берун аз хат",
    cashOnHand: "дар даст {{amount}}",
  },
  menu: {
    hint: "Агар мавқеъ тамом шуда бошад, онро хомӯш кунед: мизоҷон «Мавҷуд нест»-ро мебинанд.", search: "Ҷустуҷӯ дар меню",
    inStock: "Мавҷуд", outOfStock: "Мавҷуд нест", outCount: "Дар рӯйхати манъ: {{n}}",
  },
  couriers: {
    hint: "Курерҳои муассиса пули нақди аз мизоҷон гирифтаро ба шумо месупоранд. Маблағи гирифтаатонро тасдиқ кунед.",
    platform: "Фармоишҳои ин муассисаро курерҳои Zarify мерасонанд.", none: "Муассиса курерҳои худро надорад",
    online: "Дар хат", offline: "Берун аз хат", openCash: "Барои супоридан: {{amount}}", noCash: "Пули нақди супоридан нест",
    accept: "Қабули пули нақд", confirmTitle: "{{amount}} қабул шавад?", confirmText: "Тасдиқ кунед, ки {{name}} ин маблағро ба шумо нақд супорид.", confirm: "Бале, гирифтам",
    done: "{{amount}} аз {{name}} қабул шуд",
  },
  profile: {
    switchStore: "Иваз кардани муассиса", today: "Имрӯз", orders: "Фармоишҳо", revenue: "Даромад", avg: "Чеки миёна", rating: "Баҳо",
    balance: "Ҳисоббаробаркунӣ бо Zarify", owesYou: "Zarify ба шумо қарздор аст", youOwe: "Шумо ба Zarify қарздоред", settled: "Ҳисобҳо баробаранд",
    orderFood: "Барои худ хӯрок фармоиш додан", logout: "Баромадан",
  },
};
export default tg;
