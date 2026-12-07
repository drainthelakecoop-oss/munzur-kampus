/* =====================================================================
   MUNZUR KAMPÜS — BAŞLANGIÇ (SEED) VERİSİ
   Şartname Bölüm 4.1. Bu dosya sadece okunur; değişen veri api.js
   üzerinden localStorage'daki "sahte backend"de tutulur.

   KOORDİNATLAR
   - Kampüs: assets/kampus-harita.jpg görselinin piksel koordinatları (1024 x 627).
   - Diğer binaların iç planı yoktur; rota bina girişinde biter.
   - Mühendislik katları: docs/krokiler/*.jpg fotoğraflarının 1400 px genişliğe
     küçültülmüş halinin piksel koordinatları (viewBox 295 25 690 710).
   ===================================================================== */
window.MK_DATA = (function () {

  /* ================= KAMPÜS HARİTASI ================= */
  const campus = { image: 'assets/kampus-harita.jpg', width: 1024, height: 627 };

  // Pilot kapsamdaki (etkileşimli) noktalar
  const buildings = {
    muhendislik: {
      id: 'muhendislik', name: 'Mühendislik ve Spor Bilimleri Fakültesi', short: 'Mühendislik Fak.',
      locationDesc: 'Batı uçta, Spor Salonu\'nun yanındaki mavi bina', color: '#3b82f6',
      poly: [[61, 428], [82, 400], [115, 378], [162, 423], [158, 470], [118, 500], [62, 458]],
      label: [112, 438], door: [160, 474],
      floors: [0, 1, 2, 3], hours: '08:00 - 18:00',
      details: 'Bilgisayar, Elektrik-Elektronik ve İnşaat Mühendisliği. Üç derslik kanadı (D-x01…D-x10) ve idari ofis bloğu. Öğrenci girişi 1. koridorun önünde.'
    },
    yemekhane: {
      id: 'yemekhane', name: 'Merkezi Yemekhane', short: 'Yemekhane',
      locationDesc: 'Mühendislik Fakültesi\'nin hemen güneydoğusu', color: '#f97316',
      poly: [[150, 515], [178, 490], [210, 470], [250, 505], [235, 520], [190, 543], [155, 530]],
      label: [200, 512], door: [212, 468],
      floors: [], hours: 'Öğle 11:30 - 14:00 • Akşam 16:30 - 18:30',
      details: 'Öğrenci ve personel yemek salonları ile kafeterya. Yemek kartı dolum noktası girişte.',
      services: ['Öğrenci yemek salonu', 'Personel yemek salonu', 'Kafeterya', 'Yemek kartı dolum noktası'],
      keywords: 'yemek ogle yemegi tabldot kafeterya kantin kahve tost yemek karti bakiye dolum kiosk'
    },
    'ogrenci-isleri': {
      id: 'ogrenci-isleri', name: 'Öğrenci İşleri Daire Başkanlığı', short: 'Öğrenci İşleri',
      locationDesc: 'Kavşağa yakın, kırmızı bina', color: '#ef4444',
      poly: [[533, 260], [565, 222], [612, 268], [576, 301], [540, 291]],
      label: [572, 262], door: [575, 300],
      floors: [], hours: '08:30 - 17:00 (12:00 - 13:00 öğle arası)',
      details: 'Öğrenci e-postası, Wi-Fi (eduroam) kaydı, askerlik tecili, öğrenci belgesi, transkript ve mezuniyet işlemleri. Öğrenci kimlik kartı ise fakültelerin kendi öğrenci işlerinden alınır.',
      services: ['Öğrenci e-posta hesabı', 'Wi-Fi (eduroam) kaydı', 'Askerlik tecil işlemleri', 'Öğrenci belgesi ve transkript', 'Mezuniyet ve diploma'],
      keywords: 'danisma banko e posta eposta mail wifi wi fi eduroam internet kablosuz askerlik tecil ogrenci belgesi transkript kayit belge mezuniyet diploma'
    },
    kutuphane: {
      id: 'kutuphane', name: 'Merkez Kütüphane', short: 'Kütüphane',
      locationDesc: 'Kuzeyde, Halkla İlişkiler binasının yanındaki büyük bina', color: '#8b5cf6',
      poly: [[502, 92], [572, 47], [645, 85], [648, 98], [552, 165], [505, 140]],
      label: [565, 105], door: [552, 168],
      floors: [], hours: '08:00 - 23:00 (sınav dönemi 7/24)',
      details: 'Basılı kaynaklar, sessiz çalışma salonu ve dijital araştırma terminalleri.',
      services: ['Ödünç verme bankosu', 'Sessiz çalışma salonu', 'Dijital araştırma terminalleri'],
      keywords: 'kitap odunc calisma salonu sessiz veritabani terminal ders calismak'
    },
    durak: {
      id: 'durak', name: 'Kampüs Dolmuş Durağı', short: 'Dolmuş Durağı',
      locationDesc: 'Mühendislik Fakültesi ve Yemekhane\'nin batısındaki yol üzerinde, otopark yanı', color: '#eab308',
      poly: [[45, 497], [59, 492], [71, 505], [63, 520], [48, 517]],
      label: [62, 540], door: [70, 500], pin: true,
      floors: [], hours: 'Hafta içi 07:15 - 22:00, 15 dakikada bir', keywords: 'dolmus otobus servis ulasim ring sehir merkezi carsi',
      details: 'Şehir merkezi (Tunceli çarşı) ↔ Aktuluk Yerleşkesi dolmuşları buradan kalkar. Öğrenci kartıyla indirimli.'
    }
  };

  // Haritada görünen ama pilot kapsamda olmayan binalar
  const campusPassive = [
    { name: 'Halkla İlişkiler', poly: [[410, 155], [445, 122], [500, 132], [528, 175], [475, 215], [410, 172]], label: [468, 168] },
    { name: 'Güzel Sanatlar', poly: [[324, 228], [352, 190], [400, 213], [440, 245], [392, 273], [355, 276]], label: [382, 238] },
    { name: 'Edebiyat Fakültesi', poly: [[237, 292], [277, 257], [322, 282], [353, 312], [310, 346], [270, 350], [238, 318]], label: [292, 305] },
    { name: 'Valilik', poly: [[150, 355], [180, 326], [215, 340], [265, 375], [222, 412], [182, 408], [150, 382]], label: [205, 372] },
    { name: 'Meslek Yüksekokulu', poly: [[245, 438], [275, 410], [305, 392], [350, 442], [318, 468], [272, 497], [246, 470]], label: [296, 446] },
    { name: 'Öğretim Laboratuvarı', poly: [[340, 378], [372, 350], [405, 327], [445, 370], [410, 402], [370, 430], [342, 410]], label: [390, 380] },
    { name: 'Araştırma Laboratuvarı', poly: [[442, 318], [478, 283], [520, 268], [540, 300], [500, 340], [480, 365], [445, 345]], label: [490, 315] },
    { name: 'Cami', poly: [[300, 128], [335, 90], [358, 88], [385, 130], [350, 168], [320, 160]], label: [342, 128] },
    { name: 'Konferans Salonu', poly: [[637, 135], [675, 95], [700, 78], [730, 80], [732, 140], [690, 160], [640, 150]], label: [688, 120] },
    { name: 'Rektörlük', poly: [[775, 140], [780, 118], [830, 122], [830, 188], [800, 190], [775, 165]], label: [803, 155] },
    { name: 'Spor Salonu', poly: [[0, 315], [30, 308], [83, 352], [75, 378], [30, 398], [0, 390]], label: [38, 352] }
  ];

  // Yol ağı (rota hesabı için). Kesişimler aynı koordinatı paylaşır.
  const roads = [
    [[0, 140], [150, 227], [200, 187], [325, 90], [400, 74], [475, 64], [500, 66], [550, 36], [600, 28], [650, 36], [725, 52], [745, 55], [800, 56], [900, 73]],
    [[25, 438], [100, 381], [200, 305], [300, 229], [400, 151], [500, 66]],
    [[125, 518], [150, 496], [170, 482], [215, 448], [300, 382], [400, 304], [500, 225], [550, 186], [600, 146], [700, 69], [725, 52]],
    [[25, 438], [50, 470], [75, 502], [100, 532], [125, 547], [150, 574]],
    [[125, 518], [100, 532]],
    [[150, 574], [200, 572], [250, 540], [300, 502], [400, 444], [500, 384], [575, 328], [600, 308], [650, 266], [675, 240], [733, 212]],
    [[733, 212], [745, 150], [745, 90], [745, 55]],
    [[733, 212], [735, 300], [735, 400], [700, 423], [650, 436], [600, 440], [575, 450]],
    [[733, 212], [800, 212], [900, 220]]
  ];
  const metersPerPx = 1.0; // yaklaşık ölçek (görsel ölçekli değil)

  /* ================= ODALAR ================= */
  // type: derslik | lab | amfi | ofis | idari | yemekhane | wc | asansor | merdiven | diger
  const R = (id, name, type, building, floor, capacity, keywords, accessible = true) =>
    ({ id, name, type, building, floor, capacity, keywords, accessible });
  const rooms = [];
  const floorplans = {};

  /* ---------- Mühendislik Fakültesi (krokilerden) ---------- */
  const F = (f) => f === 0 ? 'Z' : String(f);
  const MF_CLASS = {           // D-x01 … D-x10 (kanat / konum)
    '01': [908, 215, 70, 135, '1. koridor (sağ kanat)'], '02': [908, 65, 70, 150, '1. koridor (sağ kanat)'],
    '03': [806, 65, 70, 150, '1. koridor (sağ kanat)'], '04': [806, 215, 70, 135, '1. koridor (sağ kanat)'],
    '05': [631, 215, 69, 135, '2. koridor (orta kanat)'], '06': [631, 65, 69, 150, '2. koridor (orta kanat)'],
    '07': [523, 65, 70, 150, '2. koridor (orta kanat)'], '08': [523, 215, 70, 135, '2. koridor (orta kanat)'],
    '09': [302, 215, 76, 135, '3. koridor (sol kanat)'], '10': [302, 65, 76, 150, '3. koridor (sol kanat)']
  };
  const MF_OFFICES = [];       // O01 … O27, idari blok
  [465, 500, 535, 570, 605].forEach(y => MF_OFFICES.push([305, y, 52, 35, 'idari blok, batı koridoru']));
  [462, 497, 532].forEach(y => MF_OFFICES.push([380, y, 53, 35, 'idari blok, batı koridoru']));
  [[462, 33], [495, 37], [532, 37]].forEach(([y, h]) => MF_OFFICES.push([563, y, 47, h, 'idari blok, avlunun doğusu']));
  [[453, 37], [492, 34], [528, 35]].forEach(([x, w]) => MF_OFFICES.push([x, 589, w, 52, 'idari blok, avlunun güneyi']));
  [[459, 33], [492, 34], [526, 36]].forEach(([y, h]) => MF_OFFICES.push([695, y, 43, h, 'idari blok, doğu koridoru']));
  for (let i = 0; i < 10; i++) MF_OFFICES.push([415 + i * 36.2, 660, 36, 43, 'idari blok, güney koridoru']);

  const MF_NAMED = {           // isimli idari odalar (temsili)
    '0-O01': ['Dekanlık Sekreterliği', 'idari', ['dekanlik', 'sekreterlik', 'evrak', 'dekan']],
    '1-O01': ['Bilgisayar Müh. Bölüm Sekreterliği', 'idari', ['bolum sekreterligi', 'sekreter', 'imza', 'bilgisayar']],
    '1-O22': ['Fakülte Öğrenci İşleri (Ofis 1-22)', 'idari', ['fakulte ogrenci isleri', 'ogrenci isleri', 'kimlik', 'kimlik karti', 'ogrenci kimligi', 'ogrenci karti', 'kart']],
    '2-O01': ['Elektrik-Elektronik Müh. Bölüm Sekreterliği', 'idari', ['bolum sekreterligi', 'sekreter', 'elektrik']],
    '3-O01': ['İnşaat Müh. Bölüm Sekreterliği', 'idari', ['bolum sekreterligi', 'sekreter', 'insaat']]
  };

  for (const f of [0, 1, 2, 3]) {
    const fl = F(f); const shapes = [];
    const add = (room, [x, y, w, h, area], extra = {}) => { rooms.push(room); shapes.push({ roomId: room.id, x, y, w, h, area, ...extra }); };
    Object.entries(MF_CLASS).forEach(([nn, geo]) => {
      const code = `D-${f}${nn}`;
      add(R(`MF-${f}-D${f}${nn}`, `${code} Derslik`, 'derslik', 'muhendislik', f, nn === '09' || nn === '10' ? 70 : 60, [code, `d${f}${nn}`, 'derslik', 'sinif']), geo, { code });
    });
    MF_OFFICES.forEach((geo, i) => {
      const nn = String(i + 1).padStart(2, '0'); const key = `${f}-O${nn}`; const code = `${fl}-${nn}`;
      const named = MF_NAMED[key];
      add(R(`MF-${f}-O${nn}`, named ? named[0] : `Ofis ${code}`, named ? named[1] : 'ofis', 'muhendislik', f, null,
        [`ofis ${code}`, `${fl}${nn}`, ...(named ? named[2] : ['ofis'])]), geo, { code });
    });
    add(R(`MF-${f}-WC1`, `WC (${f === 0 ? 'zemin' : f + '. kat'}, 3. koridor yanı)`, 'wc', 'muhendislik', f, null, ['wc', 'tuvalet', 'lavabo']), [305, 368, 52, 78, 'ana koridorun batı ucu'], { code: 'WC' });
    add(R(`MF-${f}-WC2`, `WC (${f === 0 ? 'zemin' : f + '. kat'}, idari blok)`, 'wc', 'muhendislik', f, null, ['wc', 'tuvalet', 'lavabo']), [630, 445, 26, 50, 'idari blok girişi'], { code: 'WC' });
    add(R(`MF-${f}-WC3`, `WC (${f === 0 ? 'zemin' : f + '. kat'}, avlu yanı)`, 'wc', 'muhendislik', f, null, ['wc', 'tuvalet', 'lavabo']), [565, 590, 46, 50, 'idari blok, avlunun güneyi'], { code: 'WC' });
    add(R(`MF-${f}-MER1`, 'Merdiven (ana koridor)', 'merdiven', 'muhendislik', f, null, ['merdiven'], false), [420, 437, 88, 24, 'ana koridor'], { code: '' });
    add(R(`MF-${f}-MER2`, 'Merdiven (1. koridor yanı)', 'merdiven', 'muhendislik', f, null, ['merdiven'], false), [910, 365, 65, 80, '1. koridorun yanı'], { code: '' });
    add(R(`MF-${f}-MER3`, 'Merdiven (idari blok batı)', 'merdiven', 'muhendislik', f, null, ['merdiven'], false), [382, 572, 34, 73, 'idari blok'], { code: '' });
    add(R(`MF-${f}-MER4`, 'Merdiven (idari blok doğu)', 'merdiven', 'muhendislik', f, null, ['merdiven'], false), [634, 498, 40, 68, 'idari blok'], { code: '' });
    add(R(`MF-${f}-ASN`, 'Asansör', 'asansor', 'muhendislik', f, null, ['asansor', 'engelli']), [632, 608, 45, 32, 'idari blok'], { code: '' });
    if (f === 0) {
      add(R('MF-0-GIRIS', 'Öğrenci Bina Girişi', 'diger', 'muhendislik', 0, null, ['giris', 'kapi', 'ogrenci girisi', 'ana giris']), [806, 455, 74, 40, 'ana koridorun güneyi'], { code: 'Giriş' });
      add(R('MF-0-IDARE', 'İdare Bina Girişi', 'diger', 'muhendislik', 0, null, ['idare girisi', 'idari giris']), [727, 588, 28, 36, 'idari blok doğusu'], { code: '' });
      add(R('MF-0-TOPL', 'Toplantı Odası', 'diger', 'muhendislik', 0, 20, ['toplanti', 'seminer']), [305, 645, 50, 80, 'idari blok, güneybatı'], { code: 'Toplantı' });
    }
    const paths = [
      [[395, 60], [395, 400]], [[612, 60], [612, 400]], [[893, 60], [893, 400], [893, 460]],
      [[368, 400], [395, 400], [612, 400], [621, 400], [684, 400], [843, 400], [893, 400]],
      [[368, 400], [368, 580], [368, 652]], [[368, 652], [684, 652], [780, 652]],
      [[684, 400], [684, 605], [684, 652]], [[621, 400], [621, 580]], [[621, 580], [420, 580]]
    ];
    if (f === 0) paths.push([[843, 400], [843, 478]], [[684, 605], [741, 605]]);
    floorplans[`muhendislik-${f}`] = {
      viewBox: [295, 25, 690, 715], labelSize: 15, start: f === 0 ? 'MF-0-GIRIS' : `MF-${f}-MER2`,
      decor: [
        { x: 380, y: 48, w: 30, h: 352, label: '3. KORİDOR', vertical: true }, { x: 594, y: 48, w: 36, h: 352, label: '2. KORİDOR', vertical: true },
        { x: 877, y: 48, w: 31, h: 412, label: '1. KORİDOR', vertical: true }, { x: 357, y: 352, w: 553, h: 103, label: 'ANA KORİDOR' },
        { x: 357, y: 455, w: 23, h: 197 }, { x: 357, y: 643, w: 423, h: 19 }, { x: 674, y: 455, w: 21, h: 197 },
        { x: 610, y: 455, w: 22, h: 135 }, { x: 418, y: 572, w: 192, h: 17 },
        { x: 435, y: 462, w: 125, h: 106, label: 'AVLU', fill: '#dcfce7' },
        { x: 300, y: 28, w: 48, h: 34, label: 'merdiven', fill: '#f3e8ff', small: true }, { x: 518, y: 28, w: 56, h: 34, label: 'merdiven', fill: '#f3e8ff', small: true },
        { x: 810, y: 28, w: 52, h: 34, label: 'merdiven', fill: '#f3e8ff', small: true }
      ],
      paths, shapes
    };
  }

  /* ================= AKADEMİSYENLER ================= */
  const S = (id, name, title, department, roomId, email, officeHours) =>
    ({ id, name, title, department, roomId, email, officeHours });
  const staff = [
    S('st-01', 'Dr. Öğr. Üyesi Ayşe Kaya', 'Dr. Öğr. Üyesi', 'Bilgisayar Mühendisliği', 'MF-1-O18', 'ayse.kaya@munzur.edu.tr',
      [{ day: 'Salı', start: '10:00', end: '12:00' }, { day: 'Çarşamba', start: '15:00', end: '17:00' }]),
    S('st-02', 'Prof. Dr. Mehmet Demir', 'Prof. Dr.', 'Elektrik-Elektronik Mühendisliği', 'MF-2-O18', 'mehmet.demir@munzur.edu.tr',
      [{ day: 'Pazartesi', start: '14:00', end: '16:00' }]),
    S('st-03', 'Doç. Dr. Zeynep Arslan', 'Doç. Dr.', 'Bilgisayar Mühendisliği', 'MF-1-O19', 'zeynep.arslan@munzur.edu.tr',
      [{ day: 'Perşembe', start: '13:00', end: '15:00' }]),
    S('st-04', 'Dr. Öğr. Üyesi Burak Şahin', 'Dr. Öğr. Üyesi', 'Bilgisayar Mühendisliği', 'MF-1-O20', 'burak.sahin@munzur.edu.tr',
      [{ day: 'Pazartesi', start: '10:00', end: '11:30' }, { day: 'Cuma', start: '10:00', end: '11:30' }]),
    S('st-05', 'Arş. Gör. Elif Çelik', 'Arş. Gör.', 'Bilgisayar Mühendisliği', 'MF-1-O21', 'elif.celik@munzur.edu.tr',
      [{ day: 'Salı', start: '14:00', end: '16:00' }]),
    S('st-06', 'Prof. Dr. Hasan Öztürk', 'Prof. Dr.', 'İnşaat Mühendisliği', 'MF-3-O18', 'hasan.ozturk@munzur.edu.tr',
      [{ day: 'Çarşamba', start: '10:00', end: '12:00' }]),
    S('st-07', 'Doç. Dr. Gülşen Aydın', 'Doç. Dr.', 'Elektrik-Elektronik Mühendisliği', 'MF-2-O19', 'gulsen.aydin@munzur.edu.tr',
      [{ day: 'Perşembe', start: '10:00', end: '12:00' }]),
    S('st-08', 'Dr. Öğr. Üyesi Cem Yıldız', 'Dr. Öğr. Üyesi', 'İnşaat Mühendisliği', 'MF-3-O19', 'cem.yildiz@munzur.edu.tr',
      [{ day: 'Cuma', start: '13:00', end: '15:00' }]),
    S('st-09', 'Öğr. Gör. Deniz Koç', 'Öğr. Gör.', 'Bilgisayar Mühendisliği', 'MF-1-O23', 'deniz.koc@munzur.edu.tr',
      [{ day: 'Pazartesi', start: '15:00', end: '17:00' }, { day: 'Perşembe', start: '15:00', end: '16:00' }]),
    S('st-10', 'Arş. Gör. Murat Kılıç', 'Arş. Gör.', 'Elektrik-Elektronik Mühendisliği', 'MF-2-O20', 'murat.kilic@munzur.edu.tr',
      [{ day: 'Salı', start: '09:00', end: '11:00' }])
  ];

  /* ================= SAHTE UBYS HESAPLARI ================= */
  const users = [
    { username: 'ogrenci', password: '1234', role: 'student', name: 'Ahmet Yılmaz',
      studentNo: '260101001', department: 'Bilgisayar Mühendisliği', classYear: 1 },
    ...staff.map(s => ({ username: s.email.split('@')[0], password: '1234', role: 'teacher', staffId: s.id, name: s.name }))
  ];

  /* ================= DUYURULAR ================= */
  const announcements = [
    { id: 'an-01', title: '2026-2027 Güz Dönemi final sınav takvimi yayımlandı', body: 'Final sınavları 4 Ocak 2027\'de başlayacak. Sınav derslikleri (D-001 … D-310) kampüs haritasına işlendi.', date: '2026-11-28', audience: 'public', authorStaffId: null },
    { id: 'an-02', title: 'Dolmuş sefer saatleri güncellendi', body: 'Çarşı ↔ Aktuluk Yerleşkesi hattı hafta içi 07:15 - 22:00 arasında 15 dakikada bir hareket ediyor.', date: '2026-11-25', audience: 'public', authorStaffId: null },
    { id: 'an-03', title: 'Kütüphane sınav dönemi 7/24 açık', body: 'Merkez Kütüphane sessiz çalışma salonu 21 Aralık\'tan itibaren 7/24 hizmet verecek.', date: '2026-11-22', audience: 'public', authorStaffId: null },
    { id: 'an-04', title: 'Kampüs kariyer günleri', body: 'Konferans Salonu\'nda 10 Aralık\'ta sektör buluşması yapılacak. Katılım ücretsiz.', date: '2026-11-20', audience: 'public', authorStaffId: null },
    { id: 'an-05', title: 'Bilgisayar Mühendisliği staj başvuruları', body: 'Yaz stajı başvuru formları 1. kattaki Bölüm Sekreterliği\'ne 15 Aralık\'a kadar teslim edilmelidir.', date: '2026-11-27', audience: 'faculty', authorStaffId: 'st-03' },
    { id: 'an-06', title: 'D-106 dersliği bakımda', body: '3-4 Aralık tarihlerinde D-106\'daki dersler D-206\'da yapılacak.', date: '2026-11-26', audience: 'faculty', authorStaffId: 'st-04' },
    { id: 'an-07', title: 'Danışman öğretim üyesi görüşme haftası', body: 'Birinci sınıf öğrencileri danışmanlarıyla bu hafta ofis saatlerinde görüşebilir. Görüşme talebini Munzur Kampüs üzerinden gönderin.', date: '2026-11-24', audience: 'faculty', authorStaffId: 'st-01' },
    { id: 'an-08', title: 'Laboratuvar iş güvenliği eğitimi', body: 'Elektronik laboratuvarını kullanacak öğrencilerin 9 Aralık\'taki iş güvenliği eğitimine katılması zorunludur.', date: '2026-11-21', audience: 'faculty', authorStaffId: 'st-07' }
  ];

  /* ================= YENİ ÖĞRENCİ YAPILACAKLAR LİSTESİ ================= */
  const checklist = [
    { id: 'ck-01', order: 1, title: 'Öğrenci e-postanı al', place: 'Öğrenci İşleri binası',
      description: '@munzur.edu.tr uzantılı öğrenci e-posta hesabını aktifleştir. Ders duyuruları ve UBYS bildirimleri bu adrese gelir.',
      roomId: null, buildingId: 'ogrenci-isleri' },
    { id: 'ck-02', order: 2, title: 'Okul Wi-Fi için giriş yaptır', place: 'Öğrenci İşleri binası',
      description: 'Kampüs kablosuz ağına (eduroam) bağlanabilmek için kaydını yaptır. Telefonunu ya da bilgisayarını yanında götür.',
      roomId: null, buildingId: 'ogrenci-isleri' },
    { id: 'ck-03', order: 3, title: 'Askerlik tecilini ettir', place: 'Öğrenci İşleri binası', tag: 'Erkek öğrenciler için',
      description: 'Kaydınla birlikte tecil genellikle otomatik yapılır. e-Devlet\'ten kontrol et; yapılmadıysa Öğrenci İşleri\'ne başvur.',
      roomId: null, buildingId: 'ogrenci-isleri' },
    { id: 'ck-04', order: 4, title: 'Öğrenci kimliğini al', place: 'Mühendislik Fak. 1. kat, Ofis 1-22',
      description: 'Kimlik kartın kendi fakültenin öğrenci işlerinde hazırlanıyor: Mühendislik ve Spor Bilimleri Fakültesi, 1. kat, Ofis 1-22. Nüfus cüzdanını yanına al.',
      roomId: 'MF-1-O22' }
  ];

  /* ================= DEMO ÖĞRENCİNİN DERS PROGRAMI ================= */
  const schedule = [
    { id: 'ds-01', day: 'Pazartesi', start: '09:00', end: '10:50', course: 'BIL101 Programlamaya Giriş', roomId: 'MF-0-D001', staffId: 'st-04' },
    { id: 'ds-02', day: 'Pazartesi', start: '13:00', end: '14:50', course: 'MAT101 Matematik I', roomId: 'MF-0-D010', staffId: 'st-02' },
    { id: 'ds-03', day: 'Salı', start: '09:00', end: '10:50', course: 'FIZ101 Fizik I', roomId: 'MF-2-D201', staffId: 'st-07' },
    { id: 'ds-04', day: 'Salı', start: '13:00', end: '14:50', course: 'BIL103 Bilgisayar Mühendisliğine Giriş', roomId: 'MF-1-D104', staffId: 'st-01' },
    { id: 'ds-05', day: 'Çarşamba', start: '10:00', end: '11:50', course: 'BIL101 Programlama Uygulaması', roomId: 'MF-1-D106', staffId: 'st-05' },
    { id: 'ds-06', day: 'Çarşamba', start: '13:00', end: '14:50', course: 'TUR101 Türk Dili I', roomId: 'MF-1-D101', staffId: 'st-09' },
    { id: 'ds-07', day: 'Perşembe', start: '09:00', end: '10:50', course: 'MAT103 Lineer Cebir', roomId: 'MF-2-D202', staffId: 'st-03' },
    { id: 'ds-08', day: 'Cuma', start: '10:00', end: '11:50', course: 'FIZ101L Fizik Laboratuvarı', roomId: 'MF-0-D005', staffId: 'st-10' }
  ];

  /* ================= SABİT ETİKETLER ================= */
  const roomTypes = {
    derslik: 'Derslik', lab: 'Laboratuvar', amfi: 'Amfi', ofis: 'Akademisyen ofisi', idari: 'İdari birim',
    yemekhane: 'Yemekhane', wc: 'WC', asansor: 'Asansör', merdiven: 'Merdiven', diger: 'Ortak alan'
  };
  const statuses = {
    ofiste:      { label: 'Ofiste',         badge: 'badge-green', dot: '#16a34a', icon: 'fa-door-open' },
    derste:      { label: 'Derste',         badge: 'badge-amber', dot: '#d97706', icon: 'fa-chalkboard' },
    toplantida:  { label: 'Toplantıda',     badge: 'badge-blue',  dot: '#1e6fa8', icon: 'fa-people-group' },
    kampus_disi: { label: 'Kampüs dışında', badge: 'badge-red',   dot: '#c93b3b', icon: 'fa-person-walking' },
    izinli:      { label: 'İzinli',         badge: 'badge-gray',  dot: '#64748b', icon: 'fa-umbrella-beach' }
  };
  const days = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

  return { campus, buildings, campusPassive, roads, metersPerPx, rooms, floorplans, staff, users, announcements, checklist, schedule, roomTypes, statuses, days };
})();
