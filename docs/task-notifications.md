# Görev bildirimleri

Sağ üstteki zil, kullanıcıya gelen son 20 görevi `users/{id}/taskNotifications` altından sınırlı, sıralı canlı sorguyla okur. Eski görevler için toplu bildirim üretilmez. Kendine atanan görev telefon/site bildirimi oluşturmaz. Görev ve bildirim belgeleri tek batch ile kaydedilir. Gönderim hatası kullanıcıyı görevi yeniden oluşturmaya yönlendirmez.

Telefon izin penceresi sadece “Bildirimleri aç” tıklamasından açılır. iPhone/iPad ana ekran web uygulaması, HTTPS ve tarayıcı desteği kontrol edilir. iOS için ana ekrana ekleme talimatı vardır. Manifest `standalone` kullanır. Service worker yalnız bildirim işleri yapar; fetch/cache handler eklenmez, ERP sayfaları/chunk dosyaları önbelleğe alınmaz.

## Kurulum ve kapsam

`node scripts/setup-web-push.cjs` yerel `.env.local` içinde VAPID anahtarlarını üretir; mevcut anahtarları değiştirmez, değerlerini çıktıya yazmaz. Canlıda aynı `WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY`, `WEB_PUSH_SUBJECT` sunucu ortamına güvenli secret yöntemiyle aktarılmalıdır. Private key asla `NEXT_PUBLIC_` olmamalıdır. Canlı App Hosting secret bağlama/deploy işlemi ayrıca onay ister. Yerel `.env.local` varlığı canlı yapılandırmanın yapıldığı anlamına gelmez.

Backend mevcut `GOOGLE_SERVICE_ACCOUNT_JSON`, yerel servis hesabı dosyası veya Application Default Credentials kullanır. Servis kimliğinin Firestore erişimi gerekir. E-posta oturumunun Firebase ID token’ı sunucuda doğrulanır; kayıt isteğindeki ERP kullanıcı kimliği güvenilir kabul edilmez. ID/kart veya e-posta giriş yöntemlerine dokunulmaz. Telefon aboneliği mevcut e-posta oturumuna bağlanır; ID ile girişte site içi zil çalışır. Görevi ID ile oluşturan kişinin bildirim gönderimi de görev oluşturma sırasında üretilen tek işleme ait gizli yetenek anahtarıyla yapılır; bu anahtarın sadece SHA-256 özeti göreve yazılır.

Token iptal/hesap kapalı kontrolü `verifyIdToken(token, true)` ile açık tutulur. Bu kontrol için servis hesabının `firebaseauth.users.get` izni de gerekir; `roles/firebaseauth.viewer` hazır salt-okunur rolü bu izni içerir. Yerel denemede servis hesabının Firestore profilini okuyabildiği, ancak Authentication kullanıcı okumasında `auth/insufficient-permission` aldığı doğrulandı. Bu altyapı hatası artık kullanıcıya yanlış 401 giriş hatası yerine açıklamalı 503 döner. IAM yetkisi kullanıcı onayı olmadan eklenmez; kontrolü atlama/fallback yapılmaz.

31 Ekim 2026: Kullanıcı açık onayından ve yönetici CLI oturumunun yenilenmesinden sonra `retim-takip` projesinde yalnız `medef-drive@retim-takip.iam.gserviceaccount.com` hesabına `roles/firebaseauth.viewer` eklendi. Önceki politika, hedef politika ve son okuma `Downloads/MEDEF-ERP-Yedekler/iam-push-auth-reader-1793470460650` altında yedeklendi; `etag` eşzamanlılık kontrolü kullanıldı. Son politika hedefle karşılaştırıldı; başka rol/üye veya audit ayarı değişmedi. Aynı servis hesabıyla ilgili Authentication kullanıcısının okunması ve token iptal meta verisine erişim başarılı oldu. Gerçek tarayıcı aboneliği/telefon teslim testi bundan ayrı olarak kullanıcı tarafından yapılmalıdır. Giriş yöntemleri, ERP rolleri, Firestore/Storage kuralları değiştirilmedi; deploy yapılmadı.

