# Şekil-Çiz Demo — test raporu

## 20 Aralık 2026 — 12× örnekleme gecikmeleri ve 1.1.2-demo

**Sonuç.** Bekleme ve sentetik hareket paketlerinde uzun durum kaydı boşlukları azaldı. Tarayıcı fare yolunda 75 ms üzerindeki aralıkların oranı arttı. Yeni sürümde de 50 ms düzeni garanti edilemiyor. Bulgular sadece demo ve aşağıdaki Chrome simülasyonu için geçerlidir.

### Gecikmenin kaynağı

1. Önceki `tests/performance.cjs` ölçüm sırasında her karede kendi `requestAnimationFrame` çağrısını yeniliyordu. Eski demo tek başına yalnız değişiklikte kare istiyordu. Bu fark 12× altında özellikle beklerken ve sayfa içi zamanlayıcının ürettiği hareketlerde ölçümü etkiledi. Yeni `tests/latency.cjs` varsayılan olarak ölçüm için sürekli kare istemez. Önceki sürümde kare sayacı açıkken alınan sonuçları aşağıdaki sayaçsız sonuçlarla birleştirmeyin.
2. İlk aşamada motor çizim sonucunu doğrudan örneğin kendi satırına yazacak şekilde değiştirildi. Serbest harekette gereksiz nokta nesnesi, her örnekte sonuç kopyalama ve aynı çizgi sürerken tekrar eden düğme kontrolleri kaldırıldı. Sayaç açıkken üçer dönüşümlü koşuda 75 ms üzeri aralık oranı %6,99'dan %6,09'a indi. En uzun boşluk 197'den 207,9 ms'ye çıktı. Bu düzenlemeler tek başına yeterli olmadı.
3. Chrome zaman çizelgesinde ara sürümün 257 periyodik çağrısının işlem süresi P95 1,04 ms, en çok 3,24 ms oldu. Bazı aralıklarda ekran güncellemeleri için Chrome'un yaptığı `Commit` işlemleri önemli süre tuttu. Örneğin 94,2 ms'lik aralıkta toplam 51,66 ms. Bir başka 195,1 ms'lik boşlukta ana iş parçacığında yalnız 41,2 ms görev görüldü. İlk giriş civarında uzun betik çalışması da görüldü, kaynağı belirlenemedi. İzdeki alt görev süreleri iç içe geçebilir.
4. Aynı ara sürümde sürekli ölçüm sayacı kapatıldığında 75 uzun zamanlayıcı aralığının 71'inde görünen ana iş parçacığı görevleri boşluğun yarısından azını kapladı. Çizim çağrıları devreden çıkarıldığında da bu durum 246 aralığın 244'ünde sürdü. Düşük gecikmeli Canvas seçeneği (`desynchronized`) bu testte yarar göstermedi ve oyuna eklenmedi. Oyunsuz Canvas kontrolünde de uzun boşluklar görüldü. İzler gecikmenin tamamını JavaScript, boyama veya çöp toplamaya bağlamayı desteklemiyor. Tarayıcı, CPU yavaşlatma mekanizması ve işletim sistemi beklemelerinin ayrı payları ölçülemedi.
5. Yalnız basılı çizgide kare döngüsü denendi. Yoğun pakette iyileşme görülse de beklemede 13 aralığın 11'i 75 ms'yi aştı. **Son sürümde** görünür ve odaktaki kayıt boyunca sonraki kare istenir. Değişiklik yoksa tuvale ve düğmelere yazılmaz. Odak kaybında ve tur sonunda sürekli istek durur. Beklerken ek kare çağrılarının işlemci ve pil maliyeti olabilir. Durumlar aynı 50 ms zamanlayıcısından, hareketler aynı işaretçi olaylarından gelir. Kare döngüsü örnek üretmez, boşluk doldurmaz, saatleri düzeltmez.

### Sayaçsız karşılaştırma

Windows, başsız Chrome 159.0.8154.108, 1366 × 768, `--disable-gpu`, CDP 12× CPU. Her sürüm için iki koşu. Hedef 2,2 s bekleme, Playwright fare yolunda 120 hareket, sayfa içinde 96 × 16 ve 24 × 128 ara noktalı paketler, bırakınca 60 serbest hareket. Sentetik paketler arasında 16 ms hedeflendi. Süreler yükle değişir. Yalnız aynı aşamada kalan ardışık gerçek durum zamanları kullanıldı. Basma ve bırakma aşama dışında. P95 birleştirilmiş aralıkların sıralı %95 eşiğidir. Süreler ms. 75 ms inceleme eşiğidir.

