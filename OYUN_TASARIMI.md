# Şekil-Çiz — oyun tasarımı

Son güncelleme: **3 Kasım 2026**. Uygulama: **v1.1.0-demo**.

Kullanıcının kodlama talebiyle aşağıdaki başlangıç önerileri ilk sürümde uygulandı. Sayısal aralıklar ve kontrol seçimleri değiştirilebilir uygulama varsayımlarıdır; deney protokolü onayı değildir. Güncel çalıştırma/kayıt davranışı [README.md](./README.md), gerçekleşen kontroller [TEST_RAPORU.md](./TEST_RAPORU.md) içindedir.

## Demo farkı — 3 Kasım 2026

Oyun seçimi aşamasında gerçek zamanlı deneme ve profillendirmeye uygunluk değerlendirmesi amaçlanır. Kişi başına 80 tamamlanmış tur; ilk 10 tamamlanmadan kalıcı kayıt yok; 10’da ilk on birlikte, sonrasında her tur ayrı kayıt. Yarım/kesintili turlar sayılmaz ve kaydedilmez. 80’den sonra teşekkür ve sonraki kullanıcıya geçiş vardır. Çizim mekaniği ve ham örnekleme yöntemi korunur. Bu sohbet yalnız bu demoda yürütülür; orijinalin gelecekte geliştirilmesine yasak konmamıştır.

## 1. Kullanıcının belirlediği gereksinimler

- Oyunun adı **Şekil-Çiz**.
- Kullanıcıdan, kendisine taslağı verilen çemberi çizmesi beklenir.
- Çember merkezi sabittir ve **ekranın ortasındadır**.
- Yarıçap her oyunda rastgele seçilir; seçim belirli bir alt–üst aralıkta kalır. Sayısal sınırlar henüz kullanıcı tarafından belirlenmedi.
- Taslak, gönderilen örneğin daha transparan bir karşılığı gibi olmalı; görsel dosyası kullanılmadan yeniden oluşturulmalı.
- İlk çalışır sürüm veri toplamayı içermeli. Her oyunun gerçek yarıçapı kaydedilmeli.
- Kayıt, kullanıcının hareketlerini, beklemelerini ve girdilerini zamanlaması korunarak sonradan yeniden kurmaya yetecek ayrıntıda olmalı. Simülatör geliştirilmesi istenmedi.
- Oyun ve veri yöntemi önce tasarlandı. Kullanıcı, kriterlerini karşılayan veri toplama yönteminin eklenmesini istedi: zaman damgalı hareket olayları, erişilebilen birleştirilmiş ara örnekler ve yardımcı 20 Hz durum kaydı kabul edildi ve kodlama talebiyle uygulandı. Ayrıntılar [VERI_TOPLAMA_TASARIMI.md](./VERI_TOPLAMA_TASARIMI.md) içindedir. Sayısal geometri ve oynanış seçimleri bu sürümün uygulama varsayımlarıdır.

## 2. Önerilen ekran ve geometri

İlk sürüm için masaüstü tarayıcı ve fare önerilir. Dokunma/kalem desteği ayrıca kararlaştırılacak; farklı giriş türleri sessizce aynı ölçüm gibi birleştirilmeyecek.

Çizim yüzeyi tarayıcının görünen içerik alanını kaplar. Merkez `cx = viewport_width_css / 2`, `cy = viewport_height_css / 2` olur. Burada ekran, tarayıcının görünen içerik alanıdır; işletim sistemi görev çubuğu dahil fiziksel monitör alanı değildir. Başlık veya alt kontroller merkezin yerini kaydırmaz; kontroller üst/alt kenarlarda bir katman olarak yer alır. Tam ekran zorunluluğu önerilmemiştir.

Taslak `Canvas 2D` ile `arc(cx, cy, radius, 0, 2 * Math.PI)` kullanılarak çizilir. İçi boştur; açık zeminde siyah/gri kontur, başlangıç önerisi **%18 opaklık** ve **3 CSS px** kalınlıktır. Kullanıcının çizgisi daha belirgin, sabit kalınlıklı farklı bir renkte gösterilir. Taslak ve kullanıcı çizgisi ayrı çizim katmanlarıdır. Referans PNG kopyalanmaz veya dönüştürülmez.

Başlangıç için **80–180 CSS px**, iki sınır dahil eşit olasılıklı tam sayı yarıçap önerilir. Bu yalnız ilk deneme değeridir; kullanıcı onayı ve kullanılabilirlik denemesi gerektirir. Her oyun başında yeniden seçim yapılır; aynı değerin ardışık gelmesi mümkündür. Oyun sırasında yarıçap değişmez.