2 Kasım 2026: Kullanıcının bildirim yetkisini düzeltme onayıyla aynı servis hesabına `roles/datastore.user`, yalnız `resource.name == "projects/retim-takip/databases/(default)"` koşuluyla eklendi. Bu veri rolü yalnız bildirim koleksiyonuna değil varsayılan veritabanının verilerine erişir; Owner/Editor/veritabanı yönetici rolü değildir. Diğer üyeler, bağlar ve audit ayarları korunarak önce/sonra politika `Downloads/MEDEF-ERP-Yedekler/iam-push-database-writer-1793649905138` altında yedeklendi. IAM yayılımı sırasında ilk denemeler reddedildi; sonraki gerçek servis hesabı denemesinde `privatePushDevices` içindeki benzersiz teşhis belgesi oluşturuldu, güncellendi, okundu ve silindi. Test kaydı kalmadı ve bildirim gönderilmedi. Bu tur giriş kodu ve güvenlik kuralları değiştirilmedi; deploy yapılmadı.

Önemli canlı kurulum durumu: aynı gün canlı `/api/notifications/push` yanıtı `enabled:false, publicKey:null`. Dolayısıyla Firestore yetki eksikliği giderilmiş olsa da canlı Web Push anahtarları hazır değildir; bu işlem tek başına telefona push gönderimini aktif etmez. Canlı anahtarları güvenli secret olarak bağlama ve yayınlama ayrı işlem gerektirir. Backend runtime kimliği `firebase-app-hosting-compute@retim-takip.iam.gserviceaccount.com`; `GOOGLE_SERVICE_ACCOUNT_JSON` yoksa ADC bu kimliği kullanır. Yalnız yereldeki servis hesabı izin testinden canlı runtime izinleri veya telefon teslimi başarılı sonucu çıkarılmamalıdır.

Canlı Cloud Run ortamının yalnız değişken adları ve credential `client_email` alanı kontrol edildi: `GOOGLE_SERVICE_ACCOUNT_JSON` mevcut ve `medef-drive@retim-takip.iam.gserviceaccount.com` kimliğini kullanıyor; dolayısıyla düzeltilen IAM rolü yapılandırılmış canlı bildirim servis kimliği için de geçerli. `WEB_PUSH_PRIVATE_KEY` ortamda tanımlı değil. Hiçbir kimlik bilgisi veya anahtar değeri rapora/günlüğe yazılmadı. Canlı ortamın credential saklama biçimi bu tur değiştirilmedi.

## 2 Kasım canlı kurulumunun tamamlanması

Kullanıcı kurulumu tamamlamayı ve ayrıca deploy'u açıkça onayladı. `scripts/configure-task-push.cjs` mevcut yerel VAPID çiftini doğrular, anahtar döndürmeden Secret Manager'a aktarır ve App Hosting backend kimliğine yalnız ilgili secret erişimlerini verir. Mevcut bir bulut değeri farklıysa üzerine yazmaz. API isteklerinin ham hata/config gövdeleri loglanmaz; hassas veriler dosyaya veya Git'e yazılmaz. Secret IAM önce/sonra yedekleri `Downloads/MEDEF-ERP-Yedekler/task-push-secret-setup-*` altındadır; payload içermez.

`apphosting.yaml` bildirim public/private/subject değerlerini `@1` sürüm sabitli, yalnız RUNTIME secret referanslarıyla bağlar. Kaynak deploy sırasında diğer özellikleri bozmamak için mevcut canlı `GOOGLE_SERVICE_ACCOUNT_JSON` değeri de aynı kimlikle korunup secret olarak bağlanır; yeni servis hesabı veya servis hesabı anahtarı oluşturulmaz. Giriş yöntemleri ve Firestore/Storage kuralları değiştirilmez.

Secret hazırlığının başarılı olması henüz telefona teslim testi demek değildir. Yayın sonrası `/api/notifications/push` üzerinden `enabled:true`, oturumsuz abonelik isteğinin reddi ve worker/manifest erişimi doğrulanmalıdır. Kullanıcı cihazındaki izin/abonelik ve gerçek kilit ekranı teslimi ayrıca denenmelidir. Yukarıdaki `enabled:false` kayıtları kurulum öncesi tarihsel durumu gösterir.

### Yayın sonucu

