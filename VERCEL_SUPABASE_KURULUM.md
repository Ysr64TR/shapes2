# Vercel + Supabase kurulumu

## 1. Supabase anahtarlarını yerleştirme

`supabase-config.js` dosyasını açın ve şu iki alanı değiştirin:

- `url`: Supabase projesinin Project URL değeri (`https://....supabase.co`).
- `publishableKey`: Project API Keys bölümündeki `sb_publishable_...` anahtarı.

`service_role`, `secret` veya `sb_secret_...` anahtarını tarayıcıya kesinlikle koymayın. Publishable key tarayıcıda kullanılmak üzere tasarlanmıştır.

## 2. Veritabanını hazırlama

Supabase Dashboard → SQL Editor → New query bölümünü açın. Projedeki `SUPABASE_SETUP.sql` dosyasının tamamını yapıştırıp Run'a basın. SQL; `shape_users`, `shape_sessions`, `shape_games`, `shape_events`, `shape_samples` tablolarını ve `save_shape_games` RPC fonksiyonunu oluşturur. RLS beş tabloda da kapalıdır.

## 3. GitHub ve Vercel

1. ZIP'i ayıklayın. En kolay yöntem, `sekil-ciz - demo` klasörünün içindeki tüm dosyaları GitHub deposunun köküne yüklemektir; `index.html` kök dizinde olmalıdır. Klasörü olduğu gibi alt klasör olarak yüklerseniz Vercel Project Settings → Build and Deployment → Root Directory alanında `sekil-ciz - demo` klasörünü seçin.
2. `supabase-config.js` içine Project URL ve publishable key'i girin.
3. Değişiklikleri GitHub'a gönderin.
4. Vercel → Add New → Project ile GitHub deposunu içe aktarın. Framework Preset: **Other**; Build Command boş; Output Directory `.`; Install Command boş bırakılabilir. Deploy edin.
5. Oluşan `https://....vercel.app` adresini açın.

## 4. Kayıt düzeni

Katılımcı 3–24 karakterlik kullanıcı adı girer (küçük harfe çevrilir; harf, rakam, `_`, `-`). İlk 9 tamamlanmış tur yalnız sayfa belleğinde bekler. 10. tur tamamlanınca ilk 10 tur tek RPC isteğiyle kaydedilir. Sonraki her tamamlanan tur ayrı RPC çağrısıyla kaydedilir. Her kullanıcı oturumu UUID ile ayrılır; aynı kullanıcı adıyla birden fazla oturum açılabilir. 80 tur sınırı ve mevcut olay/durum örnekleme mantığı korunur.

Tabloların ilişkisi: `shape_users` → `shape_sessions` → `shape_games` → `shape_events` / `shape_samples`. Olay ve örneklerin bütün özgün alanları JSONB sütunlarında saklanır; her olay ve her örnek ayrı satırdır.

## 5. Önemli güvenlik uyarısı

İsteğiniz doğrultusunda RLS kapalıdır. Bu nedenle publishable key'i ve RPC adresini bilen herkes, istemci üzerinden veritabanına yazabilir; ayrıca tablolara doğrudan SELECT/INSERT/UPDATE/DELETE izinleri de verilmiştir. Bu kurulum herkese açık katılımcı toplama demosu için çalışır ancak kötüye kullanım, sahte kayıt veya veri silinmesine karşı güvenli değildir. RLS kapalı kalacaksa Supabase projesini yalnız bu deney için kullanın ve hassas veri toplamayın. Kullanıcı adı kimlik doğrulaması değildir; katılımcı kendisine ait olmayan bir kullanıcı adını da girebilir.

## 6. Test

İlk denemede benzersiz bir kullanıcı adı girin, 10 turu tamamlayın ve Supabase Table Editor'da `shape_users`, `shape_sessions`, `shape_games`, `shape_events`, `shape_samples` tablolarını kontrol edin. `shape_games.game_index` değerleri 0–9 olur. Sonraki tur 10 indeksli kayıt oluşturur. Aynı kullanıcı adı yeni oturumda tekrar kullanılabilir.