| Aşama | Önce >75 ms | Sonra >75 ms | P95 önce → sonra | En uzun önce → sonra |
| --- | ---: | ---: | ---: | ---: |
| Hareketsiz bekleme | 13/16 | 3/82 | 682,2 → 64,2 | 682,2 → 146,7 |
| Tarayıcı fare yolu | 4/112 | 12/113 | 70,3 → 88,8 | 91,8 → 161,4 |
| 16 noktalı paketler | 54/118 | 7/98 | 367,7 → 83,9 | 645,9 → 226,8 |
| 128 noktalı paketler | 9/27 | 1/25 | 301,4 → 66,8 | 367,7 → 111,4 |
| Serbest hareket | 1/43 | 2/39 | 67,6 → 77,9 | 100,1 → 104,8 |
| **Toplam** | **81/316 (%25,63)** | **25/357 (%7,00)** | **349,4 → 85,8** | **682,2 → 226,8** |

Payda gözlenen aralık sayısıdır. Özellikle beklemede kısa sürede daha çok gerçek örnek alınabildi. Aşamaların ağırlıkları değiştiği için toplam oran fiziksel fareyle beklenen iyileşme olarak kullanılmamalı. Aynı beş aşamada oyunsuz kontrolün tek koşusunda 91/170 aralık 75 ms'yi aştı, P95 665,1 ms, en uzun 914,3 ms. 1× tek karşılaştırmada eski sürümde 1/150, yenide 2/145 uzun aralık görüldü. Bu küçük örneklerden genel hız sonucu çıkarılamaz.

**Uzun fare kontrolü.** Kısa fare testindeki artış nedeniyle iki sürümde aynı 360 hareketlik yolu ikişer kez çalıştırdık. Yalnız sürüklemede >75 ms oranı 20/340 (%5,88) → 24/332 (%7,23), P95 76,5 → 82,3 ms, en uzun aralık 206 → 150,7 ms. İki eşleştirmede değişim yönü farklıydı. Gerçek farede etkisi belirsiz. Beklemede ve yoğun paketlerdeki büyük boşlukları azalttığı için görünür tur boyunca kare isteği korundu. Fiziksel pilotta özellikle hızlı çizim, duraklamalar ve işlemci yükü kontrol edilmeli.

### Doğrulama ve tekrar

- 17/17 çekirdek ve kayıt, 6/6 Chrome sınır kontrolü, 10/10 Chrome akışı geçti. Odak kaybı simüle edildi. Boş karede boyama yapılmadığı, odak dönüşünde tek döngünün sürdüğü, sonuçta durduğu, 80 + 10 tur, tekrar gönderim ve kurtarma doğrulandı. 12× ayrı 10 + 1 tur testinde 4.096 ara noktanın tamamı işlendi, ilk dokuzda dosya oluşmadı ve sunucu girdisi ile SQLite dışa aktarımı eşleşti. Sabit saatli eski/yeni karşılaştırmada sürüm dışında 20.911 olay ve 362 durum satırı birebir eşleşti. Mevcut SQLite SHA-256 değişmedi. Diğer tarayıcılar ve fiziksel cihaz bu takip çalışmasında sınanmadı.
- [Test sonuçları](./test-artifacts/latency-checks/), [eşitlik](./test-artifacts/latency-equivalence.json), [10 + 1](./test-artifacts/perf-latency-10-plus-1.jsonl), [önce](./test-artifacts/latency-no-tick.jsonl) yalnız `before` satırları, [son sürüm ve kontrol](./test-artifacts/latency-foreground.jsonl), [uzun fare](./test-artifacts/latency-native.jsonl), [1×](./test-artifacts/latency-1x.jsonl). Önce dosyasındaki `after` satırları yalnız basılı çizgide kare isteyen ara denemedir. Ara denemelerde de 1.1.2-demo etiketi kullanıldı.
- Tanı aşaması için [sayaç açık dönüşümlü ölçüm](./test-artifacts/latency-paired.jsonl), [ilk iz özeti](./test-artifacts/latency-trace.jsonl), [motor düzenlemesi sonrası iz](./test-artifacts/latency-final-trace.jsonl), [sayaçsız tanı](./test-artifacts/latency-diagnostic.jsonl). Zaman çizelgesi kendi yükünü ekler. Bu koşular ana tabloya dahil edilmedi.

