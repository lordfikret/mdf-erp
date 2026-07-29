# Yapay Zeka Geliştirme ve Davranış Kuralları

Bu dosya, Antigravity kodlama asistanının bu projede uyması gereken kuralları tanımlar.

---

## 1. Temel İş Akışı Kuralları

* **Deploy Onayı:** Kullanıcıdan kesin ve yazılı onay almadan asla deploy (dağıtım) işlemi başlatma. Her deploy öncesi kullanıcıya açıkça sorulmalı ve onay istenmelidir.
* **Git Commit İşlemleri:** Kod üzerinde yapılan her anlamlı değişiklikten, özellik eklemesinden veya hata düzeltmesinden sonra, ilgili dosyalar Git'e eklenmeli (`git add`) ve açıklayıcı bir Türkçe commit mesajı ile commitlemelidir (`git commit`).
* **Kullanıcı İletişimi:** Kullanıcıya her zaman **Türkçe** dilinde cevap verilecektir.
* **Gereksiz Derleme (Build) Yapmama:** Büyük ve derleme kontrolü gerektirmeyen (örneğin sadece metin düzenlemeleri, basit css güncellemeleri vb.) durumlarda `npm run build` komutu çalıştırılmamalıdır. Derleme doğrulaması gerektiren karmaşık kodsal değişikliklerde `npm run typecheck` veya `build` komutları çalıştırılmalıdır.

---

## 2. Teknik ve Firebase Yönergeleri

* **Firebase App Hosting Dağıtımı:** Uygulamayı dağıtmak veya yayınlamak istendiğinde, Firebase Hosting yerine her zaman `firebase deploy` komutu ile **Firebase App Hosting** kullanılmalıdır.
* **Firebase Yapılandırması:** `firebase.json` dosyasında geçerli bir `apphosting` bloğu (içinde `backendId` ve `rootDir`) bulunduğundan emin olunmalıdır.
* **Güvenlik:** Hassas kimlik bilgileri, API anahtarları, `.env` dosyaları veya servis hesabı anahtarları asla kodda düz metin olarak paylaşılmamalı, günlüğe kaydedilmemeli veya commit edilmemelidir.
* **Deploy Takibi:** Deploy işlemi tetiklendikten sonra arka planda tamamlanmasını beklemene veya kontrol edip bilgi vermene gerek yoktur. İşlemin başladığını belirtmen yeterlidir.
* **Token Optimizasyonu:** Token tüketimi en az seviyede tutulmalı, gereksiz dosya okumalardan kaçınılmalıdır.
* **Token Bilgilendirmesi:** Her yanıtın (mesajın) en sonunda, o turda tahmini olarak tüketilen toplam token miktarı küçük bir not halinde belirtilecektir (Örn: `TOKEN: 18.000`).
