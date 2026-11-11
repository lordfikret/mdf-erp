# Görev son tarih hatırlatmaları

Yerel uygulama hazırdır; yalnız kodun bulunması canlı zamanlayıcının çalıştığı anlamına gelmez.
Deploy ve Cloud Scheduler etkinleştirmesi kullanıcı onayıyla ayrıca yapılmalıdır.

- Ayarlar → Bildirimler → Görevlerim: Süresi yaklaşan / geçen görev.
- Bildirim İkonu, Telefon ve E-posta birbirinden bağımsızdır. Yeni seçenekler varsayılan kapalıdır.
- Alıcılar: görevi oluşturan ve atanan kişiler; `view_tasks` yetkisi ve kişisel tercih tekrar denetlenir.
- 09:00 `Asia/Famagusta`: yarın veya bugün son tarihli görev için son tarih başına bir hatırlatma; geciken için her gün bir hatırlatma. Tamamlanan, silinen, tarihsiz görevler gönderilmez.
- Telefon için o cihazın bildirim izni ve aktif aboneliği gerekir. E-posta mevcut SMTP göndericisini kullanır.
- Her çalıştırma yalnız açık görevlerin gerekli alanlarını, sayfalı olarak okur. Tamamlananlar, yorumlar ve dosyalar taranmaz. Hiç açan kullanıcı yoksa görev sorgusu yapılmaz.
- Çalışma imleci ve teslim defteri tekrar denemelerde korunur. İkondaki bildirimi silmek yeniden gönderim başlatmaz. Telefon aynı etiketle gönderilir; taşıyıcının kabulü ile defter kaydı arasındaki kesinti mutlak exactly-once garantisi sağlamaz. SMTP sonucu belirsizse çift e-posta riskine karşı otomatik tekrar gönderilmez (`smtpDelivery: unconfirmed`).
- Takvim günü bazlıdır; görevde saat olsa bile günlük 09:00 kontrolüne dahildir. 09:00'dan sonra oluşturulan/değişen görev ertesi kontrolü bekler.

## Onaylı canlı kurulum

1. `node scripts/configure-task-reminders.cjs` yalnız çevrimdışı yapılandırmayı gösterir.
2. Kullanıcı onayından sonra `node scripts/configure-task-reminders.cjs prepare` yalnız bu işi hazırlar ve duraklatır. Mevcut kalite yedeğine dokunmaz.
3. İlgili kodu App Hosting'e deploy et; `/api/notifications/task-reminders` kimliksiz isteğe 401 vermeli.
4. `node scripts/configure-task-reminders.cjs activate` hedef, saat dilimi ve OIDC hesabını denetler, işi açar.
5. Kullanıcı test hesabında kanal tercihini açıp uygun son tarihli bir görev ile deneyebilir. Bu işlem gerçek bildirim/mail gönderebilir, ayrıca onay alınmalıdır.

Endpoint sadece doğrulanmış Google OIDC tokenı, tam audience ve `medef-drive@retim-takip.iam.gserviceaccount.com` hesabını kabul eder. Giriş yöntemleri veya Firestore/Storage kuralları değiştirilmez. Mevcut açık veritabanı kuralları nedeniyle arayüz sahiplik kontrolleri doğrudan veritabanı erişimine karşı güvenlik garantisi değildir.

Kaynaklar: [Cloud Scheduler kimlik doğrulama](https://docs.cloud.google.com/scheduler/docs/http-target-auth), [Saat dilimleri](https://docs.cloud.google.com/scheduler/docs/configuring/cron-job-schedules).