Demo klasöründe README'deki Node ve Playwright ortamıyla çalıştırın. Yerel 1.1.1-demo kopyası geçici dizindedir. Kopya yoksa aynı sürümün kaynak klasörünü belirtin. Sonraki ölçümde `before` ve `after` güncel karşılaştırma sürümlerini temsil eder.

```powershell
$old = '../../tmp/sekil-perf-check'
$env:RATES='12'
$env:SHORT='1'
$env:NO_TICK='1'
$env:MODES='before,after,control,after,before'
node tests/latency.cjs $old
node tests/record-equivalence.cjs $old
node tests/performance.cjs
```

`latency.cjs` varsayılan 12× çalışır. Ayrı oturumda `NATIVE_ONLY=1` uzun fare yolunu, `TRACE=1` zaman çizelgesi özetini, `RATE=1` yavaşlatmasız koşuyu, `NO_TICK=0` ölçüm sayacını açar. `performance.cjs` sürekli sayaçlı 10 + 1 bütünlük testi olarak kullanılabilir.

## 20 Aralık 2026 — Düşük donanım simülasyonu ve 1.1.1-demo

Kullanıcının seçtiği 80 turluk demo incelendi. Ana oyunun 52 dosyasının ve demonun mevcut `veri_tabani.sqlite` dosyasının SHA-256 değerleri başlangıçla aynı kaldı. Bütün denemelerde sentetik veri ve geçici yerel SQLite depoları kullanıldı.

### Kod incelemesi ve düzeltmeler

- `game.js` her işaretçi paketinde tüm yüzeyi temizliyor, taslağı ve geçmiş çizgileri yeniden çiziyor, özet çıkarıp aynı düğme ve veri alanlarını güncelliyordu. Yoğun senaryoda 256, tuş bırakıldıktan sonraki 60 harekette 60 tam temizleme ölçüldü. Yeni sürümde bu aşamalarda tam temizleme sayısı sıfır. `polyline-2` yalnız yeni doğru parçalarını çizer. Temizle, yeni tur, boyut değişimi ve Canvas bağlamı geri geldiğinde görüntü sıfırdan kurulur. Yuvarlak uçlar kare birleşimlerinde kenar piksellerini biraz farklı boyayabilir. Noktalar sadeleştirilmez.
- `recorder.js` her ara örnek için birden fazla geçici nesne kopyalıyordu. Artık motor aynı kayıt satırındaki girdiyi okur. Serbest hareketler dahil tüm geçerli örnekler işlenir. Çizime etkisi olmayan işaretçi paketleri yeni kare istemez. Özgün örnek, geliş ve uygulama zamanları, yardımcı 50 ms zamanlayıcısı ve şema 1 korunur.
- 10. turda büyük JSON gövdesinin tek seferde hazırlanması ve gönderimi sırasında arayüz uzun süre güncellenemiyordu. 256 satırı aşan gövdelerde olay ve durum dizileri 256 satırlık bölümlerde JSON ve UTF-8'e çevrilir. Yaklaşık 8 ms çalışma sonrasında tarayıcıya işlem sırası verilir. Bunlar kayıt sıklığını etkilemeyen hazırlama değerleridir. Tek HTTP isteği, tek SQL işlemi, onay gelene kadar bekleme, hata sonrası tekrar ve JSON kurtarma korunur. Sunucunun 64 MiB sınırı ve gönderilmemiş RAM verisinin kapanmada kaybolma riski sürer.

### Karşılaştırma

Windows, Node.js 24.22.3, Playwright 1.62.1, başsız Chrome 159.0.8154.108, 1366 × 768, `--disable-gpu` ve CDP ile 6× / 12× CPU yavaşlatma kullanıldı. İlk turda Playwright fare yolu ile 90 hareket, ikinci turda basma ve bırakma arasında 256 × 16 sentetik ara örnek ve bırakma sonrası 60 serbest hareket üretildi. Sonraki sekiz turda tur başına 768 ek hareketle toplu kayıt zorlandı. 11. tur tek başına yazıldı. Paket araları 16 ms hedefli zamanlayıcıya bağlıdır. Gerçek süreler ve örnek sayıları koşuya göre değişti.

**Süreler milisaniyedir.** P95, ölçümlerin %95'inin altında veya eşit olduğu değerdir. Kare aralığı `requestAnimationFrame` geri çağrıları arasında ölçüldü. Kayıt aşamasında tıklama ve sonraki düğmesinin görünür duruma gelmesi de ölçüm sınırlarına dahil edildi. İlk üç sütun yoğun çizime aittir.

