# Görevlerim yetkileri

Rol/yetki yönetiminde Görevlerim grubu altında ayrı izinler vardır: sayfayı görüntüleme, oluşturma/atama, kendi görevini düzenleme, kendi görevini silme, durum değiştirme, yorum, yapılacak madde yönetimi, madde işaretleme, dosya görüntüleme, dosya ekleme/silme, işlem geçmişi, takvim ve kişisel atama grupları.

- Düzenleme, silme, madde yönetimi ve dosya değiştirme izinleri başka kişinin görevine müdahale hakkı vermez. Admin için de sahiplik kontrolü korunur.
- Durum, yorum ve madde işaretleme yalnız görevin sahibi/atananları içindir. Liste ve takvim yalnız kullanıcının oluşturduğu veya atandığı görevleri sorgular.
- Sayfa görüntüleme temel koşuldur. Yetkisi kaldırıldığında dinleyiciler kapatılır ve görev listesi temizlenir. Doğrudan /tasks ve /tasks/calendar erişimleri layout ile kontrol edilir.
- Eski rollerin izinleri otomatik veritabanına yazılmaz. Yeni izin tanımlanmamışsa önceki davranış korunur; açık false her zaman eski genel yetkiye üstündür. Yetki ekranında bu etkili varsayılanlar gösterilir. Kullanıcı özel izinleri rol izinlerinin üstündedir.
- Atama e-postası sunucusu yeni izinleri, görev sahipliğini ve alıcının görüntüleme iznini kontrol eder. Login yöntemleri değiştirilmez.

## Güvenlik sınırı

Bu değişiklik Firestore/Storage kurallarını değiştirmez. Mevcut Firestore kuralları açık erişime izin verdiğinden, uygulama kontrolü doğrudan SDK/REST erişimini güvenli hale getirmez. Gerçek veritabanı erişim koruması için ayrıca onaylı kural veya sunucu-yazma düzenlemesi gerekir. Dosya URL'sini daha önce alan kişinin indirme bağlantısı, yalnız UI izni kapatılarak iptal edilemez.

Canlı veri değiştirilmeden, sahte transaction/API testleriyle doğrulanır. Deploy yapılmamıştır.
