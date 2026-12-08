// ===== Language switch (मराठी / English) =====
// Default is Marathi; the visitor's choice is remembered on their device.
const TEXT = {
  mr: {
    title: 'कै. सौ. शकुंतलाबाई शेटे प्राथमिक आश्रमशाळा, अंजनगाव (खे)',
    menuOpen: 'मेनू उघडा',
    menuClose: 'मेनू बंद करा',
    formError: 'कृपया आपले नाव भरा.',
    formMobile: 'योग्य १० अंकी मोबाईल क्रमांक लिहा.',
    formEmail: 'योग्य ईमेल लिहा, उदा. name@gmail.com',
    formFail: 'चौकशी पाठवता आली नाही. कृपया शाळेला फोन करा: 94233 33001',
    formOk: 'धन्यवाद! शाळा लवकरच आपल्याशी संपर्क साधेल.',
  },
  en: {
    title: 'Late Sau. Shakuntalabai Shete Primary Ashram School, Anjangaon (Khe)',
    menuOpen: 'Open menu',
    menuClose: 'Close menu',
    formError: 'Please fill in your name.',
    formMobile: 'Enter a valid 10-digit mobile number.',
    formEmail: 'Enter a valid email, e.g. name@gmail.com',
    formFail: 'The enquiry could not be sent. Please call the school: 94233 33001',
    formOk: 'Thank you! The school will contact you soon.',
  },
};

const root = document.documentElement;
const langButtons = document.querySelectorAll('[data-set-lang]');
const gradeOptions = document.querySelectorAll('select[name="grade"] option'); // none at present
const status = document.querySelector('.form-status');
let lastFormMessage = null; // 'formError' | 'formOk' | null

function getSavedLang() {
  try { return localStorage.getItem('lang'); } catch { return null; }
}

function setLang(lang) {
  if (!TEXT[lang]) lang = 'mr';
  root.lang = lang;
  root.dataset.lang = lang;
  document.title = TEXT[lang].title;
  langButtons.forEach(b => b.setAttribute('aria-pressed', b.dataset.setLang === lang));
  gradeOptions.forEach(o => { o.textContent = o.dataset[lang]; });
  updateMenuLabel();
  if (lastFormMessage) status.textContent = TEXT[lang][lastFormMessage];
  try { localStorage.setItem('lang', lang); } catch {}
}

langButtons.forEach(b => b.addEventListener('click', () => setLang(b.dataset.setLang)));

// ===== Mobile menu =====
const toggle = document.querySelector('.nav-toggle');
const nav = document.querySelector('.site-nav');
function updateMenuLabel() {
  const open = nav.classList.contains('open');
  toggle.setAttribute('aria-expanded', open);
  toggle.setAttribute('aria-label', TEXT[root.dataset.lang][open ? 'menuClose' : 'menuOpen']);
}
toggle.addEventListener('click', () => { nav.classList.toggle('open'); updateMenuLabel(); });
nav.querySelectorAll('a').forEach(a =>
  a.addEventListener('click', () => { nav.classList.remove('open'); updateMenuLabel(); })
);

setLang(getSavedLang() || 'mr');

// ===== Header: see-through over the top picture, solid white once you scroll =====
const header = document.querySelector('.site-header');
const onScroll = () => header.classList.toggle('scrolled', scrollY > 40);
addEventListener('scroll', onScroll, { passive: true });
onScroll();

// ===== Footer year =====
document.getElementById('year').textContent = new Date().getFullYear();

// ===== Contact form =====
// Enquiries go to the school's database (Supabase, see SETUP.md), where staff
// see them under "चौकशी / Enquiries". In demo mode they are kept in this browser.
const form = document.getElementById('contact-form');
let checks = null;
const loadChecks = async () => checks ||= await Promise.all([import('./staff/validate.js'), import('./staff/config.js')]);

