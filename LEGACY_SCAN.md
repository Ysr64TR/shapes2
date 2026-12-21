# Modern Web Guidance denetimi — demo

Tarih: **14 Kasım 2026**. Oynanış/kayıt sürümü: **1.1.0-demo**. Başlangıç kopyası: `../../modern-web-audit/2026-11-14/baseline/oyunlar/sekil-ciz - demo/`.

## Gerçek tarama ve kapsam kontrolü

Modern Web Guidance **1.0.0** CLI ile `legacy-scan 'oyunlar/sekil-ciz - demo' --json --include-docs-and-tests` çalıştırıldı. Önce ve sonra **0 / 0 bulgu**, **35 etkin kural / 33 rehber** sonucu alındı. Demo dizinleri varsayılan kapsam dışında kalabildiğinden **`--include-docs-and-tests` açıkça kullanıldı**.

CLI JSON'u taranan dosya sayısını listelemiyor. Boş hedefi temiz sonuç saymamak için, mevcut ve boyutu sıfırdan büyük **21 dosya** ayrıca mutlak yollarıyla tek tek aynı CLI'ye verildi: **11 üretim**, **5 test**, **5 Markdown belge**. Hepsi 0 bulgu döndürdü. Bu yollar ve dosya boyutları `01b-explicit-file-scans-before.json` içindedir; üretim ve belge/test sonuçları `kind` alanıyla ayrılır. Değişen `index.html` sonrasında açık dosya yoluyla da tekrar tarandı ve 0 sonuç verdi. SQLite/veri/PNG dosyaları bu kaynak taramasının girdisi yapılmadı.

Tarama yalnız deterministik kuralları bulunan rehberleri, yaklaşık **kataloğun %20'sini**, kapsar. Sonuç bütün web özelliklerinin, erişilebilirliğin veya cihazların doğrulandığı anlamına gelmez. Statik bulgu çıkmadığından `keepWhen` / `dropWhen` ile elenecek yanlış pozitif veya açık bırakılan legacy bulgusu yoktur.

Ham önce/sonra, açık dosya taramaları, arama ve tam rehber kayıtları `../../modern-web-audit/2026-11-14/sekil-ciz-demo/` altındadır. CLI yolu ve kurulum bilgisi `../../modern-web-audit/2026-11-14/tooling/README.md` içindedir.

Proje kökünden tekrarlama:

```powershell
$mwgCli = 'C:/codex/tübitak proje/modern-web-audit/2026-11-14/tooling/cache/pnpm/dlx/e5f15cd8dfb04a8d6e9df8fe7a469de6/mwgv896m-cnc/node_modules/modern-web-guidance/skills/modern-web-guidance/modern-web.mjs'
node $mwgCli legacy-scan 'oyunlar/sekil-ciz - demo' --json --include-docs-and-tests
node $mwgCli search 'label canvas controls' --skill-version 2026_11_09-5bcc021b
node $mwgCli retrieve 'accessibility,forms,html'
```

Bu CLI yolu denetim sırasında indirilen araca aittir; oyunun çalışma zamanı bağımlılığı değildir. Rehberlerin tam içerikleri bu oturumda okunmuş önceki `accessibility`, `forms`, `html` içerikleriyle birebir aynı olduğu doğrulanarak yeniden alındı. Canvas Origin Trial/canvas-html açılmadı.

## Uygulanan tek düzeltme

`index.html` içindeki onay kutusunu saran `label` öğesine **`for="consent-checkbox"`** eklendi. Örtük ilişki açık `for`/`id` ilişkisiyle desteklendi. Görünür metin, tıklama alanı, onay koşulları ve katılımcı adımları aynı kaldı. `accessibility` rehberinin dayanağı: “Explicitly associate `<label>` with its control via `for`/`id`”. `forms` aynı gereği destekler; `html` ek kod değişikliği gerektirmedi.

## Korunan sözleşme

- Canvas geometrisi/merkezi/yarıçapı, serbest çizim ve manuel bitiş; kendi zaman damgalı pointermove/coalesced örnekleri, ana olay fallback'i, basma/bırakma/iptal/kontrol/kesinti ve yardımcı 20 Hz korunur. Hareket kaydı rAF/throttle/debounce'a indirgenmedi; Temizle geçmişi silmez.
- **80 tamamlanmış tur**, **ilk 9 RAM**, **10. turda ilk on birlikte**, **11–80 tek tek kayıt**; yarım turun sayılmaması/saklanmaması ve aynı numarayla tekrarı, eşik altı oturumun indeks tüketmemesi, 80'de teşekkür/sonraki kullanıcı akışı korunur.
- Demo portu **4176**, kimliği `sekil-ciz-demo`, ayrı depolama ve mevcut veri dosyası korunur. JS/CSS/recorder/engine/config/server/store/doğrulama/şema/test/CMD kaynakları değiştirilmedi. Yeni bağımlılık eklenmedi.
- Giriş türü, klavye eşlemesi, katılımcı yükü ve ölçülen fiziksel davranış kanalını değiştirecek genel rehber önerileri uygulanmadı. Bu bakım yeni deney protokolü, model veya oyun seçimi değildir.

## Doğrulama

- `node --test "oyunlar/sekil-ciz - demo/tests/core.test.cjs"`: **17/17 geçti**. Mevcut testler ayrı OS geçici SQLite dosyaları ve rastgele localhost portu kullandı. Gerçek demo veritabanı test için açılmadı/yazılmadı. İlk 10 eşiği, atomik grup/geri alma, 11–80, 81'in reddi ve tekrar gönderim kapsam dahilindedir.
- Dokuz kök JS/CJS dosyasında `node --check`: **geçti**. Core/syntax günlükleri denetim klasöründe `legacy-2026-11-14-*` adlarıyladır.
- Önce/sonra gerçek include-docs-and-tests taraması: **0 / 0**; açık dosya kapsamı ve değişen dosya kontrolü yukarıdadır.
- Kaynak dondurulduktan sonra High bağımsız QA'da **34/34 tarayıcı senaryosu** (Chrome 80 + 10 tur; diğer üç motor 20'şer tur), **4/4 motor etiket/Space ve başlat/bitir kontrolü** geçti. Eşik altında yeni veritabanı oluşmadı; gerçek demo SQLite SHA-256 değeri başlangıçla aynı kaldı. High bağlam incelemesinde mekanik/veri/80–10 sözleşmesi sapması bulunmadı. Ham QA ve bağlam kayıtları denetim klasöründedir.

Fiziksel fare/katılımcı pilotu ve ekran okuyucu testi yapılmadı; WebKit gerçek Safari testi değildir. İlk 10 tur RAM'dedir; ani kapanma sınırı ve 64 MiB ilk grup sınırı bu bakımda değişmedi. Tarayıcının sağlamadığı fiziksel ara hareketler veya sürekli tam 20 Hz vaat edilmez. Kimlik doğrulama/model başarısı ölçülmedi.
