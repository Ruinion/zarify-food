import type { CourierDict } from "./ru";

// Draft translation: to be reviewed by a native speaker.
const tr: CourierDict = {
  tabs: { work: "İş", cash: "Nakit", earnings: "Kazanç", profile: "Profil" },
  common: {
    back: "Geri", close: "Kapat", retry: "Tekrar dene", cancel: "İptal", loading: "Yükleniyor…", error: "Bir şeyler ters gitti",
    call: "Ara", route: "Yol tarifi", km: "{{n}} km", min: "dk",
  },
  vehicles: { foot: "Yaya", bike: "Bisiklet", scooter: "Moped / skuter", car: "Otomobil" },
  location: { notifTitle: "Çevrimiçisiniz", notifBody: "Çevrimiçi olduğunuz sürece Zarify konumunuzu paylaşır", foregroundOnly: "Konum yalnızca uygulama açıkken paylaşılıyor. Uygulama kapalıyken de müşterilerin sizi görmesi için «Her zaman» iznini verin" },
  work: {
    online: "Çevrimiçi", offline: "Çevrimdışı", goOnline: "Çevrimiçi ol", goOffline: "Çevrimdışı ol",
    offlineHint: "Sipariş almak için çevrimiçi olun", skip: "Geç", offerFor: "Size özel · {{s}} sn", waiting: "Yakındaki siparişler aranıyor…", waitingHint: "Yeni siparişler burada otomatik olarak görünecek",
    offers: "Açık siparişler", accept: "Siparişi al", toStore: "işletmeye", items: "Ürün: {{n}}",
    collect: "Müşteriden alınacak", tip: "bahşiş {{amount}}", earn: "Kazancınız", cashOnHand: "Eldeki nakit", cashLimit: "limit {{amount}}",
    limitReached: "Nakit limiti doldu. Nakit ödemeli yeni siparişler almak için nakdi teslim edin.",
    activeOrder: "Mevcut sipariş", open: "Aç", locationOff: "Konum kapalı: siparişler mesafesiz gösteriliyor",
    pending: "Hesabınız henüz etkinleştirilmedi", pendingHint: "Çevrimiçi olabileceğiniz zaman size haber vereceğiz.",
    storeCourier: "«{{name}}» işletmesinin kuryesi",
  },
  order: {
    you: "Siz",
    title: "Sipariş №{{n}}",
    stepStore: "İşletmeye", stepCustomer: "Müşteriye", stepDone: "Teslim edildi",
    arrived: "Vardım", pickedUp: "Siparişi aldım", delivered: "Sipariş teslim edildi", problem: "Teslimatta sorun",
    cooking: "Sipariş hazırlanıyor", ready: "Sipariş hazır, alabilirsiniz", waitHint: "İşletmeye vardığınızı bildirin",
    arrivedAt: "Saat {{time}}'da geldiğinizi bildirdiniz",
    store: "İşletme", customer: "Müşteri", items: "Sipariş içeriği",
    entrance: "giriş {{v}}", floor: "kat {{v}}", flat: "daire {{v}}", intercom: "diafon {{v}}",
    leaveAtDoor: "Kapıya bırak", comment: "Not",
    collect: "Nakit alınacak", changeFrom: "Müşteri {{from}} ile ödüyor: para üstü {{change}}", noChange: "Para üstü yok",
    tipIncluded: "{{amount}} bahşiş dahil",
    confirmTitle: "Sipariş teslim edildi mi?", confirmText: "{{amount}} nakit aldığınızı onaylayın.", confirm: "Evet, aldım",
    failTitle: "Ne oldu?", failText: "Sipariş teslim edilemedi olarak kapatılacak. İşletmeye ve desteğe bildirim gidecek.",
    reasons: { noAnswer: "Müşteri yanıt vermiyor", wrongAddress: "Yanlış adres", refused: "Müşteri reddetti", other: "Diğer" },
    doneTitle: "Tamam!", doneText: "Sipariş №{{n}} teslim edildi. Teşekkürler!", toWork: "Siparişlere",
    failedText: "Sipariş №{{n}} teslim edilemedi olarak kapatıldı.",
  },
  cash: {
    title: "Nakit", toStore: "«{{name}}» işletmesine teslim edin", toPlatform: "Zarify ofisine teslim edin",
    hint: "Nakdin teslim alındığını bir çalışan onaylar. Ardından tutar sıfırlanır.",
    open: "Teslim edilecek", onHand: "Şu an elde", limit: "Limit", byOrder: "Siparişlere göre", history: "Daha önce teslim edilen", empty: "Teslim edilmemiş nakit yok",
    order: "Sipariş №{{n}}",
  },
  earnings: {
    title: "Kazanç", today: "Bugün", week: "7 gün", all: "Toplam", deliveries: "Teslimat", pay: "Teslimat ücreti", tip: "Bahşiş",
    empty: "Tamamlanan teslimatlar burada görünecek", order: "№{{n}} · {{store}}",
  },
  profile: {
    orderFood: "Kendime yemek sipariş et",
    kind: "Tür", kindPlatform: "Zarify kuryesi", kindStore: "«{{name}}» işletmesinin kuryesi", vehicle: "Araç",
    language: "Dil", theme: "Görünüm", logout: "Çıkış yap", themes: { registan: "Registan", emerald: "Zümrüt", garnet: "Lal" },
  },
};
export default tr;
