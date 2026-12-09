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

// ===== Text the admin changed in the staff area (वेबसाइट मजकूर) =====
// The page's own HTML is the built-in text; saved text replaces it piece by piece.
// Everything is inserted as escaped text, never as HTML.
function applySiteText(c, telHref) {
  const has = v => v && (String(v.mr || '').trim() || String(v.en || '').trim());
  const icon = name => `<svg class="i"><use href="#i-${escHtml(name)}"/></svg>`;
  const set = (key, html) => document.querySelectorAll(`[data-site="${key}"]`).forEach(el => { el.innerHTML = html; });
  const text = (key, v) => document.querySelectorAll(`[data-site="${key}"]`).forEach(el => { el.innerHTML = bi(v?.mr, v?.en); el.hidden = !has(v); });
  // Rows the admin left empty are skipped (the icon and type choices alone don't count as content).
  const rows = list => (list || []).filter(r => Object.entries(r).some(([k, v]) => k !== 'icon' && k !== 'kind' && (typeof v === 'string' ? v.trim() : has(v))));

  text('header.brand', c.header.brand); text('header.place', c.header.place);
  text('hero.eyebrow', c.hero.eyebrow); text('hero.lead', c.hero.lead);
  set('hero.title', `<span lang="mr">${escHtml(c.hero.title.mr)} <em>${escHtml(c.hero.title_em.mr)}</em></span><span lang="en">${escHtml(c.hero.title.en || c.hero.title.mr)} <em>${escHtml(c.hero.title_em.en || c.hero.title_em.mr)}</em></span>`);
  set('hero.facts', rows(c.hero.facts).map(f => `<li><b>${bi(f.big?.mr, f.big?.en)}</b>${bi(f.small?.mr, f.small?.en)}</li>`).join(''));
  text('about.intro', c.about.intro);
  set('about.features', rows(c.about.features).map(f => `<li>${icon(f.icon || 'check')}${bi(f.text?.mr, f.text?.en)}</li>`).join(''));
  set('dates.items', rows(c.dates.items).map(d => `
    <article class="news-card"><time><b>${escHtml(d.day)}</b>${bi(d.month?.mr, d.month?.en)}</time><h3>${bi(d.title?.mr, d.title?.en)}</h3></article>`).join(''));
  set('admissions.steps', rows(c.admissions.steps).map(x => `<li>${bi(x.text?.mr, x.text?.en)}</li>`).join(''));
  set('admissions.docs', rows(c.admissions.docs).map(x => `<li>${icon('check')}${bi(x.text?.mr, x.text?.en)}</li>`).join(''));
  text('admissions.note', c.admissions.note);
  set('trust.name', `<b>${bi(c.trust.name.mr, c.trust.name.en)}</b>`);
  set('trust.facts', rows(c.trust.facts).map(f => `<div><dt>${bi(f.label?.mr, f.label?.en)}</dt><dd>${bi(f.value?.mr, f.value?.en)}</dd></div>`).join(''));
  set('trust.people', rows(c.trust.people).map(p => `<li><span>${bi(p.name?.mr, p.name?.en)}</span><em>${bi(p.role?.mr, p.role?.en)}</em></li>`).join(''));
  set('contact.items', `
    <li>${icon('pin')}<div><b>${bi('शाळेचा पत्ता', 'School address')}</b> <span>${bi(c.contact.address.mr, c.contact.address.en)}</span></div></li>` +
    rows(c.contact.items).filter(x => String(x.value || '').trim()).map(x => {
      const email = x.kind === 'email', v = String(x.value).trim();
      const href = email ? 'mailto:' + v : telHref(v);
      return `<li>${icon(email ? 'mail' : 'phone')}<div><b>${bi(x.label?.mr, x.label?.en)}</b><a href="${escHtml(href)}">${escHtml(v)}</a>${has(x.note) ? `<small>${bi(x.note.mr, x.note.en)}</small>` : ''}</div></li>`;
    }).join(''));
  text('footer.name', c.footer.name); text('footer.line', c.footer.line); text('footer.runby', c.footer.runby);
}

