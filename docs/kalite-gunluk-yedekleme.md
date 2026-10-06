# Kalite formu günlük yedeklemesi

- Görev: `quality-control-daily-backup`, proje `retim-takip`, bölge `us-central1`.
- Takvim: her gün **23:55**, `Europe/Istanbul`.
- Hedef: `/api/quality-control/scheduled-backup`.
- Kimlik: Google OIDC, sabit hedef audience ve `medef-drive@retim-takip.iam.gserviceaccount.com` servis hesabı. Oturumsuz veya farklı kimlikli istekler reddedilir.
- Firestore kuralları değiştirilmez. Servis hesabı mevcut salt okuma IAM yetkisini kullanır.
- Drive hedefi: `1j8tmZOIDH9l5FTKlKmF0a6DSCfJXva8f`, tarih klasörlerinde PDF ve JSON.
- Her formun bütün ölçümleri tek A4 yatay sayfadadır; görseller ayrı sayfalardadır.
- Bugün ve önceki gün kontrol edilir. Böylece 23:55–00:00 arasında yapılan kayıtlar ertesi gün yedeklenir.
- İçerik imzası değişmemiş ve hem PDF hem JSON mevcutsa yeniden PDF/görsel üretimi yapılmaz. Değişen içerik ayrı revizyon dosyasına kaydedilir; eski yedekler silinmez.
- Eksik/bozuk görseller sessizce atlanmaz: görev hata verir, Scheduler en fazla 3 kez tekrar dener. Gece yarısını aşan denemelerde görevün ilk tarih bilgisi kullanılır.

## Kurulum ve yayına alma

Yerel bilgisayarda Firebase CLI hesabı `fikret.imurge@medefence.net` olmalıdır.

1. `node scripts/configure-quality-backup.cjs prepare`: gerektiğinde Cloud Scheduler API'yi etkinleştirir, görevi kurar ve **duraklatılmış** bırakır.
2. Kullanıcının açık deploy onayından sonra yalnızca App Hosting dağıtılır. Firestore ve Storage kuralları deploy edilmez.
3. Yeni sürüm yayına çıktıktan sonra `node scripts/configure-quality-backup.cjs activate`: endpointin oturumsuz isteğe 401 döndüğünü ve görev ayarlarını kontrol edip görevi etkinleştirir.
4. İlk gerçek çalışmanın HTTP sonucu ve Drive dosyaları kontrol edilmelidir; yalnızca görevün oluşturulması başarılı yedekleme kanıtı değildir.

API, zamanlayıcı yetkisi veya Google oturumu doğrulanmadan otomatik yedeklemenin aktif olduğu söylenmemelidir. Çalışma uygulamanın/kişisel bilgisayarın açık olmasını gerektirmez. Servis hesabı anahtarı yalnızca mevcut güvenli sunucu yapılandırmasından alınır; bu dosyaya veya repoya eklenmez.