| Sürüm ve CPU | Çizim işlevi P95 | Kare aralığı P95 | 75 ms'yi aşan durum aralıkları | 10. tur kayıt süresi | Kayıtta en uzun kare aralığı |
| --- | ---: | ---: | ---: | ---: | ---: |
| Önce 6× | 3,0 | 19,6 | 4/121 | 665,3 | 630,1 |
| Sonra 6× | 1,9 | 19,4 | 6/121 | 540,6 | 129,7 |
| Önce 12× | 4,7 | 43,8 | 27/190 | 1.469,7 | 1.383,6 |
| Sonra 12× A | 1,0 | 20,5 | 6/137 | 834,7 | 151,4 |
| Sonra 12× B | 1,4 | 21,1 | 12/138 | 690,5 | 152,2 |

12× yoğun çizimde en uzun durum aralığı 204,6 ms'den 125,5 ve 130,8 ms'ye indi. Serbest harekette 75 ms'yi aşan durum aralıkları 20/29'dan 2/21 ve 0/20'ye düştü. 6× yoğun çizimde geciken örnek sayısı arttı. 12× kısa fare çiziminde durum aralığının en yüksek değeri önce 98,8 ms, sonra 102,7 ve 179,8 ms oldu. Dolayısıyla her koşulda daha düzenli kayıt garantisi yok. 75 ms yalnız karşılaştırma eşiğidir.

12× altında oyun kodu olmadan boş Canvas ve aynı dairesel fare yolu ile 270 hareketlik kontrolde 95 zamanlayıcı aralığının 3'ü 75 ms'yi aştı, en uzunu 152,2 ms oldu. Tekil gecikmeler oyun olmadan da görüldü. Her gecikmenin nedeni ayrıştırılamadı. Bu simülasyon tarayıcı işlemcisini yavaşlatır. Fiziksel RAM, disk, fare, ekran gecikmesi ve Node sunucusu aynı oranda yavaşlatılmadı. WebKit gerçek Safari değildir. **Katılımcılardan önce** en yavaş hedef bilgisayarda fiziksel fareyle ilk 10 + 1 turda hareket zamanlarını, gerçek durum aralıklarını ve diske yazılan kayıtları kontrol edin.

### Bütünlük ve tekrar çalıştırma

- Sabit saat ve özdeş girdilerle eski ve yeni kaydedicinin 20.250 olay ve 176 durum örneği tüm alanlarıyla eşleşti. Her performans koşusunda ilk dokuz turda dosya oluşmadı, 10 + 1 turda sunucunun aldığı kayıtlar SQLite dışa aktarımıyla birebir eşleşti. Her yoğun turda 4.096 sentetik ara örneğin tamamı çizime uygulandı.
- 17/17 çekirdek, kayıt ve HTTP testi, Chrome 10/10 (80 + 10 tur), Firefox 8/8, Playwright WebKit 8/8 ve ek Chrome sınır kontrolleri 5/5 geçti. Ayrık çizgiler, tek nokta, yeniden boyutlandırma, Temizle ve yeni tur piksel düzeyinde sınandı. İlk tarayıcı koşusunda Playwright büyük Blob gövdesini `postDataJSON()` ile okuyamadı. Test gövdeyi gönderim öncesinde okuyacak şekilde düzeltildi. Büyük ilk grubun 503, JSON kurtarma, yeniden gönderim ve SQLite eşitliği sınandı. Edge ve Windows başlatma araçları bu değişiklikte tekrar çalıştırılmadı.
- Demo klasöründe [README ortam değişkenleriyle](./README.md) `node tests/performance.cjs` çalışır. İsteğe bağlı ilk argüman eski demo kaynak klasörüdür. `$env:RATES='6,12,12'` koşuları seçer. Ayrı PowerShell oturumunda `$env:CONTROL='1'` ve `$env:RATES='12'` ile oyunsuz kontrol çalışır. Regresyon komutları README'dedir.
- Ham ölçümler [önce](./test-artifacts/perf-baseline.jsonl), [son sürüm](./test-artifacts/perf-final.jsonl), [oyunsuz kontrol](./test-artifacts/perf-control.jsonl) ve [test sonuçları](./test-artifacts/perf-2026-12-20/) altında. İlk teşhis `perf-before.jsonl` ve ara düzeltme `perf-after.jsonl` tabloya dahil edilmedi. Eski demo çalışma zamanı dosyalarının yerel kopyası `../../tmp/sekil-perf-before/sekil-ciz - demo/` içindedir. Aşağıdaki bölümler önceki sürümlere aittir.

