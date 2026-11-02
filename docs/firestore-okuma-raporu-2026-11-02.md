# Firestore okuma incelemesi — 2 Kasım 2026

## Sonuç

İlk düzeltme önceliği bütün normal ekranlarda çalışan Cup/Örs rozet sorgusudur: sorgu bugün **3.798 belgeye** eşleşiyor. 45 günlük kısıtlama sunucuda değil, belgeler indirildikten sonra uygulanıyor. Ardından kalıp/zımba geçmişinin limitsiz yüklenmesi ve üretim kaydı sonrası iş emrinin bütün geçmişini yeniden okuma geliyor. Bunlar **kod ve anlık koleksiyon boyutuna dayanan önceliklerdir**; geçmiş fatura tüketiminin sayfalara kesin dağılımı değildir.

Bu incelemede performans davranışı, giriş yöntemleri ve Firestore/Storage kuralları değiştirilmedi. Bildirim için yalnız onaylanan sunucu IAM yetkisi düzeltildi. Yeni deploy yapılmadı.

## Ölçüm ve sınırları

- Proje: `retim-takip`.
- Ölçüm penceresi: 19 Ekim 2026 20:04 UTC – 2 Kasım 2026 20:04 UTC; son 14 gün. Saatlik Cloud Monitoring toplamları kullanıldı. Başlangıç ve bitiş günleri kısmi, saat dilimi geçişi nedeniyle günlük gruplar kesin fatura günü değildir.
- Metrik: `firestore.googleapis.com/document/read_count`, yalnız `firestore_instance` proje toplamları; aynı verinin Database ve legacy kaynak gösterimleri birlikte toplanmadı.
- Veri kaynağı: Cloud Monitoring API; belge sayıları Admin SDK `count()` toplulaştırmaları. Üretim belgelerinin tamamı indirilmedi. Toplulaştırma sorguları da küçük bir okuma maliyeti oluşturur.
- Salt-okunur denetim araçlarıyla IAM ve App Hosting kimlik bilgileri **değerleri gösterilmeden** incelendi. Son 24 saatin mevcut Firestore Data Access log sorgusunda sıfır kayıt döndü. Yeni log veya ücretli telemetri etkinleştirilmedi.
- Mevcut metriklerde sayfa/URL/koleksiyon etiketi yok. Dolayısıyla sayfa bazında geçmiş tüketim yüzdesi verilemez. QUERY, hem sorguları hem ilgili canlı dinleme okumalarını kapsayabilir; tek başına bütün tüketimin canlı dinleyicilerden geldiğini kanıtlamaz.
- Bu sayılar kullanım metriğidir, kesin fatura tutarı değildir. Yerel uygulama, konsol ve başka istemcilerin aynı projeye yaptığı okumalar da proje toplamına dahildir.

## Gerçek proje ölçümleri

| Ölçüm | Sonuç |
|---|---:|
| Okuma metriği toplamı | 5.775.347 |
| QUERY | 5.755.463 (%99,66) |
| LOOKUP | 18.702 (%0,32) |
| NOT_FOUND | 1.182 (%0,02) |
| Saatlik ortalamalardan hesaplanan ortalama canlı dinleyici | 118,47 |
| Saatlik ortalamalardan hesaplanan ortalama bağlantı | 12,82 |
| En yüksek saatlik ortalama canlı dinleyici | 184,62 |
| En yüksek saatlik ortalama bağlantı | 20,80 |
| CREATE yazma metriği | 1.858 |
| UPDATE yazma metriği | 21.208 |
| UPDATE_NOOP metriği | 93.828 |

118 dinleyici, 118 farklı kullanıcı veya aynı sorgunun 118 kat faturalandırılması demek değildir. Eşit sorgular SDK tarafından paylaşılabilir. Buna karşılık farklı tarih/limit/filtre hedeflerinin sayfadan çıktıktan sonra açık kalması ek maliyet doğurabilir.

### Son günlerin okuma metriği

Saatlik aralık sonlarının `Asia/Famagusta` gününe gruplanmasıyla yaklaşık günlük dağılım:

| Gün | Okuma |
|---|---:|
| 27 Ekim | 439.882 |
| 28 Ekim | 473.479 |
| 29 Ekim | 851.388 |
| 30 Ekim | 337.833 |
| 31 Ekim | 451.571 |
| 1 Kasım | 107.990 |
| 2 Kasım, ölçüm anına kadar | 350.269 |

## En önemli kaynak adayları

`N` dönen belge sayısıdır. Aşağıdaki yaklaşık okuma değerleri yeni bir sunucu sorgusunun belge kısmını anlatır; boş sorgunun minimum maliyeti, indeks okumaları, reconnect ve transaction tekrarları ayrıca değerlendirilir. DOM/tablo sayfalaması sunucu sorgusu sayfalaması değildir.

