# Cup Örs, GKK ve Karantina bildirimleri

Bildirim Ayarları ayrı gruplar halinde site içi, telefon ve e-posta seçenekleri sunar. Yeni modül seçeneklerinde site içi ve telefon açık, e-posta kapalı varsayılandır. Alıcı yine de sayfa görüntüleme ve ilgili işlem yetkisine sahip olmalıdır. Görev yetkisi olmayan ama bu modülleri kullanan personel de zili/ayarları/cihaz aboneliğini kullanabilir. Mevcut giriş yöntemleri ve veritabanı kuralları değişmez.

## Olaylar ve alıcılar

- Cup Örs: yeni/onay bekleyen kayıt sıradaki KK veya KF yetkililerine; şartlı kabul talebi şartlı onay yetkililerine; son kabul/red kararı oluşturma veya onay yetkili personele gider. Geri alma ve elle durum değişikliği de yeni aşamaya göre bildirilir. Aynı durumda not düzenlemek bildirim oluşturmaz.
- GKK: yeni kayıt ve kabul/red/şartlı kabul durum değişiklikleri ilgili kayıt/rapor yetkililerine gider. Mevcut GKK modelinde ayrıca bekleyen kontrol statüsü olmadığından böyle bir statü uydurulmaz. Rapor otomatik kaydı bildirim üretmez.
- Karantina: yeni ürün, çıkış talebi, onay/red ve tam/kısmi çıkış bildirilir. Çıkış talebi onay yetkililerine veya mevcut üretim direktörü rolüne; sonuç ve çıkış yönetim/onay yetkililerine gider.
- İşlemi yapan kişi kendi bildirimini almaz. Kişisel ret, eski GKK yetki eşlemeleri ve mevcut rol izinleri alıcı seçimine uygulanır.

## İşleyiş ve okuma

Asıl kayıt ve `workflowNotificationEvents/{eventId}` aynı batch/transaction içinde yazılır. Gönderim yalnız commit sonrasında başlar. İşlem başarısızsa bildirim gönderilmez. Transaction tekrarlarında aynı olay kimliği kullanılır.

Tarayıcıdaki mevcut gönderim kuyruğu, yalnız kendi oturumundaki bekleyen olayları 30 dakika içinde online/focus kontrolleriyle yeniden dener. İşlem geçmişi taranmaz; sürekli yeni bir Firestore dinleyicisi eklenmez. Kesinti 30 dakikayı aşarsa olay kaydı korunur ancak bu sürümde bağımsız sunucu zamanlayıcısı otomatik arşiv gönderimi yapmaz.

Sunucu olayın anahtarını, süresini, kaynak kaydı ve işlemi yapanın güncel yetkisini kontrol eder. Alıcılar roller ve kişisel izinler üzerinden hedefli sorgulanır; üretim/sevkiyat geçmişi okunmaz. Kullanıcı profilleri yalnız gerekli alanlarla alınır. Alıcı seçimi sayfalıdır, 1000 kişilik koruma sınırı vardır; sınır aşılırsa sessizce kesilmez. Uzun gönderimler kaldığı yerden devam edecek şekilde tamamlanan alıcıları kaydeder.

Kanal tercihleri sunucuda kontrol edilir. Kullanıcı zilden bildirimi silse de ayrı teslimat kaydı yeniden site/e-posta üretimini önler. Telefon cihazları için teslim edilen cihaz kimlikleri tutulur; web push servisi ile kayıt arasındaki olası kesintide mutlak exactly-once garantisi yoktur. SMTP belirsiz teslimatı otomatik tekrarlanmaz. E-posta kapalıysa SMTP çağrılmaz; telefon kapalıysa cihazlar sorgulanmaz.

Worker yalnız aynı kaynaktaki izinli modül sayfalarını açar, hesap eşleşmesini korur. Yeni worker sürümü mevcut cihazda sayfa açılınca güncellenir. Veri/chunk önbelleği veya fetch handler eklenmez. Bildirim bağlantısı ilgili modül sayfasını açar ve kayıt kimliğini URL'de taşır; sayfanın kendi arama/tarih filtreleri geçerliliğini korur.

Canlı veri, e-posta veya telefon bildirimi üretilmeden mock testleri yapılır. Deploy yapılmaz. Mevcut açık Firestore kurallarına karşı doğrudan SDK/REST müdahalesini bu uygulama kontrolleri tek başına engellemez.