function showStatus(key, ok) {
  lastFormMessage = key;
  status.textContent = TEXT[root.dataset.lang][key];
  status.className = 'form-status full ' + (ok ? 'ok' : 'err');
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  const [{ isValidEmail, isValidMobile }, config] = await loadChecks();
  const f = form.elements;
  const val = name => f[name].value.trim();
  const bad = [];
  if (!val('name')) bad.push([f.name, 'formError']);
  if (!isValidMobile(val('phone'))) bad.push([f.phone, 'formMobile']);
  if (val('email') && !isValidEmail(val('email'))) bad.push([f.email, 'formEmail']);
  form.querySelectorAll('.invalid').forEach(el => el.classList.remove('invalid'));
  if (bad.length) {
    bad.forEach(([el]) => el.classList.add('invalid'));
    bad[0][0].focus();
    showStatus(bad[0][1], false);
    return;
  }

  const enquiry = {
    parent_name: val('name'), phone: val('phone'), email: val('email') || null,
    village: val('village') || null, grade: val('grade') || null, message: val('message') || null,
  };
  const button = form.querySelector('button[type=submit]');
  button.disabled = true;
  try {
    if (config.SUPABASE_URL.startsWith('YOUR_')) {
      const list = JSON.parse(localStorage.getItem('demo_enquiries') || '[]');
      list.push({ ...enquiry, id: crypto.randomUUID(), status: 'new', created_at: new Date().toISOString() });
      localStorage.setItem('demo_enquiries', JSON.stringify(list));
    } else {
      const res = await fetch(`${config.SUPABASE_URL}/rest/v1/enquiries`, {
        method: 'POST',
        headers: {
          apikey: config.SUPABASE_ANON_KEY,
          Authorization: `Bearer ${config.SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify(enquiry),
      });
      if (!res.ok) throw new Error(await res.text());
    }
    showStatus('formOk', true);
    form.reset();
  } catch (err) {
    console.error(err);
    showStatus('formFail', false);
  } finally {
    button.disabled = false;
  }
});

// ===== Photo gallery and downloads added by staff (from the staff area) =====
const escHtml = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const bi = (mr, en) => `<span lang="mr">${escHtml(mr || en)}</span><span lang="en">${escHtml(en || mr)}</span>`;

async function loadSiteContent() {
  const config = await import('./staff/config.js');
  let gallery, downloads, news, fileUrl;
  if (config.SUPABASE_URL.startsWith('YOUR_')) {
    // Demo mode: the staff area keeps everything in this browser.
    const pub = list => JSON.parse(localStorage.getItem(list) || '[]').filter(x => x.published)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    gallery = pub('demo_gallery'); downloads = pub('demo_downloads'); news = pub('demo_news');
    fileUrl = async path => {
      const data = localStorage.getItem('demo_file_' + path);
      return data ? URL.createObjectURL(await (await fetch(data)).blob()) : '';
    };
  } else {
    const get = async (table, order = 'created_at.desc') => {
      const res = await fetch(`${config.SUPABASE_URL}/rest/v1/${table}?select=*&published=eq.true&order=${order}&limit=50`, {
        headers: { apikey: config.SUPABASE_ANON_KEY, Authorization: `Bearer ${config.SUPABASE_ANON_KEY}` },
      }).catch(() => null);
      return res?.ok ? res.json() : [];
    };
    [gallery, downloads, news] = await Promise.all([get('gallery'), get('downloads'), get('news', 'news_date.desc,created_at.desc')]);
    fileUrl = async path => `${config.SUPABASE_URL}/storage/v1/object/public/public-site/${path.split('/').map(encodeURIComponent).join('/')}`;
  }

  // Photos: the school's own photos (kept with the website) plus any that staff upload.
  const SCHOOL_PHOTOS = [
    ['building', 'building', 'शाळेची इमारत व मैदान', 'School building and ground'],
    ['gate', 'building', 'शाळेचे प्रवेशद्वार', 'School gate'],
    ['corridor', 'building', 'थोर व्यक्तींची चित्रे असलेला व्हरांडा', 'Corridor with portraits of great personalities'],
    ['mural', 'building', 'शाळेतील भित्तिचित्रे', 'Wall paintings at the school'],
    ['hall', 'building', 'शाळेतील दालन', 'A room at the school'],
    ['classroom-1', 'classrooms', 'वर्गखोली: फळा व व्याकरण तक्ते', 'Classroom: blackboard and grammar charts'],
    ['classroom-2', 'classrooms', 'वर्गखोली: बाराखडी व भूमिती', 'Classroom: alphabet and geometry'],
    ['numbers', 'classrooms', 'अंक व पाढे तक्ते', 'Number and times tables'],
    ['clock', 'classrooms', 'घड्याळ व इंग्रजी अंक', 'Clock and number names'],
  ].map(([f, section, mr, en]) => ({ url: `images/school/${f}.jpg`, thumb: `images/school/${f}-sm.jpg`, section, caption_mr: mr, caption_en: en }));

  // Tabs above the photos. 'building' is the staff upload section for the campus.
  const TABS = [
    ['all', 'सर्व', 'All'],
    ['building', 'परिसर', 'Campus'],
    ['classrooms', 'वर्गखोल्या', 'Classrooms'],
    ['hostel', 'वसतिगृह', 'Hostel'],
    ['dining', 'भोजनालय (मेस)', 'Dining & mess'],
    ['washroom', 'स्वच्छतागृह', 'Washrooms'],
    ['activities', 'खेळ व उपक्रम', 'Sports & activities'],
  ];

  const urls = await Promise.all(gallery.map(g => fileUrl(g.file_path)));
  gallery.forEach((g, i) => { g.url = g.thumb = urls[i]; });
  // The school building stays first; newer staff uploads come right after it.
  // Once staff bring the built-in photos into the gallery (staff area → वेबसाइट), the gallery copies are used instead.
  const imported = gallery.some(g => SCHOOL_PHOTOS.some(b => b.caption_en === g.caption_en));
  const uploaded = gallery.filter(g => g.url);
  const allPhotos = imported ? uploaded : [SCHOOL_PHOTOS[0], ...uploaded, ...SCHOOL_PHOTOS.slice(1)];
  let photos = allPhotos;

  // A newer building photo uploaded by staff replaces the one in the top window (large landscape only).
  const heroPhoto = gallery.find(g => g.section === 'building' && g.url);
  if (heroPhoto) {
    const probe = new Image();
    probe.onload = () => {
      if (probe.naturalWidth < 1000 || probe.naturalWidth / probe.naturalHeight < 1.25) return;
      document.querySelector('.photo-slot').style.backgroundImage = `url("${heroPhoto.url}")`;
    };
    probe.src = heroPhoto.url;
  }

  const grid = document.getElementById('gallery');
  const lb = document.getElementById('lightbox');
  let pos = 0;
  const caption = g => {
    if (g.caption_mr || g.caption_en) return bi(g.caption_mr, g.caption_en);
    const sec = config.GALLERY_SECTIONS.find(x => x.key === g.section) || {};
    return bi(sec.mr, sec.en);
  };
  const tabLabel = key => { const t = TABS.find(x => x[0] === key); return t ? bi(t[1], t[2]) : ''; };
  const tabs = document.getElementById('photo-tabs');
  const count = key => key === 'all' ? allPhotos.length : allPhotos.filter(g => g.section === key).length;
  tabs.innerHTML = TABS.map(([key], i) => `
    <button type="button" role="tab" class="ptab" data-tab="${key}" aria-selected="${i === 0}">${tabLabel(key)} <small>${count(key)}</small></button>`).join('');
  const render = key => {
    photos = key === 'all' ? allPhotos : allPhotos.filter(g => g.section === key);
    tabs.querySelectorAll('.ptab').forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === key)));
    grid.innerHTML = photos.length ? photos.map((g, i) => `
    <button type="button" class="ph${i === 0 && photos.length > 2 ? ' ph-big' : ''}" data-i="${i}">
      <img src="${escHtml(g.thumb)}" alt="${escHtml(g.caption_mr || g.caption_en || '')}" loading="lazy" decoding="async">
      <span class="ph-label">${tabLabel(g.section) || caption(g)}</span>
    </button>`).join('') : `<p class="ph-empty">${bi('या विभागाचे फोटो लवकरच येथे दिसतील.', 'Photos of this section will appear here soon.')}</p>`;
  };
  tabs.addEventListener('click', e => { const t = e.target.closest('.ptab'); if (t) render(t.dataset.tab); });
  render('all');
  const show = () => {
    const g = photos[pos];
    lb.querySelector('img').src = g.url;
    lb.querySelector('.lb-cap').innerHTML = `${caption(g)} <small>(${pos + 1}/${photos.length})</small>`;
  };
  const step = d => { pos = (pos + d + photos.length) % photos.length; show(); };
  grid.addEventListener('click', e => {
    const b = e.target.closest('.ph');
    if (!b || !lb.showModal) return;
    pos = Number(b.dataset.i); show(); lb.showModal();
  });
  lb.querySelector('.lb-close').onclick = () => lb.close();
  lb.querySelector('.lb-prev').onclick = () => step(-1);
  lb.querySelector('.lb-next').onclick = () => step(1);
  lb.addEventListener('click', e => { if (e.target === lb) lb.close(); });
  lb.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });

  // News: newest first, at most 6, shown as cards before the fixed "important dates" cards.
  news.sort((a, b) => b.news_date.localeCompare(a.news_date));
  const newsBox = document.getElementById('news-list');
  if (news.length) {
    const MONTHS = { mr: ['जानेवारी', 'फेब्रुवारी', 'मार्च', 'एप्रिल', 'मे', 'जून', 'जुलै', 'ऑगस्ट', 'सप्टेंबर', 'ऑक्टोबर', 'नोव्हेंबर', 'डिसेंबर'],
      en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] };
    const date = iso => { const [y, m, d] = iso.split('-');
      return `<b>${Number(d)}</b>${bi(`${MONTHS.mr[m - 1]} ${y}`, `${MONTHS.en[m - 1]} ${y}`)}`; };
    newsBox.insertAdjacentHTML('afterbegin', news.slice(0, 6).map(n => `
      <article class="news-card news-new">
        <p class="tag">${bi('सूचना', 'Notice')}</p>
        <time datetime="${escHtml(n.news_date)}">${date(n.news_date)}</time>
        <h3>${bi(n.title_mr, n.title_en)}</h3>
        ${n.body_mr || n.body_en ? `<p>${bi(n.body_mr, n.body_en)}</p>` : ''}
      </article>`).join(''));
  }

  if (downloads.length) {
    const list = document.getElementById('dl-list');
    const urls = await Promise.all(downloads.map(d => fileUrl(d.file_path)));
    list.insertAdjacentHTML('beforeend', downloads.map((d, i) => `
      <li><a href="${escHtml(urls[i])}" target="_blank" rel="noopener">
        <span class="dl-icon" aria-hidden="true">📄</span>
        <span><b>${bi(d.title_mr, d.title_en)}</b><small>PDF</small></span></a></li>`).join(''));
  }
}
loadSiteContent().catch(() => { /* the page still works with the default content */ });