| Öncelik | Bölüm / işlem | Doğrulanan davranış | Ölçek / örnek | Öneri |
|---:|---|---|---|---|
| 1 | Bütün normal sayfalardaki Cup/Örs rozetleri | `status not-in [Onaylandı,Reddedildi]`; sunucuda tarih veya limit yok, 45 gün filtresi istemcide | Bugünkü sorgu 3.798 belge. 100 bağımsız soğuk açılış yaklaşık 379.800 belge okuması yapabilir; değişiklik okumaları hariç | Rozetleri küçük özet belgesinden veya uygun sunucu kapsamlı sorgudan üret; eski durumları/dönemleri açıkça ayır |
| 2 | Kalıp/zımba geçmişleri ve ömür analizi | Günlükler tamamı için `onSnapshot`; tarih ve limit yok | Kovan Pres 1.673, Cup 2.061, Örs 1.097. Birleşik ömür ekranı yaklaşık 4.831 dolu belge + boş sorgular + makine/parça referansları | Tarih/kapsamlı sorgu, cursor sayfalama; ömür toplamları için ayrı küçük özet |
| 3 | Üretim girişi, düzenleme, silme sonrası hesaplama | Her işlemden sonra iş emrinin tüm üretim geçmişi, iki kimlik ve iki alan üzerinden yeniden sorgulanıyor | Genellikle 4 sorgu. Aynı belge farklı sorgulara eşleşirse Map ile tekilleştirmek okuma maliyetini geri almaz; ayrıca son 50 üretim yeniden okunuyor | Tekil, idempotent ve transaction uyumlu fark-toplamları; güvenli yeniden hesaplama ayrı doğrulama aracı olarak kalsın |
| 4 | Detaylı raporlar / üretim adetleri / günlük rapor | Tarih sunucuya uygulanıyor; makine/bölüm/hat/kategori süzmesi sonradan yapılıyor. İş emri seçilince tüm geçmiş okunuyor | Üretim koleksiyonu 19.495 belge. Son 7 gün tarih sorgusu 403 belgeye eşleşiyor; tek makine seçmek şu kodda bu okumayı azaltmıyor | Sunucu filtreleri + eşleşen indeksler + parametre anahtarlı kısa cache + rapor özetleri |
| 5 | Global store / iş emri dinleyicileri | Bazı unsubscribe referansları tutulmuyor; farklı tarih/limit hedefleri sayfadan sonra yaşayabiliyor. `fetchWorkOrders` yüklenme/in-flight kontrolü içermiyor | İş emri koleksiyonu 93 belge; varsayılan limit 300, iş emri ekranı limiti 50. Aynı sorgunun callback çoğalması otomatik olarak katlı ücret demek değildir | Tek sorgu kayıt defteri, kapsam sahibi listener, gerçek cleanup; referans verilerini keyfi olarak boşaltmadan yaşam döngüsü yönetimi |
| 6 | İlk açılış eski veri taraması | Tarayıcıdaki `migration_done_v4` yoksa üretimden 500 + Cup'tan 500 belge okunuyor; güncelleme varsa tur tekrarlanıyor | Bugünkü boyutlarla tur başına 1.000 belgeye kadar. İşaret yeni/özel sekme/cihazda paylaşılmıyor | Bir kere çalışan, kayıt altına alınmış yönetici migrasyonu; personelin her yeni tarayıcısında tarama yapma |
| 7 | Görevlerim | Atanan ve oluşturulan görevler için iki limitsiz sorgu; users dizisi değişince abonelik yeniden açılabiliyor | Projede bugün toplam 29 görev, 42 kullanıcı var. Şimdiki hacim düşük; büyüdükçe risk artar | Aktif görev kapsamı + geçmiş ayrı + sabit kimlikle listener; kişi adlarını zenginleştirme sorguyu yeniden başlatmasın |
| 8 | Bildirim zili | Yalnız kullanıcıya ait son 20 bildirim; cleanup mevcut | Başlangıçta en fazla 20 sonuç belgesi, boşsa minimum sorgu maliyeti; sonradan değişiklik okumaları eklenir | Bu sınırı koru; mevcut artışın ana kaynağı olduğunu gösteren kanıt yok |

### Kod kanıtları

