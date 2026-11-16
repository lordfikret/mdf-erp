# Kimyasal depo stok geçişi

Yeni sayfa `chemicalStock/current` bakiyesini ve son 20 hareketi okur (sayfalama için en fazla bir ek hareket). Eski hareketler tarih seçilince, 20'şer kayıtlık sunucu sorgularıyla gelir. Sayfadan ayrılınca dinleyiciler kapanır. Sorumlu personel alanı bir ayar ve en fazla iki kişi okur; tüm kullanıcı listesi yalnızca yetkili kişi seçiciyi açarsa istenir.

## İlk geçiş (deploy onayından sonra)

1. Kimyasal depoya giriş/çıkışı kısa süre durdurun; **eski açık sekmelerin işlem yapmadığından emin olun**. Eski sürüm özet bakiyesini güncellemez. Giriş yöntemleri ve güvenlik kuralları değiştirilmediğinden eski istemcileri kuralla engellemiyoruz.
2. `node scripts/initialize-chemical-stock.cjs` ile tüm geçmişi salt okunur denetleyin. Negatif/bozuk değer varsa geçiş durur. Bu komut hiçbir kayıt yazmaz.
3. Yayın öncesi `node scripts/initialize-chemical-stock.cjs --prepare` ile geçmişin ve onaylanan bakiyenin özel izinli yedeğini alın. Bu adım canlı veriye yazmaz. Çıktıdaki `hash` değerini saklayın. Yeni sürümü yayınlamadan hemen önce `node scripts/initialize-chemical-stock.cjs --apply --expected-hash=ONAYLANAN_HASH` çalıştırın. Geçmiş değiştiyse işlem durur ve yeniden doğrulama gerekir. Değişmediyse tekrar yedek alır ve aynı transaction anındaki doğru bakiyeyi oluşturur. Hareketleri değiştirmez/silmez. Özet zaten varsa üzerine yazmaz. Yedeği güvenli, kalıcı bir konumda koruyun.
4. Yeni sürüm hazır olunca tüm depo sekmelerini yenileyin. Salt okunur komutu tekrar çalıştırıp `matches: true` doğrulayın, sonra işlemleri açın. Local geliştirme de canlı Firestore'a bağlıysa ayrı bir depo istemcisi sayılır; geçiş öncesi canlı bakiyeyi oluşturmayın.
5. Giriş/çıkış ve düzenleme/silme, özet ve işlem makbuzuyla birlikte transaction içinde yazılır. İşlem kimliği tekrarlandığında fark yeniden uygulanmaz. Eski satır değişmişse işlem reddedilir. Stoku negatife düşürecek değişiklik engellenir.

## İşletim

- Özet dokümanı silinirse stok sıfır varsayılmaz; veri girişi durur ve kurulum uyarısı gösterilir.
- Bakiyeye tarih filtresi uygulanmaz; tarih yalnızca hareket geçmişini etkiler.
- Haftalık grafik son 14 günün küçük net hareket özeti ile hesaplanır; tam geçmişi yeniden okumaz.
- İleride kontrol için denetim komutu kullanılabilir. `--apply` mevcut bakiyeyi onarmaz; fark varsa yedekli ayrı bir düzeltme planı gerekir.
- Normal sayfa açılışı toplu geçmiş okumaz. İlk kurulum ve özellikle istenen tam denetim bir defalık geçmiş okuması yapar.
- Yazdırma ve Excel tarih seçilmemişse son 20 hareketi kapsar. Tarih aralığı seçildiyse yalnızca rapor butonuna basıldığı anda tüm aralık 250'lik sorgularla okunur. 10.000'i geçen rapor eksik indirilmez, daha dar aralık istenir. Liste sonraki sayfaları yalnızca talep üzerine yükler.
- Bu uygulama değişikliği Firestore güvenlik kurallarını sertleştirmez; mevcut kurallara dokunulmamıştır.
