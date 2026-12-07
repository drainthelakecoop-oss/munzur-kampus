/* =====================================================================
   MUNZUR KAMPÜS — SAHTE BACKEND (Şartname Bölüm 6)
   - Paylaşılan demo verisi localStorage['munzur-demo-v1'] içinde.
     Bir sekmedeki değişiklik "storage" olayıyla diğer sekmelere ulaşır.
   - Oturum sessionStorage'da → her sekme ayrı kullanıcı olabilir.
   - Arayüz localStorage'a asla doğrudan dokunmaz; her şey bu dosyadan
     geçer. İleride FastAPI'ye geçişte yalnızca bu dosya değişir.
   ===================================================================== */
window.MK_API = (function () {
  const D = window.MK_DATA;
  const STORE_KEY = 'munzur-demo-v1';
  const SESSION_KEY = 'munzur-session';
  const VERSION = 2; // 2: yeni check-list + karşılama penceresi

  /* ---------------- yardımcılar ---------------- */
  const wait = () => new Promise(r => setTimeout(r, 150 + Math.random() * 150));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const nowIso = () => new Date().toISOString();
  const uid = (p) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const fail = (msg) => { const e = new Error(msg); e.isApiError = true; throw e; };

  function seed() {
    const initial = {
      'st-01': ['ofiste', "15:00'e kadar odadayım"], 'st-02': ['derste', ''], 'st-03': ['ofiste', ''],
      'st-04': ['toplantida', 'Bölüm kurulu, 14:00\'te dönerim'], 'st-05': ['ofiste', ''], 'st-06': ['kampus_disi', 'Şantiye ziyareti'],
      'st-07': ['derste', ''], 'st-08': ['izinli', '5 Aralık\'a kadar izinliyim'], 'st-09': ['ofiste', ''], 'st-10': ['ofiste', 'D-005\'te laboratuvardayım']
    };
    const t = nowIso();
    const staffStatus = {};
    D.staff.forEach(s => {
      const [status, note] = initial[s.id] || ['ofiste', ''];
      staffStatus[s.id] = { status, note, updatedAt: t };
    });
    return {
      version: VERSION, staffStatus, officeHours: {}, announcements: [],
      meetingRequests: [], notifications: [], checklistProgress: { ogrenci: [] }, welcomeSeen: {}
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const db = JSON.parse(raw);
        if (db && db.version === VERSION) return db;
      }
    } catch (e) { /* bozuk veri → yeniden seed */ }
    const db = seed();
    save(db);
    return db;
  }
  function save(db) { localStorage.setItem(STORE_KEY, JSON.stringify(db)); }
  function mutate(fn) { const db = load(); const out = fn(db); save(db); return out; }

  /* ---------------- oturum ---------------- */
  function getSession() {
    try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)) || { role: 'visitor' }; }
    catch (e) { return { role: 'visitor' }; }
  }
  function requireRole(role) {
    const s = getSession();
    if (s.role !== role) fail('Bu işlem için yetkiniz yok.');
    return s;
  }
  const usernameOfStaff = (staffId) => (D.users.find(u => u.staffId === staffId) || {}).username;
  const staffById = (id) => D.staff.find(s => s.id === id);
  const userByName = (u) => D.users.find(x => x.username === u);

  function notify(db, to, type, title, body, link) {
    db.notifications.unshift({ id: uid('nt'), to, type, title, body, link, read: false, createdAt: nowIso() });
  }

  /* ---------------- tarih / ofis saati ---------------- */
  const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
  const fromMin = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dayNameOf = (dateStr) => D.days[new Date(dateStr + 'T12:00:00').getDay()];

  function officeHoursOf(db, staffId) {
    return db.officeHours[staffId] || (staffById(staffId) || {}).officeHours || [];
  }

  /** Görüşme formu için uygun tarih + 15 dk'lık saat dilimleri (önümüzdeki 21 gün). */
  function availableSlots(db, staffId, { ignoreRequestId = null } = {}) {
    const hours = officeHoursOf(db, staffId);
    const taken = new Set(db.meetingRequests
      .filter(r => r.staffId === staffId && r.id !== ignoreRequestId && (r.status === 'onaylandi' || r.status === 'beklemede' || r.status === 'alternatif'))
      .map(r => r.status === 'alternatif' ? `${r.proposed.date} ${r.proposed.start}` : `${r.date} ${r.start}`));
    const out = [];
    const now = new Date();
    for (let i = 0; i < 21; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      const dayName = D.days[d.getDay()];
      const date = ymd(d);
      const slots = [];
      hours.filter(h => h.day === dayName).forEach(h => {
        for (let m = toMin(h.start); m + 15 <= toMin(h.end); m += 15) {
          const t = fromMin(m);
          if (i === 0 && m <= now.getHours() * 60 + now.getMinutes()) continue; // geçmiş saat yok
          if (taken.has(`${date} ${t}`)) continue;                              // çakışma yok
          slots.push(t);
        }
      });
      if (slots.length) out.push({ date, dayName, slots });
    }
    return out;
  }
  function isValidSlot(db, staffId, date, start, ignoreRequestId) {
    const day = availableSlots(db, staffId, { ignoreRequestId }).find(d => d.date === date);
    return !!(day && day.slots.includes(start));
  }

  /* ================================================================
     GENEL API
     ================================================================ */
  const api = {
    STORE_KEY, SESSION_KEY,
    getSession,
    /** Senkron, salt-okunur anlık görüntü (render için). */
    snapshot() { return clone(load()); },
    officeHoursOf(staffId) { return officeHoursOf(load(), staffId); },
    availableSlots(staffId, opts) { return availableSlots(load(), staffId, opts); },
    dayNameOf, toMin,

    async login(username, password) {
      await wait();
      const id = String(username).trim().toLowerCase();
      const u = D.users.find(x => (x.username === id || x.studentNo === id) && x.password === password);
      if (!u) fail('Kullanıcı adı veya şifre hatalı.');
      const session = { username: u.username, role: u.role, name: u.name, staffId: u.staffId || null };
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
      return session;
    },
    logout() { sessionStorage.removeItem(SESSION_KEY); return { role: 'visitor' }; },

    /* ---------- akademisyen ---------- */
    async setMyStatus(status, note) {
      await wait();
      const s = requireRole('teacher');
      if (!D.statuses[status]) fail('Geçersiz durum.');
      return mutate(db => {
        db.staffStatus[s.staffId] = { status, note: String(note || '').slice(0, 120), updatedAt: nowIso() };
        return db.staffStatus[s.staffId];
      });
    },
    async updateMyOfficeHours(list) {
      await wait();
      const s = requireRole('teacher');
      const clean = (list || []).filter(h => h.day && h.start && h.end);
      clean.forEach(h => {
        if (!D.days.includes(h.day)) fail('Geçersiz gün.');
        if (toMin(h.end) - toMin(h.start) < 15) fail(`${h.day} ${h.start}-${h.end}: bitiş, başlangıçtan en az 15 dk sonra olmalı.`);
      });
      return mutate(db => { db.officeHours[s.staffId] = clean; return clean; });
    },
    async publishAnnouncement({ title, body, audience }) {
      await wait();
      const s = requireRole('teacher');
      if (!String(title || '').trim() || !String(body || '').trim()) fail('Başlık ve içerik boş olamaz.');
      if (!['public', 'faculty'].includes(audience)) fail('Geçersiz hedef kitle.');
      return mutate(db => {
        const an = { id: uid('an'), title: title.trim(), body: body.trim(), date: ymd(new Date()), createdAt: nowIso(), audience, authorStaffId: s.staffId };
        db.announcements.unshift(an);
        if (audience === 'faculty') {
          D.users.filter(u => u.role === 'student').forEach(u =>
            notify(db, u.username, 'announcement', 'Yeni fakülte duyurusu', `${staffById(s.staffId).name}: ${an.title}`, '#/duyurular'));
        }
        return an;
      });
    },
    async respondToMeetingRequest(id, { action, note = '', proposed = null }) {
      await wait();
      const s = requireRole('teacher');
      return mutate(db => {
        const r = db.meetingRequests.find(x => x.id === id);
        if (!r) fail('Talep bulunamadı.');
        if (r.staffId !== s.staffId) fail('Bu talep size ait değil.');
        if (r.status !== 'beklemede') fail('Bu talep artık yanıtlanamaz.');
        const st = staffById(s.staffId);
        const when = `${fmtDate(r.date)} ${r.start}`;
        if (action === 'onayla') {
          r.status = 'onaylandi';
          notify(db, r.studentUsername, 'meeting_approved', 'Görüşmeniz onaylandı', `${st.name}, ${when} görüşmenizi onayladı.`, '#/gorusmelerim');
        } else if (action === 'reddet') {
          if (!String(note).trim()) fail('Reddetme gerekçesi yazmalısınız.');
          r.status = 'reddedildi';
          notify(db, r.studentUsername, 'meeting_rejected', 'Görüşme talebiniz reddedildi', `${st.name}: "${note.trim()}"`, '#/gorusmelerim');
        } else if (action === 'alternatif') {
          if (!proposed || !proposed.date || !proposed.start) fail('Önerilen tarih ve saati seçin.');
          if (!isValidSlot(db, s.staffId, proposed.date, proposed.start, r.id)) fail('Önerilen saat ofis saatleriniz dışında ya da dolu.');
          r.status = 'alternatif';
          r.proposed = { date: proposed.date, start: proposed.start };
          notify(db, r.studentUsername, 'meeting_alternative', 'Başka bir saat önerildi', `${st.name}, ${fmtDate(proposed.date)} ${proposed.start} saatini öneriyor.`, '#/gorusmelerim');
        } else fail('Geçersiz işlem.');
        r.teacherNote = String(note || '').trim();
        r.updatedAt = nowIso();
        return clone(r);
      });
    },

    /* ---------- öğrenci ---------- */
    async createMeetingRequest({ staffId, date, start, topic, message }) {
      await wait();
      const s = requireRole('student');
      if (!staffById(staffId)) fail('Akademisyen bulunamadı.');
      if (!String(topic || '').trim()) fail('Görüşme konusunu yazın.');
      return mutate(db => {
        const open = db.meetingRequests.find(r => r.studentUsername === s.username && r.staffId === staffId && (r.status === 'beklemede' || r.status === 'alternatif'));
        if (open) fail('Bu akademisyene zaten yanıt bekleyen bir talebiniz var.');
        if (!isValidSlot(db, staffId, date, start)) fail('Seçilen saat ofis saati dışında, geçmişte ya da dolu.');
        const r = {
          id: uid('mr'), studentUsername: s.username, staffId, date, start,
          topic: topic.trim(), message: String(message || '').trim(), status: 'beklemede',
          teacherNote: '', proposed: { date: null, start: null }, createdAt: nowIso(), updatedAt: nowIso()
        };
        db.meetingRequests.unshift(r);
        notify(db, usernameOfStaff(staffId), 'meeting_request', 'Yeni görüşme talebi',
          `${s.name}, ${fmtDate(date)} ${start} için görüşme istiyor: "${r.topic}"`, '#/panel');
        return clone(r);
      });
    },
    async cancelMeetingRequest(id) {
      await wait();
      const s = requireRole('student');
      return mutate(db => {
        const r = db.meetingRequests.find(x => x.id === id);
        if (!r) fail('Talep bulunamadı.');
        if (r.studentUsername !== s.username) fail('Bu talep size ait değil.');
        if (!['beklemede', 'onaylandi', 'alternatif'].includes(r.status)) fail('Bu talep iptal edilemez.');
        r.status = 'iptal'; r.updatedAt = nowIso();
        notify(db, usernameOfStaff(r.staffId), 'meeting_cancelled', 'Görüşme iptal edildi', `${s.name}, ${fmtDate(r.date)} ${r.start} görüşmesini iptal etti.`, '#/panel');
        return clone(r);
      });
    },
    async respondToAlternative(id, accept) {
      await wait();
      const s = requireRole('student');
      return mutate(db => {
        const r = db.meetingRequests.find(x => x.id === id);
        if (!r) fail('Talep bulunamadı.');
        if (r.studentUsername !== s.username) fail('Bu talep size ait değil.');
        if (r.status !== 'alternatif') fail('Bu talepte önerilmiş bir saat yok.');
        if (accept) {
          r.date = r.proposed.date; r.start = r.proposed.start; r.status = 'onaylandi';
          notify(db, usernameOfStaff(r.staffId), 'meeting_approved', 'Önerdiğiniz saat kabul edildi', `${s.name}, ${fmtDate(r.date)} ${r.start} saatini kabul etti.`, '#/panel');
        } else {
          r.status = 'reddedildi';
          notify(db, usernameOfStaff(r.staffId), 'meeting_rejected', 'Önerdiğiniz saat kabul edilmedi', `${s.name}, ${fmtDate(r.proposed.date)} ${r.proposed.start} önerisini kabul etmedi.`, '#/panel');
        }
        r.updatedAt = nowIso();
        return clone(r);
      });
    },
    async toggleChecklistItem(itemId) {
      await wait();
      const s = requireRole('student');
      return mutate(db => {
        const list = db.checklistProgress[s.username] || (db.checklistProgress[s.username] = []);
        const i = list.indexOf(itemId);
        if (i >= 0) list.splice(i, 1); else list.push(itemId);
        return list.slice();
      });
    },

    async markWelcomeSeen() {
      const s = requireRole('student');
      return mutate(db => { (db.welcomeSeen || (db.welcomeSeen = {}))[s.username] = true; return true; });
    },

    /* ---------- ortak ---------- */
    async markNotificationRead(id) {
      const s = getSession();
      return mutate(db => {
        const n = db.notifications.find(x => x.id === id);
        if (!n || n.to !== s.username) fail('Bildirim bulunamadı.');
        n.read = true; return clone(n);
      });
    },
    async markAllNotificationsRead() {
      const s = getSession();
      return mutate(db => { db.notifications.forEach(n => { if (n.to === s.username) n.read = true; }); });
    },
    async resetDemo() {
      await wait();
      const db = seed(); save(db); return true;
    },

    userByName, staffById, usernameOfStaff
  };

  function fmtDate(dateStr) {
    return new Date(dateStr + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'short' });
  }
  api.fmtDate = fmtDate;
  return api;
})();
