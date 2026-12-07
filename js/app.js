/* =====================================================================
   MUNZUR KAMPÜS — ARAYÜZ (yönlendirme, sayfalar, harita, arama)
   Veri yalnızca MK_API üzerinden okunur/yazılır.
   ===================================================================== */
(function () {
  const D = window.MK_DATA;
  const API = window.MK_API;

  let S = API.snapshot();          // paylaşılan demo verisinin anlık görüntüsü
  let session = API.getSession();  // bu sekmenin kullanıcısı
  let pendingRender = false;
  let lastUnread = null;

  /* ================= yardımcılar ================= */
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => Array.from(root.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const roomById = (id) => D.rooms.find(r => r.id === id);
  const staffById = (id) => D.staff.find(s => s.id === id);
  const staffByRoom = (roomId) => D.staff.find(s => s.roomId === roomId);
  const role = () => session.role;
  const canSeeStaff = () => role() === 'student' || role() === 'teacher';
  const floorLabel = (f) => f === 0 ? 'Zemin kat' : `${f}. kat`;
  const shortName = (name) => name.split(' ').slice(-2).join(' ');
  const initials = (name) => shortName(name).split(' ').map(w => w[0]).join('').toUpperCase();
  const statusOf = (staffId) => S.staffStatus[staffId] || { status: 'ofiste', note: '', updatedAt: null };
  const todayName = () => D.days[new Date().getDay()];
  const nowMin = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };

  function relTime(iso) {
    if (!iso) return '';
    const diff = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (diff < 1) return 'az önce';
    if (diff < 60) return `${diff} dk önce`;
    if (diff < 60 * 24) return `${Math.floor(diff / 60)} sa önce`;
    return new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
  }
  function roomPlace(r) {
    const b = D.buildings[r.building];
    return `${b ? b.short : ''}${b && b.floors.length > 1 ? ' • ' + floorLabel(r.floor) : ''}`;
  }
  function statusBadge(staffId, withIcon = true) {
    const st = statusOf(staffId); const m = D.statuses[st.status];
    return `<span class="badge ${m.badge}">${withIcon ? `<i class="fa-solid fa-circle" style="font-size:7px;" aria-hidden="true"></i>` : ''} ${m.label}</span>`;
  }
  function emptyState(icon, title, text, actionHtml = '') {
    return `<div class="empty"><i class="fa-solid ${icon}" aria-hidden="true"></i><h4>${title}</h4><p>${text}</p>${actionHtml}</div>`;
  }
  function lockCard(text, who = 'öğrenci veya akademisyen') {
    return `<div class="lock-card"><i class="fa-solid fa-lock" aria-hidden="true"></i><span class="grow">${text} Görmek için <strong>${who}</strong> girişi yapın.</span><a class="btn btn-primary btn-sm" href="#/giris">Giriş yap</a></div>`;
  }
  function officeHoursPills(staffId) {
    const oh = API.officeHoursOf(staffId);
    if (!oh.length) return '<span class="small muted">Ofis saati tanımlı değil</span>';
    return `<div class="oh-list">${oh.map(h => `<span class="oh-pill"><i class="fa-regular fa-clock" aria-hidden="true"></i> ${esc(h.day)} ${esc(h.start)}–${esc(h.end)}</span>`).join('')}</div>`;
  }
  const myNotifications = () => S.notifications.filter(n => n.to === session.username);

  /* ================= toast / modal / canlı bölge ================= */
  let toastTimer;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3400);
  }
  function announce(msg) { $('#liveRegion').textContent = ''; setTimeout(() => { $('#liveRegion').textContent = msg; }, 50); }
  let modalReturnFocus = null;
  function openModal(html, onMount) {
    modalReturnFocus = document.activeElement;
    $('#modalBox').innerHTML = html;
    $('#modal').classList.add('open'); $('#modal').setAttribute('aria-hidden', 'false');
    if (onMount) onMount($('#modalBox'));
    const f = $('#modalBox').querySelector('input, select, textarea, button:not(.modal-x)'); if (f) f.focus();
  }
  function closeModal() {
    $('#modal').classList.remove('open'); $('#modal').setAttribute('aria-hidden', 'true'); $('#modalBox').innerHTML = '';
    if (modalReturnFocus && modalReturnFocus.focus) modalReturnFocus.focus();
  }
  const modalOpen = () => $('#modal').classList.contains('open');
  function modalHeader(title) {
    return `<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
      <h3 style="font-size:16px; font-weight:800;">${title}</h3>
      <button type="button" class="modal-x" data-act="close-modal" aria-label="Kapat" style="background:none; border:none; font-size:18px; cursor:pointer; color:var(--text-muted);"><i class="fa-solid fa-xmark"></i></button></div>`;
  }
  function confirmModal(title, text, okLabel, onOk, danger = true) {
    openModal(`${modalHeader(title)}<p class="small" style="margin-bottom:14px;">${text}</p>
      <div class="row" style="justify-content:flex-end;"><button class="btn btn-outline" data-act="close-modal">Vazgeç</button>
      <button class="btn ${danger ? 'btn-red' : 'btn-primary'}" id="confirmOk">${okLabel}</button></div>`,
      box => { $('#confirmOk', box).onclick = async () => { $('#confirmOk', box).disabled = true; await onOk(); closeModal(); }; });
  }

  /** API çağrısı sarmalayıcı: buton kilitleme, hata ve başarı mesajı */
  async function run(btn, fn, okMsg) {
    if (btn) { btn.disabled = true; btn.dataset.label = btn.innerHTML; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> İşleniyor…'; }
    try {
      const out = await fn();
      S = API.snapshot();
      if (okMsg) toast(okMsg);
      return out;
    } catch (e) {
      toast(e.isApiError ? e.message : 'Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.');
      if (!e.isApiError) console.error(e);
      throw e;
    } finally {
      if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = btn.dataset.label; }
    }
  }

  /* ================= yönlendirme ================= */
  const NAV = {
    visitor: [['/', 'fa-house', 'Anasayfa'], ['/harita', 'fa-map-location-dot', 'Harita'], ['/rehber', 'fa-compass', 'Birimler'], ['/duyurular', 'fa-bullhorn', 'Duyurular']],
    student: [['/', 'fa-house', 'Anasayfa'], ['/harita', 'fa-map-location-dot', 'Harita'], ['/akademisyenler', 'fa-user-tie', 'Akademisyenler'], ['/duyurular', 'fa-bullhorn', 'Duyurular'],
      ['/program', 'fa-calendar-week', 'Ders Programım'], ['/checklist', 'fa-list-check', 'Check-list'], ['/gorusmelerim', 'fa-handshake', 'Görüşmelerim'], ['/rehber', 'fa-compass', 'Birimler']],
    teacher: [['/', 'fa-house', 'Anasayfa'], ['/harita', 'fa-map-location-dot', 'Harita'], ['/panel', 'fa-sliders', 'Panelim'], ['/akademisyenler', 'fa-user-tie', 'Akademisyenler'], ['/duyurular', 'fa-bullhorn', 'Duyurular'], ['/rehber', 'fa-compass', 'Birimler']]
  };
  const ROUTES = [
    { re: /^\/$/, page: HomePage },
    { re: /^\/giris$/, page: LoginPage },
    { re: /^\/harita$/, page: MapPage },
    { re: /^\/rehber$/, page: GuidePage },
    { re: /^\/duyurular$/, page: AnnouncementsPage },
    { re: /^\/akademisyenler$/, page: StaffPage, roles: ['student', 'teacher'] },
    { re: /^\/akademisyen\/([\w-]+)$/, page: StaffDetailPage, roles: ['student', 'teacher'] },
    { re: /^\/program$/, page: SchedulePage, roles: ['student'] },
    { re: /^\/(checklist|yapilacaklar)$/, page: ChecklistPage, roles: ['student'] },
    { re: /^\/gorusmelerim$/, page: MyMeetingsPage, roles: ['student'] },
    { re: /^\/panel$/, page: TeacherPanelPage, roles: ['teacher'] }
  ];
  function parseHash() {
    const h = (location.hash || '#/').slice(1) || '/';
    const [path, qs] = h.split('?');
    return { path: path || '/', params: new URLSearchParams(qs || '') };
  }
  const go = (hash) => { if (location.hash === hash) render(); else location.hash = hash; };

  function render() {
    pendingRender = false;
    const { path, params } = parseHash();
    let match = null, route = null;
    for (const r of ROUTES) { const m = path.match(r.re); if (m) { route = r; match = m; break; } }
    renderChrome(path);
    document.body.classList.toggle('auth-page', path === '/giris');
    const main = $('#main');
    if (!route) { main.innerHTML = NotFound(); return; }
    if (route.roles && !route.roles.includes(role())) {
      const who = route.roles.length === 1 ? (route.roles[0] === 'student' ? 'öğrenci' : 'akademisyen') : 'öğrenci veya akademisyen';
      location.replace(`#/giris?next=${encodeURIComponent(path)}&msg=${encodeURIComponent(`Bu sayfayı görmek için ${who} girişi yapmalısınız.`)}`);
      return;
    }
    route.page(main, params, match);
  }

  /* ================= üst menü, bildirim, kullanıcı ================= */
  function renderChrome(path) {
    const items = NAV[role()];
    const isActive = (p) => p === '/' ? path === '/' : path.startsWith(p);
    $('#desktopNav').innerHTML = items.map(([p, ic, l]) =>
      `<button class="nav-btn ${isActive(p) ? 'active' : ''}" data-go="#${p}" ${isActive(p) ? 'aria-current="page"' : ''}><i class="fa-solid ${ic}" aria-hidden="true"></i> ${l}</button>`).join('');
    const mob = items.slice(0, 4);
    $('#mobileNav').innerHTML = mob.map(([p, ic, l]) =>
      `<button class="mob-btn ${isActive(p) ? 'active' : ''}" data-go="#${p}" ${isActive(p) ? 'aria-current="page"' : ''}><i class="fa-solid ${ic}" aria-hidden="true"></i><span>${l}</span></button>`).join('') +
      `<button class="mob-btn" data-act="drawer" aria-label="Tüm menü"><i class="fa-solid fa-bars" aria-hidden="true"></i><span>Menü</span></button>`;
    $('#drawerBox').innerHTML = `<div style="font-weight:800; margin-bottom:6px;">Menü</div>` +
      items.map(([p, ic, l]) => `<a href="#${p}" class="${isActive(p) ? 'active' : ''}"><i class="fa-solid ${ic}" aria-hidden="true"></i>${l}</a>`).join('') +
      (role() === 'visitor' ? `<a href="#/giris"><i class="fa-solid fa-right-to-bracket"></i>Giriş yap (UBYS)</a>` : `<a href="#/" data-act="logout"><i class="fa-solid fa-right-from-bracket"></i>Çıkış yap</a>`);

    // kullanıcı alanı
    if (role() === 'visitor') {
      $('#userArea').innerHTML = `<span class="user-chip visitor"><i class="fa-solid fa-user" aria-hidden="true"></i><span class="uc-name">Ziyaretçi</span></span>
        <a class="btn btn-primary" href="#/giris"><i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> Giriş</a>`;
    } else {
      const t = role() === 'teacher';
      $('#userArea').innerHTML = `<span class="user-chip ${t ? 'teacher' : ''}" title="${esc(session.name)}">
          <i class="fa-solid ${t ? 'fa-chalkboard-user' : 'fa-user-graduate'}" aria-hidden="true"></i>
          <span class="uc-name">${esc(shortName(session.name))} · ${t ? 'Akademisyen' : 'Öğrenci'}</span></span>
        <button class="icon-btn" data-act="logout" aria-label="Çıkış yap" title="Çıkış yap"><i class="fa-solid fa-right-from-bracket"></i></button>`;
    }
    renderBell();
  }

  function renderBell() {
    const wrap = $('#bellWrap');
    if (role() === 'visitor') { wrap.innerHTML = ''; lastUnread = null; return; }
    const list = myNotifications();
    const unread = list.filter(n => !n.read).length;
    const wasOpen = $('#notifPanel') && $('#notifPanel').classList.contains('open');
    wrap.innerHTML = `
      <button class="icon-btn" id="bellBtn" data-act="bell" aria-haspopup="true" aria-expanded="${wasOpen}" aria-label="Bildirimler, ${unread} okunmamış">
        <i class="fa-solid fa-bell" aria-hidden="true"></i>${unread ? `<span class="bell-count" aria-hidden="true">${unread > 9 ? '9+' : unread}</span>` : ''}
      </button>
      <div class="notif-panel ${wasOpen ? 'open' : ''}" id="notifPanel">
        <div class="notif-head"><span>Bildirimler</span>${unread ? `<button class="btn btn-outline btn-sm" data-act="notif-all">Tümünü okundu say</button>` : ''}</div>
        <div class="notif-list">${list.length ? list.slice(0, 30).map(n => `
          <button class="notif-item ${n.read ? '' : 'unread'}" data-act="notif-open" data-id="${n.id}">
            <b>${esc(n.title)}</b><span>${esc(n.body)}</span><time datetime="${n.createdAt}">${relTime(n.createdAt)}</time>
          </button>`).join('') : emptyState('fa-bell-slash', 'Bildirim yok', 'Görüşme talepleri ve duyurular burada görünür.')}</div>
      </div>`;
    if (lastUnread !== null && unread > lastUnread) {
      const newest = list.find(n => !n.read);
      announce(`${unread} okunmamış bildiriminiz var.`);
      if (newest) toast(`🔔 ${newest.title}`);
    }
    lastUnread = unread;
  }

  /* ================= ANASAYFA ================= */
  function HomePage(main) {
    if (role() === 'student') return StudentHome(main);
    if (role() === 'teacher') return TeacherHome(main);
    const pub = allAnnouncements().filter(a => a.audience === 'public').slice(0, 3);
    const quick = [['muhendislik', 'fa-building', 'Mühendislik Fak.'], ['yemekhane', 'fa-utensils', 'Yemekhane'], ['ogrenci-isleri', 'fa-id-card', 'Öğrenci İşleri'], ['durak', 'fa-van-shuttle', 'Dolmuş Durağı'], ['kutuphane', 'fa-book', 'Kütüphane']];
    main.innerHTML = `
      <div class="welcome-banner">
        <div><h2>Kampüste yolunu kaybetme</h2>
          <p>Derslik, laboratuvar, idari birim ve dolmuş durağını saniyeler içinde bul. Yukarıdaki arama kutusuna "z02" ya da "yemekhane nerede" yazmayı dene.</p></div>
        <div class="row"><a class="btn" style="background:#fff; color:#135b52;" href="#/harita"><i class="fa-solid fa-map-location-dot"></i> Haritayı aç</a>
          <a class="btn" style="background:rgba(255,255,255,.18); color:#fff; border:1px solid rgba(255,255,255,.35);" href="#/giris"><i class="fa-solid fa-right-to-bracket"></i> UBYS ile giriş</a></div>
      </div>
      <div class="dashboard-grid">
        <div class="stack">
          <div class="card"><div class="card-header"><h3 class="card-title"><i class="fa-solid fa-location-dot"></i> Hızlı erişim</h3></div>
            <div class="news-grid">${quick.map(([id, ic, l]) => `
              <a class="news-card" style="text-decoration:none; color:inherit;" href="#/harita?bina=${id}">
                <span class="tag"><i class="fa-solid ${ic}"></i> ${esc(D.buildings[id].hours.split(' ')[0] === 'Hafta' ? 'Ulaşım' : 'Bina')}</span>
                <h4>${l}</h4><p>${esc(D.buildings[id].locationDesc)}</p></a>`).join('')}</div>
          </div>
          <div class="card"><div class="card-header"><h3 class="card-title"><i class="fa-solid fa-bullhorn"></i> Son duyurular</h3><a class="link small" href="#/duyurular">Tümü →</a></div>
            ${pub.map(annCard).join('') || emptyState('fa-bullhorn', 'Duyuru yok', 'Yeni duyurular burada listelenir.')}</div>
        </div>
        <div class="stack">
          <div class="card"><div class="card-header"><h3 class="card-title"><i class="fa-solid fa-user-lock"></i> Girişle açılanlar</h3></div>
            <ul class="route-steps">
              <li class="route-step"><span class="step-num">1</span><span>Akademisyenlerin ofisi, ofis saatleri ve <strong>anlık durumu</strong> (ofiste / derste…)</span></li>
              <li class="route-step"><span class="step-num">2</span><span>Ders programın ve <strong>"sıradaki dersin nerede?"</strong> kartı</span></li>
              <li class="route-step"><span class="step-num">3</span><span>Hocana <strong>görüşme talebi</strong> gönderme ve bildirimler</span></li>
              <li class="route-step"><span class="step-num">4</span><span>Yeni öğrenci <strong>check-list</strong>'i ve fakülte duyuruları</span></li>
            </ul>
            <a class="btn btn-primary" style="width:100%; margin-top:12px;" href="#/giris">Demo hesapla giriş yap</a></div>
        </div>
      </div>`;
  }

  function nextClass() {
    const today = new Date().getDay();
    for (let i = 0; i < 7; i++) {
      const dn = D.days[(today + i) % 7];
      const list = D.schedule.filter(c => c.day === dn).sort((a, b) => a.start.localeCompare(b.start));
      for (const c of list) {
        if (i === 0 && API.toMin(c.end) <= nowMin()) continue;
        const now = i === 0 && API.toMin(c.start) <= nowMin();
        return { c, inDays: i, now, minsLeft: i === 0 ? API.toMin(c.start) - nowMin() : null };
      }
    }
    return null;
  }
  function nextClassCard() {
    const n = nextClass();
    if (!n) return '';
    const r = roomById(n.c.roomId); const st = staffById(n.c.staffId);
    const when = n.now ? '<span class="badge badge-red">Şu an derstesin</span>'
      : n.inDays === 0 ? `<span class="badge badge-amber">${n.minsLeft >= 60 ? Math.floor(n.minsLeft / 60) + ' sa ' : ''}${n.minsLeft % 60} dk sonra</span>`
      : `<span class="badge badge-blue">${n.inDays === 1 ? 'Yarın' : n.c.day}</span>`;
    return `<div class="card next-class">
      <div class="card-header"><h3 class="card-title"><i class="fa-solid fa-location-crosshairs"></i> Sıradaki dersin</h3>${when}</div>
      <p style="font-size:15px; font-weight:800; margin-bottom:4px;">${esc(n.c.course)}</p>
      <p class="small muted" style="margin-bottom:10px;"><i class="fa-solid fa-door-open"></i> ${esc(r.name)} • ${roomPlace(r)} &nbsp; <i class="fa-regular fa-clock"></i> ${n.c.day} ${n.c.start}–${n.c.end} &nbsp; <i class="fa-solid fa-user-tie"></i> ${esc(st.name)}</p>
      <a class="btn btn-primary" href="#/harita?oda=${r.id}"><i class="fa-solid fa-diamond-turn-right"></i> Haritada göster</a></div>`;
  }
  function staffMiniCard(s, { book = role() === 'student' } = {}) {
    const st = statusOf(s.id); const r = roomById(s.roomId);
    return `<div class="staff-card">
      <div class="row" style="justify-content:space-between;">
        <div class="row" style="flex-wrap:nowrap;"><div class="avatar t" aria-hidden="true">${initials(s.name)}</div>
          <div><h4><a href="#/akademisyen/${s.id}" style="color:inherit;">${esc(s.name)}</a></h4><div class="small muted">${esc(s.department)} • ${esc(r.name.split(' ')[0])} (${floorLabel(r.floor)})</div></div></div>
        ${statusBadge(s.id)}</div>
      ${st.note ? `<div class="status-note"><i class="fa-solid fa-comment-dots" aria-hidden="true"></i> "${esc(st.note)}"</div>` : ''}
      <div class="small muted" data-rel="${st.updatedAt}">Son güncelleme: ${relTime(st.updatedAt)}</div>
      ${officeHoursPills(s.id)}
      <div class="row"><a class="btn btn-outline btn-sm" href="#/harita?oda=${s.roomId}"><i class="fa-solid fa-map-pin"></i> Haritada göster</a>
        ${book ? `<button class="btn btn-primary btn-sm" data-act="book" data-id="${s.id}"><i class="fa-solid fa-envelope-open-text"></i> Görüşme talep et</button>` : ''}</div>
    </div>`;
  }
  function StudentHome(main) {
    const todays = D.schedule.filter(c => c.day === todayName());
    const myTeachers = [...new Set(D.schedule.map(c => c.staffId))].map(staffById);
    const done = (S.checklistProgress[session.username] || []).length;
    const reqs = S.meetingRequests.filter(r => r.studentUsername === session.username).slice(0, 3);
    main.innerHTML = `
      <div class="welcome-banner"><div><h2>Hoş geldin, ${esc(session.name.split(' ')[0])} 👋</h2>
        <p>Bilgisayar Mühendisliği • 1. sınıf • ${todayName()}: ${todays.length ? todays.length + ' dersin var' : 'bugün dersin yok'}</p></div>
        <a class="btn" href="#/checklist" style="background:#fff; color:#135b52;"><i class="fa-solid fa-list-check"></i> CHECK-LİST ${done}/${D.checklist.length}</a></div>
      <div class="dashboard-grid">
        <div class="stack">
          ${nextClassCard()}
          <div class="card"><div class="card-header"><h3 class="card-title"><i class="fa-solid fa-calendar-day"></i> Bugünün dersleri</h3><a class="link small" href="#/program">Haftalık program →</a></div>
            ${todays.length ? todays.map(classRow).join('') : emptyState('fa-mug-hot', 'Bugün dersin yok', 'Haftalık programına göz atabilirsin.', '<a class="btn btn-outline btn-sm" href="#/program">Ders programım</a>')}</div>
          <div class="card"><div class="card-header"><h3 class="card-title"><i class="fa-solid fa-list-check"></i> Check-list</h3><span class="small muted">${done}/${D.checklist.length}</span></div>
            <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${D.checklist.length}" aria-valuenow="${done}" aria-label="Check-list ilerlemesi"><div style="width:${Math.round(done / D.checklist.length * 100)}%"></div></div>
            ${checklistNext()}
            <div class="row" style="margin-top:10px;"><a class="btn btn-primary btn-sm" href="#/checklist"><i class="fa-solid fa-list-check"></i> Check-list'i aç</a>
              <button class="btn btn-outline btn-sm" data-act="welcome"><i class="fa-solid fa-hand-sparkles"></i> Karşılama mesajı</button></div></div>
        </div>
        <div class="stack">
          <div class="card"><div class="card-header"><h3 class="card-title"><i class="fa-solid fa-user-check"></i> Hocalarım — canlı durum</h3><span class="badge badge-green"><i class="fa-solid fa-signal"></i> Canlı</span></div>
            <div class="stack" style="gap:10px;">${myTeachers.slice(0, 4).map(s => staffMiniCard(s)).join('')}</div>
            <a class="link small" href="#/akademisyenler" style="display:inline-block; margin-top:10px;">Tüm akademisyenler →</a></div>
          <div class="card"><div class="card-header"><h3 class="card-title"><i class="fa-solid fa-handshake"></i> Görüşmelerim</h3><a class="link small" href="#/gorusmelerim">Tümü →</a></div>
            ${reqs.length ? reqs.map(meetingRowCompact).join('') : emptyState('fa-handshake', 'Henüz görüşme talebin yok', 'Bir hocanın kartından "Görüşme talep et"e bas.')}</div>
        </div>
      </div>`;
    if (!(S.welcomeSeen || {})[session.username]) {
      API.markWelcomeSeen().then(() => { S = API.snapshot(); }).catch(() => {});
      openWelcome();
    }
  }
  function checklistNext() {
    const done = S.checklistProgress[session.username] || [];
    const next = [...D.checklist].sort((a, b) => a.order - b.order).find(it => !done.includes(it.id));
    return next ? `<p class="small" style="margin-top:10px;">Sıradaki görev: <strong>${esc(next.title)}</strong> <span class="muted">· ${esc(next.place)}</span></p>`
      : '<p class="small" style="margin-top:10px;">🎉 Tüm görevleri tamamladın!</p>';
  }
  function placeLink(it) {
    if (it.roomId) return `#/harita?oda=${it.roomId}`;
    if (it.buildingId) return `#/harita?bina=${it.buildingId}`;
    return null;
  }
  function openWelcome() {
    const first = session.name.split(' ')[0];
    const done = S.checklistProgress[session.username] || [];
    openModal(`${modalHeader(`Hoş geldin, ${esc(first)}! 🎓`)}
      <p style="font-size:13.5px; line-height:1.55; margin-bottom:10px;">Munzur Üniversitesi ailesine katıldığın için çok mutluyuz. Kampüsteki ilk günlerini kolaylaştırmak için <strong>yapman gereken ${D.checklist.length} işi</strong> aşağıya sıraladık. Her birinin nerede yapıldığını haritada gösterebiliriz.</p>
      <ol style="list-style:none; padding:0; margin:0 0 12px;">${[...D.checklist].sort((a, b) => a.order - b.order).map(it => `
        <li class="route-step" style="margin-bottom:6px;"><span class="step-num">${done.includes(it.id) ? '✓' : it.order}</span>
          <span class="grow"><strong>${esc(it.title)}</strong>${it.tag ? ` <span class="badge badge-blue">${esc(it.tag)}</span>` : ''}<br>
          <span class="small muted"><i class="fa-solid fa-location-dot"></i> ${esc(it.place)}</span>
          ${placeLink(it) ? ` · <a class="link small" href="${placeLink(it)}">Haritada göster</a>` : ''}</span></li>`).join('')}</ol>
      <p class="small muted" style="margin-bottom:14px;">İlk üç iş merkezdeki <strong>Öğrenci İşleri</strong> binasında yapılır; öğrenci kimliğini ise kendi fakültenin öğrenci işlerinden (Ofis 1-22) alırsın. Bu listeye her zaman menüdeki <strong>Check-list</strong> sekmesinden ulaşabilir, tamamladıklarını işaretleyebilirsin.</p>
      <div class="row" style="justify-content:flex-end;"><button class="btn btn-outline" data-act="close-modal">Sonra bakarım</button>
        <a class="btn btn-primary" href="#/checklist"><i class="fa-solid fa-list-check"></i> Check-list'e git</a></div>`);
  }
  function classRow(c) {
    const r = roomById(c.roomId); const st = staffById(c.staffId);
    return `<div class="lesson-item"><div class="lesson-info"><h4>${esc(c.course)}</h4>
      <div class="lesson-meta"><span><i class="fa-solid fa-door-open"></i> <strong>${esc(r.name)}</strong> (${roomPlace(r)})</span><span><i class="fa-regular fa-clock"></i> ${c.start}–${c.end}</span><span>${esc(st.name)}</span></div></div>
      <a class="btn btn-primary btn-sm" href="#/harita?oda=${r.id}"><i class="fa-solid fa-map-pin"></i> Haritada göster</a></div>`;
  }

  function TeacherHome(main) {
    const me = staffById(session.staffId);
    const pending = S.meetingRequests.filter(r => r.staffId === me.id && r.status === 'beklemede');
    const upcoming = S.meetingRequests.filter(r => r.staffId === me.id && r.status === 'onaylandi').sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    main.innerHTML = `
      <div class="welcome-banner" style="background:linear-gradient(135deg,#164e63 0%,#1a7a6e 100%);">
        <div><h2>Hoş geldiniz, ${esc(me.name)}</h2><p>${esc(me.department)} • ${esc(roomById(me.roomId).name)} (${floorLabel(roomById(me.roomId).floor)})</p></div>
        <a class="btn" style="background:#fff; color:#164e63;" href="#/panel"><i class="fa-solid fa-sliders"></i> Panelim</a></div>
      <div class="dashboard-grid">
        <div class="stack">${statusControlCard(me)}</div>
        <div class="stack">
          <div class="card"><div class="card-header"><h3 class="card-title"><i class="fa-solid fa-inbox"></i> Bekleyen talepler</h3><span class="badge badge-amber">${pending.length} bekleyen</span></div>
            ${pending.length ? pending.map(teacherRequestCard).join('') : emptyState('fa-inbox', 'Bekleyen talep yok', 'Öğrenciler görüşme talebi gönderdiğinde burada ve zilde görünür.')}</div>
          <div class="card"><div class="card-header"><h3 class="card-title"><i class="fa-solid fa-calendar-check"></i> Onaylı görüşmeler</h3></div>
            ${upcoming.length ? upcoming.map(r => `<div class="lesson-item"><div class="lesson-info"><h4>${esc(API.userByName(r.studentUsername).name)}</h4><div class="lesson-meta"><span>${API.fmtDate(r.date)} ${r.start}</span><span>${esc(r.topic)}</span></div></div>${meetingBadge(r.status)}</div>`).join('')
              : emptyState('fa-calendar', 'Onaylı görüşme yok', 'Onayladığınız görüşmeler burada listelenir.')}</div>
        </div>
      </div>`;
  }

  /* ================= GİRİŞ (sahte UBYS) ================= */
  let loginTab = 'student';
  function LoginPage(main, params) {
    const next = params.get('next') || '/';
    const msg = params.get('msg');
    const teachers = D.users.filter(u => u.role === 'teacher');
    const isT = loginTab === 'teacher';
    main.innerHTML = `
    <div class="auth-wrap">
      <a class="auth-back" href="#/"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Kampüs rehberine dön</a>
      <div class="auth-card">
        <div class="auth-brand">
          <div class="auth-logo"><img src="assets/logo.png" alt="" onerror="this.replaceWith(Object.assign(document.createElement('i'),{className:'fa-solid fa-building-columns'}))"></div>
          <div><h2>MUNZUR KAMPÜS</h2><p>Kampüs Bilgi Sistemi</p></div>
        </div>
        <div class="auth-sim" role="note"><i class="fa-solid fa-flask" aria-hidden="true"></i> UBYS simülasyonu · gerçek sisteme bağlanmaz, gerçek şifrenizi girmeyin</div>
        ${msg ? `<div class="form-info" role="alert"><i class="fa-solid fa-lock"></i> ${esc(msg)}</div>` : ''}
        ${role() !== 'visitor' ? `<div class="form-info">Şu an <strong>${esc(session.name)}</strong> olarak giriş yaptınız. Başka bir hesapla girerseniz bu sekmedeki oturum değişir.</div>` : ''}
        <div class="auth-tabs" role="tablist" aria-label="Giriş türü">
          <button role="tab" aria-selected="${!isT}" class="${!isT ? 'active' : ''}" data-act="login-tab" data-t="student"><i class="fa-solid fa-user-graduate"></i> Öğrenci</button>
          <button role="tab" aria-selected="${isT}" class="${isT ? 'active' : ''}" data-act="login-tab" data-t="teacher"><i class="fa-solid fa-chalkboard-user"></i> Akademisyen</button>
        </div>
        <form id="loginForm" novalidate>
          <label class="lbl" for="lu">${isT ? 'Kullanıcı adı' : 'Öğrenci numarası veya kullanıcı adı'}</label>
          <div class="auth-field"><i class="fa-solid fa-user" aria-hidden="true"></i><input class="input-field" id="lu" autocomplete="username" placeholder="${isT ? 'ör. ayse.kaya' : 'ör. 260101001 ya da ogrenci'}" required></div>
          <label class="lbl" for="lp">Şifre</label>
          <div class="auth-field"><i class="fa-solid fa-lock" aria-hidden="true"></i><input class="input-field" id="lp" type="password" autocomplete="current-password" placeholder="Demo şifresi: 1234" required>
            <button type="button" class="auth-eye" data-act="toggle-pw" aria-label="Şifreyi göster"><i class="fa-solid fa-eye"></i></button></div>
          <div id="loginErr" class="form-error" role="alert" style="display:none; margin-bottom:10px;"></div>
          <button class="btn btn-primary auth-submit" type="submit"><i class="fa-solid fa-right-to-bracket"></i> Giriş yap</button>
          <div class="auth-links"><button type="button" class="linkbtn" data-act="forgot-pw">Şifremi unuttum</button><button type="button" class="linkbtn" data-act="as-visitor">Ziyaretçi olarak devam et →</button></div>
        </form>
        <div class="auth-divider"><span>veya hızlı demo girişi</span></div>
        ${!isT ? `
          <button class="demo-acc" data-act="demo-login" data-user="ogrenci"><div class="avatar">AY</div><div class="grow"><b>Ahmet Yılmaz</b><div class="small muted">Bilgisayar Müh. 1. sınıf • 260101001</div></div><i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>`
        : `<div class="auth-teachers">${teachers.map(u => {
            const s = staffById(u.staffId);
            return `<button class="demo-acc" data-act="demo-login" data-user="${u.username}"><div class="avatar t">${initials(u.name)}</div><div class="grow"><b>${esc(u.name)}</b><div class="small muted">${esc(s.department)}${u.username === 'ayse.kaya' ? ' • <strong>danışman, demo için önerilen</strong>' : ''}</div></div><i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>`;
          }).join('')}</div>`}
        <p class="auth-foot"><i class="fa-solid fa-circle-info" aria-hidden="true"></i> İpucu: bu sayfayı iki ayrı sekmede açıp birinde öğrenci, diğerinde akademisyen olarak girin; değişiklikler anında yansır.</p>
      </div>
    </div>`;
    $('#loginForm').onsubmit = async (e) => {
      e.preventDefault();
      const err = $('#loginErr'); err.style.display = 'none';
      if (!$('#lu').value.trim() || !$('#lp').value) { err.textContent = 'Kullanıcı adı ve şifre boş bırakılamaz.'; err.style.display = 'block'; return; }
      const btn = e.target.querySelector('button[type=submit]');
      try { await doLogin($('#lu').value, $('#lp').value, btn, next); }
      catch (ex) { err.textContent = ex.message || 'Giriş başarısız.'; err.style.display = 'block'; $('#lp').focus(); }
    };
  }
  async function doLogin(u, p, btn, next = '/') {
    if (btn) btn.disabled = true;
    try {
      session = await API.login(u, p);
      lastUnread = null; ohDraft = null;
      toast(`Hoş geldiniz, ${session.name}.`);
      const allowed = ROUTES.find(r => r.re.test(next));
      go('#' + (allowed && (!allowed.roles || allowed.roles.includes(session.role)) ? next : '/'));
    } finally { if (btn && btn.isConnected) btn.disabled = false; }
  }

  /* ================= HARİTA ================= */
  const mapState = { view: 'campus', building: 'muhendislik', floor: 0, room: null, routeStart: 'durak', routeEnd: 'muhendislik' };
  const ROOM_COLORS = {
    derslik: ['#dbeafe', '#2563eb'], lab: ['#e0e7ff', '#4f46e5'], amfi: ['#cffafe', '#0891b2'], ofis: ['#dcfce7', '#16a34a'],
    idari: ['#fee2e2', '#dc2626'], yemekhane: ['#ffedd5', '#ea580c'], wc: ['#f1f5f9', '#64748b'], asansor: ['#f3e8ff', '#7c3aed'],
    merdiven: ['#f3e8ff', '#7c3aed'], diger: ['#fef3c7', '#d97706']
  };

  function MapPage(main, params) {
    const oda = params.get('oda'), bina = params.get('bina');
    if (oda) {
      const r = roomById(oda);
      if (r) { Object.assign(mapState, { view: 'indoor', building: r.building, floor: r.floor, room: r.id, routeEnd: r.building }); }
      else toast('Bu oda bulunamadı. Haritanın genel görünümü açıldı.');
    } else if (bina && D.buildings[bina]) {
      Object.assign(mapState, { view: 'campus', building: bina, room: null, routeEnd: bina });
      if (mapState.routeStart === bina) mapState.routeStart = bina === 'durak' ? 'muhendislik' : 'durak';
      const fl = D.buildings[bina].floors; mapState.floor = fl.length ? fl[0] : 0;
    }
    const b = D.buildings[mapState.building];
    main.innerHTML = `
      <div class="map-layout">
        <div class="card map-canvas-card">
          <div class="map-toolbar">
            <div><h2 style="font-size:16px; font-weight:800;">${mapState.view === 'campus' ? 'Aktuluk Yerleşkesi' : esc(b.name) + ' — kat planı'}</h2>
              <p class="small muted">${mapState.view === 'campus' ? 'Etkileşimli binalara tıklayın ya da Tab ile gezinip Enter\'a basın.' : 'Odaya tıklayın ya da Tab + Enter ile seçin.'}</p></div>
            <div class="view-switcher" role="group" aria-label="Harita görünümü">
              <button class="${mapState.view === 'campus' ? 'active' : ''}" data-act="map-view" data-v="campus" aria-pressed="${mapState.view === 'campus'}"><i class="fa-solid fa-map"></i> Kampüs</button>
              <button class="${mapState.view === 'indoor' ? 'active' : ''}" data-act="map-view" data-v="indoor" aria-pressed="${mapState.view === 'indoor'}" ${b.floors.length ? '' : 'disabled title="Bu noktanın kat planı yok"'}><i class="fa-solid fa-layer-group"></i> Bina içi</button>
            </div>
          </div>
          <div class="building-chips" role="group" aria-label="Bina seç">
            ${Object.values(D.buildings).map(x => `<button class="b-chip ${x.id === mapState.building ? 'active' : ''}" data-act="map-building" data-b="${x.id}" aria-pressed="${x.id === mapState.building}"><span class="dot-swatch" style="background:${x.color};"></span> ${esc(x.short)}</button>`).join('')}
          </div>
          ${mapState.view === 'indoor' && b.floors.length > 1 ? `<div class="seg" role="group" aria-label="Kat seç">${b.floors.map(f => `<button class="${f === mapState.floor ? 'active' : ''}" data-act="map-floor" data-f="${f}" aria-pressed="${f === mapState.floor}">${floorLabel(f)}</button>`).join('')}</div>` : ''}
          <div class="svg-stage" id="mapStage" ${mapState.view === 'indoor' ? 'style="background:#f8fafc; padding:10px;"' : ''}></div>
          ${mapState.view === 'indoor' ? legendHtml() : ''}
        </div>
        <div class="stack" id="mapSide"></div>
      </div>`;
    if (mapState.view === 'campus') mountCampus(); else mountFloor();
    renderMapSide();
  }
  function legendHtml() {
    const types = [['derslik', 'Derslik'], ['lab', 'Lab'], ['amfi', 'Amfi'], ['ofis', 'Ofis'], ['idari', 'İdari'], ['diger', 'Ortak alan'], ['merdiven', 'Merdiven/asansör'], ['wc', 'WC']];
    return `<div class="legend">${types.map(([t, l]) => `<span><i class="sw" style="background:${ROOM_COLORS[t][0]}; border-color:${ROOM_COLORS[t][1]}"></i>${l}</span>`).join('')}<span><i class="sw" style="background:#fde047; border-color:#b45309"></i>Seçili</span></div>`;
  }

  /* ---------- geometri: yol/koridor ağı üzerinde en kısa rota ---------- */
  function segProject(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1]; const L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
    const q = [a[0] + t * dx, a[1] + t * dy];
    return { q, t, d: Math.hypot(p[0] - q[0], p[1] - q[1]) };
  }
  function routeOnPaths(paths, p, q) {
    const segs = [];
    paths.forEach(pl => { for (let i = 0; i < pl.length - 1; i++) segs.push([pl[i], pl[i + 1]]); });
    const near = (pt) => { let best = null; segs.forEach((s, i) => { const r = segProject(pt, s[0], s[1]); if (!best || r.d < best.d) best = { ...r, i }; }); return best; };
    const np = near(p), nq = near(q);
    const key = (pt) => `${pt[0].toFixed(1)},${pt[1].toFixed(1)}`;
    const nodes = new Map();
    const node = (pt) => { const k = key(pt); if (!nodes.has(k)) nodes.set(k, { pt, adj: [] }); return k; };
    const link = (a, b) => { const ka = node(a), kb = node(b); if (ka === kb) return; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); nodes.get(ka).adj.push([kb, d]); nodes.get(kb).adj.push([ka, d]); };
    segs.forEach((s, i) => {
      const extra = [];
      if (np.i === i) extra.push(np); if (nq.i === i) extra.push(nq);
      const pts = [s[0], ...extra.sort((a, b) => a.t - b.t).map(e => e.q), s[1]];
      for (let j = 0; j < pts.length - 1; j++) link(pts[j], pts[j + 1]);
    });
    const src = node(np.q), dst = node(nq.q);
    const dist = new Map([[src, 0]]), prev = new Map(), done = new Set();
    while (true) {
      let u = null, best = Infinity;
      dist.forEach((d, k) => { if (!done.has(k) && d < best) { best = d; u = k; } });
      if (u === null || u === dst) break;
      done.add(u);
      nodes.get(u).adj.forEach(([v, w]) => { const nd = best + w; if (nd < (dist.has(v) ? dist.get(v) : Infinity)) { dist.set(v, nd); prev.set(v, u); } });
    }
    const chain = []; let cur = dst;
    while (cur) { chain.unshift(nodes.get(cur).pt); if (cur === src) break; cur = prev.get(cur); }
    const pts = [p, ...chain, q];
    let length = 0; for (let i = 0; i < pts.length - 1; i++) length += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    return { points: pts, length };
  }
  const ptsAttr = (pts) => pts.map(p => `${Math.round(p[0] * 10) / 10},${Math.round(p[1] * 10) / 10}`).join(' ');
  const polyCenter = (poly) => [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];

  function campusRoute() {
    const sb = D.buildings[mapState.routeStart], eb = D.buildings[mapState.routeEnd];
    if (!sb || !eb || sb.id === eb.id) return null;
    return routeOnPaths(D.roads, sb.door, eb.door);
  }
  function mapLabel(x, y, text, cls) {
    const w = Math.round(text.length * 6.1 + 14);
    return `<g class="mlabel ${cls}" transform="translate(${x},${y})"><rect x="${-w / 2}" y="-10" width="${w}" height="20" rx="10"/><text y="4" text-anchor="middle">${esc(text)}</text></g>`;
  }
  function mountCampus() {
    const C = D.campus;
    const passive = D.campusPassive.map(b => `<g class="bld passive" data-passive="${esc(b.name)}" tabindex="0" role="button" aria-label="${esc(b.name)} (pilot kapsamda değil)"><polygon points="${ptsAttr(b.poly)}"/></g>`).join('');
    const active = Object.values(D.buildings).map(b => `<g class="bld active ${b.id === mapState.building ? 'sel' : ''}" data-building="${b.id}" tabindex="0" role="button" aria-label="${esc(b.name)} — bilgi${b.floors.length ? ' ve kat planı' : ''}" ${b.id === mapState.building ? 'aria-current="true"' : ''}>
        <polygon points="${ptsAttr(b.poly)}"/>${b.pin ? `<circle cx="${polyCenter(b.poly)[0]}" cy="${polyCenter(b.poly)[1]}" r="11" class="pin"/><text x="${polyCenter(b.poly)[0]}" y="${polyCenter(b.poly)[1] + 4}" text-anchor="middle" font-size="12" pointer-events="none">🚐</text>` : ''}</g>`).join('');
    const labels = D.campusPassive.map(b => mapLabel(b.label[0], b.label[1], b.name, 'p')).join('') +
      Object.values(D.buildings).map(b => mapLabel(b.label[0], b.label[1], b.short, b.id === mapState.building ? 'a sel' : 'a')).join('');
    const r = campusRoute();
    const sb = D.buildings[mapState.routeStart], eb = D.buildings[mapState.routeEnd];
    $('#mapStage').innerHTML = `<svg class="campus-svg" viewBox="0 0 ${C.width} ${C.height}" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Aktuluk Yerleşkesi kampüs haritası">
      <image href="${C.image}" x="0" y="0" width="${C.width}" height="${C.height}"/>
      ${passive}${active}
      ${r ? `<polyline points="${ptsAttr(r.points)}" class="route-line"/><circle cx="${sb.door[0]}" cy="${sb.door[1]}" r="7" fill="#16a34a" stroke="#fff" stroke-width="2.5"/><circle cx="${eb.door[0]}" cy="${eb.door[1]}" r="8" fill="#dc2626" stroke="#fff" stroke-width="2.5"/>` : ''}
      <g pointer-events="none">${labels}</g></svg>`;
  }
  function drawCampusRoute() { if (mapState.view === 'campus') mountCampus(); }

  function wrapText(text, maxChars) {
    const words = text.split(' '); const lines = []; let cur = '';
    words.forEach(w => { if ((cur + ' ' + w).trim().length > maxChars && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); });
    if (cur) lines.push(cur);
    return lines.slice(0, 3);
  }
  const shapeCenter = (sh) => [sh.x + sh.w / 2, sh.y + sh.h / 2];
  function mountFloor() {
    const key = `${mapState.building}-${mapState.floor}`;
    const plan = D.floorplans[key];
    const stage = $('#mapStage');
    if (!plan) { stage.innerHTML = emptyState('fa-drafting-compass', 'Kat planı henüz çizilmedi', 'Bu bina için kroki eklenecek.'); return; }
    const selRoom = mapState.room && roomById(mapState.room);
    const sel = selRoom && selRoom.building === mapState.building && selRoom.floor === mapState.floor ? selRoom.id : null;
    const [vx, vy, vw, vh] = plan.viewBox;
    const big = plan.labelSize;
    const decor = (plan.decor || []).map(d => {
      const cx = d.x + d.w / 2, cy = d.y + d.h / 2;
      const lbl = d.label ? `<text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="${d.small ? 8 : 11}" font-weight="700" fill="#94a3b8" letter-spacing="${d.small ? 0 : 2}" ${d.vertical ? `transform="rotate(-90 ${cx} ${cy})"` : ''}>${d.label}</text>` : '';
      return `<rect x="${d.x}" y="${d.y}" width="${d.w}" height="${d.h}" fill="${d.fill || '#e5e7eb'}" stroke="#cbd5e1" stroke-width="1"/>${lbl}`;
    }).join('');
    const shapes = plan.shapes.map(sh => {
      const r = roomById(sh.roomId); const [fill, stroke] = ROOM_COLORS[r.type];
      const s = (r.type === 'ofis') ? staffByRoom(r.id) : null;
      const st = s && canSeeStaff() ? statusOf(s.id) : null;
      const small = sh.w < 60 || sh.h < 30;
      const fs = small ? 9.5 : big;
      const [cx, cy] = shapeCenter(sh);
      let lines;
      if (['merdiven', 'asansor'].includes(r.type)) lines = [];
      else if (sh.code !== undefined) lines = sh.code ? [sh.code] : [];
      else lines = wrapText(r.name, Math.max(6, Math.floor(sh.w / (fs * 0.62))));
      if (!small && r.type === 'derslik') lines.push('Derslik');
      if (!small && s && canSeeStaff() && sh.code === undefined) lines.push(shortName(s.name));
      const lh = fs * 1.2; const top = cy - (lines.length - 1) * lh / 2 + fs * 0.35;
      const emoji = { merdiven: '🪜', asansor: '🛗' }[r.type];
      const label = `${r.name}, ${D.roomTypes[r.type]}${s && canSeeStaff() ? ', ' + s.name + ', durum: ' + D.statuses[st.status].label : ''}`;
      return `<g class="room ${sel === r.id ? 'sel' : ''}" data-room="${r.id}" role="button" tabindex="0" aria-label="${esc(label)}" ${sel === r.id ? 'aria-current="true"' : ''}>
        <rect x="${sh.x}" y="${sh.y}" width="${sh.w}" height="${sh.h}" rx="${small ? 2 : 4}" fill="${fill}" stroke="${stroke}" stroke-width="${small ? 1 : 1.6}"/>
        ${lines.map((l, i) => `<text x="${cx}" y="${top + i * lh}" text-anchor="middle" font-size="${i === 0 ? fs : fs * 0.72}" font-weight="${i === 0 ? 800 : 600}" fill="#1f2937">${esc(l)}</text>`).join('')}
        ${emoji ? `<text x="${cx}" y="${cy + Math.min(sh.w, sh.h) * 0.22}" text-anchor="middle" font-size="${Math.min(22, Math.min(sh.w, sh.h) * 0.6)}">${emoji}</text>` : ''}
        ${st ? `<circle cx="${sh.x + sh.w - 6}" cy="${sh.y + 6}" r="4.5" fill="${D.statuses[st.status].dot}" stroke="#fff" stroke-width="1"/>` : ''}
      </g>`;
    }).join('');
    let route = '';
    if (sel && plan.start && plan.start !== sel) {
      const a = plan.shapes.find(x => x.roomId === plan.start), z = plan.shapes.find(x => x.roomId === sel);
      const rr = routeOnPaths(plan.paths, shapeCenter(a), shapeCenter(z));
      const pts = rr.points.slice(1, -1); const p0 = pts[0], p1 = pts[pts.length - 1];
      const sw = vw / 200;
      route = `<polyline points="${ptsAttr(pts)}" fill="none" stroke="#ef4444" stroke-width="${sw}" stroke-dasharray="${sw * 2.2} ${sw * 1.5}" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>
        <circle cx="${p0[0]}" cy="${p0[1]}" r="${sw * 1.6}" fill="#16a34a" stroke="#fff" stroke-width="2" pointer-events="none"/><circle cx="${p1[0]}" cy="${p1[1]}" r="${sw * 1.6}" fill="#dc2626" stroke="#fff" stroke-width="2" pointer-events="none"/>`;
    }
    stage.innerHTML = `<svg class="floor-svg" viewBox="${vx} ${vy} ${vw} ${vh}" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="${esc(D.buildings[mapState.building].name)} ${floorLabel(mapState.floor)} planı" style="background:#fff; border-radius:10px;">
      ${decor}${shapes}${route}</svg>`;
    if (sel) setTimeout(() => { const el = $(`[data-room="${sel}"]`); if (el && document.activeElement === document.body) el.focus({ preventScroll: true }); }, 0);
  }

  function renderMapSide() {
    const side = $('#mapSide'); if (!side) return;
    let info = '';
    const r = mapState.room ? roomById(mapState.room) : null;
    if (mapState.view === 'indoor' && r && r.building === mapState.building) info = roomInfoCard(r);
    else info = buildingInfoCard(D.buildings[mapState.building]);
    const opts = (sel) => Object.values(D.buildings).map(b => `<option value="${b.id}" ${b.id === sel ? 'selected' : ''}>${esc(b.name)}</option>`).join('');
    const sb = D.buildings[mapState.routeStart], eb = D.buildings[mapState.routeEnd];
    const rt = campusRoute();
    const dist = rt ? Math.round(rt.length * D.metersPerPx / 10) * 10 : 0;
    side.innerHTML = info + `
      <div class="card"><div class="card-header"><h3 class="card-title"><i class="fa-solid fa-route"></i> Kampüs içi rota</h3></div>
        <label class="lbl" for="rStart">Nereden</label><select id="rStart" class="select-field" data-act-change="route">${opts(mapState.routeStart)}</select>
        <label class="lbl" for="rEnd" style="margin-top:8px;">Nereye</label><select id="rEnd" class="select-field" data-act-change="route">${opts(mapState.routeEnd)}</select>
        ${!rt ? '<p class="small muted" style="margin-top:10px;">Başlangıç ve hedef aynı.</p>' : `
        <p style="font-size:12.5px; font-weight:700; color:var(--primary-dark); margin-top:10px;">~${dist} m • ${Math.max(1, Math.round(dist / 75))} dk yürüyüş</p>
        <ul class="route-steps">
          <li class="route-step"><span class="step-num">1</span><span><strong>${esc(sb.name)}</strong> önünden yola çıkın.</span></li>
          <li class="route-step"><span class="step-num">2</span><span>Haritadaki sarı kesikli çizgiyi izleyin; hedef: <strong>${esc(eb.locationDesc)}</strong>.</span></li>
          <li class="route-step"><span class="step-num">3</span><span><strong>${esc(eb.name)}</strong> girişine ulaştınız.${eb.floors.length ? ' Bina içi görünüme geçerek odayı bulun.' : ''}</span></li>
        </ul>`}
        ${mapState.view !== 'campus' ? '<button class="btn btn-outline btn-sm" style="margin-top:10px;" data-act="map-view" data-v="campus"><i class="fa-solid fa-map"></i> Rotayı kampüs haritasında gör</button>' : ''}
      </div>`;
  }
  function buildingInfoCard(b) {
    const count = D.rooms.filter(r => r.building === b.id && !['wc', 'merdiven', 'asansor'].includes(r.type)).length;
    return `<div class="card"><div class="card-header"><h3 class="card-title"><span class="dot-swatch" style="background:${b.color}"></span> ${esc(b.name)}</h3></div>
      <dl class="info-grid"><dt>Konum</dt><dd>${esc(b.locationDesc)}</dd><dt>Saatler</dt><dd>${esc(b.hours)}</dd>${b.floors.length ? `<dt>Katlar</dt><dd>${b.floors.map(floorLabel).join(', ')}</dd><dt>Birim</dt><dd>${count} oda/birim</dd>` : ''}</dl>
      <p class="small muted" style="margin-top:8px;">${esc(b.details)}</p>
      ${b.services ? `<div class="oh-list" style="margin-top:8px;">${b.services.map(x => `<span class="oh-pill">${esc(x)}</span>`).join('')}</div>` : ''}
      ${!b.floors.length && b.id !== 'durak' ? '<p class="small muted" style="margin-top:8px;"><i class="fa-solid fa-circle-info"></i> Bu bina için iç plan yok; rota bina girişine kadar gösterilir.</p>' : ''}
      <div class="row" style="margin-top:10px;">${b.floors.length ? `<button class="btn btn-primary btn-sm" data-act="map-view" data-v="indoor"><i class="fa-solid fa-door-open"></i> Kat planına gir</button>` : ''}
        <button class="btn btn-outline btn-sm" data-act="route-to" data-b="${b.id}"><i class="fa-solid fa-location-arrow"></i> Buraya rota</button></div></div>`;
  }
  function roomInfoCard(r) {
    const s = r.type === 'ofis' ? staffByRoom(r.id) : null;
    const lessons = role() === 'student' ? D.schedule.filter(c => c.roomId === r.id) : [];
    const plan = D.floorplans[`${r.building}-${r.floor}`];
    const startRoom = plan && plan.start ? roomById(plan.start) : null;
    let personHtml = '';
    if (s) {
      if (canSeeStaff()) {
        const st = statusOf(s.id);
        personHtml = `<div class="staff-card" style="margin-top:10px;">
          <div class="row" style="justify-content:space-between;"><b><a href="#/akademisyen/${s.id}" style="color:inherit;">${esc(s.name)}</a></b>${statusBadge(s.id)}</div>
          <div class="small muted">${esc(s.department)} • ${esc(s.email)}</div>
          ${st.note ? `<div class="status-note">"${esc(st.note)}"</div>` : ''}
          <div class="small muted" data-rel="${st.updatedAt}">Son güncelleme: ${relTime(st.updatedAt)}</div>
          ${officeHoursPills(s.id)}
          ${role() === 'student' ? `<button class="btn btn-primary btn-sm" data-act="book" data-id="${s.id}"><i class="fa-solid fa-envelope-open-text"></i> Görüşme talep et</button>` : ''}</div>`;
      } else personHtml = `<div style="margin-top:10px;">${lockCard('Bu ofisin sahibi, ofis saatleri ve anlık durumu kişisel bilgidir.')}</div>`;
    }
    const shape = plan ? plan.shapes.find(x => x.roomId === r.id) : null;
    const multi = D.buildings[r.building].floors.length > 1;
    const steps = startRoom && startRoom.id !== r.id ? `<ul class="route-steps">
        <li class="route-step"><span class="step-num">1</span><span>${r.floor === 0 || !multi ? `<strong>${esc(startRoom.name.replace(/ \(.*\)/, ''))}</strong> noktasından başlayın.` : `Öğrenci girişinden girip <strong>1. koridorun yanındaki merdivenle ${floorLabel(r.floor)}</strong>a çıkın (asansör idari blokta).`}</span></li>
        <li class="route-step"><span class="step-num">2</span><span>Kat planındaki kırmızı kesikli çizgiyi izleyin.</span></li>
        <li class="route-step"><span class="step-num">3</span><span><strong>${esc(r.name)}</strong>${shape && shape.area ? ` — ${esc(shape.area)}` : ''}.</span></li></ul>` : '';
    return `<div class="card" aria-live="polite"><div class="card-header"><h3 class="card-title"><i class="fa-solid fa-door-open"></i> ${esc(r.name)}</h3><span class="badge badge-blue">${D.roomTypes[r.type]}</span></div>
      <dl class="info-grid"><dt>Bina</dt><dd>${esc(D.buildings[r.building].name)}</dd><dt>Kat</dt><dd>${floorLabel(r.floor)}</dd>
        ${r.capacity ? `<dt>Kapasite</dt><dd>${r.capacity} kişi</dd>` : ''}<dt>Erişim</dt><dd>${r.accessible ? '<i class="fa-solid fa-wheelchair" aria-hidden="true"></i> Engelsiz erişim uygun' : 'Merdiven — asansörü kullanın'}</dd><dt>Kod</dt><dd>${r.id}</dd></dl>
      ${lessons.length ? `<div class="status-note" style="margin-top:10px;"><i class="fa-solid fa-calendar-day"></i> Bu odada dersin var: ${lessons.map(c => `<strong>${esc(c.course)}</strong> (${c.day} ${c.start})`).join(', ')}</div>` : ''}
      ${personHtml}${steps}
      <div class="row" style="margin-top:10px;"><button class="btn btn-outline btn-sm" data-act="copy-link" data-room="${r.id}"><i class="fa-solid fa-link"></i> Bağlantıyı kopyala</button></div></div>`;
  }
  function selectRoom(id) {
    mapState.room = id;
    history.replaceState(null, '', `#/harita?oda=${id}`);
    mountFloor(); renderMapSide();
    const el = $(`[data-room="${id}"]`); if (el) el.focus({ preventScroll: true });
    announce(`${roomById(id).name} seçildi.`);
  }

  /* ================= BİRİM REHBERİ ================= */
  function GuidePage(main) {
    main.innerHTML = `<h2 class="page-title">Birim rehberi</h2><p class="page-sub">Pilot kapsamdaki binalar, çalışma saatleri ve içlerindeki birimler.</p>
      <div class="two-col-desktop">${Object.values(D.buildings).map(b => {
        const rooms = D.rooms.filter(r => r.building === b.id && !['wc', 'merdiven', 'asansor', 'ofis', 'derslik'].includes(r.type));
        const nClass = D.rooms.filter(r => r.building === b.id && r.type === 'derslik').length;
        return `<div class="card"><div class="card-header"><h3 class="card-title"><span class="dot-swatch" style="background:${b.color}"></span> ${esc(b.name)}</h3>
          <a class="btn btn-primary btn-sm" href="#/harita?bina=${b.id}"><i class="fa-solid fa-map-pin"></i> Haritada</a></div>
          <p class="small muted">${esc(b.locationDesc)} • <strong>${esc(b.hours)}</strong></p><p class="small" style="margin:6px 0 10px;">${esc(b.details)}</p>${nClass ? `<p class="small muted" style="margin-bottom:8px;"><i class="fa-solid fa-chalkboard"></i> ${nClass} derslik: D-001 … D-${b.floors.length - 1}10 (ilk rakam = kat)</p>` : ''}
          ${rooms.length ? `<div class="oh-list">${rooms.map(r => `<a class="oh-pill" style="text-decoration:none; color:inherit;" href="#/harita?oda=${r.id}">${esc(r.name)}${b.floors.length > 1 ? ' · ' + floorLabel(r.floor) : ''}</a>`).join('')}</div>` : b.services ? `<div class="oh-list">${b.services.map(x => `<span class="oh-pill">${esc(x)}</span>`).join('')}</div>` : ''}</div>`;
      }).join('')}</div>`;
  }

  /* ================= DUYURULAR ================= */
  function allAnnouncements() {
    return [...S.announcements, ...D.announcements].sort((a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || '')));
  }
  function annCard(a) {
    const author = a.authorStaffId ? staffById(a.authorStaffId) : null;
    const isNew = a.createdAt && (Date.now() - new Date(a.createdAt)) < 864e5;
    return `<article class="ann-card"><div class="row"><span class="badge ${a.audience === 'faculty' ? 'badge-blue' : 'badge-green'}">${a.audience === 'faculty' ? 'Fakülte' : 'Genel'}</span>${isNew ? '<span class="badge badge-amber">Yeni</span>' : ''}</div>
      <h4>${esc(a.title)}</h4><p>${esc(a.body)}</p>
      <div class="meta"><i class="fa-regular fa-calendar"></i> ${new Date(a.date + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}${author ? ` • ${esc(author.name)}` : ' • Munzur Üniversitesi'}</div></article>`;
  }
  let annFilter = 'all';
  function AnnouncementsPage(main) {
    const loggedIn = role() !== 'visitor';
    let list = allAnnouncements().filter(a => loggedIn || a.audience === 'public');
    if (loggedIn && annFilter !== 'all') list = list.filter(a => a.audience === annFilter);
    main.innerHTML = `<h2 class="page-title">Duyurular</h2><p class="page-sub">${loggedIn ? 'Genel ve fakülteye özel duyurular, yeniden eskiye.' : 'Kampüs geneli duyurular, yeniden eskiye.'}</p>
      ${loggedIn ? `<div class="seg" role="group" aria-label="Duyuru filtresi" style="margin-bottom:12px;">${[['all', 'Tümü'], ['public', 'Genel'], ['faculty', 'Fakülte']].map(([k, l]) => `<button class="${annFilter === k ? 'active' : ''}" aria-pressed="${annFilter === k}" data-act="ann-filter" data-k="${k}">${l}</button>`).join('')}</div>` : `<div style="margin-bottom:12px;">${lockCard('Fakülteye özel duyurular yalnızca giriş yapan kullanıcılara gösterilir.')}</div>`}
      <div class="card">${list.length ? list.map(annCard).join('') : emptyState('fa-bullhorn', 'Bu filtrede duyuru yok', 'Başka bir filtre seçmeyi deneyin.')}</div>`;
  }

  /* ================= AKADEMİSYEN REHBERİ ================= */
  const staffFilter = { dept: '', q: '' };
  function StaffPage(main) {
    const depts = [...new Set(D.staff.map(s => s.department))];
    main.innerHTML = `<h2 class="page-title">Akademisyen rehberi</h2><p class="page-sub">Ofis, ofis saatleri ve <strong>canlı durum</strong>. Hocalar durumlarını değiştirdiğinde bu sayfa yenilemeden güncellenir.</p>
      <div class="filters"><label class="sr-only" for="fDept">Bölüm</label><select id="fDept" class="select-field"><option value="">Tüm bölümler</option>${depts.map(d => `<option ${staffFilter.dept === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select>
        <label class="sr-only" for="fQ">İsimle filtrele</label><input id="fQ" class="input-field" placeholder="İsimle filtrele…" value="${esc(staffFilter.q)}"></div>
      <div id="staffList" class="two-col-desktop"></div>`;
    const draw = () => {
      const q = norm(staffFilter.q);
      const list = D.staff.filter(s => (!staffFilter.dept || s.department === staffFilter.dept) && (!q || norm(s.name).includes(q)));
      $('#staffList').innerHTML = list.length ? list.map(s => staffMiniCard(s)).join('') : `<div class="card">${emptyState('fa-user-slash', 'Eşleşen akademisyen yok', 'Filtreyi temizleyip tekrar deneyin.', '<button class="btn btn-outline btn-sm" data-act="clear-staff-filter">Filtreyi temizle</button>')}</div>`;
    };
    $('#fDept').onchange = (e) => { staffFilter.dept = e.target.value; draw(); };
    $('#fQ').oninput = (e) => { staffFilter.q = e.target.value; draw(); };
    draw();
  }

  function StaffDetailPage(main, params, m) {
    const s = staffById(m[1]);
    if (!s) { main.innerHTML = NotFound('Akademisyen bulunamadı.'); return; }
    const r = roomById(s.roomId); const st = statusOf(s.id);
    const mine = role() === 'student' ? S.meetingRequests.filter(x => x.staffId === s.id && x.studentUsername === session.username) : [];
    const courses = D.schedule.filter(c => c.staffId === s.id);
    main.innerHTML = `<a class="link small" href="#/akademisyenler">← Akademisyen rehberi</a>
      <div class="dashboard-grid" style="margin-top:10px;">
        <div class="card"><div class="row" style="justify-content:space-between; margin-bottom:12px;">
            <div class="row" style="flex-wrap:nowrap;"><div class="avatar t" style="width:52px; height:52px; font-size:16px;">${initials(s.name)}</div>
              <div><h2 style="font-size:18px; font-weight:800;">${esc(s.name)}</h2><div class="small muted">${esc(s.department)}</div></div></div>
            ${statusBadge(s.id)}</div>
          ${st.note ? `<div class="status-note" style="margin-bottom:8px;"><i class="fa-solid fa-comment-dots"></i> "${esc(st.note)}"</div>` : ''}
          <div class="small muted" data-rel="${st.updatedAt}" style="margin-bottom:12px;">Son güncelleme: ${relTime(st.updatedAt)}</div>
          <dl class="info-grid"><dt>Ofis</dt><dd>${esc(r.name)} — ${roomPlace(r)}</dd><dt>E-posta</dt><dd>${esc(s.email)}</dd><dt>Unvan</dt><dd>${esc(s.title)}</dd></dl>
          <h4 style="font-size:13px; margin:14px 0 6px;">Ofis saatleri</h4>${officeHoursPills(s.id)}
          <div class="row" style="margin-top:14px;"><a class="btn btn-outline" href="#/harita?oda=${r.id}"><i class="fa-solid fa-map-pin"></i> Ofisi haritada göster</a>
            ${role() === 'student' ? `<button class="btn btn-primary" data-act="book" data-id="${s.id}"><i class="fa-solid fa-envelope-open-text"></i> Görüşme talep et</button>` : ''}</div></div>
        <div class="stack">
          ${role() === 'student' ? `<div class="card"><div class="card-header"><h3 class="card-title"><i class="fa-solid fa-handshake"></i> Bu hocayla görüşmelerim</h3></div>${mine.length ? mine.map(meetingRowCompact).join('') : emptyState('fa-handshake', 'Görüşme yok', 'Ofis saatlerinden birine talep gönderebilirsin.')}</div>` : ''}
          <div class="card"><div class="card-header"><h3 class="card-title"><i class="fa-solid fa-book"></i> Verdiği dersler (demo programı)</h3></div>
            ${courses.length ? courses.map(c => `<div class="lesson-item"><div class="lesson-info"><h4>${esc(c.course)}</h4><div class="lesson-meta"><span>${c.day} ${c.start}–${c.end}</span><span>${esc(roomById(c.roomId).name)}</span></div></div></div>`).join('') : emptyState('fa-book', 'Ders bilgisi yok', 'Demo öğrencinin programında bu hocanın dersi bulunmuyor.')}</div>
        </div></div>`;
  }

  /* ================= GÖRÜŞME TALEBİ FORMU (modal) ================= */
  function openBooking(staffId) {
    if (role() !== 'student') { go(`#/giris?msg=${encodeURIComponent('Görüşme talebi için öğrenci girişi yapmalısınız.')}`); return; }
    const s = staffById(staffId);
    const open = S.meetingRequests.find(r => r.studentUsername === session.username && r.staffId === staffId && (r.status === 'beklemede' || r.status === 'alternatif'));
    if (open) {
      openModal(`${modalHeader('Görüşme talebi')}${emptyState('fa-hourglass-half', 'Yanıt bekleyen talebin var', `${esc(s.name)} için ${API.fmtDate(open.date)} ${open.start} talebin henüz sonuçlanmadı. Aynı hocaya aynı anda tek talep gönderilebilir.`, '<a class="btn btn-primary btn-sm" href="#/gorusmelerim" data-act="close-modal">Görüşmelerime git</a>')}`);
      return;
    }
    const days = API.availableSlots(staffId);
    if (!days.length) {
      openModal(`${modalHeader('Görüşme talebi')}${emptyState('fa-calendar-xmark', 'Uygun ofis saati yok', `${esc(s.name)} için önümüzdeki 3 haftada boş ofis saati dilimi bulunmuyor.`)}`);
      return;
    }
    openModal(`${modalHeader('Görüşme talebi gönder')}
      <p class="small muted" style="margin-bottom:12px;">Alıcı: <strong>${esc(s.name)}</strong> • ${esc(roomById(s.roomId).name)}<br>Sadece ofis saatlerindeki 15 dakikalık boş dilimler listelenir.</p>
      <form id="bookForm" novalidate class="stack" style="gap:10px;">
        <div class="row" style="flex-wrap:nowrap;"><div class="grow"><label class="lbl" for="bDate">Tarih</label><select id="bDate" class="select-field">${days.map(d => `<option value="${d.date}">${API.fmtDate(d.date)}</option>`).join('')}</select></div>
          <div style="width:120px;"><label class="lbl" for="bTime">Saat</label><select id="bTime" class="select-field"></select></div></div>
        <div><label class="lbl" for="bTopic">Konu</label><input id="bTopic" class="input-field" maxlength="80" placeholder="ör. Ödev hakkında" required></div>
        <div><label class="lbl" for="bMsg">Mesaj (isteğe bağlı)</label><textarea id="bMsg" class="input-field" maxlength="400" placeholder="Hocanıza kısaca açıklayın…"></textarea></div>
        <div id="bErr" class="form-error" role="alert" style="display:none;"></div>
        <div class="row" style="justify-content:flex-end;"><button type="button" class="btn btn-outline" data-act="close-modal">Vazgeç</button>
          <button type="submit" class="btn btn-primary"><i class="fa-solid fa-paper-plane"></i> Talebi gönder</button></div>
      </form>`, box => {
      const fill = () => { const d = days.find(x => x.date === $('#bDate', box).value); $('#bTime', box).innerHTML = d.slots.map(t => `<option>${t}</option>`).join(''); };
      $('#bDate', box).onchange = fill; fill();
      $('#bookForm', box).onsubmit = async (e) => {
        e.preventDefault();
        const err = $('#bErr', box); err.style.display = 'none';
        try {
          await run(e.target.querySelector('[type=submit]'), () => API.createMeetingRequest({ staffId, date: $('#bDate', box).value, start: $('#bTime', box).value, topic: $('#bTopic', box).value, message: $('#bMsg', box).value }), 'Talebiniz gönderildi. Hocanız onayladığında bildirim alacaksınız.');
          closeModal(); render();
        } catch (ex) { err.textContent = ex.message; err.style.display = 'block'; }
      };
    });
  }

  /* ================= ÖĞRENCİ SAYFALARI ================= */
  function meetingBadge(status) {
    const m = { beklemede: ['badge-amber', 'fa-hourglass-half', 'Onay bekliyor'], onaylandi: ['badge-green', 'fa-circle-check', 'Onaylandı'], reddedildi: ['badge-red', 'fa-circle-xmark', 'Reddedildi'], alternatif: ['badge-blue', 'fa-clock-rotate-left', 'Başka saat önerildi'], iptal: ['badge-gray', 'fa-ban', 'İptal edildi'] }[status];
    return `<span class="badge ${m[0]}"><i class="fa-solid ${m[1]}" aria-hidden="true"></i> ${m[2]}</span>`;
  }
  function meetingRowCompact(r) {
    return `<div class="lesson-item"><div class="lesson-info"><h4>${esc(r.topic)}</h4><div class="lesson-meta"><span><i class="fa-regular fa-clock"></i> ${API.fmtDate(r.date)} ${r.start}</span><span>${esc(staffById(r.staffId).name)}</span></div></div>${meetingBadge(r.status)}</div>`;
  }
  function SchedulePage(main) {
    const week = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma'];
    main.innerHTML = `<h2 class="page-title">Ders programım</h2><p class="page-sub">2026-2027 Güz • Bilgisayar Mühendisliği 1. sınıf (UBYS simülasyonu)</p>
      ${nextClassCard()}<div class="card" style="margin-top:16px;"><div class="week-grid">${week.map(d => {
        const list = D.schedule.filter(c => c.day === d).sort((a, b) => a.start.localeCompare(b.start));
        return `<div class="day-col ${d === todayName() ? 'today' : ''}"><h4>${d}${d === todayName() ? ' · bugün' : ''}</h4>${list.length ? list.map(c => {
          const r = roomById(c.roomId);
          return `<div class="class-box"><b>${esc(c.course)}</b>${c.start}–${c.end}<br>${esc(r.name)} · ${roomPlace(r)}<br><span class="muted">${esc(staffById(c.staffId).name)}</span><br>
            <a class="link" href="#/harita?oda=${r.id}"><i class="fa-solid fa-map-pin"></i> Haritada göster</a></div>`;
        }).join('') : '<p class="small muted">Ders yok</p>'}</div>`;
      }).join('')}</div></div>`;
  }
  function ChecklistPage(main) {
    const done = S.checklistProgress[session.username] || [];
    const pct = Math.round(done.length / D.checklist.length * 100);
    main.innerHTML = `<div class="row" style="justify-content:space-between; align-items:flex-start;"><div><h2 class="page-title">Check-list</h2><p class="page-sub">Yeni öğrenci olarak yapman gerekenler. Tamamladıklarını işaretle; işaretlerin kaydedilir.</p></div>
        <button class="btn btn-outline btn-sm" data-act="welcome"><i class="fa-solid fa-hand-sparkles"></i> Karşılama mesajını tekrar göster</button></div>
      <div class="card" style="margin-bottom:16px;"><div class="row" style="justify-content:space-between; margin-bottom:8px;"><b>${done.length} / ${D.checklist.length} tamamlandı</b><span class="badge ${pct === 100 ? 'badge-green' : 'badge-blue'}">%${pct}</span></div>
        <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="İlerleme"><div style="width:${pct}%"></div></div>
        ${pct === 100 ? '<p class="small" style="margin-top:8px;">🎉 Tebrikler, check-list\'i tamamladın!</p>' : ''}</div>
      <div>${[...D.checklist].sort((a, b) => a.order - b.order).map(it => {
        const ok = done.includes(it.id);
        return `<div class="check-item ${ok ? 'done' : ''}"><input type="checkbox" id="ck_${it.id}" data-act-change="check" data-id="${it.id}" ${ok ? 'checked' : ''}>
          <div class="grow"><label for="ck_${it.id}" style="cursor:pointer;"><h4>${it.order}. ${esc(it.title)}${it.tag ? ` <span class="badge badge-blue" style="text-decoration:none;">${esc(it.tag)}</span>` : ''}</h4></label>
          <p class="small" style="margin:2px 0 4px; font-weight:700; color:var(--primary-dark);"><i class="fa-solid fa-location-dot"></i> ${esc(it.place)}</p><p class="small muted">${esc(it.description)}</p>
          ${it.roomId ? `<a class="link small" href="#/harita?oda=${it.roomId}"><i class="fa-solid fa-map-pin"></i> Haritada göster (${esc(roomById(it.roomId).name)})</a>` : it.buildingId ? `<a class="link small" href="#/harita?bina=${it.buildingId}"><i class="fa-solid fa-map-pin"></i> Haritada göster (${esc(D.buildings[it.buildingId].short)})</a>` : ''}</div></div>`;
      }).join('')}</div>`;
  }
  function MyMeetingsPage(main) {
    const list = S.meetingRequests.filter(r => r.studentUsername === session.username);
    main.innerHTML = `<h2 class="page-title">Görüşmelerim</h2><p class="page-sub">Hocanız talebinizi yanıtladığında bu sayfa ve bildirim zili anında güncellenir.</p>
      <div class="card">${list.length ? list.map(r => {
        const s = staffById(r.staffId);
        return `<div class="req-card ${r.status === 'beklemede' ? 'pending' : ''}">
          <div class="row" style="justify-content:space-between;"><b>${esc(r.topic)}</b>${meetingBadge(r.status)}</div>
          <div class="small muted" style="margin-top:4px;"><i class="fa-solid fa-user-tie"></i> ${esc(s.name)} • <i class="fa-regular fa-clock"></i> ${API.fmtDate(r.date)} ${r.start} • ${esc(roomById(s.roomId).name)}</div>
          ${r.message ? `<p class="small" style="margin-top:6px;">${esc(r.message)}</p>` : ''}
          ${r.teacherNote ? `<div class="status-note" style="margin-top:8px;"><i class="fa-solid fa-comment"></i> Hocanın notu: "${esc(r.teacherNote)}"</div>` : ''}
          ${r.status === 'alternatif' ? `<div class="status-note" style="margin-top:8px; background:#e0f2fe; color:#075985;"><b>Önerilen yeni saat:</b> ${API.fmtDate(r.proposed.date)} ${r.proposed.start}</div>
            <div class="req-actions"><button class="btn btn-green btn-sm" data-act="alt-accept" data-id="${r.id}"><i class="fa-solid fa-check"></i> Yeni saati kabul et</button><button class="btn btn-red btn-sm" data-act="alt-reject" data-id="${r.id}"><i class="fa-solid fa-xmark"></i> Kabul etme</button></div>` : ''}
          ${['beklemede', 'onaylandi'].includes(r.status) ? `<div class="req-actions"><a class="btn btn-outline btn-sm" href="#/harita?oda=${s.roomId}"><i class="fa-solid fa-map-pin"></i> Ofisi haritada göster</a><button class="btn btn-outline btn-sm" data-act="cancel-req" data-id="${r.id}" style="color:var(--accent-red);"><i class="fa-solid fa-ban"></i> İptal et</button></div>` : ''}
        </div>`;
      }).join('') : emptyState('fa-handshake', 'Henüz görüşme talebin yok', 'Akademisyen rehberinden bir hoca seçip "Görüşme talep et"e bas.', '<a class="btn btn-primary btn-sm" href="#/akademisyenler">Akademisyen rehberi</a>')}</div>`;
  }

  /* ================= AKADEMİSYEN PANELİ ================= */
  let ohDraft = null; let reqFilter = 'pending';
  function statusControlCard(me) {
    const st = statusOf(me.id);
    const btnCls = { ofiste: 'btn-green', derste: 'btn-amber', toplantida: 'btn-blue2', kampus_disi: 'btn-red', izinli: 'btn-gray' };
    return `<div class="card"><div class="card-header"><h3 class="card-title"><i class="fa-solid fa-sliders"></i> Anlık durumum</h3>${statusBadge(me.id)}</div>
      <p class="small muted" style="margin-bottom:10px;">Seçtiğiniz durum öğrencilerin ekranına (rehber, harita, profil) anında yansır.</p>
      <div class="status-grid five" role="group" aria-label="Durum seç">${Object.entries(D.statuses).map(([k, m]) =>
        `<button class="status-btn ${btnCls[k]} ${st.status === k ? 'selected' : ''}" aria-pressed="${st.status === k}" data-act="set-status" data-s="${k}"><i class="fa-solid ${m.icon}" aria-hidden="true"></i> ${m.label}</button>`).join('')}</div>
      <label class="lbl" for="noteInput">Durum notu (öğrencilere görünür)</label>
      <div class="note-input-row"><input id="noteInput" class="input-field" maxlength="120" value="${esc(st.note)}" placeholder="ör. 14:00'te dönerim">
        <button class="btn btn-primary" data-act="save-note"><i class="fa-solid fa-check"></i> Yayınla</button></div>
      <p class="small muted" style="margin-top:6px;" data-rel="${st.updatedAt}">Son güncelleme: ${relTime(st.updatedAt)}</p></div>`;
  }
  function teacherRequestCard(r) {
    const stu = API.userByName(r.studentUsername);
    const pending = r.status === 'beklemede';
    const days = pending ? API.availableSlots(r.staffId, { ignoreRequestId: r.id }) : [];
    return `<div class="req-card ${pending ? 'pending' : ''}" id="req_${r.id}">
      <div class="row" style="justify-content:space-between;"><b>${esc(stu.name)} <span class="small muted">(${esc(stu.studentNo)})</span></b>${meetingBadge(r.status)}</div>
      <div class="small muted" style="margin-top:4px;"><i class="fa-regular fa-clock"></i> ${API.fmtDate(r.date)} ${r.start}${r.status === 'alternatif' ? ` → önerilen: ${API.fmtDate(r.proposed.date)} ${r.proposed.start}` : ''}</div>
      <p style="font-size:13px; margin-top:6px;"><strong>Konu:</strong> ${esc(r.topic)}</p>${r.message ? `<p class="small" style="margin-top:2px;">${esc(r.message)}</p>` : ''}
      ${r.teacherNote ? `<p class="small muted" style="margin-top:4px;">Notunuz: "${esc(r.teacherNote)}"</p>` : ''}
      ${pending ? `<div class="req-actions">
          <button class="btn btn-green btn-sm" data-act="req-approve" data-id="${r.id}"><i class="fa-solid fa-check"></i> Onayla</button>
          <button class="btn btn-red btn-sm" data-act="req-toggle" data-f="rej_${r.id}"><i class="fa-solid fa-xmark"></i> Reddet</button>
          <button class="btn btn-blue2 btn-sm" data-act="req-toggle" data-f="alt_${r.id}"><i class="fa-solid fa-clock-rotate-left"></i> Başka saat öner</button></div>
        <div class="sub-form" id="rej_${r.id}"><label class="lbl" for="rejt_${r.id}">Reddetme gerekçesi (öğrenciye gönderilir)</label>
          <textarea class="input-field" id="rejt_${r.id}" maxlength="200" placeholder="ör. Bu hafta yoğunum, gelecek hafta tekrar deneyin."></textarea>
          <button class="btn btn-red btn-sm" style="margin-top:6px;" data-act="req-reject" data-id="${r.id}">Reddet ve gönder</button></div>
        <div class="sub-form" id="alt_${r.id}">${days.length ? `<div class="row" style="flex-wrap:nowrap;">
            <div class="grow"><label class="lbl" for="altd_${r.id}">Tarih</label><select class="select-field" id="altd_${r.id}" data-act-change="alt-date" data-id="${r.id}">${days.map(d => `<option value="${d.date}">${API.fmtDate(d.date)}</option>`).join('')}</select></div>
            <div style="width:110px;"><label class="lbl" for="altt_${r.id}">Saat</label><select class="select-field" id="altt_${r.id}">${days[0].slots.map(t => `<option>${t}</option>`).join('')}</select></div></div>
          <label class="lbl" for="altn_${r.id}" style="margin-top:6px;">Not (isteğe bağlı)</label><input class="input-field" id="altn_${r.id}" maxlength="120">
          <button class="btn btn-blue2 btn-sm" style="margin-top:6px;" data-act="req-alt" data-id="${r.id}">Öneriyi gönder</button>`
          : '<p class="small muted">Önümüzdeki 3 haftada boş ofis saati dilimi yok. Önce ofis saatlerinizi genişletin.</p>'}</div>` : ''}
    </div>`;
  }
  function TeacherPanelPage(main) {
    const me = staffById(session.staffId);
    if (!ohDraft) ohDraft = API.officeHoursOf(me.id).map(h => ({ ...h }));
    const mine = S.meetingRequests.filter(r => r.staffId === me.id)
      .sort((a, b) => (a.status === 'beklemede' ? 0 : 1) - (b.status === 'beklemede' ? 0 : 1) || b.createdAt.localeCompare(a.createdAt));
    const shown = reqFilter === 'pending' ? mine.filter(r => r.status === 'beklemede') : mine;
    const myAnns = S.announcements.filter(a => a.authorStaffId === me.id);
    const week = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma'];
    main.innerHTML = `<h2 class="page-title">Akademisyen paneli</h2><p class="page-sub">${esc(me.name)} • ${esc(roomById(me.roomId).name)}. Buradaki her değişiklik öğrenci ekranlarına anında yansır.</p>
      <div class="dashboard-grid">
        <div class="stack">
          ${statusControlCard(me)}
          <div class="card"><div class="card-header"><h3 class="card-title"><i class="fa-solid fa-calendar-week"></i> Ofis saatlerim</h3></div>
            <p class="small muted" style="margin-bottom:10px;">Öğrenciler görüşme talebini yalnızca bu aralıklardaki 15 dakikalık dilimlere gönderebilir.</p>
            <div id="ohRows">${ohDraft.map((h, i) => `<div class="oh-row">
              <select class="select-field" data-oh="${i}" data-k="day" aria-label="Gün">${week.map(d => `<option ${d === h.day ? 'selected' : ''}>${d}</option>`).join('')}</select>
              <input class="input-field" type="time" step="900" value="${h.start}" data-oh="${i}" data-k="start" aria-label="Başlangıç">
              <input class="input-field" type="time" step="900" value="${h.end}" data-oh="${i}" data-k="end" aria-label="Bitiş">
              <button class="icon-btn" data-act="oh-del" data-i="${i}" aria-label="Satırı sil"><i class="fa-solid fa-trash"></i></button></div>`).join('') || '<p class="small muted">Ofis saati yok.</p>'}</div>
            <div class="row" style="margin-top:8px;"><button class="btn btn-outline btn-sm" data-act="oh-add"><i class="fa-solid fa-plus"></i> Satır ekle</button>
              <button class="btn btn-primary btn-sm" data-act="oh-save"><i class="fa-solid fa-floppy-disk"></i> Kaydet</button></div></div>
          <div class="card"><div class="card-header"><h3 class="card-title"><i class="fa-solid fa-bullhorn"></i> Duyuru yayınla</h3></div>
            <form id="annForm" novalidate class="stack" style="gap:8px;">
              <div><label class="lbl" for="anT">Başlık</label><input id="anT" class="input-field" maxlength="90" required></div>
              <div><label class="lbl" for="anB">İçerik</label><textarea id="anB" class="input-field" maxlength="600" required></textarea></div>
              <div><span class="lbl">Kime</span><div class="row"><label class="small"><input type="radio" name="anA" value="faculty" checked> Fakülte (öğrencilere bildirim gider)</label><label class="small"><input type="radio" name="anA" value="public"> Herkese açık</label></div></div>
              <div id="anErr" class="form-error" role="alert" style="display:none;"></div>
              <button class="btn btn-primary" type="submit"><i class="fa-solid fa-paper-plane"></i> Yayınla</button></form>
            ${myAnns.length ? `<h4 style="font-size:13px; margin:14px 0 6px;">Yayınladıklarım</h4>${myAnns.map(annCard).join('')}` : ''}</div>
        </div>
        <div class="stack">
          <div class="card"><div class="card-header"><h3 class="card-title"><i class="fa-solid fa-inbox"></i> Gelen talepler</h3>
            <div class="seg" role="group" aria-label="Talep filtresi"><button class="${reqFilter === 'pending' ? 'active' : ''}" aria-pressed="${reqFilter === 'pending'}" data-act="req-filter" data-k="pending">Bekleyen (${mine.filter(r => r.status === 'beklemede').length})</button><button class="${reqFilter === 'all' ? 'active' : ''}" aria-pressed="${reqFilter === 'all'}" data-act="req-filter" data-k="all">Tümü (${mine.length})</button></div></div>
            ${shown.length ? shown.map(teacherRequestCard).join('') : emptyState('fa-inbox', reqFilter === 'pending' ? 'Bekleyen talep yok' : 'Henüz talep yok', 'Öğrenciler görüşme talebi gönderdiğinde burada ve bildirim zilinde görünür.')}</div>
        </div>
      </div>`;
    $('#annForm').onsubmit = async (e) => {
      e.preventDefault(); const err = $('#anErr'); err.style.display = 'none';
      try {
        await run(e.target.querySelector('[type=submit]'), () => API.publishAnnouncement({ title: $('#anT').value, body: $('#anB').value, audience: (document.querySelector('input[name=anA]:checked') || {}).value }), 'Duyuru yayınlandı.');
        render();
      } catch (ex) { err.textContent = ex.message; err.style.display = 'block'; }
    };
    $$('[data-oh]').forEach(el => el.onchange = () => { ohDraft[+el.dataset.oh][el.dataset.k] = el.value; });
  }

  function NotFound(msg) {
    return `<div class="card">${emptyState('fa-signs-post', msg || 'Sayfa bulunamadı (404)', 'Aradığınız sayfa taşınmış ya da hiç var olmamış olabilir.', '<a class="btn btn-primary btn-sm" href="#/">Anasayfaya dön</a>')}</div>`;
  }

  /* ================= ARAMA ================= */
  const TR = { 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'İ': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u', 'â': 'a', 'î': 'i', 'û': 'u' };
  function norm(s) {
    return String(s || '').replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase().replace(/[çğıöşüâîû]/g, c => TR[c] || c)
      .replace(/(\w)-(\d)/g, '$1$2').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const STOP = new Set(['nerede', 'nerde', 'neresi', 'nerdedir', 'neredeki', 'nasil', 'giderim', 'gidilir', 'gidebilirim', 'gitmek', 'nereye', 'nerden', 'nereden', 'var', 'mi', 'mu', 'mii', 'nedir', 'bul', 'hangi', 'hangisi', 'acaba', 'ile', 'icin', 'ne', 've', 'bir', 'en', 'yakin', 'yer', 'yeri', 'bina', 'binasi', 'katta', 'lazim', 'istiyorum', 'arıyorum', 'ariyorum', 'kampus', 'kampuste']);
  const SYN = { yemek: ['yemekhane', 'yemek'], kafeterya: ['kafeterya', 'kantin'], kantin: ['kantin', 'kafeterya'], tuvalet: ['wc', 'tuvalet'], lavabo: ['wc'], dolmus: ['durak', 'dolmus'], otobus: ['durak'], servis: ['durak'], ring: ['durak'], kart: ['kart', 'kimlik'], hoca: ['hoca'], kitap: ['kutuphane', 'kitap'] };
  let searchIndex = null;
  function buildIndex() {
    const items = [];
    Object.values(D.buildings).forEach(b => items.push({ kind: 'building', id: b.id, icon: 'fa-building', title: b.name, sub: b.locationDesc, hay: norm(`${b.name} ${b.short} ${b.id.replace('-', ' ')} ${b.details} ${(b.services || []).join(' ')} ${b.keywords || ''}`) }));
    D.rooms.filter(r => !['merdiven'].includes(r.type)).forEach(r => items.push({ kind: 'room', id: r.id, icon: r.type === 'ofis' ? 'fa-door-closed' : r.type === 'yemekhane' ? 'fa-utensils' : 'fa-door-open', title: r.name, sub: `${D.roomTypes[r.type]} • ${roomPlace(r)}`, hay: norm(`${r.name} ${r.id} ${r.keywords.join(' ')} ${D.roomTypes[r.type]} ${D.buildings[r.building].short}`) }));
    D.staff.forEach(s => items.push({ kind: 'staff', id: s.id, icon: 'fa-user-tie', title: s.name, sub: `${s.department} • ${roomById(s.roomId).name}`, hay: norm(`${s.name} ${s.department} ${roomById(s.roomId).name} hoca ofis oda odasi ofisi akademisyen`) }));
    return items;
  }
  function search(q) {
    if (!searchIndex) searchIndex = buildIndex();
    const tokens = norm(q).split(' ').filter(t => t && !STOP.has(t));
    if (!tokens.length) return [];
    const alts = tokens.map(t => SYN[t] || [t]);
    const scored = searchIndex.map(it => {
      const words = it.hay.split(' ');
      let hits = 0, score = 0;
      alts.forEach(a => {
        const ok = a.some(x => it.hay.includes(x) || words.some(w => w.length >= 4 && x.startsWith(w)));
        if (ok) { hits++; score += a.some(x => words.includes(x) || norm(it.title).startsWith(x)) ? 3 : 1; }
      });
      if (norm(it.title).replace(/ /g, '') === tokens.join('')) score += 10;
      if (it.kind === 'building') score += 1;
      return { it, hits, score };
    }).filter(x => x.hits === alts.length);
    return scored.sort((a, b) => b.score - a.score).slice(0, 8).map(x => x.it);
  }
  let srKb = -1;
  function renderSearch() {
    const input = $('#searchInput'); const box = $('#searchResults'); const q = input.value.trim();
    if (!q) { box.classList.remove('open'); input.setAttribute('aria-expanded', 'false'); return; }
    let res = search(q);
    const staffHits = res.filter(r => r.kind === 'staff');
    if (!canSeeStaff() && staffHits.length) {
      res = res.filter(r => r.kind !== 'staff');
      res.push({ kind: 'locked', icon: 'fa-lock', title: 'Akademisyen bilgisi gizli', sub: 'Ofis, ofis saati ve durumu görmek için giriş yapın' });
    }
    srKb = -1;
    box.innerHTML = res.length ? res.map((r, i) => `<div class="sr-item" role="option" id="sr_${i}" data-i="${i}" aria-selected="false"><i class="fa-solid ${r.icon}" aria-hidden="true"></i><div>${esc(r.title)}<small>${esc(r.sub)}</small></div></div>`).join('')
      : emptyState('fa-magnifying-glass', `"${esc(q)}" için sonuç yok`, 'Oda kodu (z02, c104), birim (yemekhane, öğrenci işleri) ya da hoca adı deneyin.');
    box._results = res;
    box.classList.add('open'); input.setAttribute('aria-expanded', 'true');
  }
  function pickResult(r) {
    $('#searchResults').classList.remove('open'); $('#searchInput').value = ''; $('#searchInput').blur();
    if (r.kind === 'room') go(`#/harita?oda=${r.id}`);
    else if (r.kind === 'building') go(`#/harita?bina=${r.id}`);
    else if (r.kind === 'staff') go(`#/akademisyen/${r.id}`);
    else go(`#/giris?msg=${encodeURIComponent('Akademisyen bilgilerini görmek için öğrenci veya akademisyen girişi yapın.')}`);
  }

  /* ================= olaylar ================= */
  const actions = {
    'close-modal': () => closeModal(),
    welcome: () => openWelcome(),
    drawer: () => { $('#drawer').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false'); const a = $('#drawerBox a'); if (a) a.focus(); },
    logout: () => { session = API.logout(); lastUnread = null; ohDraft = null; toast('Çıkış yapıldı. Ziyaretçi görünümündesiniz.'); go('#/'); },
    'as-visitor': () => { session = API.logout(); go('#/'); },
    'demo-login': (el) => doLogin(el.dataset.user, '1234', el, parseHash().params.get('next') || '/'),
    'login-tab': (el) => { loginTab = el.dataset.t; render(); const t = $(`[data-act=login-tab][data-t=${loginTab}]`); if (t) t.focus(); },
    'toggle-pw': (el) => { const i = $('#lp'); const show = i.type === 'password'; i.type = show ? 'text' : 'password'; el.innerHTML = `<i class="fa-solid ${show ? 'fa-eye-slash' : 'fa-eye'}"></i>`; el.setAttribute('aria-label', show ? 'Şifreyi gizle' : 'Şifreyi göster'); },
    'forgot-pw': () => toast('Demo sürüm: tüm hesapların şifresi 1234. Gerçek UBYS şifreniz burada kullanılmaz.'),
    bell: () => { const p = $('#notifPanel'); p.classList.toggle('open'); $('#bellBtn').setAttribute('aria-expanded', p.classList.contains('open')); },
    'notif-open': async (el) => {
      const n = myNotifications().find(x => x.id === el.dataset.id);
      await API.markNotificationRead(el.dataset.id); S = API.snapshot();
      $('#notifPanel').classList.remove('open');
      if (n && n.link) go(n.link); else renderBell();
    },
    'notif-all': async () => { await API.markAllNotificationsRead(); S = API.snapshot(); lastUnread = 0; renderBell(); $('#notifPanel').classList.add('open'); },
    book: (el) => openBooking(el.dataset.id),
    'map-view': (el) => { if (el.dataset.v === 'indoor' && !D.buildings[mapState.building].floors.length) return; mapState.view = el.dataset.v; history.replaceState(null, '', '#/harita'); render(); },
    'map-building': (el) => {
      const b = D.buildings[el.dataset.b]; mapState.building = b.id; mapState.room = null; mapState.routeEnd = b.id;
      if (mapState.routeStart === b.id) mapState.routeStart = b.id === 'durak' ? 'muhendislik' : 'durak';
      if (b.floors.length) mapState.floor = b.floors[0]; else mapState.view = 'campus';
      history.replaceState(null, '', `#/harita?bina=${b.id}`); render();
    },
    'map-floor': (el) => { mapState.floor = +el.dataset.f; mapState.room = null; history.replaceState(null, '', '#/harita'); render(); },
    'route-to': (el) => { mapState.routeEnd = el.dataset.b; if (mapState.routeStart === el.dataset.b) mapState.routeStart = el.dataset.b === 'durak' ? 'muhendislik' : 'durak'; mapState.view = 'campus'; render(); },
    'copy-link': async (el) => {
      const url = location.href.split('#')[0] + `#/harita?oda=${el.dataset.room}`;
      try { await navigator.clipboard.writeText(url); toast('Bağlantı kopyalandı. Paylaştığınız kişi odayı vurgulu görecek.'); }
      catch (e) { prompt('Bağlantıyı kopyalayın:', url); }
    },
    'ann-filter': (el) => { annFilter = el.dataset.k; render(); },
    'clear-staff-filter': () => { staffFilter.dept = ''; staffFilter.q = ''; render(); },
    'cancel-req': (el) => confirmModal('Görüşmeyi iptal et', 'Bu görüşme talebi iptal edilecek ve hocanıza bildirim gidecek.', 'İptal et',
      async () => { try { await run(null, () => API.cancelMeetingRequest(el.dataset.id), 'Görüşme iptal edildi.'); } catch (e) { } render(); }),
    'alt-accept': async (el) => { try { await run(el, () => API.respondToAlternative(el.dataset.id, true), 'Yeni saat kabul edildi, görüşmeniz onaylandı.'); } catch (e) { } render(); },
    'alt-reject': async (el) => { try { await run(el, () => API.respondToAlternative(el.dataset.id, false), 'Öneri kabul edilmedi; hocanıza bildirildi.'); } catch (e) { } render(); },
    'set-status': async (el) => { try { await run(el, () => API.setMyStatus(el.dataset.s, $('#noteInput').value), `Durumunuz "${D.statuses[el.dataset.s].label}" olarak güncellendi.`); } catch (e) { } render(); },
    'save-note': async (el) => { try { await run(el, () => API.setMyStatus(statusOf(session.staffId).status, $('#noteInput').value), 'Durum notunuz yayınlandı.'); } catch (e) { } render(); },
    'req-filter': (el) => { reqFilter = el.dataset.k; render(); },
    'req-toggle': (el) => { const f = $('#' + el.dataset.f); const card = f.closest('.req-card'); $$('.sub-form', card).forEach(x => { if (x !== f) x.classList.remove('open'); }); f.classList.toggle('open'); const i = f.querySelector('textarea, select'); if (i && f.classList.contains('open')) i.focus(); },
    'req-approve': async (el) => { try { await run(el, () => API.respondToMeetingRequest(el.dataset.id, { action: 'onayla' }), 'Görüşme onaylandı; öğrenciye bildirim gönderildi.'); } catch (e) { } render(); },
    'req-reject': async (el) => { const id = el.dataset.id; try { await run(el, () => API.respondToMeetingRequest(id, { action: 'reddet', note: $('#rejt_' + id).value }), 'Talep reddedildi; öğrenciye bildirildi.'); render(); } catch (e) { $('#rejt_' + id).focus(); } },
    'req-alt': async (el) => { const id = el.dataset.id; try { await run(el, () => API.respondToMeetingRequest(id, { action: 'alternatif', note: $('#altn_' + id).value, proposed: { date: $('#altd_' + id).value, start: $('#altt_' + id).value } }), 'Yeni saat önerisi öğrenciye gönderildi.'); render(); } catch (e) { } },
    'oh-add': () => { ohDraft.push({ day: 'Pazartesi', start: '10:00', end: '11:00' }); render(); },
    'oh-del': (el) => { ohDraft.splice(+el.dataset.i, 1); render(); },
    'oh-save': async (el) => { try { await run(el, () => API.updateMyOfficeHours(ohDraft), 'Ofis saatleriniz güncellendi; rehbere ve görüşme formuna yansıdı.'); ohDraft = null; render(); } catch (e) { } }
  };
  const changeActions = {
    route: () => { mapState.routeStart = $('#rStart').value; mapState.routeEnd = $('#rEnd').value; drawCampusRoute(); renderMapSide(); },
    check: async (el) => { el.disabled = true; try { await run(null, () => API.toggleChecklistItem(el.dataset.id), el.checked ? 'Madde tamamlandı ✔' : 'İşaret kaldırıldı.'); } catch (e) { } render(); },
    'alt-date': (el) => { const days = API.availableSlots(session.staffId, { ignoreRequestId: el.dataset.id }); const d = days.find(x => x.date === el.value); $('#altt_' + el.dataset.id).innerHTML = (d ? d.slots : []).map(t => `<option>${t}</option>`).join(''); }
  };

  document.addEventListener('click', (e) => {
    const goEl = e.target.closest('[data-go]');
    if (goEl) { go(goEl.dataset.go); return; }
    const a = e.target.closest('[data-act]');
    if (a && actions[a.dataset.act]) {
      if (a.tagName === 'A' && a.dataset.act === 'close-modal') { closeModal(); return; }
      e.preventDefault(); actions[a.dataset.act](a); return;
    }
    const sr = e.target.closest('.sr-item');
    if (sr) { pickResult($('#searchResults')._results[+sr.dataset.i]); return; }
    const room = e.target.closest('[data-room]');
    if (room && room.tagName === 'g') { selectRoom(room.dataset.room); return; }
    const bld = e.target.closest('[data-building]');
    if (bld) { actions['map-building']({ dataset: { b: bld.dataset.building } }); return; }
    const pas = e.target.closest('[data-passive]');
    if (pas) { toast(`${pas.dataset.passive} pilot kapsamda değil. Etkileşimli: Mühendislik Fak., Yemekhane, Öğrenci İşleri, Kütüphane, Dolmuş Durağı.`); return; }
    if (!e.target.closest('#bellWrap') && $('#notifPanel')) { $('#notifPanel').classList.remove('open'); }
    if (!e.target.closest('.search-wrap')) $('#searchResults').classList.remove('open');
    if (e.target.id === 'drawer') { $('#drawer').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true'); }
    if (e.target.id === 'modal') closeModal();
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-act-change]');
    if (el && changeActions[el.dataset.actChange]) changeActions[el.dataset.actChange](el);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (modalOpen()) closeModal();
      $('#searchResults').classList.remove('open');
      if ($('#notifPanel')) $('#notifPanel').classList.remove('open');
      $('#drawer').classList.remove('open');
    }
    // SVG odaları ve binaları: Enter / Space ile seç
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('g[data-room], g[data-building]')) {
      e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
  });
  window.addEventListener('hashchange', () => { $('#drawer').classList.remove('open'); if (modalOpen()) closeModal(); render(); window.scrollTo(0, 0); });

  // arama kutusu
  const si = $('#searchInput');
  si.addEventListener('input', renderSearch);
  si.addEventListener('focus', () => { if (si.value.trim()) renderSearch(); });
  si.addEventListener('keydown', (e) => {
    const box = $('#searchResults'); const res = box._results || []; const items = $$('.sr-item', box);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!items.length) return; e.preventDefault();
      srKb = (srKb + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items.forEach((it, i) => { it.classList.toggle('kb', i === srKb); it.setAttribute('aria-selected', i === srKb); });
      si.setAttribute('aria-activedescendant', `sr_${srKb}`);
    } else if (e.key === 'Enter') {
      e.preventDefault(); if (res.length) pickResult(res[Math.max(0, srKb)]);
    }
  });

  // demo sıfırla
  $('#resetBtn').onclick = () => confirmModal('Demo verisini sıfırla',
    'Tüm görüşme talepleri, bildirimler, akademisyen durumları, ofis saati değişiklikleri, yeni duyurular ve yapılacaklar işaretleri başlangıç haline döner. Açık olan tüm pencereler de güncellenir.',
    'Evet, sıfırla', async () => { await API.resetDemo(); S = API.snapshot(); ohDraft = null; lastUnread = null; toast('Demo verisi sıfırlandı.'); render(); });

  /* ================= sekmeler arası canlı senkron ================= */
  function liveRefresh() {
    S = API.snapshot();
    renderBell();
    const ae = document.activeElement;
    const typing = ae && $('#main').contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && ae.type !== 'checkbox';
    const subOpen = $$('.sub-form.open').length > 0;
    if (typing || subOpen || modalOpen()) { pendingRender = true; return; }
    render();
  }
  window.addEventListener('storage', (e) => { if (e.key === API.STORE_KEY || e.key === null) liveRefresh(); });
  document.addEventListener('focusout', () => setTimeout(() => {
    if (!pendingRender) return;
    const ae = document.activeElement;
    if ((ae && $('#main').contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) || $$('.sub-form.open').length || modalOpen()) return;
    render();
  }, 200));
  // "x dk önce" metinlerini canlı tut
  setInterval(() => { $$('[data-rel]').forEach(el => { const t = el.dataset.rel; if (t && t !== 'null') el.textContent = el.textContent.replace(/:.*/, ': ' + relTime(t)); }); }, 30000);

  // test kancası
  window.MK_APP = { search, norm, render, getState: () => S };

  render();
})();