## 14 Kasım 2026 — Modern Web Guidance bakımı

Gerçek `legacy-scan --include-docs-and-tests` öncesi/sonrası **0 / 0 bulgu** verdi: 35 kural/33 rehber, yaklaşık rehber kataloğunun %20'si. Boş kapsamı temiz saymamak için 11 üretim, beş test ve beş belge dosyası ayrıca mevcut mutlak yollarıyla CLI'ye tek tek verildi; hepsi 0 sonuç verdi. Tek üretim değişikliği `index.html` onay etiketine `for="consent-checkbox"` eklenmesidir.

Bu bakımda ayrı OS geçici SQLite dosyalarıyla **17/17 core/kayıt/HTTP** ve dokuz kök JS/CJS dosyasının sözdizimi kontrolü geçti. High bağımsız QA'da **34/34 tarayıcı senaryosu** (Chrome 80 + 10 tur; diğer üç motor 20'şer tur), **4/4 motor etiket/Space ve başlat/bitir kontrolü** geçti. Eşik altında yeni veritabanı oluşmadı; gerçek demo SQLite SHA-256 değeri başlangıçla aynı. High bağlam incelemesi mekanik/veri/80–10 sözleşmesi sapması bulmadı. Ayrıntı, komutlar, ham çıktılar ve sınırlar: [LEGACY_SCAN.md](./LEGACY_SCAN.md). Aşağıdaki 3 Kasım sonuçları tarihsel kayıttır.

## 3 Kasım 2026 — Demo uygulaması

Son güncelleme: **3 Kasım 2026**. Node.js **24.22.1**, Playwright **1.62.1**. Güncel sonuçlar yalnız bu demo kopyası içindir. Testler izole OS geçici SQLite dosyaları kullanır; mevcut demo veri dosyasına sentetik kayıt yazılmadı.

## Güncel sonuçlar

| Kontrol | Sonuç |
| --- | --- |
| Çekirdek / ham kayıt / toplu SQLite / HTTP | **17/17 geçti** |
| Chrome 156.0.8078.74 | **10/10 senaryo geçti**; tam 80 tur + ikinci kullanıcıda 10 tur |
| Edge 156.0.4314.58 | **8/8 senaryo geçti**; iki kullanıcıda 10’ar tur |
| Firefox 153.0 | **8/8 senaryo geçti**; iki kullanıcıda 10’ar tur |
| Playwright WebKit 26.5 | **8/8 senaryo geçti**; iki kullanıcıda 10’ar tur |
| Ek Chrome sınır senaryoları | **4/4 geçti** |
| Gerçek Windows BASLAT → ilk 10 kayıt → JSON_AKTAR → KAPAT | **Geçti**; .cmd CRLF korundu |
| Çalışma zamanı JS/CJS ve tarayıcı testinin sözdizimi | **Geçti** |
| Orijinal klasör SHA-256 kontrolü | **51/51 dosya aynı**; eklenen/silinen dosya yok |
| Kopyayla gelen demo `veri_tabani.sqlite` SHA-256 | **Aynı** |

## Doğrulanan demo davranışı

