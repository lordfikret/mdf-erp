# Yoklama

- `/yoklama`: mesai personel listesinin aktif isimlerini salt okunur kullanır. ERP hesabı gerekmez. Mevcut hesap eşleştirmeleri, personel kayıtları, mesailer değiştirilmez.
- Ayrı `view_attendance` / `manage_attendance` yetkileri. Admin varsayılan erişir; diğer rollere yetki yönetiminden verilir. Yazmada mevcut mesai modülündeki yöntemle işlem içinde taze kullanıcı/rol yetkisi denetlenir. Giriş yöntemleri ve Firestore güvenlik kuralları değiştirilmemiştir; bu işlem genel veritabanı güvenlik sertleştirmesi değildir.
- Tarih KKTC yerel günüdür; vardiya ayrımı istenmediği için kişi başına günde bir kayıt vardır. Geldi/İzinli/Raporlu/Geç Geldi; başlangıç durumu işaretlenmedi. Renkler duruma bağlıdır. Açıklama en fazla 1.000 karakter, otomatik kayıt ve hata/yeniden deneme geri bildirimi.
- `attendanceRecords/{YYYY-MM-DD--personId}` ve `events` alt koleksiyonuna işlem geçmişi aynı transaction içinde yazılır. Revision uyuşmazlığı kaydı korur; isim/birim ilk kayıtta gerçek personelden alınır ve tarihi kayıtta korunur. Aynı değer yeniden yazılmaz.
- Personel listesi sayfa açılışında; yoklama yalnız seçilen gün için yüklenir. Arama/birim/sayfalama istemci üzerinde, 50 satır/sayfa. Sürekli dinleyici ve geçmiş taraması yok. Personel kaynağındaki 2.000 sınırı veya günlük 2.000 kayıt sınırı aşılırsa eksik listeyle işlem yapılmaz.
- Eski günün personeli listeden çıkarılsa bile kayıtlı yoklaması snapshot kimliğiyle görünür. İşaret kaldırılabilir; fiziksel kayıt silinmez. İnternet yokken veya sürüm çakışmasında satır kaydedildi olarak gösterilmez. Bekleyen değişikliklerde gün/filtre/sayfa geçişi engellenir; Yenile açık onayla yerel değişikliği kaldırabilir.
- Canlı veri üzerinde test kaydı/silme yapılmadı. Dağıtım ayrı onay gerektirir.
