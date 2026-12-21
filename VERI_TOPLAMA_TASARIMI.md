# Şekil-Çiz — veri toplama tasarımı

Son güncelleme: **3 Kasım 2026**. Durum: **kabul edilen yöntem v1.0.0'da uygulandı**. JSON/SQL şema sürümü: **1**. Alan sözleşmesi ve depolama/oturum politikasının ilk uygulaması aşağıdadır; doğrulama sonuçları [TEST_RAPORU.md](./TEST_RAPORU.md) içindedir.

Kullanıcı, önerilen yöntemin hareketlerini özgün zamanlamasıyla yeniden kurma kriterlerini karşılaması koşuluyla yöntemin eklenmesini istedi; ardından oyunun kodlanmasını istedi. Yöntem, aşağıdaki doğruluk sınırı içinde ilk sürüme eklendi. Sayısal yarıçap sınırları, çizim/bitiş kontrolleri ve oturum/depolama varsayımları geliştirme sırasında seçildi; bunlar ayrı bir deney protokolü onayı değildir.

## Güncel demo politikası — 3 Kasım 2026

Bu kopya oyun seçimi sırasında gerçek zamanlı deneme/profillendirmeye uygunluk değerlendirmesi içindir. Kullanıcı kişi başına 80 tur ve 10 tamamlanmış tur kayıt eşiği istedi. Ham olay/durum alanları ve kabul edilen örnekleme yöntemi değişmedi. Aşağıdaki depolama/oturum politikası demo için güncellendi.

## 1. Amaç ve doğruluk sınırı

Kullanıcının talebi, kayıttan çizimin hangi zamanda nerede olduğunu, tuşun ne zaman basılı kaldığını, duraklamaları, yön değişimlerini ve yeniden denemeleri sonradan yeniden kurabilmektir. Her oyunun yarıçapı da saklanır. Hızın hazır bir alan olması gerekmez; zamanlı konumlardan türetilebilir.

Kabul edilen sözleşme, **uygulamanın tarayıcıdan gözleyip işlediği girdileri ve bütün oyun durum değişikliklerini korumaktır**. Tarayıcı/cihazın hiç sağlamadığı fiziksel ara hareketlerin birebir kaydı veya matematiksel olarak sürekli anlık hızın tam ölçümü garanti edilemez. Örnekler arasındaki yeniden kurma enterpolasyondur; gözlenmiş veri diye sunulmaz. Gerçek örnek aralıkları ve gözlenemeyen kesintiler açık kalır.

| Kullanıcının kriteri | Kabul edilen yöntemde karşılığı |
| --- | --- |
| Her oyunun yarıçapı | Gerçekte gösterilen yarıçap, merkez ve ölçek bilgisi saklanır |
| Çizimin izlediği yol | Erişilebilen hareket örnekleri, ara noktalar ve çizime uygulanan konumlar saklanır |
| Hareketin ve beklemelerin özgün süresi | Her örneğin kendi zamanı, oyun başlangıcı/bitişi ve kesinti zamanları korunur |
| Hız değişimlerini sonradan hesaplama | Gerçek konum ve zaman farkları kullanılır; sabit 50 ms varsayımı yapılmaz |
| Bütün oyun girdilerinin yeniden kurulması | Basma/bırakma/iptal, varsa silme ve diğer kontrol işlemleri sıralarıyla korunur; silinen çizgi geçmişi kayıttan silinmez |

## 2. Kabul edilen örnekleme yöntemi

### Asıl kaynak: hareket ve eylem olayları

