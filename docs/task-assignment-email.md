# Görev atama e-postası

- Yeni görev kaydedilince ve mevcut göreve yeni kişi eklenince tetiklenir. Başlık, durum veya tarih düzenlemesi tek başına e-posta oluşturmaz. Atayan kişinin kendisine ve zaten atanmış kişilere tekrar gönderilmez.
- Atama olayı görevle aynı Firestore işlemi içinde kaydedilir. İstek commit sonrasında, mevcut push akışından bağımsız başlatılır. Mail servisinin başarısızlığı kaydedilmiş görevi geri almaz.
- Sunucu mevcut Firebase e-posta oturumu, `manage_tasks` yetkisi, atama sahibini, son 30 dakika ve güncel görev üyeliğini doğrular. Alıcı adresini ERP kullanıcı kaydından alır; görüntüleme yetkisi olmayan/geçerli adresi olmayan profilleri atlar. Kart/ID oturumunda görevlendirme normal çalışır ama mail gönderimi başlatılmaz; giriş yöntemi değiştirilmedi.
- Tek toplu Resend isteğinde ayrı alıcılı e-postalar kullanılır; aynı atama kimliği tekrar gönderimde idempotency anahtarıdır. Mailde görev başlığı, atayan, varsa son tarih ve ERP bağlantısı vardır; açıklama ve ekler gönderilmez. Sağlayıcının kabulü teslimat garantisi değildir.
- Sunucuda `TASK_EMAIL_RESEND_API_KEY` ve `TASK_EMAIL_FROM` gerekir. Doğrulanmış gönderen adresi kullanılmalı; anahtar ortam sırrı olarak saklanmalıdır. Eski rapor e-posta ayarları veya anahtarları yeniden kullanılmaz. Gerçek gönderim yapılandırılmadı, canlı mail gönderilmedi.
- Yeni global dinleyici veya görev geçmişi taraması yoktur. Gönderim yalnız atama olayı başına görev, atama, ilgili kullanıcılar ve farklı rol belgelerini okur. Deploy ve güvenlik kuralı değişikliği yapılmadı.