- İlk 1–9 turda istemci kayıt API’sine oyun göndermez ve yeni dosya oluşmaz. 9 turla ayrılma/yenileme oturum verisini siler; sonraki eşikli oturum kullanıcı 0 olur. Mevcut depoda eşik altı yeni oturum eski kullanıcıları değiştirmez ve indeks tüketmez.
- 10. turda 0–9 indeksli ilk on tur tek SQL işlemiyle yazılır. Bütün ham alanlar, kesirli zamanlar, geometri, Temizle geçmişi ve durum örnekleri gönderilen kayıtla birebir eşleşir.
- Bozuk/sırasız/yarım ilk grup ve grubun sonundaki çakışan oyun kimliği reddedilir; yeni dosya/geçici dosya kalmaz. Mevcut depoda 10. oyunda zorlanan SQL hatası önceki dokuz yeni oyunu, örneklerini, oturum ve kullanıcıyı birlikte geri alır. Engel kalkınca doğru kullanıcı indeksiyle yeniden yazılır.
- 11–80. turlar tek tek aynı kullanıcıya eklenir; ilk on kayıt değişmez. SQL/HTTP 81. turu reddeder. Chrome gerçek tarayıcı fare girdileriyle tam 80 turu tamamladı; teşekkür ekranı ve sonraki kullanıcı akışı geçti.
- Kayıt hatasında sonraki tur ve oturumu bitirme kilitlenir; ilk on oyunun tamamı JSON kurtarmada bulunur; aynı grup yeniden gönderilir. 11. turda yazma tamamlandıktan sonra yanıtın kaybolması simüle edildi: yeniden gönderim mükerrer kayıt oluşturmadı.
- Boyut değişimindeki yarım tur sayılmaz/kaydedilmez; önceki tamamlanan RAM turları korunur. Yeni geometriyle aynı tur numarası devam eder. Simüle odak kesintisi çizgiyi kapatır.
- 80’den sonra tur açılmaz. Sonraki kullanıcı yeniden onay verir, 1/80 ekran sayacı ve 0 tabanlı oyun indeksiyle başlar; önceki kullanıcı kayıtları korunur.
- 640 × 540/180 px çember, 1.25 piksel oranı, coalesced API olmadan geri dönüş, desteklenmeyen dokunma, klavyeyle Temizle/Tamamla ve dar ekran açıklaması geçti. Dört motorda JavaScript çalışma hatası gözlenmedi.
- Demo **4176**, uygulama kimliği `sekil-ciz-demo`; kapatma araçları klasör kimliğini de doğrular. Orijinalin 4175 sunucusuna bağlanılmaz. Gerçek Windows araç zinciri rastgele test portu ve geçici veri dosyasıyla geçti.

## Görsel kontrol, komutlar ve çıktılar

Chrome onay ve 80. tur teşekkür ekranı ile 640 × 540 en büyük hedef görünümü görsel olarak incelendi. Yeni sayaç ve kullanıcı geçişi okunur; kontroller erişilebilir. Komutlar/ortam yolları bu demo README’sindedir.

- `test-artifacts/demo-<motor>-results.json`: dört motorun güncel sonuçları.
- `test-artifacts/demo-<motor>-welcome.png`, `drawing.png`, `saved.png`, `small.png`: güncel demo görüntüleri (dosya adlarında motor öneki korunur).
- `test-artifacts/demo-chrome-thanks.png`: 80. tur teşekkür ekranı.
- `test-artifacts/demo-chrome-minimum-target.png`, `demo-edgecase-results.json`: ek sınır kontrolleri.
- `test-artifacts/demo-integrity-results.json`: orijinal klasör ve mevcut demo veritabanı bütünlüğü.
- `demo-` öneki olmayan eski çıktılar orijinalden kopyalanmıştır; güncel demo doğrulaması sayılmaz.

İlk sandbox koşusunda atomik yeniden adlandırma ve localhost bağlantısı işletim sistemi tarafından engellendi. Başarılı depo/HTTP/tarayıcı/Windows kontrolleri yalnız yerel test erişimiyle sandbox dışında çalıştırıldı. Bir yarım-kayıt testinin fikstürü ilk denemede bitiş alanıyla çelişiyordu; geçerli recorder çıktısıyla düzeltilip son 17 test geçti. Son değişiklik yalnız ilk dosya hazırlığındaki hata temizliğini kapsadı; ardından 17 çekirdek/kayıt/HTTP testi yeniden geçti. Tarayıcı/Windows sonuçları bu hata temizliği öncesindeki aynı normal akışa aittir.

## Sınırlar

Bu testler sentetiktir; fiziksel fare pilotu, insan kullanılabilirliği, profillendirme analizi, model eğitimi veya kimlik doğrulama başarısı ölçülmedi. WebKit gerçek Safari testi değildir. İlk 10 tur yalnız RAM’dedir; sayfa kapanınca veya yenilenince kaybolur. Eşik sonrası gönderilmemiş kayıt da ani kapanmada kaybolabilir. Manuel JSON kurtarmanın otomatik içe aktarımı yoktur. Tek sunucu süreci kullanılır; ilk onlu grubun tek HTTP isteği için **64 MiB** sınırı vardır. Çok uzun ilk turlarda bu sınır aşılırsa kayıt hatası/JSON kurtarma akışı kullanılır. Sayılar araştırma deney protokolü veya yeterli veri miktarı kanıtı değildir.

---

## Kopyalanmış geçmiş — orijinal v1.0.0 sonuçları