- Etkin oyun boyunca çizim yapılırken **ve fare tuşu bırakılmışken** sayfanın uygulamaya ulaştırdığı fare hareketleri tutulur; kontroller üzerindeki hareketler de kapsanır.
- İlk tercih `pointermove` ve destekleniyorsa `getCoalescedEvents()` içindeki örneklerdir. Tarayıcı birden fazla hareketi tek olayda birleştirebilir; bu yöntem erişilebilen ara noktaları ve kendi zamanlarını korur. Liste boşsa/yöntem yoksa ana olay kullanılır. Destek durumu oyun metaverisindedir.
- Birleştirilmiş liste kullanıldığında ana olay aynı hareketin ikinci kopyası olarak çizime/kayıt örneklerine eklenmez. Üst olayın kimliği ve geliş zamanı paket bilgisi olarak tutulur. Farklı gerçek olaylar sırf konumu/zamanı aynı diye silinmez.
- Hareket örnekleri çizimin `requestAnimationFrame` hızına veya bir zamanlayıcı aralığına indirgenmez. Oyun motoru çizgi oluştururken aynı kaydedilen örnekleri kullanır.
- `pointerdown`, `pointerup`, `pointercancel`, giriş/çıkış, yakalama değişiklikleri ve kullanılan tuşlar anında kaydedilir. `buttons` değişikliği ek bir tuşun basılmasını da görünür kılar; çizim yalnız sol tuş ve etkin çizgi durumuyla yapılır.
- **Temizle, Tamamla, oyunu terk etme ve kesinti** gibi oyun işlemleri de anlamı ve uygulandığı zamanla tutulur. Başarısız Tamamla girişimi gibi yok sayılan kontrol eylemi, kabul edilip edilmediği bilgisiyle ayırt edilir.
- `getPredictedEvents()` ile tahmin edilmiş konumlar kullanılmaz. `pointerrawupdate` ilk sürüm için gerekli değildir; ileride seçilirse iki hareket akışını çift kayda yol açacak şekilde birleştirmeden ayrı bir kaynak modu tanımlanır.

İlk sürüm için sabit 100/120/240 Hz garantisi verilmez. Kullanılan cihaz/tarayıcının ürettiği gerçek olay aralıkları ölçülür. API yeteneği, güvenli bağlam ve erişilen örnek sıklığı teknik pilotta kontrol edilir; daha seyrek kayıt üreten ortam gizlenmez.

### Yardımcı kaynak: 20 Hz durum örneği

Düğümleri Aç'a benzer biçimde **50 ms hedef aralıkla** durum örneği de alınır: gerçek örnek zamanı, son bilinen fare konumu, bilinen basılılık, etkin çizgi ve sayfa durumu. Başlangıç/bitişte de durum alınır. Bu kayıt, hareketsiz beklemeyi ve zamanlayıcı kesintilerini incelemeyi kolaylaştırır; hareket olaylarının yerine geçmez.

Durum örneği konumu yeni ölçmüş sayılmaz: `last_pointer_event_seq` ve `position_observed_t_ms` ile hangi gerçek olaydan geldiği belirtilir. Fare hiç gözlenmediyse veya sayfa dışındaki konumu bilinmiyorsa konum `null`, geçerlilik durumu açık olur. Önceki konum sayfa dışında güncel ölçümmüş gibi tekrarlanmaz. Kesinti sırasında bilinmeyen basılılık da zorla `false` diye fiziksel ölçüm olarak yazılmaz; motorun çizimi durdurması ayrı bir işlemdir.

## 3. Zaman sözleşmesi

- `game_origin_perf_ms`, hedefin görünür hale getirilip girişe açıldığı uygulama başlangıç anıdır. Ölçüt sürümlenir; ekranın fiziksel ışık verme anını ölçtüğü iddia edilmez.
- Hareket örneğinin zamanı `sample_t_ms = event.timeStamp - game_origin_perf_ms` olur. Birleştirilmiş her örneğin kendi `timeStamp` değeri alınır. Kuyruktaki eski olaylar yeni oyunun girdisi gibi işlenmez.
- Üst olayın uygulamaya geliş zamanı `received_t_ms = performance.now() - game_origin_perf_ms` olarak ayrıca tutulur. Oyun işlemlerinde `applied_t_ms`, durumun gerçekten değiştirildiği zamandır. Böylece hareket zamanı ile geç işlenme birbirine karıştırılmaz.
- Bütün bu zamanlar aynı sayfanın monoton saat kökenine bağlanır. Milisaniye kesirleri korunur; tam sayıya yuvarlanmaz veya `örnek_no * 50` ile üretilmez. Zaman çözünürlüğü tarayıcı tarafından sınırlanabilir.
- `seq` uygulamanın işleme sırasıdır. Birleştirilmiş eski örnekler nedeniyle `seq` ile bütün satırların örnek zamanı her zaman aynı sırada olmayabilir. Örneklerin kendi sırası, paket kimliği ve geliş/uygulama zamanları korunur; ham satırlar sonradan sırf zamana göre sıralanıp özgün işlem sırası kaybedilmez.
- Oyun başında `performance.timeOrigin`, `game_origin_perf_ms`, takvim başlangıcı ve saat dilimi ayrı saklanır. Takvim saati gün içi eşleştirme içindir; hareket süresi hesabı duvar saatine dayanmaz.
- Bitiş `Tamamla` işleminin uygulandığı andır. Son bırakma, son çizgi noktası, bitiş ve bitiş sonrası bekleme ayrı belirlenebilir. Kesinti süreleri zaman ekseninden silinmez.

