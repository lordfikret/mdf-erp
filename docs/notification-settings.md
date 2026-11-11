# Bildirim Ayarları

Adres: `/notification-settings`. Görevlerim menüsünde ve bildirim zilinde bağlantısı bulunur. Görevlerim, Cup Örs, GKK Takip veya Karantina sayfalarından en az birini görüntüleme yetkisi gerekir; yalnız yetkili modül grupları görünür. Her kullanıcı yalnız kendi tercihlerini değiştirir.

Görev ataması ve yorum için site içi, telefon ve e-posta ayrı ayrı seçilir. Tercihler `users/{currentUser.id}.notificationPreferences` alanına Kaydet ile yazılır; rol/giriş bilgileri değişmez. Eski profillerde site/telefon açık, atama e-postası açık ve yorum e-postası kapalı varsayılır. Eksik/bozuk alanlar güvenli varsayılanlarla normalize edilir; başka alanlar yazılmaz.

- Site kanalı bildirim zili ve son bildirimler görünürlüğünü kontrol eder. Telefon kuyruğunun çalışabilmesi için iç bildirim belgeleri kanal kapalıyken de oluşabilir. Tüm site bildirimleri kapalıysa zilin bildirim dinleyicisi açılmaz.
- Telefon gönderim sunucusu alıcının güncel profilindeki ilgili tercihi denetler; kapalıysa cihazlar sorgulanmaz. Rolün görev görüntüleme izni de gerekir. Admin de kendi telefon tercihini kapatabilir.
- E-posta gönderim sunucusu alıcının güncel tercihlerini, rolünü, görev üyeliğini ve işlemi yapanın yetkisini kontrol eder. Yorum e-postası ancak alıcı açtıysa gider. Yorum yazana kendi yorumu için bildirim gönderilmez. Mevcut SMTP teslimat kilidi korunur.
- Telefon kanalını açmak, tarayıcı izni veya cihaz aboneliğini kendiliğinden açmaz. Cihaz aç/kapat işlemi kullanıcı tıklamasıyla mevcut e-posta oturumundan yapılır. Login yöntemleri değiştirilmez.
- Test butonu yalnız mevcut hesaba bağlı cihazı hedefler. Sunucuda cihaz başına en az 60 saniye aralık, sahiplik ve erişim kontrolü vardır. Gönderim servisinin kabul etmesi, telefonun çevrimdışı/işletim sistemi kısıtları nedeniyle anında göstereceğini garanti etmez.
- Son Bildirimler bölümü en fazla 30 belge okur, sürekli dinleyici açmaz. Zil en fazla 20 belge dinler. Okundu/temizle işlemleri yalnız yüklenmiş kayıtları kapsar; tüm geçmiş taranmaz.
- Durum değişikliği ve son tarih hatırlatmaları bu sürümde oluşturulmaz; çalışmayan seçenek olarak sunulmaz.

Firestore ve Storage kuralları, giriş yöntemleri ve SMTP kimlik bilgileri değiştirilmedi. Canlı test bildirimi/e-posta gönderilmeden mock testlerle kontrol edildi. Deploy yapılmadı.
