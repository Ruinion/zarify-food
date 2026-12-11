import type { PartnerDict } from "./ru";

// Draft translation: to be reviewed by a native speaker.
const tr: PartnerDict = {
  tabs: { orders: "Siparişler", menu: "Stok dışı", couriers: "Kuryeler", profile: "İşletme" },
  common: { call: "Ara", cancel: "İptal", retry: "Tekrar dene", items: "Ürün: {{n}}", minAgo: "{{n}} dk önce" },
  stores: { title: "İşletme seçin", none: "Hiçbir işletmeye bağlı değilsiniz", noneHint: "Sahibinden sizi çalışan olarak eklemesini isteyin." },
  orders: {
    open: "Açık", closed: "Kapalı", closedHint: "İşletme kapalı: müşteriler sipariş veremez",
    tabs: { new: "Yeni", work: "Hazırlanıyor", workShop: "Toplanıyor", ready: "Hazır", done: "Geçmiş" },
    empty: "Burası henüz boş", newAlert: "Yeni sipariş №{{n}}",
    accept: "Kabul et", reject: "Reddet", ready: "Hazır, kurye çağır", readyPickup: "Teslime hazır", readyOwn: "Hazır",
    handover: "Müşteriye verildi", cancel: "Siparişi iptal et", assign: "Kurye ata", reassign: "Kurye: {{name}}",
    courierWaiting: "Kurye aranıyor", courierOnWay: "Kurye {{name}} size geliyor", courierArrived: "Kurye {{name}} geldi",
    pickup: "Gel al", delivery: "Teslimat", ownDelivery: "Kendi teslimatı", cash: "Nakit", card: "Kart",
    scheduled: "Saat {{time}} için", preorders: "Ön siparişler: {{n}}", preordersHint: "Hazırlama zamanı gelince sesli olarak «Yeni»de görünür. Daha önce de kabul edilebilir.", releaseAt: "{{time}}'da «Yeni»ye", back: "Siparişlere dön", changeFrom: "{{amount}} için para üstü", comment: "Not",
    rejectTitle: "Neden reddediyorsunuz?", cancelTitle: "Neden iptal ediyorsunuz?",
    reasons: { busy: "Hazırlamaya yetişemiyoruz", closing: "Birazdan kapanıyoruz", noItems: "Ürünler tükendi", other: "Başka bir neden" },
    statuses: { picked_up: "Kuryeye verildi", delivered: "Teslim edildi", failed_delivery: "Teslim edilemedi", rejected: "Reddedildi", cancelled: "İptal edildi" },
    assignTitle: "Kurye seçin", noCouriers: "İşletmenin kendi kuryesi yok", online: "çevrimiçi", offline: "çevrimdışı",
    cashOnHand: "elde {{amount}}",
  },
  menu: {
    hint: "Biten ürünü kapatın: müşteriler «Stokta yok» görür.", search: "Menüde ara",
    inStock: "Stokta", outOfStock: "Stokta yok", outCount: "Stok dışı: {{n}}",
  },
  couriers: {
    hint: "İşletme kuryeleri müşterilerden aldıkları nakdi size teslim eder. Aldığınız tutarı onaylayın.",
    platform: "Bu işletmenin siparişlerini Zarify kuryeleri teslim eder.", none: "İşletmenin kendi kuryesi yok",
    online: "Çevrimiçi", offline: "Çevrimdışı", openCash: "Teslim edilecek: {{amount}}", noCash: "Teslim edilecek nakit yok",
    accept: "Nakdi teslim al", confirmTitle: "{{amount}} teslim alınsın mı?", confirmText: "{{name}} bu tutarı size nakit olarak verdiğini onaylayın.", confirm: "Evet, aldım",
    done: "{{name}} kişisinden {{amount}} alındı",
  },
  profile: {
    switchStore: "İşletme değiştir", today: "Bugün", orders: "Sipariş", revenue: "Ciro", avg: "Ortalama sepet", rating: "Puan",
    balance: "Zarify ile hesaplaşma", owesYou: "Zarify'ın size borcu", youOwe: "Zarify'a borcunuz", settled: "Hesaplar denk",
    orderFood: "Kendime yemek sipariş et", logout: "Çıkış yap",
  },
};
export default tr;
