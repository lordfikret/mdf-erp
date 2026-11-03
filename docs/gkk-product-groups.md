# GKK ürün grupları

- GKK Tanımlamaları → Ürünler → Grupları Yönet: grup ekleme ve ad değiştirme.
- Ürün satırındaki Grup alanı yalnız ürünün isteğe bağlı `groupId` bilgisini günceller. Yeni/düzenlenen ürün formunda da grup seçilebilir.
- Gruplar `settings/gkkProductGroups` belgesindeki sabit kimlikli listede saklanır. Eşzamanlı değişiklikler Firestore transaction ile birleştirilir. Aynı adlı gruplar engellenir.
- GKK Takip ürün seçiminde grup butonları, ürün sayıları ve tüm gruplarda ürün adı/kodu araması bulunur. Arama temizlenince seçili grup filtresine dönülür.
- Gruplanmamış eski ürünler listede kalır; bilinmeyen grup kimlikleri de bu başlık altında gösterilir. Eski ürün adları seçim ekranında bulunamasa bile mevcut GKK form değeri korunur.
- Grup adı değiştirmek ürün adı/kodu/kimliğini, rapor şablonunu, lot oluşturmayı veya geçmiş `gkkItems` belgelerini değiştirmez. Veri göçü/toplu yeniden yazma yoktur.
- Düzenleme mevcut `manage_gkk_definitions` yetkisini kullanır. Giriş ve güvenlik kuralları değiştirilmez.
- Grup listesi tek ayar belgesinden dinlenir; sayfa/seçim ekranı kapanınca abonelik sonlandırılır. Her arama için sorgu yapılmaz.
- Local ortam da mevcut Firebase veritabanına bağlıdır: kullanıcı tarafından gruplara yapılan kayıtlar ortaktır. Geliştirme testlerinde canlı ürün/geçmiş kayıt yazma veya silme yapılmadı.

Doğrulama: `npm run typecheck`, `node --test tests/*.test.cjs` (396 test), localhost üzerinde ürün grup filtresi ve gruplar arası arama. Deploy yapılmadı.