Bu aralık için en az **640 × 540 CSS px** görünüm önerilir. Çember ve kontrollerin sığması uygulamada ayrıca doğrulanır. Küçük ekranda yarıçapı sessizce değiştirmek yerine uygun görünüm istenir. Bu boyutlar deney kararı değildir; farklı cihaz kapsamı seçilirse birlikte revize edilir.

Bir oyun devam ederken pencere boyutu/ölçeği değişirse oyun kesintili olarak sonlandırılır ve yarım kayıt kalıcı depoya yazılmaz; tamamlanmış önceki RAM turları korunur. Yeni merkez ve ölçülerle aynı tur numarası tekrar açılır. Devam eden çizimin ortasında taslak taşınmaz veya yeniden ölçeklenmez.

## 3. Önerilen oynanış

1. Kullanıcı veri toplama açıklamasını görür ve katılmayı seçer.
2. Yeni çember görünür, girişe hazır olur ve oyun kaydı başlar. İlk hareket öncesindeki bekleme de süreye dahildir.
3. Kullanıcı çember üzerinde istediği yerden başlar. Saat yönü veya ters yön serbesttir; başlangıç işaretiyle tek yöne zorlanmaz.
4. Sol fare tuşuna basılıyken çizgi oluşur. Bırakma yalnız mevcut çizgi parçasını bitirir; oyunu bitirmez. Birden fazla basma–bırakma ile çizmek mümkündür; parçalar havadan birbirine bağlanmaz.
5. **Temizle** görünen kullanıcı çizgisini siler; aynı hedef ve aynı oyun devam eder. Eski çizim, silme işlemi ve yeniden deneme zamanları ham kayıtta korunur.
6. **Tamamla**, en az bir çizgi varken ve fare çizim için basılı değilken oyunu bitirir. Gönderim zamanı oyun sonudur. Son çizim bırakması ayrıca belirlenebilir; sonraki düşünme/butona yönelme süresi çizim süresine karıştırılmaz.
7. İlk 9 tur RAM’de tutulduktan, 10. turdan itibaren kalıcı kayıt başarıyla saklandıktan sonra **Sonraki şekil** sunulur. 80. turda teşekkür ve sonraki kullanıcıya geçiş gösterilir. Bu bekleme biten oyunun süresine eklenmez.

Kontroller üzerindeki tıklamalar çizgi oluşturmaz. Çizim serbesttir: hedefe mıknatıslanma, çembere otomatik düzeltme, çizgi yumuşatma veya eksik yayı otomatik kapatma önerilmez. Yakın örnekleri düz parçalarla birleştiren, sabit kalınlıklı çizim kullanılır. Böylece ekrandaki iz ile kaydedilen giriş arasındaki ilişki açık kalır.

İlk sürümde süre baskısı, canlı başarı puanı ve otomatik geometrik geçme eşiği önerilmez. Çembere uzaklık, kapanma hatası ve kapsanan açı sonradan hesaplanabilir. Bu değerlerin kimliği ayırt etme gücü henüz ölçülmedi. Kullanıcı isterse tamamlanma kuralı ayrıca tasarlanır.

Odak kaybı, sekmenin gizlenmesi, `pointercancel` veya beklenmeyen işaretçi yakalama kaybı etkin çizgi parçasını kapatır. Mevcut çizgi korunur; kesinti üzerinden hayalî çizgi eklenmez. Geri dönüldüğünde yeni çizgi için yeni bir basma gerekir. Kesintinin başlangıcı ve dönüş zamanı kaydedilir.

## 4. İlk sürümde uygulanan seçimler

| Konu | İlk sürümdeki değer | Durum |
| --- | --- | --- |
| Giriş | Masaüstü ve fare | Uygulandı; cihaz kapsamı genişletilebilir |
| Yarıçap | 80–180 CSS px, eşit olasılıklı tam sayı | Uygulama varsayımı |
| Referans kontur | %18 opaklık, 3 CSS px | Uygulama varsayımı |
| Başlangıç ve yön | Serbest | Uygulandı |
| Çizgi sayısı | Birden fazla çizgi parçasına izin | Uygulandı |
| Düzeltme | Temizle; önceki giriş kaydı korunur | Uygulandı |
| Bitiş | Elle Tamamla | Uygulandı |
| Veri toplama | Hareket olayları + erişilebilir ara örnekler + 20 Hz durum kaydı; geometri ve tüm oyun işlemleri zamanlarıyla korunur | Kabul edilen yöntem uygulandı |
| Oyun sayısı / kalıcı kayıt eşiği | 80 tamamlanmış tur; 10. turda ilk on birlikte, sonra tek tek | Kullanıcının demo talebi; araştırma deney protokolü değil |

Bu oyun için yeni bir özgünlük iddiası, tasarım puanı, grup onayı veya Düğümleri Aç'ın yerine nihai araştırma oyunu seçildiği sonucu kaydedilmemiştir.