Aşağıdaki içerik orijinalin ilk sürümünden gelen tarihsel kayıttır. İlk oyunda kayıt ve yarım tur saklama davranışları bu demo için geçerli değildir; güncel sonuçlar yukarıdadır. Tarihsel sonuçlardaki komutları çalıştırmak yerine demo README’sindeki güncel komutları kullanın.

# Şekil-Çiz v1.0.0 — test raporu

Tarih: **3 Kasım 2026**. Node.js **24.22.1**, Playwright **1.62.1**. Testler ayrı OS geçici klasörleri/veritabanlarıyla çalıştı; oyun klasöründeki gerçek veri deposuna sentetik oyun yazılmadı. Yeni paket kurulmadı.

## Sonuçlar

| Kontrol | Sonuç |
| --- | --- |
| Motor / kaydedici / doğrulama / SQLite / HTTP | **15/15 geçti** |
| Chrome 156.0.8078.74 | **9/9 geçti** |
| Edge 156.0.4314.58 | **9/9 geçti** |
| Firefox 153.0 | **9/9 geçti** |
| Playwright WebKit 26.5 | **9/9 son tam koşu geçti** |
| Ek Chrome sınır senaryoları | **4/4 geçti** |
| Gerçek Windows BASLAT → kayıt → JSON_AKTAR → KAPAT | **Geçti** |
| Çalışma zamanı JS/CJS sözdizimi | **Geçti** |

## Doğrulanan kapsam

- 10.000 üretilen görevde merkez ve 80–180 dahil yarıçap sınırları; 101 olası yarıçapın tamamı; küçük görünümün reddi.
- Çizgi başlatma/ekleme/bırakma uçları, serbest fare yolu, birden fazla çizgi, Temizle öncesi geçmiş, sıfır uzunluklu tıklama ve desteklenmeyen işaretçi türü.
- Bir pakette birden çok coalesced örneğin kendi kesirli zamanlarıyla tek kez kaydı; ana olayın ikinci kopya yapılmaması; boş liste geri dönüşü; eşit zamanlı gerçek olayların korunması.
- Başlangıç, ilk çizim öncesi bekleme, gerçek periyodik durum örnekleri, son bırakma ve gönderim/bitiş; bitiş sonrası hareketin/beklemenin eski kayda eklenmemesi.
- Kaynak işaretçi olayıyla ilişkili durum örnekleri; bilinmeyen/sayfa dışındaki konum ve tuş durumunun `null` kalması.
- Kesinti/sol tuş kaybının çizgiyi kapatması; araya hayalî çizgi eklenmemesi. Tarayıcıda odak `blur/focus` olayları **simüle edildi**; görünüm boyutu gerçekten değiştirildi ve oyun `interrupted` saklandı.
- Sunucunun sıra, zaman, eksik alan ve çizim noktası uyumsuzluğunu reddetmesi. Son çizgi özeti ham çizim işlemlerinden bağımsız kurallarla doğrulandı; kullanıcıya açık simülatör geliştirilmedi.
- İlk oyunda SQLite yazımı; bütün ham alanların SQLite → JSON döngüsünde birebir eşitliği, kesirli zaman/konum hassasiyeti ve kaynak veritabanı SHA-256 değerinin aktarımda değişmemesi.
- SQL tetikleyicisiyle zorlanmış hata sonrası oyun/örnek/yeni kullanıcı işleminin geri alınması; eski oyunu değiştirme ve sırasız oyunların reddi; tekrar gönderimin çoğaltmaması.
- Onay öncesinde sayfa girdisi kaydedilmemesi/veritabanı oluşmaması; oturum ve origin kontrolü; veri dosyasının kayıt sunucusunda statik URL ile sunulmaması.
- Her motorun tarayıcı fare giriş yolu üzerinden bir çizim/silme/yeniden çizim akışı; sunucuya gönderilen kayıtla SQLite'tan aktarılan kaydın birebir karşılaştırılması.
- Geçici 503 kayıt hatası, sonraki oyunun kilitlenmesi, bekleyen oyunun JSON kurtarma dosyası ve aynı veriyi yeniden gönderme; aynı oyunun iki kez yazılmaması.
- Oturumu bitirmenin yarım oyunu saklaması, yeni kullanıcı/oyun indeksleri; yenilemenin yeni onay ve kullanıcı başlatması.
- 1366 × 900 masaüstü; 640 × 540, 768 × 640 alanlarda taşma kontrolü; 390 × 844 alanda küçük ekran açıklaması.
- Ek testte 640 × 540 ve zorlanmış **180 px** yarıçapta kontrollerin çembere taşmaması; konturun gerçekten transparan çizilmesi. **1.25 devicePixelRatio** ile merkez/piksel ölçüsü; gerçek ölçü değişmeden gelen resize olayının oyunu yanlışlıkla bitirmemesi.
- Coalesced API'si kaldırılmış ortamda ana pointer olaylarına dönüş, klavyeyle Temizle/Tamamla, doğrudan HTML açılışındaki başlatma açıklaması.
- Windows dosyalarının CRLF satır sonları ve gerçek cmd.exe akışı. Başlatma testinde yalnız test sürecinin rastgele yerel portu ve geçici SQLite/JSON dosyaları kullanıldı.