## 4. Kaydedilecek bilgi grupları

Aşağıdaki bilgi grupları uygulanan kayıt yönteminin alan sözleşmesini tanımlar. SQL alan listeleri `validation.cjs` içindeki `EVENT_FIELDS` / `SAMPLE_FIELDS`, tablo kurulumu `store.cjs` içindedir. Bu bilgilerin tümünün model girdisi olarak kullanılacağı sonucu çıkarılmaz.

| Düzey | Kaydedilecek içerik | Gereklilik |
| --- | --- | --- |
| Kullanıcı/oturum | Takma kullanıcı kimliği/indeksi, oturum kimliği, oyun sırası | Kaydı ilişkilendirme; gerçek ad gerekmez |
| Oyun geometrisi | **Gerçekte gösterilen yarıçap**, alt/üst sınır, seçme kuralı, `center_x_css, center_y_css` | Aynı hedefi kurma; yalnız rastgele tohum yeterli sayılmaz |
| Ölçek ve çizim | Görünüm ve yüzey dikdörtgeni, CSS ölçüleri, canvas piksel ölçüleri, `devicePixelRatio`, koordinat dönüşümü, kontur/çizgi stilleri | Konumu ve görünür izi doğru ölçekte kurma |
| Sürüm/ölçüm | Şema, oyun, görev üretici ve çizim algoritması sürümü; kullanılan hareket kaynağı, coalesced desteği | Aynı kuralları uygulama ve kayıt kalitesini yorumlama |
| İşaretçi olayı | `seq, batch_id, batch_sample_index, kind, sample_t_ms, received_t_ms, pointer_id, pointer_type, button, buttons, client_x, client_y` | Zamanlı serbest/çizim yolu, basma ve bırakma |
| Çizime etkisi | `stroke_id`, çizim kabul durumu, varsa gerçek `draw_x, draw_y`, çizgiyi başlatma/ekleme/bitirme nedeni | Fare yolu ile gerçekten oluşan çizgiyi ayırma |
| Oyun işlemi | İşlem türü, `applied_t_ms`, bağlantılı olay `seq`, kabul/ret ve nedeni, etkilenen çizgi/temizleme nesli | Silme, gönderme ve iptalleri aynı sırayla uygulama |
| Durum örneği | Gerçek zaman, son gözlenen konum ve kaynağı, bilinen tuş durumu, etkin çizgi, odak/görünürlük | Bekleme ve kayıt kesintilerini ayırma |
| Bitiş/kalite | Bitiş nedeni, tamamlandı/kesintili durumu, son sıra/satır sayıları, sayfa dışı/kesinti aralıkları | Eksik kaydı eksiksizmiş gibi kullanmama |

`clientX/clientY` CSS pikselidir; fiziksel milimetre veya ekranın donanımsal pikseli diye adlandırılmaz. Oyun alanının sol üstü `(0,0)`, x sağa ve y aşağıdır. Tam görünüm yüzeyi kullanılırsa işaretçi ve çizim koordinatları çoğu olayda eşittir; farklılaştıklarında dönüşüm ve uygulanmış nokta korunur. Geometri/hız hesaplarında CSS birimi esastır; fiziksel hız iddiası kurulmaz.

