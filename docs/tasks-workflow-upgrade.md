# Görevlerim düzenlemesi

- Görev oluştururken veya sahibi görev detayını açtığında PDF ve görseller eklenebilir. Dosya başına 20 MB; görev başına mevcut 10 ek sınırı korunur. PDF değiştirilmeden saklanır; görseller küçültülür (hedef en fazla 900 KB). HEIC/HEIF ve TIFF gerektiğinde tarayıcıda dönüştürülür; JPG/PNG/WEBP/GIF/BMP/AVIF tarayıcı desteğiyle işlenir. SVG yüklenmez. Orijinal yerel dosya değiştirilmez.
- Yeni form mobilde tek sütun, masaüstünde çift sütun; içerik kayar, kaydet/iptal alt alanı görünür kalır. Son tarih ve takvim tarih seçimi haftalık kalite raporundaki gibi yerel tarih girdisi kullanır.
- Başlık/açıklama/atanan kişiler ve ekleri yalnız `creatorId` eşleşen, görev yönetme yetkili kişi düzenler. Silme de güncel belgeyi transaction içinde denetler. Diğer yöneticilere sahiplik istisnası yoktur. Sahip ve atananlar yorum, durum ve yapılacak işaretlerini güncelleyebilir; madde ekleme/metin düzenleme/silme yalnız görev sahibindedir.
- `tasks/{id}/activity` işlem geçmişi görev detaylarının en altında salt-okunur gösterilir. Oluşturma, düzenleme, durum, yorum, yapılacak ve dosya işlemleri aynı kayıt işlemi içinde loglanır. En fazla 50 kayıt okunur; önceki işlemler cursor ile istenir, canlı geçmiş dinleyicisi yoktur. Eski hareketler geriye dönük uydurulmaz. Görev silinince geçmiş alt koleksiyonu korunur.
- Yorum bildirimi görev sahibi ve atananlara gider; yorum yazan kişiye gönderilmez. Telefon bildirimi mevcut izin ve cihaz aboneliği varsa çalışır. Her yorum ayrı gönderim kimliğine sahiptir, aynı isteğin tekrarı cihazlara tekrar push göndermez. Atama e-postası ve mevcut push akışı korunur.
- Pano kartlarında sahibi için düzenle/sil vardır. Görevlerim menüsü doğrudan panoyu açar. Tamamlananlar son üç Kıbrıs takvim günüyle başlar; eski tamamlananlar seçilebilir. Tamamlandı sütunu daraltılabilir, 10'ar görev açar ve kendi kaydırma alanına sahiptir.
- Bildirim zilinde tek bildirim silinebilir veya listelenen okunanlar temizlenebilir. Sorgu son 20 bildirimle sınırlı kalır; geçmişin tamamı temizleme için indirilmez.
- Canlı görev/dosya/bildirim yazılmadı, kimseye test bildirimi gönderilmedi. Local port 3000 açıldı. Deploy yapılmadı.

## Dosya açıklamaları

Yeni görev oluştururken her dosyanın altında isteğe bağlı açıklama girilir. Mevcut görevde PDF/görsellerin altında açıklama ekleme, düzenleme ve boşaltma yapılabilir (en fazla 2000 karakter). Yalnız görev sahibi ve dosya yönetme yetkili kişi değiştirebilir; görüntüleme yetkilileri açıklamayı okuyabilir. Açıklama değişikliği işlem geçmişine yazılır. Transaction güncel ek listesini kullanır; başka bir işlemde değişen açıklamayı veya silinmiş eki ezmez.

Görsel yükleme politikası korunur: uzun kenar en fazla 1600 px, depoya yüklenen görsel en fazla 900 KB. Küçük görseller gereksiz yere büyütülmez; PDF ve cihazdaki orijinal dosya değiştirilmez. Eski dosyalara toplu dönüştürme yapılmaz. Otomatik testlerde yüklemeye giden blob, boyut sınırı, açıklama metadata'sı ve sahiplik/eşzamanlılık kontrolleri doğrulanır. Deploy yapılmaz.

## Güvenlik sınırı

Mevcut Firestore kuralları tüm belge yollarında `allow read, write: if true` içeriyor. Bu çalışma bu kuralları değiştirmez. Uygulama kontrolleri normal ERP işlemlerini korur; doğrudan SDK/REST yazmalarına karşı sahiplik veya audit değişmezliği garantisi değildir. Bu garanti için ayrıca kullanıcı onaylı Firestore/Storage kuralı veya sunucu-yazma mimarisi gerekir.