## Görsel inceleme ve düzeltmeler

Chrome masaüstü onay/çizim, dar ekran açıklaması ve en küçük desteklenen görünümün 180 px hedefi görsel olarak incelendi. Merkez korunuyor, çizgi belirgin, referans çember soluk, kontroller erişilebilir. Küçük yükseklikte talimatın ikinci satırı gizlenerek en büyük çemberle görsel çakışma önlendi.

İlk dar ekran kontrolündeki test zamanlaması hatası düzeltildi: boyut değişimi sonrası açıklamanın görünmesi bekleniyor. Kesirli piksel oranında gereksiz resize'ın oyunu bitirmemesi için oyun başlangıcındaki oran ayrı saklandı ve sınır testi eklendi.

## Bilinen sınırlar ve izlenecek bulgu

**WebKit zaman bulgusu:** İlk Firefox-sonrası WebKit koşusunda bir kayıt, sunucunun işaretçi zamanı denetiminde reddedildi. Sonraki altı WebKit tekrarı, son dört motorluk tam koşu dahil geçti; ilk hatanın nedeni kesinleştirilemedi. Zaman denetimi gevşetilmedi ve ham zamanlar değiştirilmedi. Böyle bir hata kaydı RAM'de bekletir; kullanıcı yeniden deneyebilir veya JSON indirebilir. WebKit için bu bulgu izlenmelidir.

WebKit gerçek macOS/iOS Safari testi değildir. Fiziksel fareyle örnekleme sıklığı/çok hızlı kıvrım pilotu, gerçek OS odağı, güç kesintisi, bfcache ve uzun süre arka plan davranışı sınanmadı. Playwright'ın ürettiği sentetik fare olaylarının aralıkları insanın veya donanımın örnekleme kalitesi ölçümü değildir. Coalesced desteği ve gerçek olay boşlukları motor sonuç JSON'larında raporlandı; 20 Hz bir zamanlayıcı hedefidir, sürekli garanti değildir.

Kaydedilmemiş açık oyun RAM'dedir. Ani kapanmada veri kaybı olabilir; oyun ortası kalıcı akış/otomatik kurtarma henüz yoktur. Başka bir sunucu süreciyle aynı dosyayı paylaşma ayrıca test edilmedi. Katılımcı deneyi, insan kullanılabilirliği, model eğitimi, kimlik doğrulama başarısı veya yeterli oyun sayısı ölçülmedi. Diğer oyunların testleri bu değişiklikte tekrarlanmadı; kaynakları/verileri değiştirilmedi.

İlk sandbox koşusunda localhost bağlantısı ve atomik dosya adlandırması engellendi. Başarılı depo/HTTP/tarayıcı sonuçları yalnız yerel test erişimiyle çalıştırılan koşulara aittir.

## Komutlar ve çıktılar

Komutlar ve ortam yolları [README.md](./README.md) içinde. Temel komut `node --test oyunlar/sekil-ciz/tests/core.test.cjs`; diğerleri `tests/browser.test.cjs`, `tests/edgecases.test.cjs`, `tests/cmd.test.cjs`.

- `test-artifacts/chrome-results.json`, `edge-results.json`, `firefox-results.json`, `webkit-results.json`: son motor sonuçları.
- `test-artifacts/edgecase-results.json`: ek dört sınır senaryosu.
- `test-artifacts/<motor>-welcome.png`, `<motor>-drawing.png`, `<motor>-saved.png`, `<motor>-small.png`: tarayıcı görüntüleri.
- `test-artifacts/chrome-minimum-target.png`: en küçük desteklenen görünüm / en büyük çember.

Eski `*-failure.png` varsa ilk başarısız koşunun teşhis çıktısıdır; güncel geçiş sonucu değildir. Başarılı koşuların test veritabanları işlem sonunda kapatılıp test klasörleri temizlendi.