- Global rozet başlatma ve legacy tarama: `src/components/global-data-loader.tsx:33`, `:41`, `:53`, `:73`.
- Cup rozet sorgusu / istemci tarihi: `src/lib/store.tsx:1282`, `:1285`, `:1294`.
- Limitsiz günlük dinleyicileri: `src/lib/store.tsx:1542`, `:1564`, `:1586`, `:1608`, `:1630`, `:1652`.
- Birleşik ömür ekranı yüklemesi: `src/app/(dashboard)/kalip-zimba-takip/kalip-zimba-omurleri/page.tsx:286`.
- Üretim raporu sorguları / istemci filtreleri: `src/lib/store.tsx:1978`, `:2011`, `:2049`.
- Üretim sonrasında geçmiş okuma: `src/lib/store.tsx:2222`, `:2233`, `:2565`, `:2632`, `:2724`.
- İş emri listener: `src/lib/store.tsx:1146`; dashboard tekrar çağırma: `src/app/(dashboard)/dashboard/page.tsx:54`.
- Görevler sorguları ve bağımlılıklar: `src/lib/store.tsx:1740`, `:1748`, `:1813`.
- Bildirim zili: `src/components/task-notification-bell.tsx:42`.

## Ayrı bir gereksiz yazma bulgusu

`setupInitialDataIfNeeded()` e-posta Auth oturumu açılınca çağrılıyor (`src/lib/store.tsx:694`). Dokuz rol belgesi okunuyor; rol yazmaları eksik veri varsa koşullu. Buna karşılık 70 statik parça eşlemesi her çağrıda koşulsuz `batch.set(..., {merge:true})` ile yazılıyor (`src/lib/firebase/firestore.ts:367`). Bu, 93.828 UPDATE_NOOP için güçlü adaydır, **kesin kaynak atfı değildir**. NOOP yazmayı otomatik olarak 70 ek listener okuması saymak doğru olmaz. İnceleme talebi kapsamında giriş/kurulum kodu değiştirilmedi.

## Düşük tüketim korumaları bulunan ekranlar

- Kalite istatistikleri: tarih aralığı, en fazla 501 kontrol amaçlı belge; 500'ü aşarsa eksik rapor göstermek yerine uyarı. Aynı mount içindeki aynı sorgu için 5 dakika bellek cache'i.
- Kalite görsel raporları: benzer 500 kayıt sınırı ve 5 dakika bellek cache'i. Görsellerin dosya indirme bant genişliği ayrı Storage/ağ maliyetidir; Firestore belge okumalarıyla karıştırılmamalı.
- Kalite form kayıtları: seçili üretim günü + gece vardiyası için ertesi takvim günü sorgusu; bütün geçmişi okumuyor. PDF almak seçilen form belgelerini/şablonları tekrar okuyabilir.

## Uygulama planı — bu tur uygulanmadı

1. Global Cup rozet kapsamını küçült; mevcut dört onay sayısını eski sistemle karşılaştır.
2. Dinleyici kayıt defteri ve cleanup ekle; makineler/roller gibi referansların ilk açılışta gelmesini regresyon testleriyle koru.
3. Kalıp/zımba geçmişini sayfalı hale getir; bütün dönem ömür toplamları ayrı özetle eksiksiz kalsın.
4. Üretim/iş emri hesaplamasını tekrar okumayı azaltacak biçimde değiştirirken çift kayıt kilidi, revizyon kontrolü, silme ve metrik eşleştirme testlerini koru.
5. Rapor sorgularını daralt ve aynı kapsamı kısa süreli yeniden kullan. İş emri seçildiğinde tüm geçmişi görebilme davranışı korunmalı.
6. İsteğe bağlı, örneklemeli ve belge içeriği içermeyen sayfa/sorgu telemetrisiyle optimizasyon öncesi/sonrası ölç. Firestore içine her okumayı loglamak yeni okuma/yazma maliyeti yaratacağından tercih edilmemeli.

Beklenen tasarruf yüzdesi, aynı kullanıcı/iş yüküyle öncesi-sonrası ölçülmeden verilmemelidir.

## Resmî kaynaklar

- [Firestore kullanım ölçümleri](https://firebase.google.com/docs/firestore/monitor-usage)
- [Firestore okuma ve dinleyici ücretlendirmesi](https://firebase.google.com/docs/firestore/pricing)
- [Veritabanına bağlı IAM koşulları](https://firebase.google.com/docs/firestore/manage-databases#configure_per-database_access_permissions)

## Denetim çıktıları

Yerel, erişimi kısıtlı ham Cloud Monitoring çıktısı: `/tmp/medef-firestore-usage-20261102.json`. Bu geçici dosya kalıcı arşiv değildir; rapordaki toplulaştırılmış bulgular bu dosyadan çıkarılmıştır.

IAM yedeği: `/Users/fikretimurge/Downloads/MEDEF-ERP-Yedekler/iam-push-database-writer-1793649905138`. Önce/sonra politikaları ve `etag` korumalı yazma doğrulaması içerir. Servis hesabı ile yalnız özel test belgesinde create/update/read/delete başarılı; test belgesi kaldırıldı, personele bildirim gönderilmedi.
