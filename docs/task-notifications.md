# Görev bildirimleri

Sağ üstteki zil, kullanıcıya gelen son 20 görevi `users/{id}/taskNotifications` altından sınırlı, sıralı canlı sorguyla okur. Eski görevler için toplu bildirim üretilmez. Kendine atanan görev telefon/site bildirimi oluşturmaz. Görev ve bildirim belgeleri tek batch ile kaydedilir. Gönderim hatası kullanıcıyı görevi yeniden oluşturmaya yönlendirmez.

Telefon izin penceresi sadece “Bildirimleri aç” tıklamasından açılır. iPhone/iPad ana ekran web uygulaması, HTTPS ve tarayıcı desteği kontrol edilir. iOS için ana ekrana ekleme talimatı vardır. Manifest `standalone` kullanır. Service worker yalnız bildirim işleri yapar; fetch/cache handler eklenmez, ERP sayfaları/chunk dosyaları önbelleğe alınmaz.

## Kurulum ve kapsam

`node scripts/setup-web-push.cjs` yerel `.env.local` içinde VAPID anahtarlarını üretir; mevcut anahtarları değiştirmez, değerlerini çıktıya yazmaz. Canlıda aynı `WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY`, `WEB_PUSH_SUBJECT` sunucu ortamına güvenli secret yöntemiyle aktarılmalıdır. Private key asla `NEXT_PUBLIC_` olmamalıdır. Canlı App Hosting secret bağlama/deploy işlemi ayrıca onay ister. Yerel `.env.local` varlığı canlı yapılandırmanın yapıldığı anlamına gelmez.

Backend mevcut `GOOGLE_SERVICE_ACCOUNT_JSON`, yerel servis hesabı dosyası veya Application Default Credentials kullanır. Servis kimliğinin Firestore erişimi gerekir. E-posta oturumunun Firebase ID token’ı sunucuda doğrulanır; kayıt isteğindeki ERP kullanıcı kimliği güvenilir kabul edilmez. ID/kart veya e-posta giriş yöntemlerine dokunulmaz. Telefon aboneliği mevcut e-posta oturumuna bağlanır; ID ile girişte site içi zil çalışır. Görevi ID ile oluşturan kişinin bildirim gönderimi de görev oluşturma sırasında üretilen tek işleme ait gizli yetenek anahtarıyla yapılır; bu anahtarın sadece SHA-256 özeti göreve yazılır.

Token iptal/hesap kapalı kontrolü `verifyIdToken(token, true)` ile açık tutulur. Bu kontrol için servis hesabının `firebaseauth.users.get` izni de gerekir; `roles/firebaseauth.viewer` hazır salt-okunur rolü bu izni içerir. Yerel denemede servis hesabının Firestore profilini okuyabildiği, ancak Authentication kullanıcı okumasında `auth/insufficient-permission` aldığı doğrulandı. Bu altyapı hatası artık kullanıcıya yanlış 401 giriş hatası yerine açıklamalı 503 döner. IAM yetkisi kullanıcı onayı olmadan eklenmez; kontrolü atlama/fallback yapılmaz.

31 Ekim 2026: Kullanıcı açık onayından ve yönetici CLI oturumunun yenilenmesinden sonra `retim-takip` projesinde yalnız `medef-drive@retim-takip.iam.gserviceaccount.com` hesabına `roles/firebaseauth.viewer` eklendi. Önceki politika, hedef politika ve son okuma `Downloads/MEDEF-ERP-Yedekler/iam-push-auth-reader-1793470460650` altında yedeklendi; `etag` eşzamanlılık kontrolü kullanıldı. Son politika hedefle karşılaştırıldı; başka rol/üye veya audit ayarı değişmedi. Aynı servis hesabıyla ilgili Authentication kullanıcısının okunması ve token iptal meta verisine erişim başarılı oldu. Gerçek tarayıcı aboneliği/telefon teslim testi bundan ayrı olarak kullanıcı tarafından yapılmalıdır. Giriş yöntemleri, ERP rolleri, Firestore/Storage kuralları değiştirilmedi; deploy yapılmadı.

Abonelik adresi ve tarayıcı anahtarları sunucuda AES-256-GCM ile şifrelenir. Adres yalnız bilinen HTTPS push servislerinden kabul edilir; özel/ağ içi adreslere istek yapılmaz. Cihaz başına iptal anahtarı bulunur. Hesap değişimi/çıkış root bileşeninden takip edilir; mevcut giriş/çıkış yöntemleri değiştirilmeden tarayıcı aboneliği ve worker hesap bağı kaldırılır. Worker da her bildirimin hesap kimliğini yerel bağla karşılaştırır. Geçersizleşmiş 404/410 abonelikleri silinir. 90 gün kullanılmayan cihazlar gönderimde düşürülür.

Görev başına, alıcı başına kısa gönderim kilidi ve teslim edilen cihaz listesi vardır. Ağ hataları oluşturucunun aynı tarayıcısındaki kuyrukta 30 dakika tutulur; online/focus ve dakikalık denemeyle tekrar gönderilir. Kuyruk bu süre içinde açılmayan/kapalı kalan oluşturucu tarayıcısından teslim edilemez; kalıcı sunucu kuyruk tetikleyicisi bu ilk sürümün kapsamında değildir. “Gönderildi”, push sağlayıcısının kabulüdür; kullanıcının gördüğünün/okuduğunun garantisi değildir. Görev etiketi aynı bildirimin tekrar görünmesini sınırlar; uzak gönderim başarılı olduktan sonra sunucunun kapanması halinde tam exactly-once garantisi verilemez.

Bu sürüm yeni görev atamalarını bildirir. Görev düzenlemesinde sonradan eklenen kişi, yorum, son tarih hatırlatması ve durum değişimi ayrı bildirim üretmez. Bunlar sonraki kapsam olabilir.

## Güvenlik sınırı

Firestore ve Storage kuralları kullanıcı talimatıyla değiştirilmedi. Depodaki mevcut `allow read, write: if true` kuralı etkinse görevler/bildirimlerin veritabanı bütünlüğü uygulama tarafından garanti edilemez. Yeni push API’leri kimlik/yetenek anahtarı doğrular ve cihaz verilerini şifreler; bu mevcut açık kuralı düzeltmiş sayılmaz. VAPID private key değişirse eski şifreli cihazlar yenilenmelidir.

## Doğrulama

TypeScript, regresyon testleri ve local HTTP/chunk kontrolleri çalıştırılır. Gerçek iPhone/Android izin, kilit ekranı bildirimi, çıkış/hesap değişimi ve zilden görev açılması cihazlarda ayrıca denenmelidir. Kullanıcı onayı olmadan canlı görev oluşturulmaz veya personele deneme bildirimi gönderilmez.

İlk yerel doğrulama: 323 test, TypeScript, ana sayfa ve Görevlerim sayfasının JavaScript dosyaları, manifest/worker HTTP kontrolü geçti. Yerel VAPID yapılandırması hazırdır. Oturumsuz cihaz kaydı 401, bozuk gönderim isteği 400 döndü. Gerçek hesaba push aboneliği açılmadı, personele test bildirimi gönderilmedi. Giriş yöntemleri ve güvenlik kuralları değişmedi; deploy yapılmadı.

Paket denetimi ayrıca 113 bulgu (5 kritik, 23 yüksek) raporluyor; bu sayının tamamı yeni bildirim paketlerine atfedilemez. `firebase-admin` ve `web-push` doğrudan bulgu olarak listelenmiyor. Bildirim dışı bağımlılıklara kırıcı otomatik audit-fix uygulanmadı; ayrı değerlendirme gerekir.