İlk sürüm fareyle çizim içindir; basınç/eğim alanları yoktur. Sayfanın gözlediği desteklenmeyen işaretçi türleri kabul edilmedi bilgisiyle kayda girer, çizgi üretmez. Oyun açıkken klavye olayları da `key` türü, olay türü ve tuş/değiştirici bilgilerini içeren küçük `detail` alanıyla tutulur; yerel düğmelerin klavyeyle çalışması ve Escape kesintisi kaydedilir. Yeni giriş türü veya kullanıcı eylemi sonradan eklenirse çizime etkisi de şemaya eklenmelidir. Sistem genelindeki klavye/fare hareketleri kapsam dışıdır; yalnız oyun sayfasının gözleyebildiği girdiler söz konusudur.

## 5. Çizginin yeniden kurulmasını sağlayan kurallar

Bu bölüm v1.0.0'ın kayıt–çizim ilişkisidir. Çok parçalı çizim ve Temizle/Tamamla bu sürümde uygulama varsayımı olarak kullanılır. Bütün uygulanan çizgi değişiklikleri ve kontrol eylemleri zamanlarıyla kaydedilir; bu kontrollerin araştırma protokolü olarak onaylandığı varsayılmaz.

Her yeni kabul edilmiş basma yeni `stroke_id` başlatır. Basma noktası ilk köşedir; sonraki kabul edilmiş hareketler sırayla köşe ekler. Bırakmanın konumu son köşe olarak işlenir ve çizgi kapanır; başlangıç noktasına otomatik bağlanmaz. Sıfır hareketli tıklama bir nokta olarak gösterilebilir; bu kural ve nokta stili sürümde açık olur.

Her çizgi parçası kaydedilen noktalardan, kaydedilen sabit çizgi kalınlığı/uç/birleşim stiliyle kurulur. İlk öneri düz doğru parçaları, yuvarlak uç ve birleşimdir. Sadeleştirme, tahmin, yumuşatma, koordinat kırpma veya noktaları hedef çembere taşıma uygulanmaz. Yüzey dışındaki örnek gözlenmişse koordinatı korunur; yüzeyin görsel kırpma sınırı ayrıca bellidir. Gözlenmeyen aralık için köşe üretilmez.

**Temizle** görünür çizgileri kaldırır, olay satırlarını silmez. Ardından yeni çizgi kimlikleri kullanılır. Kesinti etkin çizgiyi kapatır; geri dönüşteki çizgi ayrı başlar. Bu nedenle son resimde görünmeyen denemeler de zaman çizelgesinden yeniden kurulabilir.

İki zaman çizgisi ayırt edilebilir: örnek zamanlarıyla kullanıcının gözlenen hareketi; paket geliş/uygulama zamanlarıyla uygulamanın girdiyi ne zaman aldığı/işlediği. Tam ekran görüntüsünün her monitörde aynı fiziksel karede gösterilmesini garanti etmek bu sözleşmenin kapsamı değildir. Gerekirse ileride gerçek çizim karelerine hangi olayların dahil edildiği ayrıca kaydedilebilir; mevcut talep için video veya kare kaydı önerilmez.

## 6. Hız ve diğer ölçülerin sonradan hesaplanması

Ardışık gerçek hareket örnekleri için:

`speed_css_px_per_s = hypot(x2 - x1, y2 - y1) / ((t2_ms - t1_ms) / 1000)`

Bu, iki ölçüm arasındaki ortalama hız tahminidir; örnek sıklığı arttıkça kısa süreli değişimler daha ayrıntılı gözlenebilir. Matematiksel sürekli anlık hız doğrudan ölçülmüş olmaz. `dt <= 0`, kayıp/odaksız aralıklar ve farklı çizgiler arasında hız/ivme hesaplanmaz; ayrı kalite kuralı uygulanır. Ham veri değiştirilmez; yeniden örnekleme/filtreleme analiz çıktısında sürümlenir.

Başlama gecikmesi, kalemi kaldırma, bekleme, çizim yönü, açısal hız, radyal sapma, kapanma hatası, temizleme ve yeniden çizim sayısı bu kayıttan türetilebilir. Bu özelliklerin kimliği ayırt etme başarısı henüz sınanmadı.

