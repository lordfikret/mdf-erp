# Gemini API ücretli kullanım — 3 Kasım 2026

- Kullanıcı düşük maliyetli ücretli kullanımı açıkça onayladı.
- Mevcut API anahtarının projesi: `gen-lang-client-0361926458` (Gemini API).
- Bu proje mevcut `retim-takip` fatura hesabına bağlandı; yeni fatura hesabı oluşturulmadı. Son kontrolde faturalandırma etkin ve bağlı hesap doğrulandı.
- Değişiklik öncesi/sonrası bilgiler yerel, erişimi kısıtlı yedekte: `/Users/fikretimurge/Downloads/MEDEF-ERP-Yedekler/gemini-billing-J6zrpF`.
- Model yükseltilmedi: ERP Asistanı Flash-Lite kullanıyor. Fotoğraf okuma ayrı çok modlu işlem olarak Flash kullanıyor.
- Aktivasyon sonrası sağlayıcı testi HTTP 402 döndürdü: kullanılabilir ön ödemeli bakiye yok. Ücretli API henüz çalışır durumda doğrulanamadı.
- Kullanıcı AI Studio > Projects > Gemini API > Billing bölümünden ekranda belirtilen tutarda bakiye yüklemeli. Bakiye satın alma veya otomatik yükleme açma işlemi yapılmadı.
- 402 bakiye hatası 429 kota hatasından ayrıldı. İstekler otomatik tekrarlanmıyor; 429 sonrasında kısa süreli tekrar engeli uygulanıyor. Bu sınırlar sunucu süreci bazındadır, parasal harcama tavanı değildir.
- Giriş yöntemleri, Firestore/Storage güvenlik kuralları değiştirilmedi. Deploy yapılmadı.

Resmî kaynak: https://ai.google.dev/gemini-api/docs/billing#prepay
