# Şekil-Çiz — Demo yol haritası

**20 Aralık 2026 · 1.1.2-demo**. 12× yavaşlatmada kalan örnekleme gecikmeleri incelendi. Ölçümler ve fiziksel pilotta kontrol edilecek noktalar [test raporunda](./TEST_RAPORU.md).

## Kullanıcının kapsamı

Bu sohbet `oyunlar/sekil-ciz - demo/` üzerinde yürütülür; orijinal `../sekil-ciz/` bu sohbet kapsamında düzenlenmez. Bu sınır kalıcı bir geliştirme yasağı değildir. Demo, oyun seçimi sırasında oyunları gerçek zamanlı deneyip profillendirmeye uygunluklarını değerlendirmeye hizmet eder.

Kişi başına 80 tamamlanmış tur, ilk 10’dan önce kalıcı kayıt yok; 10’da ilk on birlikte, sonra tur başına kayıt. İlk 10’a ulaşmayan oturum indeks tüketmez. Yarım/kesintili turlar kaydedilmez ve sayılmaz. 80. turdan sonra teşekkür ve sonraki kullanıcıya geçiş vardır. Ham olay+20 Hz yöntemi ve çizim mekaniği korunur; model/profillendirme analizi henüz uygulanmaz.

## Tamamlanan

- Bellekte ilk 10 tur, SQL’de toplu ilk kayıt, sonraki tur kayıtları, 80 sınırı ve idempotent tekrar gönderim.
- 1/80–80/80 sayacı, eşik açıklaması, çoklu JSON kurtarma ve sonraki kullanıcı akışı.
- Ayrı demo sunucu kimliği ve portu **4176**; eski veri dosyası korunur.
- 17/17 çekirdek/kayıt/HTTP testi, dört motorda 34/34 senaryo, dört ek Chrome sınır senaryosu ve Windows araç akışı geçti. Chrome’da tam 80 tur + ikinci kullanıcıda 10 tur doğrulandı. Orijinal 51/51 dosya ve demo mevcut veritabanı SHA-256 açısından aynı. Ayrıntılar `TEST_RAPORU.md` içindedir.

## Çalıştırma

Proje kökünde `node "oyunlar/sekil-ciz - demo/server.cjs"` → `http://127.0.0.1:4176`; alternatif bu klasördeki `BASLAT.cmd`. `JSON_AKTAR.cmd` salt okunur SQLite anlık görünümünü aktarır; `KAPAT.cmd` yalnız bu klasörün demo sunucusunu kapatır. Node.js 24+ gerekir; .cmd dosyaları CRLF’dir. Test komutları README’dedir.

## Sonraki somut adım

Uygulama ve izole teknik doğrulama tamamlandı. Kullanıcı `BASLAT.cmd` ile demoyu deneyip görünüm/akış geri bildirimi verebilir. Fiziksel fare pilotu, insan kullanılabilirliği, profillendirme analizi, model eğitimi ve kimlik doğrulama ölçümü henüz yapılmadı. Simülatör istenmedi. 80 tur/10 eşik asıl araştırma deney protokolü değildir.