## 7. Uygulanan depolama ve oturum akışı

Yerel **Node.js 24+ → SQLite → salt okunur JSON dışa aktarımı** yaklaşımı, bu oyuna ait bağımsız sunucu ve `veri_tabani.sqlite` ile uygulandı. Adres `http://127.0.0.1:4176`; JSON aracı `JSON_AKTAR.cmd` / `json-aktar.cjs`. Mevcut Düğümleri Aç oyunları/verisi değiştirilmedi.

Tablolar `kullanicilar`, `oturumlar`, `oyunlar`, `olaylar`, `durum_ornekleri`dir. Sayısal örnekler ayrı satırlardır; yabancı anahtarlar, oyun kimliği ve `(game_id, seq)` benzersizliği korunur. `seq` olaylar ve durumlar için ortaktır; ham hareketin zamanı yerine işleme sırasını gösterir. Kullanıcı/oyun indeksleri 0, durum `sample_index` 1 ile başlar. Oyun geometrisi/süresi sayısal sütunlarda, sürümlü küçük metaveri/son özet JSON alanlarında tutulur. Olay/durum örnekleri JSON hücresine gömülmez.

**İlk 10 tamamlanmış tur RAM’de birikir; 10. turun bitişinde ilk on tek SQL işlemiyle birlikte saklanır.** Yeni dosya hazır geçici SQLite dosyasının atomik adlandırılmasıyla oluşturulur. 11–80. turlar bitişte tek tek saklanır; SQL hatası yeni kullanıcı/oturum, oyun ve örnekleri birlikte geri alır. Tekrar gönderimde aynı kimlik/içerik yeni satır oluşturmaz; farklı içerikle eski oyun değiştirilemez. İlk 9 turdan sonra sonraki tur açılabilir; eşik sağlandıktan sonra yazma onayı olmadan sonraki tur/kullanıcı açılamaz. Hata durumunda aynı kayıt RAM'de bekler, yeniden denenebilir veya ayrı JSON indirilebilir. JSON dışa aktarımı salt okunur SQLite işlemiyle tutarlı bir anlık görünüm alır; zaman hassasiyetini, sıraları, eksik değerleri ve silinmiş çizim geçmişini korur.

Kişi başına **80 tamamlanmış tur** sınırı ve **10 tur kalıcı kayıt eşiği** vardır. İlk 10’dan önce ayrılma/yenileme RAM verisini siler; kullanıcı indeksi tüketmez. 80. turdan sonra teşekkür ve sonraki kullanıcıya geçiş gösterilir. Katılım onayı yeni kullanıcı oturumudur; yenileme/yeniden açma tekrar onay ve yeni kullanıcı gerektirir. Kalıcı kullanıcı indeksi ilk saklama işleminde ayrılır. **Oturumu bitir** açık yarım turu kalıcı kayda almaz. Boyut/ölçek değişimi de yarım turu kaydetmeden durdurur; yeni geometriyle aynı tur numarası tekrar açılabilir. Yalnız tamamlanan turlar sayılır ve saklanır. Eşik sonrası önceden yazılmış tamamlanmış turlar korunur. Onaydan önce sayfa girdileri veya kalıcı oturum yazılmaz.

Oyun ortasında diske akış yapılmaz. Açık/bekleyen kayıtta çıkış uyarısı istenir; zorla kapanma/çökme durumunda gönderilmemiş RAM verisi kaybolabilir. Sunucu yeniden başlarsa istemci belirteci geçersiz olur; bekleyen oyun JSON indirilebilir, otomatik içe aktarım yoktur. İşlem başına 64 MiB istek ve 500.000 toplam olay/durum sınırı vardır; istemci 450.000 satırda turu kesintili durdurur. Demo yalnız tamamlanan turları sakladığından bu yarım tur sayılmaz ve kalıcı kayda girmez; arayüz bunu açıklar. İlk onlu grubun toplamı da 64 MiB istek sınırına tabidir; aşılırsa kayıt hatası ve bekleyen grubun JSON kurtarma akışı kullanılır.

