# Munzur Kampüs — Pilot Demo

Dijital kampüs rehberi: harita ve kat planları, arama, akademisyen rehberi, duyurular, yeni öğrenci listesi ve öğrenci ↔ akademisyen etkileşimi.

## Çalıştırma
Kurulum gerekmez. `index.html` (tanıtım sayfası) ya da doğrudan `kampus-demo.html` dosyasını Chrome/Edge ile açın.
İnternet bağlantısı yalnızca yazı tipi ve ikonlar (Google Fonts, Font Awesome) için gerekir.

## Demo hesaplar (sahte UBYS)
| Rol | Kullanıcı adı | Şifre |
|---|---|---|
| Öğrenci (Ahmet Yılmaz) | `ogrenci` | `1234` |
| Akademisyen (danışman) | `ayse.kaya` | `1234` |
| Diğer akademisyenler | e-posta adının `@` öncesi (ör. `mehmet.demir`) | `1234` |

Giriş sayfasında tek tıkla giriş kartları da var.

## İki pencereli sunum senaryosu
1. Aynı tarayıcıda **iki normal pencere** açın (gizli pencere senkron olmaz).
2. Sol pencere: öğrenci olarak girin. Sağ pencere: `ayse.kaya` olarak girin.
3. Sağda durumu "Derste" yapın, not yazın → solda Akademisyenler sayfası anında değişir.
4. Solda Ayşe Kaya → "Görüşme talep et" → sağda zil 🔔 artar.
5. Sağda "Başka saat öner" → solda bildirim gelir, "Yeni saati kabul et".
6. Sağda fakülte duyurusu yayınlayın → solda bildirim + Duyurular sayfası.
7. Alt bilgideki "Demo verisini sıfırla" ile başa dönün.

## Dosya yapısı
```
kampus-demo.html   → uygulama iskeleti + kampüs SVG haritası
css/style.css      → tüm stiller
js/data.js         → başlangıç verisi: binalar, 49 oda, kat planı geometrisi, 10 akademisyen, duyurular, checklist, ders programı, hesaplar
js/api.js          → sahte backend (localStorage + yetki kontrolleri). FastAPI'ye geçişte yalnızca bu dosya değişir.
js/app.js          → sayfalar, yönlendirme (#/harita?oda=MF-1-C104 gibi paylaşılabilir linkler), arama, bildirimler
```

## Kapsam dışı (bu sürüm)
Gerçek backend/veritabanı, gerçek UBYS, yapay zeka asistanı, mobil uygulama, e-posta/push bildirimi.

## Haritalar nasıl çalışıyor
- **Kampüs:** `assets/kampus-harita.jpg` görselinin üstüne şeffaf SVG bina alanları çizilir (`js/data.js` → `buildings[].poly`, `campusPassive`). Koordinatlar görselin piksel koordinatlarıdır (1024 x 627). Rota, `roads` yol ağı üzerinde en kısa yol olarak hesaplanır.
- **Mühendislik katları:** `docs/krokiler/` içindeki 4 kat krokisinden çizildi. Dört katın düzeni aynı olduğu için tek geometri her kata uygulanır: D-x01…D-x10 derslikleri, 27 ofis (temsili numara: Z-01, 1-18 …), WC, merdiven, asansör, girişler.
- Kaynak dosyalar `docs/` klasöründe durur, sitede görünmez.

## Yapılacaklar
- Ofislerin gerçek numaralarını ve hangi hocanın hangi ofiste oturduğunu `js/data.js` içine yaz (şu an temsili).
- Yemekhane, Öğrenci İşleri ve Kütüphane krokilerini ekle.
- Gerçek kurumsal renk kodlarını `css/style.css` başındaki `:root` değişkenlerine yaz.
- Ücretsiz bir statik hostta (Netlify / Vercel / GitHub Pages) yayınla.
