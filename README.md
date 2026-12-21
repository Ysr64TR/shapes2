# Şekil-Çiz — Vercel + Supabase sürümü

Bu proje, tarayıcıda çalışan fare tabanlı çember çizme oyunudur. Fare işaretçi olayları, erişilebilen coalesced hareket örnekleri, çizim işlemleri ve 20 Hz durum örnekleri kaydedilir. Oyun motoru ve veri toplama mantığı kaynak projedeki sürümle korunmuştur.

## Hızlı kurulum

1. `supabase-config.js` dosyasına Supabase Project URL ve `sb_publishable_...` publishable key'i girin.
2. Supabase SQL Editor'de `SUPABASE_SETUP.sql` dosyasının tamamını çalıştırın.
3. Proje dosyalarını GitHub deposunun kök dizinine yükleyin; `index.html` kökte bulunmalıdır.
4. Vercel'de GitHub deposunu **Other** framework olarak içe aktarın. Build Command ve Install Command boş; Output Directory `.` olsun.
5. Deploy tamamlandığında `.vercel.app` adresini açın.

Ayrıntılı adımlar ve tablo açıklamaları: [VERCEL_SUPABASE_KURULUM.md](./VERCEL_SUPABASE_KURULUM.md).

## Veri akışı

- Katılımcı 3–24 karakterlik kullanıcı adı girer. İsim küçük harfe dönüştürülür; yalnız `a-z`, `0-9`, `_` ve `-` kabul edilir.
- Her katılımcı oturumu UUID ile ayrılır. Aynı kullanıcı adı birden fazla oturumda kullanılabilir.
- İlk 9 tamamlanmış tur bellekte tutulur. 10. tur tamamlanınca ilk 10 tur birlikte kaydedilir. Sonraki turlar tamamlandıkça ayrı ayrı kaydedilir.
- Kullanıcı başına oturumda 80 tamamlanmış tur sınırı vardır.
- `shape_events` ve `shape_samples` tablolarında her kayıt ayrı satırdır; orijinal satır alanları JSONB olarak korunur.

## Supabase tabloları

`shape_users`, `shape_sessions`, `shape_games`, `shape_events`, `shape_samples`. Tek transaction içinde kayıt için `save_shape_games` RPC fonksiyonu kullanılır.

## Güvenlik notu

İstek doğrultusunda RLS kapalıdır ve anon role tablo izinleri verilmiştir. Bu nedenle bu proje herkese açık, güvenilmeyen istemcilerden gelen yazmaları doğrulayan bir kimlik sistemi değildir. Kullanıcı adı yalnızca katılımcı etiketi olarak kullanılır; kimlik doğrulaması sağlamaz. Publishable key tarayıcıda görünür; service-role/secret key kesinlikle kullanılmamalıdır.

## Dosyalar

- `index.html`, `style.css`: arayüz
- `game.js`: oyun yaşam döngüsü ve Supabase kayıt çağrısı
- `engine.js`: çizim motoru
- `recorder.js`: ayrıntılı fare ve durum kaydı
- `config.js`: oyun sabitleri
- `supabase-config.js`: Project URL ve publishable key'in girileceği dosya
- `supabase.js`: Supabase istemcisini başlatır
- `SUPABASE_SETUP.sql`: tablolar, indeksler, izinler ve RPC fonksiyonu
- `vercel.json`: statik Vercel dağıtım başlıkları

`server.cjs`, `store.cjs` ve `.cmd` dosyaları kaynak paketteki eski yerel SQLite sürümünden kalmıştır; Vercel dağıtımı bunları kullanmaz.