## 8. Uygulama doğrulamaları

Aşağıdaki ilk sürüm kontrolleri kopyalanmış geçmiş kayıttır; güncel demo doğrulaması `TEST_RAPORU.md` üst bölümündedir. İlk oyunda kayıt ve yarım tur saklama iddiaları bu demo için geçerli değildir.

15 çekirdek/kayıt testi, dört motorda 36 tarayıcı senaryosu, ek dört Chrome sınır senaryosu ve gerçek Windows araç akışı uygulandı. Sonuçlar ve motor sürümleri test raporundadır. Aşağıdaki kapsamlar doğrulandı:

- Aynı zamanlı sentetik girdilerle motorun oluşturduğu çizgi köşelerinin kayda birebir girmesi; basma/bırakma uçları, çok parçalı çizim, sabit tutma ve Temizle öncesi geçmiş.
- Birleştirilmiş olayların ara noktaları/kendi zamanları, boş liste geri dönüşü, ana olayla çift kayıt oluşmaması, eşit zamanlar ve gecikmiş paketler.
- İlk bekleme, kısa basma–bırakma, son bırakma–Tamamla arası süre, bitiş sonrası durma; 20 Hz durum kaydının gerçek aralıkları ve bayat konum işaretleri.
- Oyun ortası odak/görünürlük/işaretçi kaybı ve boyut değişimi; kesintiye hayalî çizgi eklenmemesi.
- Kaydedilmiş geometri ve kabul edilmiş olaylardan bağımsız bir **test denetimiyle** son çizgi durumunun karşılaştırılması. Kullanıma açık simülatör geliştirmek gerekmez.
- Ayrı geçici test deposunda SQLite → JSON aktarımının bütün satır, zaman ve hassasiyetleri koruması; yazma hatası/tekrar gönderim ve mükerrer kaydın önlenmesi.
- Playwright'ın tarayıcı giriş yolu ile ürettiği sentetik fare olaylarında erişilen örnek aralıkları/kaynak modu raporlandı. **Fiziksel fareyle yüksek hız pilotu yapılmadı**; gerçek donanımın vermediği olaylar için kayıpsızlık iddiası kurulmaz.

WebKit'in ilk Firefox-sonrası koşusunda bir zaman doğrulama hatası görüldü; sonraki altı tekrar geçti, ilk hatanın nedeni kesinleştirilemedi. Zamanı uyumsuz kayıt sunucuda reddedilir, istemcide saklanıp yeniden denenebilir/JSON indirilebilir; sessizce düzeltilmez. Güncel bulgu ve son tam koşu için test raporuna bakın. WebKit gerçek Safari, simüle odak olayı gerçek işletim sistemi odağı testi değildir.

## 9. Teknik dayanaklar

3 Kasım 2026'da resmi kaynaklar incelendi. Aşağıdaki API özellikleri teknik dayanaktır. Olay tabanlı hareket kaydı + yardımcı 20 Hz yöntemi aynı gün kullanıcının son talebiyle kabul edildi; açık oynanış ve depolama seçimleri ilgili bölümlerde ayrıca belirtilir:

- [W3C Pointer Events — coalesced events](https://www.w3.org/TR/pointerevents3/#coalesced-events): birleştirilmiş hareketlerde erişilebilir ara örnekler ve kendi zaman sıraları. Yeteneğin her ortamda var olduğu varsayılmaz.
- [W3C High Resolution Time](https://www.w3.org/TR/hr-time-3/): monoton saat, zaman kökeni ve tarayıcının zaman çözünürlüğünü sınırlayabilmesi.
- [WHATWG DOM — Event.timeStamp](https://dom.spec.whatwg.org/#dom-event-timestamp): olayın zaman bilgisi; olayın işlenme zamanı ile aynı alan gibi kullanılmaması için dayanak.

Yerel karşılaştırma kaynağı: [Düğümleri Aç demo README](../düğüm-aç-demo/README.md) ve `recorder.js`. Bu demoda 50 ms hedefli durum örnekleri ve basma/bırakma anları vardır; bütün hareket olaylarını saklayan yeni yöntem henüz uygulanmamıştır.