2 Kasım 2026: `a7524ee` kaynak sürümü `studio` backend'ine onaylı `firebase deploy --only apphosting` ile başarıyla yayınlandı. Canlı public config `enabled:true` döndü; public key mevcut yerel anahtarla eşleşti. Oturumsuz abonelik POST'u 401, geçersiz gönderim POST'u 400 döndü; canlı görev/abonelik kaydı oluşturulmadı ve kimseye test bildirimi gönderilmedi. Yerel 362 test ve TypeScript kontrolü geçti. Deploy, kaydedilmemiş ilgisiz GKK düzenlemesini içermeyen Git arşivinden yapıldı. Secret IAM yedeği `Downloads/MEDEF-ERP-Yedekler/task-push-secret-setup-1793654898189` altında. CLI tanılama dosyasındaki hassas alanlar maskelendi; tanılama dosyaları Git'e alınmadı. Telefon izni ve gerçek cihaz teslim testi hâlâ kullanıcının cihazında yapılmalıdır.

Abonelik adresi ve tarayıcı anahtarları sunucuda AES-256-GCM ile şifrelenir. Adres yalnız bilinen HTTPS push servislerinden kabul edilir; özel/ağ içi adreslere istek yapılmaz. Cihaz başına iptal anahtarı bulunur. Hesap değişimi/çıkış root bileşeninden takip edilir; mevcut giriş/çıkış yöntemleri değiştirilmeden tarayıcı aboneliği ve worker hesap bağı kaldırılır. Worker da her bildirimin hesap kimliğini yerel bağla karşılaştırır. Geçersizleşmiş 404/410 abonelikleri silinir. 90 gün kullanılmayan cihazlar gönderimde düşürülür.

Görev başına, alıcı başına kısa gönderim kilidi ve teslim edilen cihaz listesi vardır. Ağ hataları oluşturucunun aynı tarayıcısındaki kuyrukta 30 dakika tutulur; online/focus ve dakikalık denemeyle tekrar gönderilir. Kuyruk bu süre içinde açılmayan/kapalı kalan oluşturucu tarayıcısından teslim edilemez; kalıcı sunucu kuyruk tetikleyicisi bu ilk sürümün kapsamında değildir. “Gönderildi”, push sağlayıcısının kabulüdür; kullanıcının gördüğünün/okuduğunun garantisi değildir. Görev etiketi aynı bildirimin tekrar görünmesini sınırlar; uzak gönderim başarılı olduktan sonra sunucunun kapanması halinde tam exactly-once garantisi verilemez.

Bu sürüm yeni görev atamalarını bildirir. Görev düzenlemesinde sonradan eklenen kişi, yorum, son tarih hatırlatması ve durum değişimi ayrı bildirim üretmez. Bunlar sonraki kapsam olabilir.

## Güvenlik sınırı

Firestore ve Storage kuralları kullanıcı talimatıyla değiştirilmedi. Depodaki mevcut `allow read, write: if true` kuralı etkinse görevler/bildirimlerin veritabanı bütünlüğü uygulama tarafından garanti edilemez. Yeni push API’leri kimlik/yetenek anahtarı doğrular ve cihaz verilerini şifreler; bu mevcut açık kuralı düzeltmiş sayılmaz. VAPID private key değişirse eski şifreli cihazlar yenilenmelidir.

## Doğrulama

TypeScript, regresyon testleri ve local HTTP/chunk kontrolleri çalıştırılır. Gerçek iPhone/Android izin, kilit ekranı bildirimi, çıkış/hesap değişimi ve zilden görev açılması cihazlarda ayrıca denenmelidir. Kullanıcı onayı olmadan canlı görev oluşturulmaz veya personele deneme bildirimi gönderilmez.

İlk yerel doğrulama: 323 test, TypeScript, ana sayfa ve Görevlerim sayfasının JavaScript dosyaları, manifest/worker HTTP kontrolü geçti. Yerel VAPID yapılandırması hazırdır. Oturumsuz cihaz kaydı 401, bozuk gönderim isteği 400 döndü. Gerçek hesaba push aboneliği açılmadı, personele test bildirimi gönderilmedi. Giriş yöntemleri ve güvenlik kuralları değişmedi; deploy yapılmadı.

Paket denetimi ayrıca 113 bulgu (5 kritik, 23 yüksek) raporluyor; bu sayının tamamı yeni bildirim paketlerine atfedilemez. `firebase-admin` ve `web-push` doğrudan bulgu olarak listelenmiyor. Bildirim dışı bağımlılıklara kırıcı otomatik audit-fix uygulanmadı; ayrı değerlendirme gerekir.
