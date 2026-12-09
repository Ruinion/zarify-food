import type { CourierDict } from "./ru";

// Draft translation: to be reviewed by a native speaker.
const tg: CourierDict = {
  tabs: { work: "Кор", cash: "Нақд", earnings: "Даромад", profile: "Профил" },
  common: {
    back: "Бозгашт", close: "Пӯшидан", retry: "Такрор", cancel: "Бекор кардан", loading: "Боргирӣ…", error: "Хатое рух дод",
    call: "Занг задан", route: "Масир", km: "{{n}} км", min: "дақ",
  },
  vehicles: { foot: "Пиёда", bike: "Дучарха", scooter: "Мопед / скутер", car: "Мошин" },
  location: { notifTitle: "Шумо дар хат ҳастед", notifBody: "То даме ки шумо дар хат ҳастед, Zarify макони шуморо мефиристад", foregroundOnly: "Макон танҳо вақте фиристода мешавад, ки барнома кушода аст. Дастрасии «Ҳамеша»-ро иҷозат диҳед, то мизоҷон шуморо ҳангоми пӯшида будани барнома низ бинанд" },
  work: {
    online: "Дар хат", offline: "Берун аз хат", goOnline: "Ба хат баромадан", goOffline: "Аз хат рафтан",
    offlineHint: "Барои гирифтани фармоиш ба хат бароед", skip: "Гузаштан", offerFor: "Барои шумо · {{s}} с", waiting: "Фармоишҳои наздикро меҷӯем…", waitingHint: "Фармоишҳои нав дар ин ҷо худкор пайдо мешаванд",
    offers: "Фармоишҳои дастрас", accept: "Гирифтани фармоиш", toStore: "то муассиса", items: "Мавқеъҳо: {{n}}",
    collect: "Аз мизоҷ гирифтан", tip: "чойпулӣ {{amount}}", earn: "Даромади шумо", cashOnHand: "Пули нақд дар даст", cashLimit: "ҳад {{amount}}",
    limitReached: "Лимити пули нақд тамом шуд. Барои гирифтани фармоишҳои нави нақдӣ пули нақдро супоред.",
    activeOrder: "Фармоиши ҷорӣ", open: "Кушодан", locationOff: "Ҷойгиршавӣ хомӯш аст: фармоишҳо бе масофа нишон дода мешаванд",
    pending: "Ҳисоби шумо ҳоло фаъол нашудааст", pendingHint: "Вақте ки ба хат баромадан мумкин шавад, хабар медиҳем.",
    storeCourier: "Курери муассисаи «{{name}}»",
  },
  order: {
    you: "Шумо",
    title: "Фармоиши №{{n}}",
    stepStore: "Ба муассиса", stepCustomer: "Ба мизоҷ", stepDone: "Расонида шуд",
    arrived: "Ман расидам", pickedUp: "Фармоишро гирифтам", delivered: "Фармоиш супорида шуд", problem: "Мушкилот бо расонидан",
    cooking: "Фармоиш тайёр мешавад", ready: "Фармоиш тайёр аст, гирифтан мумкин", waitHint: "Ба муассиса хабар диҳед, ки шумо расидед",
    arrivedAt: "Шумо соати {{time}} қайд шудед",
    store: "Муассиса", customer: "Мизоҷ", items: "Таркиби фармоиш",
    entrance: "даромадгоҳи {{v}}", floor: "ошёнаи {{v}}", flat: "хонаи {{v}}", intercom: "домофон {{v}}",
    leaveAtDoor: "Назди дар гузоштан", comment: "Шарҳ",
    collect: "Нақд гирифтан", changeFrom: "Мизоҷ аз {{from}} пардохт мекунад: бақия {{change}}", noChange: "Бе бақия",
    tipIncluded: "бо чойпулии {{amount}}",
    confirmTitle: "Фармоиш супорида шуд?", confirmText: "Тасдиқ кунед, ки {{amount}} нақд гирифтед.", confirm: "Бале, гирифтам",
    failTitle: "Чӣ шуд?", failText: "Фармоиш ҳамчун нарасонидашуда баста мешавад. Муассиса ва дастгирӣ огоҳинома мегиранд.",
    reasons: { noAnswer: "Мизоҷ ҷавоб намедиҳад", wrongAddress: "Суроғаи нодуруст", refused: "Мизоҷ рад кард", other: "Дигар" },
    doneTitle: "Тайёр!", doneText: "Фармоиши №{{n}} расонида шуд. Ташаккур!", toWork: "Ба фармоишҳо",
    failedText: "Фармоиши №{{n}} ҳамчун нарасонидашуда баста шуд.",
  },
  cash: {
    title: "Пули нақд", toStore: "Ба муассисаи «{{name}}» супоред", toPlatform: "Ба дафтари Zarify супоред",
    hint: "Қабули пули нақдро корманд тасдиқ мекунад. Баъд аз ин маблағ ба сифр мегардад.",
    open: "Барои супоридан", onHand: "Ҳоло дар даст", limit: "Ҳад", byOrder: "Аз рӯи фармоишҳо", history: "Пештар супорида шуд", empty: "Пули нақди насупорида нест",
    order: "Фармоиши №{{n}}",
  },
  earnings: {
    title: "Даромад", today: "Имрӯз", week: "7 рӯз", all: "Ҳамагӣ", deliveries: "Расониданҳо", pay: "Барои расонидан", tip: "Чойпулӣ",
    empty: "Расониданҳои иҷрошуда дар ин ҷо пайдо мешаванд", order: "№{{n}} · {{store}}",
  },
  profile: {
    orderFood: "Барои худ хӯрок фармоиш додан",
    kind: "Навъ", kindPlatform: "Курери Zarify", kindStore: "Курери муассисаи «{{name}}»", vehicle: "Нақлиёт",
    language: "Забон", theme: "Намуд", logout: "Баромадан", themes: { registan: "Регистон", emerald: "Зумуррад", garnet: "Ёқут" },
  },
};
export default tg;