async function loadSiteContent() {
  const config = await import('./staff/config.js');
  let gallery, downloads, news, fileUrl;
  // Saved website text (null until the admin saves once).
  const siteText = import('./staff/site-content.js').then(async m => {
    let saved;
    if (config.SUPABASE_URL.startsWith('YOUR_')) saved = JSON.parse(localStorage.getItem('demo_site_content') || 'null');
    else {
      const res = await fetch(`${config.SUPABASE_URL}/rest/v1/site_content?select=data&slot=eq.main`, {
        headers: { apikey: config.SUPABASE_ANON_KEY, Authorization: `Bearer ${config.SUPABASE_ANON_KEY}` },
      }).catch(() => null);
      saved = res?.ok ? (await res.json())[0]?.data : null;
    }
    if (saved) applySiteText(m.withDefaults(saved), m.telHref);
  }).catch(() => { /* keep the built-in text */ });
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

  // Tabs above the photos. 'building' is the staff upload section for the campus.
  const TABS = [
    ['all', 'सर्व', 'All'],
    ['building', 'परिसर', 'Campus'],
    ['classrooms', 'वर्गखोल्या', 'Classrooms'],
    ['hostel', 'वसतिगृह', 'Hostel'],
    ['dining', 'भोजनालय (मेस)', 'Dining & mess'],
    ['washroom', 'स्वच्छतागृह', 'Washrooms'],
    ['activities', 'खेळ व उपक्रम', 'Sports & activities'],
    ['videos', 'व्हिडिओ', 'Videos'],
  ];

  // A video shows its cover picture in the grid and plays only when opened, so visitors download it only if they watch it.
  await Promise.all(gallery.map(async g => {
    g.url = g.thumb = await fileUrl(g.file_path);
    if (config.isVideo(g.file_path)) { g.video = g.url; g.url = g.thumb = await fileUrl(config.posterPath(g.file_path)); }
  }));
  // Every photo comes from the staff gallery (staff area → वेबसाइट), in the order staff set there.
  const allPhotos = gallery.filter(g => g.url && g.section !== 'hero');
  let photos = allPhotos;

  // The big top photo: the one staff chose (staff area → वेबसाइट → मुख्य फोटो), else the built-in building photo.
  const heroPhoto = gallery.find(g => g.section === 'hero' && g.url);
  if (heroPhoto) {
    const slot = document.querySelector('.photo-slot');
    slot.style.backgroundImage = `url("${heroPhoto.url}")`;
    slot.style.backgroundPosition = 'center';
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
  const inTab = key => key === 'all' ? allPhotos : allPhotos.filter(g => key === 'videos' ? g.video : g.section === key);
  const count = key => inTab(key).length;
  tabs.innerHTML = TABS.filter(([key]) => key !== 'videos' || count(key)).map(([key], i) => `
    <button type="button" role="tab" class="ptab" data-tab="${key}" aria-selected="${i === 0}">${tabLabel(key)} <small>${count(key)}</small></button>`).join('');
  const render = key => {
    photos = inTab(key);
    tabs.querySelectorAll('.ptab').forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === key)));
    grid.innerHTML = photos.length ? photos.map((g, i) => `
    <button type="button" class="ph${i === 0 && photos.length > 2 ? ' ph-big' : ''}${g.video ? ' ph-video' : ''}" data-i="${i}">
      <img src="${escHtml(g.thumb)}" alt="${escHtml(g.caption_mr || g.caption_en || '')}" loading="lazy" decoding="async">${g.video ? `
      <span class="ph-play" aria-hidden="true"></span>` : ''}
      <span class="ph-label">${tabLabel(g.section) || caption(g)}</span>
    </button>`).join('') : `<p class="ph-empty">${bi('या विभागाचे फोटो लवकरच येथे दिसतील.', 'Photos of this section will appear here soon.')}</p>`;
  };
  tabs.addEventListener('click', e => { const t = e.target.closest('.ptab'); if (t) render(t.dataset.tab); });
  render('all');
  const lbImg = lb.querySelector('img'), lbVideo = lb.querySelector('video');
  const stopVideo = () => { lbVideo.pause(); lbVideo.removeAttribute('src'); lbVideo.load(); };
  const show = () => {
    const g = photos[pos];
    stopVideo();
    lbImg.hidden = !!g.video; lbVideo.hidden = !g.video;
    if (g.video) { lbVideo.poster = g.url; lbVideo.src = g.video; lbVideo.play().catch(() => {}); }
    else lbImg.src = g.url;
    lb.querySelector('.lb-cap').innerHTML = `${caption(g)} <small>(${pos + 1}/${photos.length})</small>`;
  };
  const step = d => { pos = (pos + d + photos.length) % photos.length; show(); };
  grid.addEventListener('click', e => {
    const b = e.target.closest('.ph');
    if (!b || !lb.showModal) return;
    pos = Number(b.dataset.i); show(); lb.showModal();
  });
  lb.querySelector('.lb-close').onclick = () => lb.close();
  lb.addEventListener('close', stopVideo);
  lb.querySelector('.lb-prev').onclick = () => step(-1);
  lb.querySelector('.lb-next').onclick = () => step(1);
  lb.addEventListener('click', e => { if (e.target === lb) lb.close(); });
  lb.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });

  // News: newest first, at most 6, shown as cards before the "important dates" cards (which may be redrawn by the saved text first).
  await siteText;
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
