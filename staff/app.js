import { db, DEMO } from './db.js?v=20261209225204';
import { SCHOOL, EXAMS, SUBJECTS, DOC_TYPES, GRADE_BANDS, GALLERY_SECTIONS, VIDEO_MAX_MB, isVideo, posterPath } from './config.js?v=20261209225204';
import { SECTIONS, ALL_FIELDS, CATEGORIES, APPLY_SECTIONS } from './fields.js?v=20261209225204';
import { SITE_SCHEMA, withDefaults } from './site-content.js?v=20261209225204';
import { isValidEmail, MESSAGES } from './validate.js?v=20261209225204';
import { inputFor } from './inputs.js?v=20261209225204';
import { dateInWords, gradeInWords, nextLcNo } from './dakhla.js?v=20261209225204';

const app = document.getElementById('app');
const bar = document.getElementById('bar');
let user = null;
let students = null;                       // cached list, cleared after any change
const listState = { q: '', grade: '', status: 'active' };

// ---------------------------------------------------------------------
//  Helpers
// ---------------------------------------------------------------------
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const todayISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const fmtDate = iso => iso ? iso.slice(0, 10).split('-').reverse().join('/') : '';
const fullName = s => [s.surname, s.first_name, s.father_name].filter(Boolean).join(' ');
const maskAadhaar = a => a ? 'XXXX XXXX ' + a.slice(-4) : '';
const isAdmin = () => user?.role === 'admin';

// ---- Student search: every word must match one of these fields ----
// Works with name, GR, roll no., village, caste, religion, category, mobile, Aadhaar, IDs…
// A standard can be typed as "इयत्ता ५", "५ वी", "std 5", "5th" or "class 5".
// Marathi digits (०-९) count the same as 0-9; spaces inside numbers are ignored.
const SEARCH_FIELDS = ['gr_no', 'roll_no', 'surname', 'first_name', 'father_name', 'mother_name', 'name_en',
  'parent_mobile', 'alt_mobile', 'aadhaar', 'saral_id', 'apaar_id', 'caste_cert_no', 'village', 'taluka', 'district',
  'room_no', 'religion', 'caste', 'sub_caste', 'category', 'guardian_name', 'local_guardian_name', 'local_guardian_mobile', 'lc_no'];
const normalize = v => String(v ?? '').toLowerCase().replace(/[०-९]/g, d => '०१२३४५६७८९'.indexOf(d));
const GRADE_RE = /(?:इयत्ता|इ\.|std\.?|standard|class)\s*([1-7])(?:\s*(?:ली|री|थी|वी|st|nd|rd|th))?(?![0-9])|(?<![0-9])([1-7])\s*(?:ली|री|थी|वी|st|nd|rd|th)(?![a-z\u0900-\u097f])/i;
const CATEGORY_WORDS = s => {
  const c = ALL_FIELDS.find(f => f.key === 'category')?.options?.find(([v]) => v === s.category)?.[1] ?? '';
  return c;
};
function parseSearch(query) {
  let q = normalize(query);
  let grade = null;
  const m = q.match(GRADE_RE);
  if (m) { grade = m[1] || m[2]; q = q.replace(m[0], ' '); }
  q = q.replace(/(?:हजेरी|roll)\s*(?:क्र\.?|क्रमांक|no\.?)?\s*/gi, ' ');   // "हजेरी क्र. 12" → "12"
  return { grade, words: q.trim().split(/\s+/).filter(Boolean), joined: q.replace(/\s/g, '') };
}
function matchesSearch(s, query) {
  const { grade, words, joined } = parseSearch(query);
  if (grade && String(s.grade) !== grade) return false;
  if (!words.length) return true;
  const hay = [...SEARCH_FIELDS.map(k => normalize(s[k])), normalize(CATEGORY_WORDS(s))].join(' | ');
  // a number typed with spaces (e.g. "5555 6666 7777") also matches as one number
  if (/^[0-9]{5,}$/.test(joined) && hay.replace(/\s/g, '').includes(joined)) return true;
  // a short number (e.g. "12") means a GR, roll, room or LC number, matched exactly
  const exact = ['gr_no', 'roll_no', 'room_no', 'lc_no'].map(k => normalize(s[k]).trim());
  return words.every(w => /^[0-9]{1,4}$/.test(w) ? exact.includes(w) : hay.includes(w));
}
// "12 सापडले (मुले 7 · मुली 5)"
const foundText = list => `<b>${list.length}</b> विद्यार्थी सापडले / found <span class="muted">(मुले ${list.filter(s => s.gender === 'M').length} · मुली ${list.filter(s => s.gender === 'F').length})</span>`;

function academicYear(iso = todayISO()) {
  const [y, m] = iso.split('-').map(Number);
  const start = m >= 6 ? y : y - 1;
  return { label: `${start}-${String(start + 1).slice(2)}`, from: `${start}-06-01`, to: `${start + 1}-05-31` };
}

function optionLabel(field, value) {
  if (value === null || value === undefined || value === '') return '';
  if (field.type === 'checkbox') return value ? 'होय / Yes' : 'नाही / No';
  if (field.type === 'aadhaar') return maskAadhaar(value);
  if (field.options) return field.options.find(([v]) => String(v) === String(value))?.[1] ?? value;
  if (field.type === 'date') return fmtDate(value);
  return value;
}

// Print buttons (no inline onclick: the page's security policy blocks inline scripts)
document.addEventListener('click', e => { if (e.target.closest('[data-print]')) window.print(); });

function toast(msg, kind = 'ok') {
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.textContent = msg;
  document.body.append(t);
  setTimeout(() => t.remove(), kind === 'err' ? 6000 : 3000);
}

async function getStudents(force = false) {
  if (!students || force) students = await db.listStudents();
  return students;
}

function downloadFile(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Shrink a photo before upload so it stays small (max 480px, JPEG).
function resizeImage(file, max = 480) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(b => b ? resolve(b) : reject(new Error('Photo could not be read')), 'image/jpeg', 0.85);
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => reject(new Error('हा फोटो उघडता आला नाही. / This photo could not be opened.'));
    img.src = URL.createObjectURL(file);
  });
}

// Check that a video plays in this browser and take a cover picture from it (JPEG, max 1280px wide).
function videoPoster(file) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    const url = URL.createObjectURL(file);
    const fail = () => { URL.revokeObjectURL(url); reject(new Error('हा व्हिडिओ उघडत नाही. फोनवरील साधा MP4 व्हिडिओ निवडा. / This video cannot be played. Choose an ordinary MP4 video.')); };
    const timer = setTimeout(fail, 20000);
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.onerror = () => { clearTimeout(timer); fail(); };
    v.onloadeddata = () => { v.currentTime = Math.min(1, (v.duration || 0) / 2); };
    v.onseeked = () => {
      clearTimeout(timer);
      if (!v.videoWidth) return fail();
      const scale = Math.min(1, 1280 / v.videoWidth);
      const c = document.createElement('canvas');
      c.width = Math.round(v.videoWidth * scale); c.height = Math.round(v.videoHeight * scale);
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob(b => b ? resolve(b) : fail(), 'image/jpeg', 0.82);
    };
    v.src = url;
  });
}

// ---------------------------------------------------------------------
//  Top bar and routing
// ---------------------------------------------------------------------
function renderBar() {
  if (!user || user.notStaff) { bar.innerHTML = ''; return; }
  const route = location.hash || '#/';
  const tab = (href, mr, en) =>
    `<a href="${href}" class="${route === href || (href !== '#/' && route.startsWith(href)) || (href === '#/applications' && route.startsWith('#/application/')) ? 'on' : ''}">${mr}<small>${en}</small></a>`;
  bar.innerHTML = `
    <div class="bar-inner">
      <a class="bar-brand" href="#/"><img class="seal-img" src="../images/logo-160.png" alt=""><span>कर्मचारी विभाग<small>Staff area</small></span></a>
      <nav class="bar-nav">
        ${tab('#/', 'विद्यार्थी', 'Students')}
        ${tab('#/find', 'शोध', 'Search')}
        ${tab('#/attendance', 'हजेरी', 'Attendance')}
        ${tab('#/register', 'मासिक हजेरी', 'Monthly register')}
        ${tab('#/results', 'निकाल', 'Results')}
        ${tab('#/reports', 'अहवाल', 'Reports')}
        ${tab('#/applications', 'प्रवेश अर्ज', 'Applications')}
        ${tab('#/enquiries', 'चौकशी', 'Enquiries')}
        ${tab('#/website', 'वेबसाइट', 'Website')}
        ${isAdmin() ? tab('#/staff', 'कर्मचारी', 'Staff') : ''}
        ${isAdmin() ? tab('#/activity', 'नोंदी', 'Activity') : ''}
      </nav>
      ${route === '#/' || route === '' || route.startsWith('#/find') ? '' : `<form class="bar-search" id="barSearch" role="search">
        <input type="search" name="q" placeholder="🔍 शोधा / Find  ( / )" autocomplete="off" aria-label="विद्यार्थी शोधा / Find student">
      </form>`}
      <div class="bar-user">${esc(user.name || user.email)} ${isAdmin() ? '<span class="pill">admin</span>' : ''}
        <button class="link" id="logout">बाहेर पडा / Log out</button></div>
    </div>
    ${DEMO ? '<div class="demo-banner">डेमो मोड — माहिती फक्त या ब्राउझरमध्ये साठवली जाते. खऱ्या वापरासाठी SETUP.md पहा. / Demo mode — data is stored only in this browser.</div>' : ''}`;
  const barSearch = document.getElementById('barSearch');
  if (barSearch) {
    const go = () => { findState.q = barSearch.q.value; findState.focus = true; location.hash = '#/find'; };
    barSearch.onsubmit = e => { e.preventDefault(); go(); };
    barSearch.q.addEventListener('input', () => { if (barSearch.q.value.trim().length >= 2) go(); });
  }
  document.getElementById('logout').onclick = async () => { await db.signOut(); user = null; students = null; route(); };
}

async function route() {
  try {
    if (!user) user = await db.currentUser();
    if (!user) return renderLogin();
    if (user.notStaff) return renderNotStaff();
    renderBar();
    const [, page, id] = (location.hash || '#/').split('/');
    app.innerHTML = '<p class="loading">लोड होत आहे… / Loading…</p>';
    if (!page) return await renderList();
    if (page === 'new') return await renderForm(null);
    if (page === 'edit') return await renderForm(id);
    if (page === 'student') return await renderStudent(id);
    if (page === 'print') return await renderPrint(id);
    if (page === 'find') return await renderFind(id);
    if (page === 'results') return await renderResults(null);
    if (page === 'result') return await renderResults(id);
    if (page === 'reports') return await renderReports();
    if (page === 'website') return await renderWebsite();
    if (page === 'site-text') return await renderSiteText();
    if (page === 'activity') return await renderActivity();
    if (page === 'staff') return await renderStaff();
    if (page === 'bonafide') return await renderBonafide(id);
    if (page === 'lc') return await renderLc(id);
    if (page === 'attendance') return await renderAttendance();
    if (page === 'register') return await renderRegister();
    if (page === 'enquiries') return await renderEnquiries();
    if (page === 'applications') return await renderApplications();
    if (page === 'application') return await renderApplication(id);
    location.hash = '#/';
  } catch (err) {
    app.innerHTML = `<div class="card error"><p>${esc(err.message)}</p><a class="btn" href="#/">मागे जा / Back</a></div>`;
  }
}
window.addEventListener('hashchange', route);

// Press "/" anywhere (when not typing) to jump to the search box.
document.addEventListener('keydown', e => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest('input, textarea, select, [contenteditable]')) return;
  const box = document.getElementById('q') || document.getElementById('fq') || document.querySelector('#barSearch input');
  if (box) { e.preventDefault(); box.focus(); }
});

// ---------------------------------------------------------------------
//  Login
// ---------------------------------------------------------------------
function renderLogin() {
  bar.innerHTML = '';
  app.innerHTML = `
    <form class="card login" id="login" novalidate>
      <img class="login-logo" src="../images/logo-160.png" alt="">
      <h1>कर्मचारी लॉगिन<small>Staff login</small></h1>
      <p class="muted">${esc(SCHOOL.name)}</p>
      ${DEMO ? '<p class="demo-note">डेमो मोड: कोणताही ईमेल व पासवर्ड चालेल. / Demo mode: any email and password works.</p>' : ''}
      <label>ईमेल / Email<input type="email" name="email" required autocomplete="username" inputmode="email" spellcheck="false"></label>
      <label>पासवर्ड / Password<input type="password" name="password" required autocomplete="current-password"></label>
      <button class="btn" type="submit">लॉगिन / Log in</button>
      <p class="form-error" role="alert"></p>
      <p class="small">नवीन शिक्षक/कर्मचारी? <a href="#" id="toSignup">खाते तयार करा</a><br><span class="muted">New staff member? <a href="#" id="toSignup2">Create an account</a></span></p>
      <a class="muted small" href="../">← मुख्य वेबसाइट / Main website</a>
    </form>`;
  document.getElementById('toSignup').onclick = document.getElementById('toSignup2').onclick = e => { e.preventDefault(); renderSignup(); };
  const form = document.getElementById('login');
  form.onsubmit = async e => {
    e.preventDefault();
    const errBox = form.querySelector('.form-error');
    form.email.classList.remove('invalid');
    if (!isValidEmail(form.email.value)) {
      form.email.classList.add('invalid');
      errBox.textContent = MESSAGES.email;
      form.email.focus();
      return;
    }
    const btn = form.querySelector('button');
    btn.disabled = true;
    try {
      await db.signIn(form.email.value.trim(), form.password.value);
      user = await db.currentUser();
      route();
    } catch (err) {
      form.querySelector('.form-error').textContent = err.message;
      btn.disabled = false;
    }
  };
}

function renderSignup(done = false) {
  bar.innerHTML = '';
  if (done) {
    app.innerHTML = `<div class="card login">
      <img class="login-logo" src="../images/logo-160.png" alt="">
      <h1>खाते तयार झाले<small>Account created</small></h1>
      <p>मुख्याध्यापकांनी मंजुरी दिल्यानंतर तुम्ही याच ईमेल व पासवर्डने लॉगिन करू शकाल. त्यांना कळवा.</p>
      <p class="muted small">You can log in with this email and password once the headmaster approves your account. Please let them know.</p>
      <button class="btn" id="back">लॉगिन पान / Login page</button></div>`;
    document.getElementById('back').onclick = renderLogin;
    return;
  }
  app.innerHTML = `
    <form class="card login" id="signup" novalidate>
      <img class="login-logo" src="../images/logo-160.png" alt="">
      <h1>नवीन कर्मचारी खाते<small>New staff account</small></h1>
      <p class="muted small">खाते तयार केल्यावर मुख्याध्यापकांच्या मंजुरीनंतरच वापरता येईल. / The account works after the headmaster approves it.</p>
      <label>पूर्ण नाव / Full name<input type="text" name="full_name" id="su-name" required maxlength="100" autocomplete="name" placeholder="उदा. श्री. सुनील रामदास पाटील"></label>
      <label>ईमेल / Email<input type="email" name="email" id="su-email" required autocomplete="username" inputmode="email" spellcheck="false"></label>
      <label>पासवर्ड / Password<input type="password" name="password" id="su-pass" required minlength="6" autocomplete="new-password" aria-describedby="pw-rule"></label>
      <p class="pw-rule" id="pw-rule">किमान ६ अक्षरे, आणि यात हवे: <span data-r="lower">लहान अक्षर a-z</span> <span data-r="upper">मोठे अक्षर A-Z</span> <span data-r="digit">अंक 0-9</span> <span data-r="symbol">चिन्ह @ # ! $</span> <span data-r="len">६+ अक्षरे</span><br><small>Example / उदा.: Shala@26</small></p>
      <label>पासवर्ड पुन्हा / Password again<input type="password" name="password2" id="su-pass2" required minlength="6" autocomplete="new-password"></label>
      <button class="btn" type="submit">खाते तयार करा / Create account</button>
      <p class="form-error" role="alert"></p>
      <a class="small" href="#" id="toLogin">← लॉगिन / Back to login</a>
    </form>`;
  document.getElementById('toLogin').onclick = e => { e.preventDefault(); renderLogin(); };
  const form = document.getElementById('signup');
  const rules = { lower: /[a-z]/, upper: /[A-Z]/, digit: /[0-9]/, symbol: /[^A-Za-z0-9]/ };
  form.password.addEventListener('input', () => {             // tick each rule as it is met
    const v = form.password.value;
    form.querySelectorAll('.pw-rule [data-r]').forEach(s => s.classList.toggle('ok', s.dataset.r === 'len' ? v.length >= 6 : rules[s.dataset.r].test(v)));
  });
  form.onsubmit = async e => {
    e.preventDefault();
    const err = form.querySelector('.form-error');
    form.querySelectorAll('.invalid').forEach(el => el.classList.remove('invalid'));
    const bad = (el, msg) => { el.classList.add('invalid'); el.focus(); err.textContent = msg; };
    const name = form.full_name.value.trim(), email = form.email.value.trim().toLowerCase(), pass = form.password.value;
    if (name.length < 3) return bad(form.full_name, 'पूर्ण नाव लिहा. / Please write your full name.');
    if (!isValidEmail(email)) return bad(form.email, MESSAGES.email);
    if (pass.length < 6 || !/[a-z]/.test(pass) || !/[A-Z]/.test(pass) || !/[0-9]/.test(pass) || !/[^A-Za-z0-9]/.test(pass)) return bad(form.password, 'पासवर्डमध्ये किमान ६ अक्षरे हवीत: लहान अक्षर (a-z), मोठे अक्षर (A-Z), अंक (0-9) व चिन्ह (उदा. @ # ! $) प्रत्येकी किमान एक. उदा. Shala@26 / Use 6+ characters with a small letter, a capital letter, a number and a symbol, e.g. Shala@26');
    if (pass !== form.password2.value) return bad(form.password2, 'दोन्ही पासवर्ड सारखे नाहीत. / The passwords do not match.');
    const btn = form.querySelector('button'); btn.disabled = true;
    try {
      const r = await db.signUp(email, pass, name);
      if (r.signedIn) { user = await db.currentUser(); route(); } else renderSignup(true);
    } catch (ex) { err.textContent = ex.message; btn.disabled = false; }
  };
}

function renderNotStaff() {
  bar.innerHTML = '';
  app.innerHTML = `<div class="card login">
    <img class="login-logo" src="../images/logo-160.png" alt="">
    <h1>मंजुरीची प्रतीक्षा<small>Waiting for approval</small></h1>
    <p><b>${esc(user.email)}</b> हे खाते तयार आहे. मुख्याध्यापकांनी “कर्मचारी” पानावर मंजुरी दिल्यावर तुम्ही शाळेची माहिती पाहू शकाल.</p>
    <p class="muted small">Your account is ready. You can use the staff area once the headmaster approves it on the Staff page.</p>
    <button class="btn" id="again">पुन्हा तपासा / Check again</button>
    <button class="btn ghost" id="out">बाहेर पडा / Log out</button></div>`;
  document.getElementById('again').onclick = async () => { user = await db.currentUser(); route(); };
  document.getElementById('out').onclick = async () => { await db.signOut(); user = null; route(); };
}

// ---------------------------------------------------------------------
//  Student list
// ---------------------------------------------------------------------
async function renderList() {
  const all = await getStudents(true);
  app.innerHTML = `
    <div class="page-head">
      <h1>विद्यार्थी<small>Students</small></h1>
      <div class="actions">
        <a class="btn" href="#/new">+ नवीन प्रवेश <small>New admission</small></a>
        <a class="btn ghost" href="#/print/blank" >रिकामा प्रवेश अर्ज <small>Blank form</small></a>
        <button class="btn ghost" id="csv">Excel (CSV) <small>Export</small></button>
      </div>
    </div>
    <div class="stats-row" id="stats"></div>
    <div class="filters card">
      <input type="search" id="q" placeholder="🔍 नाव, हजेरी क्र., GR, गाव, जात, धर्म, इयत्ता (उदा. ५ वी), मोबाईल, आधार…  ( / )" value="${esc(listState.q)}" autocomplete="off">
      <select id="grade"><option value="">सर्व इयत्ता / All grades</option>
        ${[1, 2, 3, 4, 5, 6, 7].map(g => `<option value="${g}" ${String(g) === listState.grade ? 'selected' : ''}>इयत्ता ${g}</option>`).join('')}
      </select>
      <select id="status">
        <option value="active" ${listState.status === 'active' ? 'selected' : ''}>शिकत आहेत / Studying</option>
        <option value="left" ${listState.status === 'left' ? 'selected' : ''}>शाळा सोडली / Left</option>
        <option value="" ${listState.status === '' ? 'selected' : ''}>सर्व / All</option>
      </select>
    </div>
    <p class="search-hint" id="searchHint" aria-live="polite"></p>
    <div class="card table-card"><table class="list">
      <thead><tr><th class="ph-col">फोटो</th><th>GR</th><th>नाव / Name</th><th>इयत्ता</th><th>लिंग</th><th>जात / Caste</th><th>आधार / Aadhaar</th><th>मोबाईल</th><th>वसतिगृह</th><th>दाखला</th></tr></thead>
      <tbody id="rows"></tbody>
    </table></div>`;

  const draw = () => {
    const q = listState.q;
    const shown = all.filter(s =>
      (!listState.grade || String(s.grade) === listState.grade) &&
      (!listState.status || s.status === listState.status) &&
      matchesSearch(s, q));
    const boys = shown.filter(s => s.gender === 'M').length;
    document.getElementById('stats').innerHTML = `
      <div><b>${shown.length}</b>एकूण / Total</div><div><b>${boys}</b>मुले / Boys</div>
      <div><b>${shown.length - boys}</b>मुली / Girls</div><div><b>${shown.filter(s => s.hostel_resident).length}</b>वसतिगृह / Hostel</div>`;
    const elsewhere = q.trim() && !shown.length ? all.filter(s => matchesSearch(s, q)).length : 0;
    document.getElementById('searchHint').innerHTML = !q.trim() ? '' : shown.length
      ? foundText(shown)
      : elsewhere
        ? `या फिल्टरमध्ये नाही, पण इतर इयत्ता/स्थितीमध्ये <b>${elsewhere}</b> सापडले. <button class="link" id="showAll">सर्व दाखवा / Show all</button>`
        : 'काहीही सापडले नाही. / Nothing found.';
    const showAll = document.getElementById('showAll');
    if (showAll) showAll.onclick = () => {
      listState.grade = ''; listState.status = '';
      document.getElementById('grade').value = ''; document.getElementById('status').value = '';
      drawAll();
    };
    document.getElementById('rows').innerHTML = shown.length ? shown.map(s => `
      <tr data-id="${esc(s.id)}" tabindex="0">
        <td class="ph-col"><div class="thumb" ${s.photo_path ? `data-photo="${esc(s.photo_path)}"` : ''}>${esc((s.first_name || '?').charAt(0))}</div></td>
        <td>${esc(s.gr_no)}</td>
        <td><b>${esc(fullName(s))}</b>${s.status === 'left' ? ' <span class="pill grey">सोडली</span>' : ''}<br><small class="muted">${esc(s.name_en)}</small></td>
        <td>${esc(s.grade)}</td><td>${s.gender === 'M' ? 'मुलगा' : 'मुलगी'}</td>
        <td>${s.caste ? esc(s.caste) : '<span class="muted">—</span>'}${s.category ? `<br><small class="muted">${esc(s.category)}</small>` : ''}</td>
        <td class="aadhaar">${s.aadhaar ? `<button class="link reveal" data-full="${esc(s.aadhaar.replace(/(\d{4})(?=\d)/g, '$1 '))}" title="पूर्ण क्रमांक दाखवा / Show full number">${esc(maskAadhaar(s.aadhaar))}</button>` : '<span class="muted">—</span>'}</td>
        <td>${esc(s.parent_mobile)}</td><td>${s.hostel_resident ? '✓ होय' : 'नाही'}</td>
        <td class="dakhla">${dakhlaLinks(s)}</td>
      </tr>`).join('') : `<tr><td colspan="10" class="empty">एकही विद्यार्थी सापडला नाही. / No students found.</td></tr>`;
  };
  // Photo thumbnails: one request for all photos, reused while this page is open.
  const photoPaths = all.map(s => s.photo_path).filter(Boolean);
  const urlsPromise = db.photoUrls(photoPaths).catch(() => ({}));
  const fillPhotos = async () => {
    const urls = await urlsPromise;
    document.querySelectorAll('#rows .thumb[data-photo]').forEach(el => {
      const url = urls[el.dataset.photo];
      if (url && !el.querySelector('img')) { el.textContent = ''; const img = new Image(); img.alt = ''; img.src = url; el.append(img); }
    });
  };
  const drawAll = () => { draw(); fillPhotos(); };
  drawAll();

  if (listState.focus) {
    listState.focus = false;
    const qBox = document.getElementById('q');
    qBox.focus(); qBox.setSelectionRange(qBox.value.length, qBox.value.length);
  }

  const bind = (id, key) => document.getElementById(id).addEventListener('input', e => { listState[key] = e.target.value; drawAll(); });
  bind('q', 'q'); bind('grade', 'grade'); bind('status', 'status');
  const rows = document.getElementById('rows');
  rows.addEventListener('click', e => {
    const reveal = e.target.closest('.reveal');
    if (reveal) { reveal.replaceWith(document.createTextNode(reveal.dataset.full)); return; }
    if (e.target.closest('a')) return;            // दाखला links open their own page
    const tr = e.target.closest('tr[data-id]');
    if (tr) location.hash = `#/student/${tr.dataset.id}`;
  });
  rows.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.id) location.hash = `#/student/${e.target.dataset.id}`; });

  document.getElementById('csv').onclick = () => {
    const fields = ALL_FIELDS.filter(f => f.type !== 'photo');
    const cell = csvCell;
    const lines = [fields.map(f => cell(`${f.mr} / ${f.en}`)).join(',')];
    for (const s of all) lines.push(fields.map(f => cell(f.type === 'checkbox' ? (s[f.key] ? 'होय' : 'नाही') : s[f.key])).join(','));
    downloadFile(`students-${todayISO()}.csv`, '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8');
  };
}

// ---------------------------------------------------------------------
//  Admission form (new / edit)
// ---------------------------------------------------------------------

let admitFrom = null;              // { appId, data } when admitting an online application
async function renderForm(id) {
  const from = id ? null : admitFrom;
  admitFrom = null;
  const s = id ? await db.getStudent(id) : from ? { ...from.data, admission_date: todayISO(), hostel_join_date: from.data.hostel_resident === false ? null : todayISO() } : {};
  const editing = Boolean(id);
  let newPhoto = null;            // Blob chosen in this form
  let removePhoto = false;
  const currentPhoto = editing ? await db.photoUrl(s.photo_path) : null;

  app.innerHTML = `
    <div class="page-head">
      <h1>${editing ? 'माहिती बदला' : 'नवीन प्रवेश'}<small>${editing ? 'Edit student' : 'New admission'}</small></h1>
    </div>
    ${from ? `<p class="card note">ऑनलाइन अर्ज क्र. <b>${esc(from.appNo)}</b> मधील माहिती भरली आहे. जनरल रजिस्टर क्रमांक, हजेरी क्रमांक व फोटो भरा, कागदपत्रांशी माहिती जुळवा आणि जतन करा.
      <small class="muted">Filled from online application no. ${esc(from.appNo)}. Add the GR no., roll no. and photo, check against the documents, then save.</small></p>` : ''}
    <form id="sform" class="student-form" novalidate>
      ${SECTIONS.filter(sec => editing || !sec.editOnly).map(sec => `
        <fieldset class="card">
          <legend>${sec.title} <small>${sec.en}</small></legend>
          <div class="grid">
            ${sec.fields.filter(f => editing || !f.editOnly).map(f => f.type === 'photo' ? `
              <div class="field photo-field">
                <span class="label">${f.mr} <small>${f.en}</small></span>
                <div class="photo-box" id="photoBox">${currentPhoto ? `<img src="${esc(currentPhoto)}" alt="">` : '<span>फोटो नाही<br>No photo</span>'}</div>
                <div class="photo-actions">
                  <label class="btn small ghost">फोटो निवडा / Choose<input type="file" accept="image/*" capture="environment" id="photoInput" hidden></label>
                  <button type="button" class="btn small ghost" id="photoRemove" ${currentPhoto ? '' : 'hidden'}>काढा / Remove</button>
                </div>
              </div>` : `
              <label class="field ${f.type === 'textarea' ? 'wide' : ''} ${f.type === 'checkbox' ? 'check' : ''}">
                <span class="label">${f.mr}${f.required ? ' <b class="req">*</b>' : ''} <small>${f.en}</small></span>
                ${inputFor(f, s[f.key])}
              </label>`).join('')}
          </div>
        </fieldset>`).join('')}
      <div class="form-foot">
        <p class="form-error" role="alert"></p>
        <a class="btn ghost" href="${editing ? `#/student/${esc(id)}` : from ? `#/application/${esc(from.appId)}` : '#/'}">रद्द करा / Cancel</a>
        <button class="btn" type="submit">जतन करा / Save</button>
      </div>
    </form>`;

  const form = document.getElementById('sform');
  const box = document.getElementById('photoBox');
  document.getElementById('photoInput').onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      newPhoto = await resizeImage(file);
      removePhoto = false;
      box.innerHTML = `<img src="${URL.createObjectURL(newPhoto)}" alt="">`;
      document.getElementById('photoRemove').hidden = false;
    } catch (err) { toast(err.message, 'err'); }
  };
  document.getElementById('photoRemove').onclick = () => {
    newPhoto = null; removePhoto = true;
    box.innerHTML = '<span>फोटो नाही<br>No photo</span>';
    document.getElementById('photoRemove').hidden = true;
  };

  form.onsubmit = async e => {
    e.preventDefault();
    const err = form.querySelector('.form-error');
    err.textContent = '';
    form.querySelectorAll('.invalid').forEach(el => el.classList.remove('invalid'));
    const bad = [...form.querySelectorAll('input, select, textarea')].filter(el => !el.checkValidity());
    if (bad.length) {
      bad.forEach(el => el.classList.add('invalid'));
      bad[0].focus();
      err.textContent = 'लाल रंगातील माहिती तपासा. / Please check the fields marked in red.';
      return;
    }

    const data = { status: 'active', ...s };
    for (const f of ALL_FIELDS) {
      if (f.type === 'photo') continue;
      const el = form.elements[f.key];
      if (!el) continue;
      let v = f.type === 'checkbox' ? el.checked : el.value.trim();
      if (f.type === 'aadhaar') v = v.replace(/\s/g, '');
      if (v === '') v = null;
      if (v !== null && (f.key === 'grade' || f.type === 'number')) v = Number(v);
      data[f.key] = v;
    }
    if (data.aadhaar && !/^[0-9]{12}$/.test(data.aadhaar)) {
      form.elements.aadhaar.classList.add('invalid');
      err.textContent = 'आधार क्रमांक १२ अंकी असावा. / Aadhaar must be 12 digits.';
      return;
    }

    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      let saved = await db.saveStudent(data);
      if (newPhoto) {
        const path = await db.uploadPhoto(saved.id, newPhoto);
        saved = await db.saveStudent({ ...saved, photo_path: path });
      } else if (removePhoto && s.photo_path) {
        await db.deletePhoto(s.photo_path);
        saved = await db.saveStudent({ ...saved, photo_path: null });
      }
      students = null;
      if (from) await db.updateApplication(from.appId, { status: 'accepted', student_id: saved.id });
      toast('माहिती जतन झाली. / Saved.');
      location.hash = `#/student/${saved.id}`;
    } catch (ex) {
      err.textContent = ex.message;
      btn.disabled = false;
    }
  };
}

// ---------------------------------------------------------------------
//  Student page: details, attendance summary, marks
// ---------------------------------------------------------------------
async function renderStudent(id) {
  const s = await db.getStudent(id);
  const year = academicYear();
  const [photo, att] = await Promise.all([db.photoUrl(s.photo_path), db.getAttendanceRange(year.from, year.to)]);
  const mine = att.filter(a => a.student_id === id);
  const count = st => mine.filter(a => a.status === st).length;
  const pct = mine.length ? Math.round((count('P') / mine.length) * 100) : null;

  app.innerHTML = `
    <div class="page-head">
      <a href="#/" class="back">← विद्यार्थी यादी / Students</a>
    </div>
    <div class="card profile">
      <div class="photo-box big">${photo ? `<img src="${esc(photo)}" alt="${esc(fullName(s))}">` : '<span>फोटो नाही<br>No photo</span>'}</div>
      <div class="profile-main">
        <h1>${esc(fullName(s))}<small>${esc(s.name_en)}</small></h1>
        <p class="chips"><span class="pill">GR ${esc(s.gr_no)}</span><span class="pill">इयत्ता ${esc(s.grade)}</span>
          ${s.roll_no ? `<span class="pill">हजेरी क्र. ${esc(s.roll_no)}</span>` : ''}
          <span class="pill ${s.status === 'left' ? 'grey' : 'green'}">${s.status === 'left' ? 'शाळा सोडली / Left' : 'शिकत आहे / Studying'}</span></p>
        <div class="actions">
          <a class="btn" href="#/edit/${esc(id)}">माहिती बदला <small>Edit</small></a>
          <a class="btn ghost" href="#/print/${esc(id)}">प्रवेश अर्ज छापा <small>Print form</small></a>
          ${s.status !== 'left' ? `<a class="btn ghost" href="#/bonafide/${esc(id)}">बोनाफाईड दाखला <small>Bonafide</small></a>` : ''}
          <a class="btn ghost" href="#/result/${esc(id)}">प्रगती पत्रक <small>Result card</small></a>
          <a class="btn ghost" href="#/lc/${esc(id)}">शाळा सोडल्याचा दाखला <small>${s.lc_no ? `LC क्र. ${esc(s.lc_no)}` : 'Leaving certificate'}</small></a>
          ${isAdmin() ? '<button class="btn danger ghost" id="del">हटवा <small>Delete</small></button>' : ''}
        </div>
      </div>
      <div class="att-summary">
        <h3>हजेरी ${year.label}<small>Attendance this year</small></h3>
        <div class="att-nums"><div><b>${count('P')}</b>उपस्थित</div><div><b>${count('A')}</b>गैरहजर</div><div><b>${count('L')}</b>रजा</div></div>
        <p class="muted">${pct === null ? 'अजून नोंद नाही / No records yet' : `उपस्थिती ${pct}% / ${pct}% present`}</p>
      </div>
    </div>

    <section class="card marks">
      <h2>गुण<small>Marks</small></h2>
      <div class="filters">
        <select id="mYear">${[0, 1, 2].map(n => {
          const y = academicYear(`${Number(year.label.slice(0, 4)) - n}-07-01`).label;
          return `<option>${y}</option>`; }).join('')}</select>
        <select id="mExam">${EXAMS.map(x => `<option>${esc(x.name)}</option>`).join('')}</select>
      </div>
      <div id="marksTable"></div>
    </section>

    ${documentsCard(id)}

    ${SECTIONS.map(sec => {
      const rows = sec.fields.filter(f => f.type !== 'photo' && s[f.key] !== null && s[f.key] !== undefined && s[f.key] !== '');
      if (!rows.length) return '';
      return `<section class="card details"><h2>${sec.title}<small>${sec.en}</small></h2><dl>
        ${rows.map(f => `<div><dt>${f.mr}<small>${f.en}</small></dt><dd>${esc(optionLabel(f, s[f.key]))}
          ${f.type === 'aadhaar' ? ` <button class="link" data-reveal="${esc(s.aadhaar)}">दाखवा / Show</button>` : ''}</dd></div>`).join('')}
      </dl></section>`;
    }).join('')}`;

  app.querySelectorAll('[data-reveal]').forEach(b => b.onclick = () => { b.parentElement.textContent = b.dataset.reveal; });
  mountDocuments(app);

  const del = document.getElementById('del');
  if (del) del.onclick = async () => {
    if (!confirm(`${fullName(s)} (GR ${s.gr_no}) यांची सर्व माहिती, गुण व हजेरी कायमची हटवायची का?\nDelete this student and all their marks and attendance permanently?`)) return;
    try {
      await db.deletePhoto(s.photo_path);
      await db.deleteStudent(id);
      students = null;
      toast('हटवले. / Deleted.');
      location.hash = '#/';
    } catch (ex) { toast(ex.message, 'err'); }
  };

  const drawMarks = async () => {
    const yr = document.getElementById('mYear').value;
    const exam = EXAMS.find(x => x.name === document.getElementById('mExam').value);
    const subjects = SUBJECTS[s.grade] || [];
    const saved = await db.getMarks(id, yr, exam.name);
    const bySubject = Object.fromEntries(saved.map(m => [m.subject, m]));
    const box = document.getElementById('marksTable');
    box.innerHTML = `
      <table class="marks-table">
        <thead><tr><th>विषय / Subject</th><th>मिळालेले गुण / Obtained</th><th>एकूण गुण / Out of</th></tr></thead>
        <tbody>${subjects.map(sub => {
          const m = bySubject[sub];
          return `<tr data-subject="${esc(sub)}"><td>${esc(sub)}</td>
            <td><input type="number" min="0" step="0.5" class="obt" value="${esc(m?.marks_obtained ?? '')}"></td>
            <td><input type="number" min="1" step="1" class="max" value="${esc(m?.max_marks ?? exam.max)}"></td></tr>`;
        }).join('')}</tbody>
        <tfoot><tr><td>एकूण / Total</td><td id="mTotal"></td><td id="mMax"></td></tr></tfoot>
      </table>
      <div class="form-foot"><p class="form-error" role="alert"></p><button class="btn" id="mSave">गुण जतन करा / Save marks</button></div>`;

    const total = () => {
      let o = 0, mx = 0, filled = 0;
      box.querySelectorAll('tbody tr').forEach(tr => {
        const ob = tr.querySelector('.obt').value, max = Number(tr.querySelector('.max').value) || 0;
        if (ob !== '') { o += Number(ob); mx += max; filled++; }
      });
      document.getElementById('mTotal').textContent = filled ? o : '—';
      document.getElementById('mMax').textContent = filled ? `${mx}  (${Math.round((o / mx) * 100)}%)` : '—';
    };
    box.addEventListener('input', total);
    total();

    document.getElementById('mSave').onclick = async () => {
      const err = box.querySelector('.form-error');
      err.textContent = '';
      const rows = [];
      for (const tr of box.querySelectorAll('tbody tr')) {
        const obt = tr.querySelector('.obt'), max = tr.querySelector('.max');
        obt.classList.remove('invalid');
        if (obt.value === '' && !bySubject[tr.dataset.subject]) continue;
        const o = obt.value === '' ? null : Number(obt.value), mx = Number(max.value);
        if (!(mx > 0) || (o !== null && (o < 0 || o > mx))) {
          obt.classList.add('invalid');
          err.textContent = `${tr.dataset.subject}: गुण ० ते ${mx || '?'} दरम्यान असावेत. / Marks must be between 0 and the maximum.`;
          return;
        }
        rows.push({ student_id: id, academic_year: yr, exam: exam.name, subject: tr.dataset.subject, marks_obtained: o, max_marks: mx });
      }
      try {
        if (rows.length) await db.saveMarks(rows);
        toast('गुण जतन झाले. / Marks saved.');
      } catch (ex) { err.textContent = ex.message; }
    };
  };
  document.getElementById('mYear').onchange = drawMarks;
  document.getElementById('mExam').onchange = drawMarks;
  drawMarks();
}

// ---------------------------------------------------------------------
//  Daily attendance
// ---------------------------------------------------------------------
const ATT = [['P', 'उपस्थित', 'Present'], ['A', 'गैरहजर', 'Absent'], ['L', 'रजा', 'Leave']];
const attState = { date: todayISO(), grade: '1' };

async function renderAttendance() {
  app.innerHTML = `
    <div class="page-head"><h1>दैनिक हजेरी<small>Daily attendance</small></h1></div>
    <div class="filters card">
      <label>दिनांक / Date <input type="date" id="aDate" value="${attState.date}" max="${todayISO()}"></label>
      <label>इयत्ता / Grade <select id="aGrade">${[1, 2, 3, 4, 5, 6, 7].map(g =>
        `<option value="${g}" ${String(g) === attState.grade ? 'selected' : ''}>इयत्ता ${g}</option>`).join('')}</select></label>
    </div>
    <div id="aBody"></div>`;

  const draw = async () => {
    const body = document.getElementById('aBody');
    body.innerHTML = '<p class="loading">लोड होत आहे… / Loading…</p>';
    const [all, existing] = await Promise.all([getStudents(), db.getAttendanceRange(attState.date, attState.date)]);
    const list = all.filter(s => String(s.grade) === attState.grade && s.status === 'active' && (!s.admission_date || s.admission_date <= attState.date))
      .sort((a, b) => (Number(a.roll_no) || 999) - (Number(b.roll_no) || 999) || fullName(a).localeCompare(fullName(b)));
    const saved = Object.fromEntries(existing.map(a => [a.student_id, a.status]));
    const isNew = list.length && !list.some(s => saved[s.id]);

    if (!list.length) { body.innerHTML = '<div class="card empty">या इयत्तेत विद्यार्थी नाहीत. / No students in this grade.</div>'; return; }
    body.innerHTML = `
      <div class="card">
        <p class="muted">${isNew ? 'या दिवसाची हजेरी अजून घेतलेली नाही. सर्वांना "उपस्थित" धरले आहे — गैरहजर बदला आणि जतन करा. / Not taken yet: everyone starts as Present.' : 'या दिवसाची हजेरी आधीच घेतली आहे. बदल करून पुन्हा जतन करू शकता. / Already taken; you can change and save again.'}</p>
        <table class="att-table"><tbody>
          ${list.map(s => `<tr data-id="${esc(s.id)}"><td class="roll">${esc(s.roll_no)}</td><td>${esc(fullName(s))}</td><td>
            <div class="seg">${ATT.map(([v, mr, en]) => `<label><input type="radio" name="a-${esc(s.id)}" value="${v}" ${(saved[s.id] || 'P') === v ? 'checked' : ''}><span class="s-${v}">${mr}<small>${en}</small></span></label>`).join('')}</div>
          </td></tr>`).join('')}
        </tbody></table>
        <div class="form-foot"><p id="aCount" class="muted"></p><button class="btn ghost" id="allP">सर्व उपस्थित / All present</button><button class="btn" id="aSave">हजेरी जतन करा / Save</button></div>
      </div>`;

    const countUp = () => {
      const c = { P: 0, A: 0, L: 0 };
      body.querySelectorAll('input[type=radio]:checked').forEach(r => c[r.value]++);
      document.getElementById('aCount').textContent = `उपस्थित ${c.P} · गैरहजर ${c.A} · रजा ${c.L}`;
    };
    body.addEventListener('change', countUp);
    countUp();
    document.getElementById('allP').onclick = () => { body.querySelectorAll('input[value=P]').forEach(r => r.checked = true); countUp(); };
    document.getElementById('aSave').onclick = async e => {
      e.target.disabled = true;
      const rows = list.map(s => ({ student_id: s.id, date: attState.date, status: body.querySelector(`input[name="a-${s.id}"]:checked`).value }));
      try { await db.saveAttendance(rows); toast('हजेरी जतन झाली. / Attendance saved.'); }
      catch (ex) { toast(ex.message, 'err'); }
      e.target.disabled = false;
    };
  };

  document.getElementById('aDate').onchange = e => { attState.date = e.target.value || todayISO(); draw(); };
  document.getElementById('aGrade').onchange = e => { attState.grade = e.target.value; draw(); };
  draw();
}

// ---------------------------------------------------------------------
//  Monthly attendance register (printable)
// ---------------------------------------------------------------------
const regState = { month: todayISO().slice(0, 7), grade: '1' };

async function renderRegister() {
  app.innerHTML = `
    <div class="page-head no-print"><h1>मासिक हजेरी<small>Monthly register</small></h1>
      <div class="actions"><button class="btn ghost" data-print>छापा / Print</button></div></div>
    <div class="filters card no-print">
      <label>महिना / Month <input type="month" id="rMonth" value="${regState.month}"></label>
      <label>इयत्ता / Grade <select id="rGrade">${[1, 2, 3, 4, 5, 6, 7].map(g =>
        `<option value="${g}" ${String(g) === regState.grade ? 'selected' : ''}>इयत्ता ${g}</option>`).join('')}</select></label>
    </div>
    <div id="rBody"></div>`;

  const draw = async () => {
    const [y, m] = regState.month.split('-').map(Number);
    const days = new Date(y, m, 0).getDate();
    const from = `${regState.month}-01`, to = `${regState.month}-${String(days).padStart(2, '0')}`;
    const [all, att] = await Promise.all([getStudents(), db.getAttendanceRange(from, to)]);
    const list = all.filter(s => String(s.grade) === regState.grade && (s.status === 'active' || (s.leaving_date && s.leaving_date >= from)))
      .sort((a, b) => (Number(a.roll_no) || 999) - (Number(b.roll_no) || 999) || fullName(a).localeCompare(fullName(b)));
    const map = {};
    for (const a of att) map[`${a.student_id}|${a.date}`] = a.status;
    const mark = { P: 'P', A: 'A', L: 'L' };

    document.getElementById('rBody').innerHTML = `
      <div class="card table-card register">
        <h2 class="print-only">${esc(SCHOOL.name)}</h2>
        <p class="print-title">मासिक हजेरी — इयत्ता ${esc(regState.grade)} — ${m}/${y}</p>
        <table>
          <thead><tr><th>क्र.</th><th>नाव</th>${Array.from({ length: days }, (_, i) => `<th>${i + 1}</th>`).join('')}<th>P</th><th>A</th><th>L</th><th>%</th></tr></thead>
          <tbody>${list.map(s => {
            const c = { P: 0, A: 0, L: 0 };
            const cells = Array.from({ length: days }, (_, i) => {
              const st = map[`${s.id}|${regState.month}-${String(i + 1).padStart(2, '0')}`];
              if (st) c[st]++;
              return `<td class="r-${st || ''}">${st ? mark[st] : ''}</td>`;
            }).join('');
            const total = c.P + c.A + c.L;
            return `<tr><td>${esc(s.roll_no)}</td><td class="name">${esc(fullName(s))}</td>${cells}<td>${c.P}</td><td>${c.A}</td><td>${c.L}</td><td>${total ? Math.round(c.P / total * 100) : ''}</td></tr>`;
          }).join('') || `<tr><td colspan="${days + 6}" class="empty">विद्यार्थी नाहीत / No students</td></tr>`}</tbody>
        </table>
        <p class="muted small">P = उपस्थित / Present · A = गैरहजर / Absent · L = रजा / Leave</p>
      </div>`;
  };
  document.getElementById('rMonth').onchange = e => { regState.month = e.target.value || todayISO().slice(0, 7); draw(); };
  document.getElementById('rGrade').onchange = e => { regState.grade = e.target.value; draw(); };
  draw();
}

// ---------------------------------------------------------------------
//  Enquiries from the public website
// ---------------------------------------------------------------------
const enqState = { show: 'new' };

async function renderEnquiries() {
  const all = await db.listEnquiries();
  const shown = all.filter(e => !enqState.show || e.status === enqState.show);
  const newCount = all.filter(e => e.status === 'new').length;
  const when = iso => new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  app.innerHTML = `
    <div class="page-head"><h1>चौकशी<small>Enquiries from the website</small></h1></div>
    <div class="filters card">
      <select id="eShow">
        <option value="new" ${enqState.show === 'new' ? 'selected' : ''}>नवीन (${newCount}) / New</option>
        <option value="done" ${enqState.show === 'done' ? 'selected' : ''}>पूर्ण / Done</option>
        <option value="" ${enqState.show === '' ? 'selected' : ''}>सर्व (${all.length}) / All</option>
      </select>
    </div>
    ${shown.length ? shown.map(e => `
      <div class="card enquiry ${e.status}" data-id="${esc(e.id)}">
        <div class="enq-head">
          <h3>${esc(e.parent_name)}<small>${esc(when(e.created_at))}${e.village ? ' · ' + esc(e.village) : ''}${e.grade ? ' · इयत्ता ' + esc(e.grade) : ''}</small></h3>
          <span class="pill ${e.status === 'new' ? '' : 'grey'}">${e.status === 'new' ? 'नवीन / New' : 'पूर्ण / Done'}</span>
        </div>
        ${e.message ? `<p class="enq-msg">${esc(e.message)}</p>` : ''}
        <div class="actions">
          <a class="btn small" href="tel:+91${esc(e.phone)}">📞 ${esc(e.phone)}</a>
          <a class="btn small ghost" href="https://wa.me/91${esc(e.phone)}" target="_blank" rel="noopener">WhatsApp</a>
          ${e.email ? `<a class="btn small ghost" href="mailto:${esc(e.email)}">✉ ${esc(e.email)}</a>` : ''}
          <button class="btn small ghost" data-act="${e.status === 'new' ? 'done' : 'new'}">${e.status === 'new' ? '✓ पूर्ण झाले / Mark done' : 'पुन्हा नवीन / Mark new'}</button>
          <button class="btn small danger ghost" data-act="delete">हटवा / Delete</button>
        </div>
      </div>`).join('') : '<div class="card empty">चौकशी नाही. / No enquiries.</div>'}`;

  document.getElementById('eShow').onchange = e => { enqState.show = e.target.value; renderEnquiries(); };
  app.querySelectorAll('[data-act]').forEach(btn => btn.onclick = async () => {
    const id = btn.closest('.enquiry').dataset.id;
    try {
      if (btn.dataset.act === 'delete') {
        if (!confirm('ही चौकशी हटवायची का? / Delete this enquiry?')) return;
        await db.deleteEnquiry(id);
      } else {
        await db.setEnquiryStatus(id, btn.dataset.act);
      }
      renderEnquiries();
    } catch (ex) { toast(ex.message, 'err'); }
  });
}

// ---------------------------------------------------------------------
//  Online admission applications (प्रवेश अर्ज), sent by parents from the website
// ---------------------------------------------------------------------
const appState = { show: 'new' };
const APP_STATUS = { new: ['नवीन', 'New', ''], accepted: ['प्रवेश दिला', 'Admitted', 'green'], rejected: ['नाकारला', 'Not admitted', 'grey'] };
const appName = a => [a.data.surname, a.data.first_name, a.data.father_name].filter(Boolean).join(' ');
const appPill = a => { const [mr, en, cls] = APP_STATUS[a.status] || APP_STATUS.new; return `<span class="pill ${cls}">${mr} / ${en}</span>`; };
const when = iso => new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

async function renderApplications() {
  const all = await db.listApplications();
  const count = st => all.filter(a => a.status === st).length;
  const shown = all.filter(a => !appState.show || a.status === appState.show);
  app.innerHTML = `
    <div class="page-head"><h1>प्रवेश अर्ज<small>Online admission applications</small></h1>
      <div class="actions"><a class="btn ghost" href="../forms/apply.html" target="_blank" rel="noopener">अर्ज पाहा <small>Open the public form</small></a></div></div>
    <div class="filters card">
      <select id="aShow">
        ${[['new', `नवीन (${count('new')}) / New`], ['accepted', `प्रवेश दिला (${count('accepted')}) / Admitted`], ['rejected', `नाकारले (${count('rejected')}) / Not admitted`], ['', `सर्व (${all.length}) / All`]]
          .map(([v, l]) => `<option value="${v}" ${appState.show === v ? 'selected' : ''}>${l}</option>`).join('')}
      </select>
    </div>
    ${shown.length ? `<div class="card table-wrap"><table class="list apps"><thead><tr>
        <th>अर्ज क्र.<small>No.</small></th><th>विद्यार्थी<small>Student</small></th><th>इयत्ता<small>Grade</small></th>
        <th>गाव<small>Village</small></th><th>मोबाईल<small>Mobile</small></th><th>दिनांक<small>Received</small></th><th>स्थिती<small>Status</small></th></tr></thead>
      <tbody>${shown.map(a => `<tr data-id="${esc(a.id)}" tabindex="0">
        <td><b>${esc(a.app_no)}</b></td><td><b>${esc(appName(a))}</b><br><small class="muted">${a.data.gender === 'F' ? 'मुलगी' : 'मुलगा'} · ${esc(a.academic_year)}</small></td>
        <td>${esc(a.data.grade)}</td><td>${esc(a.data.village || '—')}</td><td>${esc(a.data.parent_mobile)}</td>
        <td class="small">${esc(when(a.created_at))}</td><td>${appPill(a)}</td></tr>`).join('')}</tbody></table></div>`
      : `<div class="card empty">या यादीत अर्ज नाहीत. / No applications here.<br><small class="muted">पालक वेबसाइटवरील “ऑनलाइन प्रवेश अर्ज” भरून अर्ज पाठवतात. / Parents apply with the online form on the website.</small></div>`}`;
  document.getElementById('aShow').onchange = e => { appState.show = e.target.value; renderApplications(); };
  const go = tr => tr && (location.hash = `#/application/${tr.dataset.id}`);
  app.querySelector('tbody')?.addEventListener('click', e => go(e.target.closest('tr')));
  app.querySelector('tbody')?.addEventListener('keydown', e => { if (e.key === 'Enter') go(e.target.closest('tr')); });
}

async function renderApplication(id) {
  const a = await db.getApplication(id);
  const d = a.data;
  app.innerHTML = `
    <div class="page-head no-print">
      <a href="#/applications" class="back">← अर्ज / Applications</a>
      <div class="actions">
        ${a.status !== 'accepted' ? `<button class="btn" id="admit">प्रवेश द्या <small>Admit as student</small></button>` : ''}
        ${a.student_id ? `<a class="btn" href="#/student/${esc(a.student_id)}">विद्यार्थी पाहा <small>Open student</small></a>` : ''}
        <button class="btn ghost" data-print>छापा <small>Print</small></button>
      </div>
    </div>
    <div class="card app-head no-print">
      <div><h1>${esc(appName(a))}<small>अर्ज क्र. ${esc(a.app_no)} · ${esc(a.academic_year)} · इयत्ता ${esc(d.grade)} · ${esc(when(a.created_at))}</small></h1></div>
      ${appPill(a)}
      <div class="actions">
        <a class="btn small" href="tel:+91${esc(d.parent_mobile)}">📞 ${esc(d.parent_mobile)}</a>
        <a class="btn small ghost" href="https://wa.me/91${esc(d.parent_mobile)}" target="_blank" rel="noopener">WhatsApp</a>
      </div>
      <label class="field wide"><span class="label">शाळेची नोंद <small>School's note (not seen by the parent)</small></span>
        <textarea id="appNote" rows="2" maxlength="1000">${esc(a.staff_note || '')}</textarea></label>
      <div class="actions">
        <button class="btn small ghost" id="saveNote">नोंद जतन करा / Save note</button>
        ${a.status === 'new' ? '<button class="btn small ghost" id="reject">नाकारा / Not admitted</button>' : ''}
        ${a.status === 'rejected' ? '<button class="btn small ghost" id="reopen">पुन्हा नवीन / Mark new</button>' : ''}
        <button class="btn small danger ghost" id="delApp">हटवा / Delete</button>
      </div>
    </div>
    <article class="print-form">
      ${letterheadHtml()}
      <div class="pf-title">
        <h2>प्रवेश अर्ज (ऑनलाइन) <small>अर्ज क्र. ${esc(a.app_no)} · शैक्षणिक वर्ष ${esc(a.academic_year)} · दिनांक ${esc(fmtDate(a.created_at.slice(0, 10)))}</small></h2>
        <div class="pf-photo">फोटो</div>
      </div>
      ${APPLY_SECTIONS.map(sec => `
        <h3>${sec.title}</h3>
        <table class="pf-table"><tbody>
          ${sec.fields.map(f => `<tr><th>${f.mr}</th><td>${esc(optionLabel(f, d[f.key]))}</td></tr>`).join('')}
        </tbody></table>`).join('')}
      <p class="pf-declare">पालकांनी ऑनलाइन अर्जात माहिती खरी असल्याचे जाहीर केले आहे व वापरास संमती दिली आहे.</p>
      <div class="pf-sign"><div>पालकाची सही</div><div>वर्गशिक्षकाची सही</div><div>मुख्याध्यापकाची सही व शिक्का</div></div>
    </article>`;

  const set = async (patch, msg) => {
    try { await db.updateApplication(id, patch); toast(msg); renderApplication(id); } catch (ex) { toast(ex.message, 'err'); }
  };
  document.getElementById('saveNote').onclick = () => set({ staff_note: document.getElementById('appNote').value.trim() || null }, 'नोंद जतन झाली. / Note saved.');
  const rej = document.getElementById('reject');
  if (rej) rej.onclick = () => confirm('हा अर्ज “नाकारला” म्हणून ठेवायचा का? / Mark as not admitted?') && set({ status: 'rejected' }, 'जतन झाले. / Saved.');
  const re = document.getElementById('reopen');
  if (re) re.onclick = () => set({ status: 'new' }, 'जतन झाले. / Saved.');
  document.getElementById('delApp').onclick = async () => {
    if (!confirm(`अर्ज क्र. ${a.app_no} कायमचा हटवायचा का? / Delete this application permanently?`)) return;
    try { await db.deleteApplication(id); toast('हटवले. / Deleted.'); location.hash = '#/applications'; } catch (ex) { toast(ex.message, 'err'); }
  };
  const admit = document.getElementById('admit');
  if (admit) admit.onclick = () => {
    const data = Object.fromEntries(Object.entries(d).filter(([k]) => ALL_FIELDS.some(f => f.key === k)));
    if (data.grade) data.grade = Number(data.grade);
    if (data.annual_income) data.annual_income = Number(data.annual_income);
    admitFrom = { appId: id, appNo: a.app_no, data };
    location.hash = '#/new';
  };
}

// ---------------------------------------------------------------------
//  कर्मचारी / Staff (admin only): approve new accounts, change roles, remove
// ---------------------------------------------------------------------
async function renderStaff() {
  if (!isAdmin()) { location.hash = '#/'; return; }
  const [pending, members] = await Promise.all([db.listPendingStaff(), db.listStaffMembers()]);
  const roleSel = (r, attrs = '') => `<select ${attrs}><option value="teacher" ${r === 'teacher' ? 'selected' : ''}>शिक्षक / Teacher</option><option value="admin" ${r === 'admin' ? 'selected' : ''}>मुख्याध्यापक / Admin</option></select>`;
  const day = iso => iso ? fmtDate(iso.slice(0, 10)) : '—';
  app.innerHTML = `
    <div class="page-head"><h1>कर्मचारी<small>Staff accounts</small></h1></div>
    <section class="card">
      <h2>मंजुरीची प्रतीक्षा <small>Waiting for approval (${pending.length})</small></h2>
      ${pending.length ? `<div class="table-wrap"><table class="list staff-table"><thead><tr>
          <th>नाव<small>Name</small></th><th>ईमेल<small>Email</small></th><th>खाते तयार<small>Signed up</small></th><th>भूमिका<small>Role</small></th><th></th></tr></thead>
        <tbody>${pending.map(p => `<tr data-id="${esc(p.user_id)}">
          <td><input class="p-name" value="${esc(p.full_name)}" maxlength="100" aria-label="नाव / Name"></td><td>${esc(p.email)}</td><td>${esc(day(p.created_at))}</td>
          <td>${roleSel('teacher', 'class="p-role" aria-label="भूमिका / Role"')}</td>
          <td class="right nowrap"><button class="btn small" data-approve>✓ मंजूर / Approve</button>
            <button class="btn small danger ghost" data-reject>नाकारा / Turn down</button></td></tr>`).join('')}</tbody></table></div>`
        : `<p class="muted">कोणीही प्रतीक्षेत नाही. नवीन शिक्षकांना सांगा: लॉगिन पानावर “खाते तयार करा” दाबा.<br><small>No one is waiting. New staff create an account from the login page.</small></p>`}
    </section>
    <section class="card">
      <h2>सध्याचे कर्मचारी <small>Current staff (${members.length})</small></h2>
      <div class="table-wrap"><table class="list staff-table"><thead><tr>
        <th>नाव<small>Name</small></th><th>ईमेल<small>Email</small></th><th>शेवटचे लॉगिन<small>Last login</small></th><th>भूमिका<small>Role</small></th><th></th></tr></thead>
      <tbody>${members.map(m => { const me = m.email === user.email; return `<tr data-id="${esc(m.user_id)}">
        <td><b>${esc(m.full_name)}</b>${me ? ' <span class="pill">तुम्ही / You</span>' : ''}</td><td>${esc(m.email)}</td><td>${esc(day(m.last_sign_in_at))}</td>
        <td>${me ? (m.role === 'admin' ? 'मुख्याध्यापक / Admin' : 'शिक्षक / Teacher') : roleSel(m.role, 'class="m-role" aria-label="भूमिका / Role"')}</td>
        <td class="right">${me ? '' : '<button class="btn small danger ghost" data-remove>काढा / Remove</button>'}</td></tr>`; }).join('')}</tbody></table></div>
      <p class="muted small">शिक्षक: विद्यार्थी, हजेरी, गुण, दाखले, अर्ज व वेबसाइट. मुख्याध्यापक: याशिवाय विद्यार्थी हटवणे, नोंदी व कर्मचारी.<br>
        Teachers: students, attendance, marks, certificates, applications and website. Admins also delete students, see the activity log and manage staff.</p>
    </section>`;

  const act = async (fn, msg) => { try { await fn(); toast(msg); renderStaff(); } catch (ex) { toast(ex.message, 'err'); } };
  app.querySelectorAll('[data-approve]').forEach(b => b.onclick = () => {
    const tr = b.closest('tr');
    act(() => db.approveStaff(tr.dataset.id, tr.querySelector('.p-role').value, tr.querySelector('.p-name').value.trim()), 'मंजूर केले. / Approved.');
  });
  app.querySelectorAll('[data-reject]').forEach(b => b.onclick = () => {
    const tr = b.closest('tr');
    if (confirm('हे खाते हटवायचे का? / Delete this account?')) act(() => db.removeAccount(tr.dataset.id), 'हटवले. / Removed.');
  });
  app.querySelectorAll('.m-role').forEach(s => s.onchange = () => act(() => db.setStaffRole(s.closest('tr').dataset.id, s.value), 'भूमिका बदलली. / Role changed.'));
  app.querySelectorAll('[data-remove]').forEach(b => b.onclick = () => {
    const tr = b.closest('tr');
    if (confirm(`${tr.querySelector('b').textContent} यांचे खाते काढायचे का? त्यांनी केलेल्या नोंदी तशाच राहतील.\nRemove this person's account? Their past entries stay.`))
      act(() => db.removeAccount(tr.dataset.id), 'खाते काढले. / Account removed.');
  });
}

// ---------------------------------------------------------------------
//  Printable admission form (filled or blank)
// ---------------------------------------------------------------------
async function renderPrint(id) {
  const blank = id === 'blank';
  const s = blank ? {} : await db.getStudent(id);
  const photo = blank ? null : await db.photoUrl(s.photo_path);
  const yr = academicYear(s.admission_date || todayISO()).label;
  const secs = SECTIONS.filter(sec => !sec.editOnly);

  app.innerHTML = `
    <div class="page-head no-print">
      <a href="${blank ? '#/' : `#/student/${esc(id)}`}" class="back">← मागे / Back</a>
      <div class="actions"><button class="btn" data-print>छापा / Print</button></div>
    </div>
    <article class="print-form ${blank ? 'blank' : ''}">
      <header class="letterhead">
        <img class="lh-logo" src="../images/logo-512.png" alt="">
        <div>
          <p class="lh-small">${esc(SCHOOL.approval)}</p>
          <p class="lh-small">${esc(SCHOOL.sanstha)}</p>
          <h1>${esc(SCHOOL.name)}</h1>
          <p class="lh-small">${[SCHOOL.place, `UDISE ${SCHOOL.udise}`, SCHOOL.email, `मो. ${SCHOOL.mobile}`].filter(Boolean).map(esc).join(' · ')}</p>
        </div>
      </header>
      <div class="pf-title">
        <h2>प्रवेश अर्ज <small>शैक्षणिक वर्ष ${esc(yr)}</small></h2>
        <div class="pf-photo">${photo ? `<img src="${esc(photo)}" alt="">` : 'फोटो'}</div>
      </div>
      ${secs.map(sec => `
        <h3>${sec.title}</h3>
        <table class="pf-table"><tbody>
          ${sec.fields.filter(f => f.type !== 'photo' && !f.editOnly).map(f =>
            `<tr><th>${f.mr}</th><td>${blank ? (f.type === 'checkbox' ? 'होय / नाही' : '') : esc(f.type === 'aadhaar' ? s.aadhaar : optionLabel(f, s[f.key]))}</td></tr>`).join('')}
        </tbody></table>`).join('')}
      <p class="pf-declare">मी असे जाहीर करतो/करते की वरील सर्व माहिती खरी व बरोबर आहे. शाळेच्या व वसतिगृहाच्या नियमांचे पालन करण्याची जबाबदारी मी स्वीकारतो/स्वीकारते.</p>
      <p class="pf-date">दिनांक: ${blank ? '__________' : esc(fmtDate(s.admission_date))} &nbsp;&nbsp; ठिकाण: अंजनगाव (खे)</p>
      <div class="pf-sign"><div>पालकाची सही</div><div>वर्गशिक्षकाची सही</div><div>मुख्याध्यापकाची सही व शिक्का</div></div>
    </article>`;
}

// ---------------------------------------------------------------------
//  दाखले (certificates): links in the student list, bonafide and LC pages
// ---------------------------------------------------------------------
function dakhlaLinks(s) {
  const id = esc(s.id);
  return `${s.status !== 'left' ? `<a class="mini-btn" href="#/bonafide/${id}" title="बोनाफाईड दाखला / Bonafide certificate">बोनाफाईड</a>` : ''}
    <a class="mini-btn ${s.lc_no ? 'done' : ''}" href="#/lc/${id}" title="शाळा सोडल्याचा दाखला / Leaving certificate">${s.lc_no ? `LC ${esc(s.lc_no)}` : 'LC'}</a>`;
}

// He/she wording for Marathi certificates.
const g = (s, boy, girl) => (s.gender === 'F' ? girl : boy);
const lcName = s => [s.first_name, s.father_name, s.surname].filter(Boolean).join(' ');   // नाव, वडिलांचे नाव, आडनाव

function letterheadHtml() {
  return `<header class="letterhead">
    <img class="lh-logo" src="../images/logo-512.png" alt="">
    <div>
      <p class="lh-small">${esc(SCHOOL.approval)}</p>
      <p class="lh-small">${esc(SCHOOL.sanstha)}</p>
      <h1>${esc(SCHOOL.name)}</h1>
      <p class="lh-small">${[SCHOOL.place, `UDISE ${SCHOOL.udise}`, SCHOOL.email, `मो. ${SCHOOL.mobile}`].filter(Boolean).map(esc).join(' · ')}</p>
    </div>
  </header>`;
}

async function renderBonafide(id) {
  const s = await db.getStudent(id);
  const yr = academicYear().label;
  app.innerHTML = `
    <div class="page-head no-print">
      <a href="#/student/${esc(id)}" class="back">← ${esc(fullName(s))}</a>
      <div class="actions"><button class="btn" data-print>छापा / Print</button></div>
    </div>
    ${s.status === 'left' ? '<div class="card error no-print">हा विद्यार्थी शाळा सोडून गेला आहे. बोनाफाईड दाखला फक्त शिकत असलेल्या विद्यार्थ्यांना देतात. / This student has left.</div>' : ''}
    <div class="card no-print cert-inputs">
      <label>जावक क्रमांक / Outward no.<input id="bJawak" placeholder="उदा. १२/२०२६"></label>
      <label>कोणत्या कामासाठी / Purpose<input id="bPurpose" value="शैक्षणिक" placeholder="उदा. शिष्यवृत्ती, बँक खाते, जातीचा दाखला"></label>
    </div>
    <article class="print-form cert">
      ${letterheadHtml()}
      <p class="cert-ref"><span>जावक क्र.: <b data-bind="bJawak">________</b></span><span>दिनांक: ${esc(fmtDate(todayISO()))}</span></p>
      <h2 class="cert-title">बोनाफाईड दाखला</h2>
      <p class="cert-body">
        प्रमाणित करण्यात येते की, <b>${g(s, 'चि.', 'कु.')} ${esc(fullName(s))}</b> ${g(s, 'हा', 'ही')} या शाळेचा
        ${g(s, 'नियमित विद्यार्थी', 'नियमित विद्यार्थिनी')} असून शैक्षणिक वर्ष <b>${esc(yr)}</b> मध्ये
        <b>इयत्ता ${esc(gradeInWords(s.grade))}</b> मध्ये शिकत आहे.
        शाळेच्या जनरल रजिस्टरमधील नोंदीप्रमाणे ${g(s, 'त्याचा', 'तिचा')} जनरल रजिस्टर क्रमांक <b>${esc(s.gr_no)}</b> असून
        ${g(s, 'त्याची', 'तिची')} जन्मतारीख <b>${esc(fmtDate(s.dob))}</b> (अक्षरी: ${esc(dateInWords(s.dob))}) अशी आहे.
        ${s.religion || s.caste ? `धर्म <b>${esc(s.religion || '—')}</b>, जात <b>${esc([s.caste, s.sub_caste].filter(Boolean).join(' / ') || '—')}</b> अशी नोंद आहे.` : ''}
        ${s.hostel_resident ? `${g(s, 'तो', 'ती')} शाळेच्या वसतिगृहात निवासी आहे.` : ''}
      </p>
      <p class="cert-body">हा दाखला ${g(s, 'त्याच्या', 'तिच्या')} पालकांच्या विनंतीवरून <b data-bind="bPurpose">शैक्षणिक</b> कामासाठी देण्यात येत आहे.</p>
      <p class="cert-place">ठिकाण: अंजनगाव (खे)</p>
      <div class="pf-sign cert-sign"><div>वर्गशिक्षक</div><div>मुख्याध्यापक<br><small>(सही व शिक्का)</small></div></div>
    </article>`;
  bindCertInputs();
}

function bindCertInputs() {
  app.querySelectorAll('.cert-inputs input').forEach(inp => {
    const update = () => app.querySelectorAll(`[data-bind="${inp.id}"]`).forEach(el => {
      el.textContent = inp.value.trim() || '________';
    });
    inp.addEventListener('input', update); update();
  });
}

async function renderLc(id, editing = false) {
  const [s, all] = await Promise.all([db.getStudent(id), getStudents()]);
  const issued = !!s.lc_no;
  const showForm = !issued || editing;
  const leaveDate = s.leaving_date || todayISO();
  const ayStart = academicYear(leaveDate).from.slice(0, 4);
  const v = (k, d = '') => esc(s[k] ?? d);

  app.innerHTML = `
    <div class="page-head no-print">
      <a href="#/student/${esc(id)}" class="back">← ${esc(fullName(s))}</a>
      ${issued && !editing ? `<div class="actions">
        <label class="dup"><input type="checkbox" id="dup"> दुय्यम प्रत / Duplicate copy</label>
        <button class="btn ghost" id="lcEdit">माहिती बदला <small>Edit</small></button>
        <button class="btn" data-print>छापा / Print</button></div>` : ''}
    </div>
    ${showForm ? `
    <form class="card no-print lc-form" id="lcForm">
      <h2>शाळा सोडल्याचा दाखला — माहिती भरा<small>Fill in the leaving details</small></h2>
      ${!issued ? '<p class="muted">जतन केल्यावर विद्यार्थ्याची स्थिती “शाळा सोडली” होईल. / Saving marks the student as left.</p>' : ''}
      <div class="grid">
        <label>दाखला क्रमांक / LC no.<input name="lc_no" required value="${issued ? v('lc_no') : esc(nextLcNo(all))}"></label>
        <label>दाखला दिल्याचा दिनांक / Issue date<input type="date" name="lc_issue_date" required value="${v('lc_issue_date', todayISO())}"></label>
        <label>शाळा सोडल्याचा दिनांक / Leaving date<input type="date" name="leaving_date" required value="${esc(leaveDate)}"></label>
        <label>अभ्यासातील प्रगती / Progress<input name="progress" value="${v('progress', 'चांगली')}"></label>
        <label>वर्तणूक / Conduct<input name="conduct" value="${v('conduct', 'चांगली')}"></label>
        <label>शाळा सोडण्याचे कारण / Reason<input name="leaving_reason" required value="${v('leaving_reason', 'पालकांच्या विनंतीवरून')}"></label>
        <label class="wide">शेरा / Remarks<input name="lc_remarks" value="${v('lc_remarks')}"></label>
      </div>
      <div class="actions">
        <button class="btn" type="submit">${issued ? 'जतन करा / Save' : 'जतन करा व दाखला तयार करा / Save & make certificate'}</button>
        ${editing ? '<button class="btn ghost" type="button" id="lcCancel">रद्द / Cancel</button>' : ''}
      </div>
    </form>` : ''}
    ${issued && !editing ? `
    <article class="print-form cert lc">
      ${letterheadHtml()}
      <p class="cert-ref"><span>दाखला क्र.: <b>${v('lc_no')}</b></span><span>जनरल रजिस्टर क्र.: <b>${v('gr_no')}</b></span></p>
      <h2 class="cert-title">शाळा सोडल्याचा दाखला<span class="dup-mark" id="dupMark" hidden>दुय्यम प्रत</span></h2>
      <table class="pf-table lc-table"><tbody>
        ${[
          ['विद्यार्थ्याचा आयडी (सरल)', s.saral_id],
          ['यु.आय.डी. (आधार) क्रमांक', s.aadhaar ? s.aadhaar.replace(/(\d{4})(?=\d)/g, '$1 ') : ''],
          ['अपार आयडी', s.apaar_id],
          ['विद्यार्थ्याचे संपूर्ण नाव<br><small>(नाव, वडिलांचे नाव, आडनाव)</small>', lcName(s)],
          ['आईचे नाव', s.mother_name],
          ['राष्ट्रीयत्व', s.nationality],
          ['मातृभाषा', s.mother_tongue],
          ['धर्म', s.religion],
          ['जात व पोटजात', [s.caste, s.sub_caste].filter(Boolean).join(' / ')],
          ['जन्मस्थळ', s.birth_place],
          ['जन्म दिनांक (अंकी)', fmtDate(s.dob)],
          ['जन्म दिनांक (अक्षरी)', dateInWords(s.dob)],
          ['या शाळेत येण्यापूर्वीची शाळा व इयत्ता', s.previous_school ? `${s.previous_school}${s.previous_grade ? `, इयत्ता ${s.previous_grade}` : ''}` : '—'],
          ['या शाळेत प्रवेश घेतल्याचा दिनांक', fmtDate(s.admission_date)],
          ['अभ्यासातील प्रगती', s.progress],
          ['वर्तणूक', s.conduct],
          ['शाळा सोडल्याचा दिनांक', fmtDate(s.leaving_date)],
          ['कोणत्या इयत्तेत शिकत होता व केव्हापासून', `इयत्ता ${gradeInWords(s.grade)}, जून ${ayStart} पासून`],
          ['शाळा सोडण्याचे कारण', s.leaving_reason],
          ['शेरा', s.lc_remarks],
        ].map(([k, val], i) => `<tr><th><span class="n">${i + 1}.</span> ${k}</th><td>${i === 3 ? esc(val) : esc(val ?? '')}</td></tr>`).join('')}
      </tbody></table>
      <p class="cert-body small">दाखला देण्यात येतो की, वरील माहिती शाळेतील जनरल रजिस्टर क्रमांक <b>${v('gr_no')}</b> प्रमाणे आहे.</p>
      <p class="cert-place">दिनांक: ${esc(fmtDate(s.lc_issue_date))} &nbsp;&nbsp; ठिकाण: अंजनगाव (खे)</p>
      <div class="pf-sign"><div>वर्गशिक्षक</div><div>लिपिक</div><div>मुख्याध्यापक<br><small>(सही व शिक्का)</small></div></div>
      <p class="cert-note">टीप: शाळा सोडल्याच्या दाखल्यात अनधिकृतरीत्या बदल केल्यास संबंधितांवर कायदेशीर कारवाई करण्यात येईल.</p>
    </article>` : ''}`;

  const form = document.getElementById('lcForm');
  if (form) form.onsubmit = async e => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const data = Object.fromEntries(new FormData(form));
    for (const k in data) data[k] = data[k].trim() || null;
    if (data.leaving_date < s.admission_date) { toast('शाळा सोडल्याचा दिनांक प्रवेश दिनांकाच्या आधीचा आहे. / Leaving date is before admission date.', 'err'); return; }
    try {
      await db.saveStudent({ ...s, ...data, status: 'left' });
      students = null;
      toast('दाखला तयार झाला. / Certificate ready.');
      renderLc(id);
    } catch (ex) { toast(ex.message, 'err'); }
  };
  document.getElementById('lcCancel')?.addEventListener('click', () => renderLc(id));
  document.getElementById('lcEdit')?.addEventListener('click', () => renderLc(id, true));
  document.getElementById('dup')?.addEventListener('change', e => { document.getElementById('dupMark').hidden = !e.target.checked; });
}

// ---------------------------------------------------------------------
//  शोध: one search window with everything about a student
// ---------------------------------------------------------------------
const findState = { q: '', id: null, focus: false };

async function renderFind(id) {
  const all = await getStudents();
  if (id) findState.id = id;
  app.innerHTML = `
    <div class="page-head"><h1>विद्यार्थी शोध<small>Search — all information about a student in one place</small></h1></div>
    <div class="find">
      <aside class="card find-left">
        <input type="search" id="fq" autocomplete="off" value="${esc(findState.q)}"
          placeholder="🔍 नाव, हजेरी क्र., गाव, जात, धर्म, इयत्ता (उदा. ५ वी)…  ( / )" aria-label="विद्यार्थी शोधा / Find student">
        <p class="search-hint" id="fhint"></p>
        <ul class="find-results" id="fres"></ul>
      </aside>
      <section class="find-right" id="fpanel" aria-live="polite"></section>
    </div>`;

  const box = document.getElementById('fq');
  const resEl = document.getElementById('fres');
  let shown = [];
  const sortKey = s => `${s.status === 'left' ? 1 : 0}-${s.grade}-${fullName(s)}`;

  const drawResults = () => {
    shown = all.filter(s => matchesSearch(s, findState.q)).sort((a, b) => sortKey(a).localeCompare(sortKey(b), 'mr'));
    document.getElementById('fhint').innerHTML = findState.q.trim()
      ? (shown.length ? foundText(shown) : 'काहीही सापडले नाही. / Nothing found.')
      : `सर्व <b>${all.length}</b> विद्यार्थी / All students`;
    resEl.innerHTML = shown.slice(0, 100).map(s => `
      <li><button data-id="${esc(s.id)}" class="${s.id === findState.id ? 'on' : ''}">
        <span class="thumb" ${s.photo_path ? `data-photo="${esc(s.photo_path)}"` : ''}>${esc((s.first_name || '?').charAt(0))}</span>
        <span><b>${esc(fullName(s))}</b>
          <small>GR ${esc(s.gr_no)} · इयत्ता ${esc(s.grade)}${s.caste ? ' · ' + esc(s.caste) : ''}${s.village ? ' · ' + esc(s.village) : ''}${s.status === 'left' ? ' · <em>सोडली</em>' : ''}</small></span>
      </button></li>`).join('');
    fillThumbs();
    if (shown.length === 1 && findState.q.trim() && findState.id !== shown[0].id) select(shown[0].id);
  };

  const urlsPromise = db.photoUrls(all.map(s => s.photo_path).filter(Boolean)).catch(() => ({}));
  const fillThumbs = async () => {
    const urls = await urlsPromise;
    resEl.querySelectorAll('.thumb[data-photo]').forEach(el => {
      const url = urls[el.dataset.photo];
      if (url && !el.querySelector('img')) { el.textContent = ''; const img = new Image(); img.alt = ''; img.src = url; el.append(img); }
    });
  };

  const select = sid => {
    findState.id = sid;
    history.replaceState(null, '', `#/find/${sid}`);
    resEl.querySelectorAll('button[data-id]').forEach(b => b.classList.toggle('on', b.dataset.id === sid));
    drawPanel(sid);
  };

  box.addEventListener('input', () => { findState.q = box.value; drawResults(); });
  box.addEventListener('keydown', e => {
    if (e.key === 'Enter' && shown[0]) { e.preventDefault(); select(shown[0].id); }
    if (e.key === 'ArrowDown') { e.preventDefault(); resEl.querySelector('button')?.focus(); }
  });
  resEl.addEventListener('click', e => { const b = e.target.closest('button[data-id]'); if (b) select(b.dataset.id); });
  resEl.addEventListener('keydown', e => {
    const items = [...resEl.querySelectorAll('button[data-id]')];
    const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' && items[i + 1]) { e.preventDefault(); items[i + 1].focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); (items[i - 1] || box).focus(); }
  });

  drawResults();
  if (findState.id && all.some(s => s.id === findState.id)) drawPanel(findState.id);
  else document.getElementById('fpanel').innerHTML = `<div class="card find-empty"><p>डावीकडे विद्यार्थ्याचे नाव, GR क्रमांक, आधार किंवा मोबाईल टाइप करा आणि नावावर क्लिक करा.<br>
    <small>Type a name, GR no., Aadhaar or mobile on the left and pick the student. Everything about them appears here.</small></p></div>`;
  if (findState.focus || !findState.id) { findState.focus = false; box.focus(); box.setSelectionRange(box.value.length, box.value.length); }
}

let panelToken = 0;
async function drawPanel(id) {
  const token = ++panelToken;
  const panel = document.getElementById('fpanel');
  panel.innerHTML = '<p class="loading">लोड होत आहे… / Loading…</p>';
  const year = academicYear();
  const month = todayISO().slice(0, 7);
  const s = await db.getStudent(id);
  const [photo, att, marks] = await Promise.all([
    db.photoUrl(s.photo_path), db.getAttendanceRange(year.from, year.to), db.getStudentMarks(id)]);
  if (token !== panelToken) return;               // a newer selection replaced this one

  const mine = att.filter(a => a.student_id === id);
  const cnt = (list, st) => list.filter(a => a.status === st).length;
  const pctOf = list => list.length ? Math.round(cnt(list, 'P') / list.length * 100) + '%' : '—';
  const thisMonth = mine.filter(a => a.date.startsWith(month));
  const absences = mine.filter(a => a.status === 'A').map(a => a.date).sort().slice(-5).reverse();

  const age = s.dob ? Math.floor((Date.now() - new Date(s.dob)) / 31557600000) : null;
  const tel = m => m ? `<a href="tel:${esc(m)}">${esc(m)}</a> <a class="muted small" href="https://wa.me/91${esc(m)}" target="_blank" rel="noopener">WhatsApp</a>` : '—';
  const fact = (mr, en, html) => `<div><dt>${mr}<small>${en}</small></dt><dd>${html || '—'}</dd></div>`;

  // Marks: this year's exams side by side
  const yMarks = marks.filter(m => m.academic_year === year.label);
  const subjects = [...new Set([...(SUBJECTS[s.grade] || []), ...yMarks.map(m => m.subject)])];
  const cell = (exam, subj) => yMarks.find(m => m.exam === exam && m.subject === subj);
  const totals = EXAMS.map(x => {
    const r = yMarks.filter(m => m.exam === x.name);
    const o = r.reduce((a, m) => a + Number(m.marks_obtained || 0), 0), mx = r.reduce((a, m) => a + Number(m.max_marks || 0), 0);
    return r.length ? `${o}/${mx} <small>(${Math.round(o / mx * 100)}%)</small>` : '—';
  });
  const otherYears = [...new Set(marks.map(m => m.academic_year))].filter(y => y !== year.label);

  panel.innerHTML = `
    <div class="card profile">
      <div class="photo-box big">${photo ? `<img src="${esc(photo)}" alt="">` : '<span>फोटो नाही<br>No photo</span>'}</div>
      <div class="profile-main">
        <h2 class="find-name">${esc(fullName(s))}<small>${esc(s.name_en)}</small></h2>
        <p class="chips"><span class="pill">GR ${esc(s.gr_no)}</span><span class="pill">इयत्ता ${esc(gradeInWords(s.grade))}</span>
          ${s.roll_no ? `<span class="pill">हजेरी क्र. ${esc(s.roll_no)}</span>` : ''}
          <span class="pill ${s.status === 'left' ? 'grey' : 'green'}">${s.status === 'left' ? 'शाळा सोडली / Left' : 'शिकत आहे / Studying'}</span>
          ${s.hostel_resident ? `<span class="pill">वसतिगृह${s.room_no ? ' · खोली ' + esc(s.room_no) : ''}</span>` : ''}
          ${s.lc_no ? `<span class="pill grey">LC क्र. ${esc(s.lc_no)}</span>` : ''}</p>
        ${s.health_notes ? `<p class="health-alert">⚠ आरोग्य: ${esc(s.health_notes)}</p>` : ''}
        <div class="actions">
          <a class="btn" href="#/edit/${esc(id)}">माहिती बदला <small>Edit</small></a>
          <a class="btn ghost" href="#/student/${esc(id)}">गुण भरा <small>Marks entry</small></a>
          <a class="btn ghost" href="#/print/${esc(id)}">प्रवेश अर्ज <small>Admission form</small></a>
          ${s.status !== 'left' ? `<a class="btn ghost" href="#/bonafide/${esc(id)}">बोनाफाईड <small>Bonafide</small></a>` : ''}
          <a class="btn ghost" href="#/result/${esc(id)}">प्रगती पत्रक <small>Result card</small></a>
          <a class="btn ghost" href="#/lc/${esc(id)}">शाळा सोडल्याचा दाखला <small>LC</small></a>
        </div>
      </div>
    </div>

    <section class="card details">
      <h2>मुख्य माहिती<small>Key facts</small></h2>
      <dl>
        ${fact('जन्म दिनांक', 'Date of birth', s.dob ? `${esc(fmtDate(s.dob))}${age !== null ? ` <small class="muted">(${age} वर्षे)</small>` : ''}` : '')}
        ${fact('आधार', 'Aadhaar', s.aadhaar ? `${esc(maskAadhaar(s.aadhaar))} <button class="link" data-reveal="${esc(s.aadhaar.replace(/(\d{4})(?=\d)/g, '$1 '))}">दाखवा / Show</button>` : '')}
        ${fact('सरल आयडी', 'Saral ID', esc(s.saral_id))}
        ${fact('अपार आयडी', 'APAAR ID', esc(s.apaar_id))}
        ${fact('प्रवर्ग / जात', 'Category / caste', esc([optionLabel(ALL_FIELDS.find(f => f.key === 'category'), s.category), s.caste].filter(Boolean).join(' · ')))}
        ${fact('प्रवेश दिनांक', 'Admitted on', esc(fmtDate(s.admission_date)))}
        ${fact('पालकांचा मोबाईल', 'Parent mobile', tel(s.parent_mobile))}
        ${fact('दुसरा मोबाईल', 'Other mobile', s.alt_mobile ? tel(s.alt_mobile) : '')}
        ${fact('स्थानिक पालक', 'Local guardian', s.local_guardian_name ? `${esc(s.local_guardian_name)}${s.local_guardian_mobile ? ' · ' + tel(s.local_guardian_mobile) : ''}` : '')}
        ${fact('गाव', 'Village', esc([s.village, s.taluka, s.district].filter(Boolean).join(', ')))}
        ${fact('रक्तगट', 'Blood group', esc(s.blood_group))}
      </dl>
    </section>

    <section class="card">
      <h2>हजेरी ${esc(year.label)}<small>Attendance</small></h2>
      <div class="att-two">
        <div class="att-summary"><h3>या वर्षी<small>This year</small></h3>
          <div class="att-nums"><div><b>${cnt(mine, 'P')}</b>उपस्थित</div><div><b>${cnt(mine, 'A')}</b>गैरहजर</div><div><b>${cnt(mine, 'L')}</b>रजा</div></div>
          <p class="muted">उपस्थिती / Present: <b>${pctOf(mine)}</b></p></div>
        <div class="att-summary"><h3>या महिन्यात<small>This month</small></h3>
          <div class="att-nums"><div><b>${cnt(thisMonth, 'P')}</b>उपस्थित</div><div><b>${cnt(thisMonth, 'A')}</b>गैरहजर</div><div><b>${cnt(thisMonth, 'L')}</b>रजा</div></div>
          <p class="muted">उपस्थिती / Present: <b>${pctOf(thisMonth)}</b></p></div>
        <div class="att-summary"><h3>शेवटचे गैरहजर दिवस<small>Last absences</small></h3>
          <p>${absences.length ? absences.map(d => esc(fmtDate(d))).join('<br>') : '<span class="muted">नाहीत / None</span>'}</p></div>
      </div>
    </section>

    <section class="card">
      <h2>गुण ${esc(year.label)}<small>Marks — all exams this year</small></h2>
      ${yMarks.length ? `<div class="table-wrap"><table class="list marks-all">
        <thead><tr><th>विषय / Subject</th>${EXAMS.map(x => `<th>${esc(x.name)}</th>`).join('')}</tr></thead>
        <tbody>${subjects.map(sub => `<tr><td>${esc(sub)}</td>${EXAMS.map(x => {
          const m = cell(x.name, sub); return `<td>${m ? `${esc(m.marks_obtained)}/${esc(m.max_marks)}` : '—'}</td>`; }).join('')}</tr>`).join('')}
        </tbody>
        <tfoot><tr><th>एकूण / Total</th>${totals.map(t => `<th>${t}</th>`).join('')}</tr></tfoot>
      </table></div>` : '<p class="muted">या वर्षी अजून गुण भरलेले नाहीत. / No marks entered this year yet.</p>'}
      ${otherYears.length ? `<p class="muted small">मागील वर्षांचे गुण / Earlier years: ${otherYears.map(esc).join(', ')} — <a href="#/student/${esc(id)}">पहा / View</a></p>` : ''}
    </section>

    ${documentsCard(id)}

    ${SECTIONS.map(sec => {
      const rows = sec.fields.filter(f => f.type !== 'photo' && f.type !== 'aadhaar' && s[f.key] !== null && s[f.key] !== undefined && s[f.key] !== '');
      if (!rows.length) return '';
      return `<section class="card details"><h2>${sec.title}<small>${sec.en}</small></h2><dl>
        ${rows.map(f => `<div><dt>${f.mr}<small>${f.en}</small></dt><dd>${esc(optionLabel(f, s[f.key]))}</dd></div>`).join('')}
      </dl></section>`;
    }).join('')}`;

  panel.querySelectorAll('[data-reveal]').forEach(b => b.onclick = () => { b.parentElement.textContent = b.dataset.reveal; });
  mountDocuments(panel);
  if (innerWidth < 900) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---------------------------------------------------------------------
//  कागदपत्रे: documents kept for each student (private)
// ---------------------------------------------------------------------
const fmtSize = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';

function documentsCard(studentId) {
  return `<section class="card docs" data-docs="${esc(studentId)}">
    <h2>कागदपत्रे<small>Documents (only staff can see these)</small></h2>
    <div class="docs-list"><p class="muted">लोड होत आहे… / Loading…</p></div>
    <form class="docs-upload">
      <select name="type" required aria-label="कागदपत्राचा प्रकार / Document type">
        <option value="">कागदपत्राचा प्रकार निवडा / Choose type</option>
        ${DOC_TYPES.map(d => `<option>${esc(d.name)}</option>`).join('')}
      </select>
      <input type="file" name="file" accept="application/pdf,image/jpeg,image/png,image/webp" required aria-label="फाइल / File">
      <button class="btn small" type="submit">अपलोड करा / Upload</button>
    </form>
    <p class="muted small">PDF किंवा फोटो, जास्तीत जास्त 5 MB. मोठे फोटो आपोआप लहान केले जातात. / PDF or photo, up to 5 MB.</p>
  </section>`;
}

async function mountDocuments(root) {
  const card = root.querySelector('[data-docs]');
  if (!card) return;
  const studentId = card.dataset.docs;
  const listEl = card.querySelector('.docs-list');
  let docs = [];
  const draw = async () => {
    docs = await db.listDocuments(studentId);
    const have = new Set(docs.map(d => d.doc_type));
    const missing = DOC_TYPES.filter(d => d.required && !have.has(d.name));
    listEl.innerHTML = (docs.length ? `<table class="list docs-table"><tbody>${docs.map(d => `
      <tr><td>${d.mime_type === 'application/pdf' ? '📄' : '🖼️'}</td>
        <td><b>${esc(d.doc_type)}</b><br><small class="muted">${esc(d.file_name)} · ${fmtSize(d.size_bytes || 0)} · ${esc(fmtDate(d.uploaded_at))}</small></td>
        <td class="right"><button class="btn small ghost" data-open="${esc(d.id)}">उघडा / Open</button>
          <button class="btn small danger ghost" data-del="${esc(d.id)}">हटवा</button></td></tr>`).join('')}</tbody></table>`
      : '<p class="muted">अजून कागदपत्रे नाहीत. / No documents yet.</p>')
      + (missing.length ? `<p class="missing">बाकी / Missing: ${missing.map(d => `<span class="pill warn">${esc(d.name.split(' / ')[0])}</span>`).join(' ')}</p>` : '');
  };
  listEl.addEventListener('click', async e => {
    const open = e.target.closest('[data-open]'), del = e.target.closest('[data-del]');
    const doc = docs.find(d => d.id === (open || del)?.dataset[open ? 'open' : 'del']);
    if (!doc) return;
    try {
      if (open) {
        const w = window.open('', '_blank');                // open first so pop-up blockers allow it
        const url = await db.documentUrl(doc);
        if (w) w.location = url; else location.href = url;
      } else if (confirm(`"${doc.doc_type}" (${doc.file_name}) हटवायचे का?\nDelete this document?`)) {
        await db.deleteDocument(doc); toast('हटवले. / Deleted.'); draw();
      }
    } catch (ex) { toast(ex.message, 'err'); }
  });
  const form = card.querySelector('.docs-upload');
  form.onsubmit = async e => {
    e.preventDefault();
    let file = form.file.files[0];
    if (!form.type.value || !file) return;
    const btn = form.querySelector('button'); btn.disabled = true;
    try {
      let blob = file, name = file.name;
      if (file.type.startsWith('image/') && file.size > 700 * 1024) {      // shrink big phone photos
        blob = await resizeImage(file, 1800); name = name.replace(/\.[^.]+$/, '') + '.jpg';
      }
      if (blob.size > 5 * 1024 * 1024) throw new Error('फाइल 5 MB पेक्षा मोठी आहे. / File is larger than 5 MB.');
      if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(blob.type)) throw new Error('फक्त PDF किंवा फोटो चालतो. / Only PDF or photo files.');
      await db.uploadDocument(studentId, form.type.value, blob, name);
      toast('कागदपत्र जतन झाले. / Document saved.');
      form.reset(); draw();
    } catch (ex) { toast(ex.message, 'err'); }
    btn.disabled = false;
  };
  draw().catch(ex => { listEl.innerHTML = `<p class="form-error">${esc(ex.message)}</p>`; });
}

// ---------------------------------------------------------------------
//  प्रगती पत्रक: result cards (one student, or a whole class)
// ---------------------------------------------------------------------
const bandFor = pct => GRADE_BANDS.find(b => pct >= b.min) || GRADE_BANDS[GRADE_BANDS.length - 1];
const resultState = { year: null, grade: '1', exams: null, status: 'active' };
const yearOptions = () => [0, 1, 2].map(n => academicYear(`${Number(academicYear().label.slice(0, 4)) - n}-07-01`).label);

function resultCardHtml(s, marks, att, exams, yearLabel) {
  const subjects = [...new Set([...(SUBJECTS[s.grade] || []), ...marks.map(m => m.subject)])];
  const get = (exam, subj) => marks.find(m => m.exam === exam && m.subject === subj);
  const sum = list => list.reduce((a, m) => a + Number(m.marks_obtained || 0), 0);
  const sumMax = list => list.reduce((a, m) => a + Number(m.max_marks || 0), 0);
  const rows = subjects.map(subj => {
    const ms = exams.map(x => get(x.name, subj)).filter(m => m && m.marks_obtained !== null && m.marks_obtained !== '');
    const o = sum(ms), mx = sumMax(ms), pct = mx ? o / mx * 100 : null;
    return { subj, ms, o, mx, pct };
  });
  const all = rows.flatMap(r => r.ms), O = sum(all), MX = sumMax(all), PCT = MX ? O / MX * 100 : null;
  const band = PCT === null ? null : bandFor(PCT);
  const P = att.filter(a => a.status === 'P').length;
  const next = Number(s.grade) < 7 ? `इयत्ता ${gradeInWords(Number(s.grade) + 1)} मध्ये प्रवेश दिला.` : 'इयत्ता ८ वी साठी पात्र.';

  return `<article class="print-form result-card">
    ${letterheadHtml()}
    <h2 class="cert-title">प्रगती पत्रक <small>शैक्षणिक वर्ष ${esc(yearLabel)}</small></h2>
    <table class="pf-table rc-info"><tbody>
      <tr><th>विद्यार्थ्याचे नाव</th><td colspan="3"><b>${esc(fullName(s))}</b></td></tr>
      <tr><th>आईचे नाव</th><td>${esc(s.mother_name)}</td><th>जन्म दिनांक</th><td>${esc(fmtDate(s.dob))}</td></tr>
      <tr><th>इयत्ता</th><td>${esc(gradeInWords(s.grade))}</td><th>हजेरी क्र. / GR</th><td>${esc(s.roll_no || '—')} / ${esc(s.gr_no)}</td></tr>
    </tbody></table>
    <table class="pf-table rc-marks">
      <thead><tr><th>विषय</th>${exams.map(x => `<th>${esc(x.name)}<br><small>(${x.max})</small></th>`).join('')}<th>एकूण</th><th>%</th><th>श्रेणी</th></tr></thead>
      <tbody>${rows.map(r => `<tr><td class="l">${esc(r.subj)}</td>${exams.map(x => {
        const m = get(x.name, r.subj); return `<td>${m && m.marks_obtained !== null ? esc(m.marks_obtained) : '—'}</td>`; }).join('')}
        <td>${r.mx ? `${r.o}/${r.mx}` : '—'}</td><td>${r.pct === null ? '—' : Math.round(r.pct)}</td><td><b>${r.pct === null ? '—' : bandFor(r.pct).grade}</b></td></tr>`).join('')}
      </tbody>
      <tfoot><tr><th class="l">एकूण</th>${exams.map(x => { const ms = marks.filter(m => m.exam === x.name); return `<th>${ms.length ? `${sum(ms)}/${sumMax(ms)}` : '—'}</th>`; }).join('')}
        <th>${MX ? `${O}/${MX}` : '—'}</th><th>${PCT === null ? '—' : PCT.toFixed(1)}</th><th>${band ? band.grade : '—'}</th></tr></tfoot>
    </table>
    <div class="rc-summary">
      <div><span>उपस्थिती</span><b>${att.length ? `${P} / ${att.length} दिवस (${Math.round(P / att.length * 100)}%)` : '—'}</b></div>
      <div><span>एकूण श्रेणी</span><b>${band ? `${band.grade} — ${band.remark}` : '—'}</b></div>
    </div>
    <p class="rc-line"><span>शिक्षकांचा शेरा:</span> <span class="editable" contenteditable="true">${band ? esc(band.remark) + '. ' : ''}</span></p>
    <p class="rc-line"><span>निकाल:</span> <span class="editable" contenteditable="true">${s.status === 'left' ? 'शाळा सोडली.' : esc(next)}</span></p>
    <p class="rc-scale">श्रेणी: ${GRADE_BANDS.map((b, i) => `${b.grade} ${b.min}${i ? `–${GRADE_BANDS[i - 1].min - 1}` : '–100'}`).join(' · ')}</p>
    <div class="pf-sign"><div>वर्गशिक्षक</div><div>मुख्याध्यापक</div><div>पालकाची सही</div></div>
  </article>`;
}

async function renderResults(id) {
  resultState.year ||= academicYear().label;
  resultState.exams ||= EXAMS.map(x => x.name);
  const single = id ? await db.getStudent(id) : null;
  const yr = resultState.year;
  const yrRange = { from: `${yr.slice(0, 4)}-06-01`, to: `${Number(yr.slice(0, 4)) + 1}-05-31` };
  const [all, marks, att] = await Promise.all([getStudents(), db.getMarksForYear(yr), db.getAttendanceRange(yrRange.from, yrRange.to)]);
  const list = single ? [single] : all.filter(s => String(s.grade) === resultState.grade && (resultState.status === 'all' || s.status === resultState.status));
  const exams = EXAMS.filter(x => resultState.exams.includes(x.name));

  app.innerHTML = `
    <div class="page-head no-print">
      <div>${single ? `<a href="#/student/${esc(id)}" class="back">← ${esc(fullName(single))}</a>` : ''}
        <h1>प्रगती पत्रक<small>Result cards${single ? '' : ' — whole class'}</small></h1></div>
      <div class="actions"><button class="btn" data-print ${list.length ? '' : 'disabled'}>छापा / Print ${list.length > 1 ? `(${list.length})` : ''}</button></div>
    </div>
    <div class="card filters no-print rc-filters">
      <label>वर्ष / Year<select id="rYear">${yearOptions().map(y => `<option ${y === yr ? 'selected' : ''}>${y}</option>`).join('')}</select></label>
      ${single ? '' : `<label>इयत्ता / Standard<select id="rGrade">${[1, 2, 3, 4, 5, 6, 7].map(g => `<option value="${g}" ${String(g) === resultState.grade ? 'selected' : ''}>${gradeInWords(g)}</option>`).join('')}</select></label>
      <label>विद्यार्थी / Students<select id="rStatus"><option value="active">शिकत आहेत / Studying</option><option value="all" ${resultState.status === 'all' ? 'selected' : ''}>सर्व / All</option></select></label>`}
      <fieldset class="rc-exams"><legend>परीक्षा / Exams on the card</legend>
        ${EXAMS.map(x => `<label class="check"><input type="checkbox" value="${esc(x.name)}" ${resultState.exams.includes(x.name) ? 'checked' : ''}> ${esc(x.name)}</label>`).join('')}</fieldset>
      <p class="muted small">शेरा व निकाल छापण्यापूर्वी कार्डवर थेट बदलता येतात. / You can edit the remark and result on the card before printing.</p>
    </div>
    ${list.length ? list.map(s => resultCardHtml(s, marks.filter(m => m.student_id === s.id), att.filter(a => a.student_id === s.id), exams, yr)).join('')
      : '<div class="card"><p class="muted">या इयत्तेत विद्यार्थी नाहीत. / No students in this standard.</p></div>'}`;

  const rerender = () => renderResults(id);
  document.getElementById('rYear').onchange = e => { resultState.year = e.target.value; rerender(); };
  document.getElementById('rGrade')?.addEventListener('change', e => { resultState.grade = e.target.value; rerender(); });
  document.getElementById('rStatus')?.addEventListener('change', e => { resultState.status = e.target.value; rerender(); });
  app.querySelectorAll('.rc-exams input').forEach(cb => cb.onchange = () => {
    const picked = [...app.querySelectorAll('.rc-exams input:checked')].map(c => c.value);
    if (!picked.length) { cb.checked = true; return; }
    resultState.exams = picked; rerender();
  });
}

// ---------------------------------------------------------------------
//  अहवाल: reports for government and inspections
// ---------------------------------------------------------------------
const REPORTS = [
  ['category', 'प्रवर्गनिहाय पटसंख्या', 'Category-wise strength'],
  ['religion', 'धर्मनिहाय पटसंख्या', 'Religion-wise strength'],
  ['attendance', 'मासिक उपस्थिती', 'Monthly attendance by standard'],
  ['register', 'जनरल रजिस्टर', 'General Register'],
  ['missing', 'अपूर्ण माहिती व कागदपत्रे', 'Missing details & documents'],
];
const reportState = { type: 'category', month: todayISO().slice(0, 7) };
function csvCell(v) {                       // quoted; text starting with = + - @ is kept as plain text in Excel
  let t = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t)) t = "'" + t;
  return `"${t.replace(/"/g, '""')}"`;
}

async function renderReports() {
  const all = await getStudents();
  const active = all.filter(s => s.status === 'active');
  const r = reportState.type;
  const [title, en] = REPORTS.find(x => x[0] === r).slice(1);
  let table = [];       // rows of cells, first row = header; used for both screen and CSV
  let note = '';
  let wide = false;
  const G = [1, 2, 3, 4, 5, 6, 7];

  if (r === 'category' || r === 'religion') {
    const label = r === 'category'
      ? s => s.category ? optionLabel(ALL_FIELDS.find(f => f.key === 'category'), s.category) : 'नोंद नाही / Not recorded'
      : s => s.religion || 'नोंद नाही / Not recorded';
    const keys = r === 'category'
      ? [...CATEGORIES.map(c => c[1]).filter(k => active.some(s => label(s) === k)), ...(active.some(s => !s.category) ? ['नोंद नाही / Not recorded'] : [])]
      : [...new Set(active.map(label))].sort();
    const count = (list, k, g, sex) => list.filter(s => label(s) === k && (!g || String(s.grade) === String(g)) && (!sex || s.gender === sex)).length;
    table.push([r === 'category' ? 'प्रवर्ग / Category' : 'धर्म / Religion', ...G.flatMap(g => [`${g} मुले`, `${g} मुली`]), 'एकूण मुले', 'एकूण मुली', 'एकूण']);
    for (const k of keys) table.push([k, ...G.flatMap(g => [count(active, k, g, 'M'), count(active, k, g, 'F')]),
      count(active, k, null, 'M'), count(active, k, null, 'F'), count(active, k)]);
    const tot = (g, sex) => active.filter(s => (!g || String(s.grade) === String(g)) && (!sex || s.gender === sex)).length;
    table.push(['एकूण / Total', ...G.flatMap(g => [tot(g, 'M'), tot(g, 'F')]), tot(null, 'M'), tot(null, 'F'), tot()]);
    note = `सध्या शिकत असलेले विद्यार्थी, दिनांक ${fmtDate(todayISO())} / Students on roll today.`;
    wide = true;
  }

  if (r === 'attendance') {
    const [y, m] = reportState.month.split('-').map(Number);
    const last = new Date(y, m, 0).getDate();
    const att = await db.getAttendanceRange(`${reportState.month}-01`, `${reportState.month}-${String(last).padStart(2, '0')}`);
    const byId = Object.fromEntries(all.map(s => [s.id, s]));
    table.push(['इयत्ता / Standard', 'पटसंख्या / On roll', 'कामाचे दिवस / Working days', 'उपस्थित / Present', 'गैरहजर / Absent', 'रजा / Leave', 'सरासरी उपस्थिती % / Avg %']);
    let T = { roll: 0, p: 0, a: 0, l: 0 };
    for (const g of G) {
      const rows = att.filter(a => String(byId[a.student_id]?.grade) === String(g));
      const days = new Set(rows.map(a => a.date)).size;
      const c = st => rows.filter(a => a.status === st).length;
      const roll = active.filter(s => String(s.grade) === String(g)).length;
      T.roll += roll; T.p += c('P'); T.a += c('A'); T.l += c('L');
      table.push([gradeInWords(g), roll, days, c('P'), c('A'), c('L'), rows.length ? (c('P') / rows.length * 100).toFixed(1) : '—']);
    }
    const n = T.p + T.a + T.l;
    table.push(['एकूण / Total', T.roll, '', T.p, T.a, T.l, n ? (T.p / n * 100).toFixed(1) : '—']);
    note = `महिना / Month: ${reportState.month}. कामाचे दिवस = ज्या दिवशी हजेरी घेतली. / Working days = days attendance was taken.`;
  }

  if (r === 'register') {
    const grNum = s => parseInt(String(s.gr_no).replace(/\D/g, ''), 10) || 0;
    table.push(['GR क्र.', 'विद्यार्थ्याचे नाव', 'आईचे नाव', 'धर्म / जात', 'प्रवर्ग', 'जन्म दिनांक', 'जन्मस्थळ', 'मागील शाळा', 'प्रवेश दिनांक', 'प्रवेश इयत्ता / सध्याची', 'शाळा सोडल्याचा दिनांक', 'LC क्र.', 'कारण']);
    for (const s of [...all].sort((a, b) => grNum(a) - grNum(b) || String(a.gr_no).localeCompare(String(b.gr_no))))
      table.push([s.gr_no, fullName(s), s.mother_name, [s.religion, s.caste].filter(Boolean).join(' / '), s.category, fmtDate(s.dob), s.birth_place,
        s.previous_school, fmtDate(s.admission_date), s.grade, fmtDate(s.leaving_date), s.lc_no, s.leaving_reason]);
    note = `सर्व विद्यार्थी (शाळा सोडलेल्यांसह), GR क्रमानुसार. एकूण ${all.length}. / All students incl. those who left, in GR order.`;
    wide = true;
  }

  if (r === 'missing') {
    const docs = await db.listAllDocumentTypes();
    const has = (s, t) => docs.some(d => d.student_id === s.id && d.doc_type === t);
    const required = DOC_TYPES.filter(d => d.required);
    const checks = [['फोटो', s => !!s.photo_path], ['आधार क्र.', s => !!s.aadhaar], ['सरल आयडी', s => !!s.saral_id],
      ['जात', s => !!s.caste], ['जन्मस्थळ', s => !!s.birth_place],
      ...required.map(d => [d.name.split(' / ')[0], s => has(s, d.name)])];
    table.push(['GR', 'नाव / Name', 'इयत्ता', ...checks.map(c => c[0]), 'बाकी / Missing']);
    let complete = 0;
    for (const s of active) {
      const miss = checks.filter(c => !c[1](s));
      if (!miss.length) { complete++; continue; }
      table.push([s.gr_no, fullName(s), s.grade, ...checks.map(c => c[1](s) ? '✓' : '✗'), miss.length]);
    }
    note = `${active.length - complete} विद्यार्थ्यांची माहिती अपूर्ण, ${complete} पूर्ण. / ${active.length - complete} incomplete, ${complete} complete.`;
    wide = true;
  }

  const [head, ...body] = table;
  const lastIsTotal = ['category', 'religion', 'attendance'].includes(r);
  app.innerHTML = `
    <div class="page-head no-print">
      <h1>अहवाल<small>Reports for government and inspections</small></h1>
      <div class="actions">
        <button class="btn ghost" id="repCsv">Excel (CSV) <small>Export</small></button>
        <button class="btn" data-print>छापा / Print</button>
      </div>
    </div>
    <div class="card filters no-print">
      <select id="repType">${REPORTS.map(([k, mr, en]) => `<option value="${k}" ${k === r ? 'selected' : ''}>${mr} / ${en}</option>`).join('')}</select>
      ${r === 'attendance' ? `<input type="month" id="repMonth" value="${esc(reportState.month)}">` : ''}
    </div>
    <article class="card report ${wide ? 'wide' : ''}">
      <header class="report-head">
        <p class="lh-small">${esc(SCHOOL.name)} · UDISE ${esc(SCHOOL.udise)}</p>
        <h2>${esc(title)}<small>${esc(en)}</small></h2>
        <p class="muted small">${esc(note)}</p>
      </header>
      <div class="table-wrap"><table class="list report-table">
        <thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
        <tbody>${body.length ? body.map((row, i) => `<tr class="${lastIsTotal && i === body.length - 1 ? 'total' : ''}">${row.map(c => `<td class="${c === '✗' ? 'bad' : c === '✓' ? 'good' : ''}">${esc(c)}</td>`).join('')}</tr>`).join('')
          : `<tr><td colspan="${head.length}" class="empty">${r === 'missing' ? 'सर्वांची माहिती पूर्ण आहे! / Everything is complete!' : 'नोंदी नाहीत. / No records.'}</td></tr>`}</tbody>
      </table></div>
      <div class="pf-sign report-sign print-only-flex"><div>लिपिक</div><div>मुख्याध्यापक<br><small>(सही व शिक्का)</small></div></div>
    </article>`;

  document.getElementById('repType').onchange = e => { reportState.type = e.target.value; renderReports(); };
  document.getElementById('repMonth')?.addEventListener('change', e => { if (e.target.value) { reportState.month = e.target.value; renderReports(); } });
  document.getElementById('repCsv').onclick = () =>
    downloadFile(`${r}-${r === 'attendance' ? reportState.month : todayISO()}.csv`, '﻿' + table.map(row => row.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
}

// ---------------------------------------------------------------------
//  वेबसाइट मजकूर: every text on the public page (names, numbers, address, email, lists), admin only.
//  The form is built from SITE_SCHEMA (site-content.js); the whole text is saved as one record.
// ---------------------------------------------------------------------
let siteDraft = null, siteDirty = false;
window.addEventListener('beforeunload', e => { if (siteDirty && location.hash === '#/site-text') e.preventDefault(); });

async function renderSiteText() {
  if (!isAdmin()) { app.innerHTML = '<div class="card error"><p>वेबसाइटवरील मजकूर फक्त मुख्याध्यापक (admin) बदलू शकतात. / Only the admin can change the website text.</p></div>'; return; }
  if (!siteDraft || !siteDirty) { const saved = await db.getSiteContent(); siteDraft = withDefaults(saved); siteDraft._saved = !!saved; }
  const d = siteDraft;
  const val = path => path.split('.').reduce((o, k) => o?.[k], d);
  const biInputs = (f, path, v) => {
    const box = (lang, ph) => f.long
      ? `<textarea rows="2" data-path="${path}.${lang}" placeholder="${ph}" maxlength="1000">${esc(v?.[lang])}</textarea>`
      : `<input data-path="${path}.${lang}" value="${esc(v?.[lang])}" placeholder="${ph}" maxlength="300">`;
    return `<div class="st-bi">${box('mr', 'मराठी')}${box('en', 'English')}</div>`;
  };
  const input = (f, path) => {
    const v = val(path);
    if (f.t === 'text') return `<input data-path="${path}" value="${esc(v)}" maxlength="120" ${f.k === 'value' ? 'inputmode="text" spellcheck="false"' : ''}>`;
    if (f.t === 'select') return `<select data-path="${path}">${f.options.map(([k, l]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    return biInputs(f, path, v);
  };
  const field = (f, path) => {
    if (f.t !== 'list') return `<label class="st-field"><span>${f.mr} <small>${f.en}</small></span>${input(f, path)}</label>`;
    const items = val(path) || [];
    return `<div class="st-list" data-list="${path}">
      <h3>${f.mr} <small>${f.en} · ${items.length}</small></h3>
      ${items.map((_, i) => `
      <div class="st-row">
        <span class="st-num">${i + 1}</span>
        <div class="st-row-fields">${f.item.map(x => `<label class="st-field ${x.t === 'select' || x.t === 'text' ? 'st-short' : ''}"><span>${x.mr} <small>${x.en}</small></span>${input(x, `${path}.${i}.${x.k}`)}</label>`).join('')}</div>
        <div class="st-row-btns">
          <button type="button" class="btn small ghost" data-move="${path}|${i}|-1" ${i === 0 ? 'disabled' : ''} aria-label="वर / Up">↑</button>
          <button type="button" class="btn small ghost" data-move="${path}|${i}|1" ${i === items.length - 1 ? 'disabled' : ''} aria-label="खाली / Down">↓</button>
          <button type="button" class="btn small danger ghost" data-remove="${path}|${i}" aria-label="काढा / Remove">🗑</button>
        </div>
      </div>`).join('')}
      <button type="button" class="btn small" data-add="${path}">＋ ${f.add}</button>
    </div>`;
  };
  app.innerHTML = `
    <div class="page-head"><h1>वेबसाइटवरील मजकूर<small>Text on the public website: names, phone numbers, address, email and lists</small></h1>
      <div class="actions"><a class="btn ghost" href="#/website">← वेबसाइट <small>Photos & news</small></a>
        <a class="btn ghost" href="../" target="_blank" rel="noopener">वेबसाइट पहा ↗ <small>View website</small></a></div></div>
    <p class="muted">बदल करा आणि खालील <b>जतन करा</b> दाबा; वेबसाइटवर लगेच दिसेल. रिकामी ओळ वेबसाइटवर दिसत नाही. इंग्रजी रिकामे ठेवले तर तिथेही मराठी दिसेल.
      <small>Make changes and press Save; the website updates at once. Empty rows are not shown. If English is empty, the Marathi text is shown.</small></p>
    <nav class="st-jump">${SITE_SCHEMA.map(sec => `<a href="#st-${sec.id}" data-jump="st-${sec.id}">${sec.mr}</a>`).join('')}</nav>
    ${SITE_SCHEMA.map(sec => `
    <section class="card st-sec" id="st-${sec.id}">
      <h2>${sec.mr}<small>${sec.en}</small></h2>
      ${sec.fields.map(f => field(f, `${sec.id}.${f.k}`)).join('')}
    </section>`).join('')}
    <div class="st-save">
      <span class="st-state">${siteDirty ? '● न जतन केलेले बदल / Unsaved changes' : d._saved ? 'सर्व बदल जतन आहेत. / All changes saved.' : 'वेबसाइटवर मूळ मजकूर आहे. / The website shows its original text.'}</span>
      ${d._saved ? '<button type="button" class="btn ghost" id="stReset">मूळ मजकूर परत आणा <small>Restore original</small></button>' : ''}
      <button type="button" class="btn" id="stSave">जतन करा <small>Save</small></button>
    </div>`;

  const setPath = (path, v) => { const ks = path.split('.'); const last = ks.pop(); ks.reduce((o, k) => o[k], d)[last] = v; };
  const markDirty = () => { siteDirty = true; app.querySelector('.st-state').textContent = '● न जतन केलेले बदल / Unsaved changes'; };
  const redraw = () => { const y = scrollY; renderSiteText().then(() => scrollTo(0, y)); };
  app.querySelectorAll('[data-path]').forEach(el => el.addEventListener('input', () => { setPath(el.dataset.path, el.value); markDirty(); }));
  app.querySelectorAll('[data-jump]').forEach(a => a.onclick = e => { e.preventDefault(); document.getElementById(a.dataset.jump).scrollIntoView({ behavior: 'smooth' }); });
  const blankItem = path => {
    const [secId, k] = path.split('.');
    const f = SITE_SCHEMA.find(s => s.id === secId).fields.find(x => x.k === k);
    return Object.fromEntries(f.item.map(x => [x.k, x.t === 'select' ? x.options[0][0] : x.t === 'text' ? '' : { mr: '', en: '' }]));
  };
  app.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { val(b.dataset.add).push(blankItem(b.dataset.add)); siteDirty = true; redraw(); });
  app.querySelectorAll('[data-remove]').forEach(b => b.onclick = () => {
    const [path, i] = b.dataset.remove.split('|');
    if (!confirm('ही ओळ काढायची का? / Remove this row?')) return;
    val(path).splice(Number(i), 1); siteDirty = true; redraw();
  });
  app.querySelectorAll('[data-move]').forEach(b => b.onclick = () => {
    const [path, i, dir] = b.dataset.move.split('|'); const list = val(path), a = Number(i), z = a + Number(dir);
    [list[a], list[z]] = [list[z], list[a]]; siteDirty = true; redraw();
  });
  document.getElementById('stSave').onclick = async () => {
    // Check phone numbers and emails before saving.
    for (const it of d.contact.items) {
      const v = String(it.value || '').trim(); if (!v) continue;
      if (it.kind === 'email' && !isValidEmail(v)) { toast(`ईमेल चुकीचा वाटतो: ${v} / This email looks wrong.`, 'err'); return; }
      if (it.kind === 'phone' && v.replace(/\D/g, '').length < 6) { toast(`फोन नंबर चुकीचा वाटतो: ${v} / This phone number looks wrong.`, 'err'); return; }
    }
    const btn = document.getElementById('stSave'); btn.disabled = true;
    try {
      const data = Object.fromEntries(Object.entries(d).filter(([k]) => k !== '_saved'));
      await db.saveSiteContent(data);
      siteDirty = false; d._saved = true;
      toast('वेबसाइटवरील मजकूर जतन झाला. / Website text saved.'); redraw();
    } catch (ex) { toast(ex.message, 'err'); btn.disabled = false; }
  };
  const reset = document.getElementById('stReset');
  if (reset) reset.onclick = async () => {
    if (!confirm('तुम्ही केलेले सर्व बदल काढून वेबसाइटवर मूळ मजकूर परत आणायचा का? / Remove all your changes and show the original text?')) return;
    try { await db.resetSiteContent(); siteDraft = null; siteDirty = false; toast('मूळ मजकूर परत आला. / Original text restored.'); redraw(); }
    catch (ex) { toast(ex.message, 'err'); }
  };
}

// ---------------------------------------------------------------------
//  वेबसाइट: photo gallery and downloadable forms on the public website
// The school's own photos that ship with the website (images/school). Staff can bring them into the
// gallery once, after which they can be deleted, hidden, moved or re-captioned like any upload.
const BUILT_IN_PHOTOS = [
  ['building', 'building', 'शाळेची इमारत व मैदान', 'School building and ground'],
  ['gate', 'building', 'शाळेचे प्रवेशद्वार', 'School gate'],
  ['corridor', 'building', 'थोर व्यक्तींची चित्रे असलेला व्हरांडा', 'Corridor with portraits of great personalities'],
  ['mural', 'building', 'शाळेतील भित्तिचित्रे', 'Wall paintings at the school'],
  ['hall', 'building', 'शाळेतील दालन', 'A room at the school'],
  ['classroom-1', 'classrooms', 'वर्गखोली: फळा व व्याकरण तक्ते', 'Classroom: blackboard and grammar charts'],
  ['classroom-2', 'classrooms', 'वर्गखोली: बाराखडी व भूमिती', 'Classroom: alphabet and geometry'],
  ['numbers', 'classrooms', 'अंक व पाढे तक्ते', 'Number and times tables'],
  ['clock', 'classrooms', 'घड्याळ व इंग्रजी अंक', 'Clock and number names'],
];
// ---------------------------------------------------------------------
const webState = { section: '' };
async function renderWebsite() {
  const [all, downloads, news] = await Promise.all([db.listGallery(), db.listDownloads(), db.listNews()]);
  // The big photo at the top of the website is a gallery row in the hidden section 'hero' (newest one wins).
  const heroes = all.filter(g => g.section === 'hero'), gallery = all.filter(g => g.section !== 'hero');
  const hero = heroes[0];
  app.innerHTML = `
    <div class="page-head"><h1>वेबसाइट<small>Photos, news and downloads on the public website</small></h1>
      <div class="actions">${isAdmin() ? '<a class="btn" href="#/site-text">✏️ वेबसाइटवरील मजकूर बदला <small>Edit website text, numbers, address</small></a>' : ''}
        <a class="btn ghost" href="../#school" target="_blank" rel="noopener">वेबसाइट पहा ↗ <small>View website</small></a></div></div>

    <section class="card web-hero">
      <h2>वेबसाइटवरील मुख्य फोटो<small>Big photo at the top of the website</small></h2>
      <div class="web-hero-row">
        <img src="${esc(hero ? db.publicUrl(hero.file_path) : '../images/school/building.jpg')}" alt="सध्याचा मुख्य फोटो / Current top photo">
        <div>
          <p>${hero ? 'तुम्ही निवडलेला फोटो दिसत आहे.' : 'शाळेच्या इमारतीचा मूळ फोटो दिसत आहे.'}
            <small>${hero ? 'Showing the photo you chose.' : 'Showing the original school building photo.'} आडवा (landscape) फोटो सर्वात चांगला दिसतो. / A wide (landscape) photo looks best.</small></p>
          <label class="btn" for="heroFile">फोटो बदला / Change photo</label>
          <input type="file" id="heroFile" accept="image/*" hidden>
          ${hero ? '<button class="btn ghost" type="button" id="heroReset">मूळ फोटो परत लावा / Use original</button>' : ''}
          <p class="muted small">खालील गॅलरीतील कोणताही फोटो “⭐ मुख्य फोटो” दाबूनही येथे लावता येतो. / Or press “⭐ मुख्य फोटो” on any gallery photo below.</p>
        </div>
      </div>
    </section>

    <section class="card">
      <h2>फोटो गॅलरी<small>Photo gallery</small></h2>
      ${gallery.some(g => BUILT_IN_PHOTOS.some(b => b[3] === g.caption_en)) ? '' : `
      <div class="web-import">
        <p><b>शाळेचे ${BUILT_IN_PHOTOS.length} मूळ फोटो वेबसाइटवर आहेत, पण येथे दिसत नाहीत.</b> ते येथे आणल्यावर त्यांना हटवता, लपवता किंवा विभाग बदलता येईल.
          <small>The website's ${BUILT_IN_PHOTOS.length} built-in school photos are not listed here yet. Bring them here to delete, hide or move them.</small></p>
        <button class="btn" type="button" id="gImport">मूळ फोटो येथे आणा / Bring them here</button>
      </div>`}
      <form class="web-upload" id="gForm">
        <label class="web-section">वेबसाइटवरील विभाग / Section on the website
          <select name="section" required>
            <option value="">— निवडा / Choose —</option>
            ${GALLERY_SECTIONS.map(g => `<option value="${g.key}" ${webState.section === g.key ? 'selected' : ''}>${g.mr} / ${g.en}</option>`).join('')}
          </select></label>
        <input type="file" name="files" accept="image/*" multiple required aria-label="फोटो / Photos">
        <input name="caption_mr" maxlength="200" placeholder="मथळा (मराठी, ऐच्छिक), उदा. नवीन संगणक कक्ष">
        <input name="caption_en" maxlength="200" placeholder="Caption (English, optional)">
        <button class="btn" type="submit">फोटो टाका / Add photos</button>
      </form>
      <h3 class="web-sec-head">व्हिडिओ टाका <small>Add a video of a school activity</small></h3>
      <p class="muted small">एक व्हिडिओ ${VIDEO_MAX_MB} MB पर्यंत (साधारण १–२ मिनिटे). व्हिडिओ मोठा असेल तर तो आधी WhatsApp वर स्वतःला पाठवा आणि तिथून सेव्ह करून टाका; त्याने तो लहान होतो.
        <small>Up to ${VIDEO_MAX_MB} MB per video (about 1–2 minutes). If it is bigger, send it to yourself on WhatsApp first and save that copy; WhatsApp makes it smaller.</small></p>
      <form class="web-upload" id="vForm">
        <label class="web-section">वेबसाइटवरील विभाग / Section on the website
          <select name="section" required>
            ${GALLERY_SECTIONS.map(g => `<option value="${g.key}" ${g.key === 'activities' ? 'selected' : ''}>${g.mr} / ${g.en}</option>`).join('')}
          </select></label>
        <input type="file" name="file" accept="video/mp4,video/webm,video/quicktime,video/*" required aria-label="व्हिडिओ / Video">
        <input name="caption_mr" maxlength="200" placeholder="मथळा (मराठी), उदा. स्वातंत्र्य दिन कवायत">
        <input name="caption_en" maxlength="200" placeholder="Caption (English, optional)">
        <button class="btn" type="submit">व्हिडिओ टाका / Add video</button>
      </form>
      ${GALLERY_SECTIONS.map(sec => {
        const items = gallery.filter(g => (g.section || 'activities') === sec.key);
        return `<h3 class="web-sec-head">${sec.mr} <small>${sec.en} · ${items.length} फोटो/व्हिडिओ</small></h3>
      <div class="web-grid">${items.length ? items.map(g => `
        <figure class="web-item ${g.published ? '' : 'hidden-item'}" data-id="${esc(g.id)}">
          ${isVideo(g.file_path)
            ? `<video src="${esc(db.publicUrl(g.file_path))}" poster="${esc(db.publicUrl(posterPath(g.file_path)))}" controls preload="none" playsinline></video>`
            : `<img src="${esc(db.publicUrl(g.file_path))}" alt="" loading="lazy">`}
          <select class="sec" aria-label="विभाग / Section">${GALLERY_SECTIONS.map(x => `<option value="${x.key}" ${x.key === sec.key ? 'selected' : ''}>${x.mr}</option>`).join('')}</select>
          <input class="cap" data-k="caption_mr" value="${esc(g.caption_mr)}" placeholder="मथळा (मराठी)" maxlength="200">
          <input class="cap" data-k="caption_en" value="${esc(g.caption_en)}" placeholder="Caption (English)" maxlength="200">
          <div class="web-actions">
            <label class="check"><input type="checkbox" class="pub" ${g.published ? 'checked' : ''}> वेबसाइटवर दाखवा</label>
            ${isVideo(g.file_path) ? '' : '<button class="btn small ghost g-hero" type="button" title="वेबसाइटच्या वरच्या मोठ्या जागी लावा / Use as the big top photo">⭐ मुख्य फोटो</button>'}
            <button class="btn small danger ghost g-del" type="button">🗑 हटवा / Delete</button>
          </div>
        </figure>`).join('') : '<p class="muted small">या विभागात अजून फोटो नाहीत; वेबसाइटवर “फोटो लवकरच” असे दिसेल. / No photos yet; the website says “photos coming soon”.</p>'}</div>`;
      }).join('')}
    </section>

    <section class="card">
      <h2>बातम्या व सूचना<small>News and notices on the website</small></h2>
      <form class="news-form" id="nForm">
        <label>दिनांक / Date<input type="date" name="news_date" required value="${todayISO()}"></label>
        <label>शीर्षक (मराठी) / Title<input name="title_mr" required maxlength="200" placeholder="उदा. वार्षिक स्नेहसंमेलन उत्साहात साजरे"></label>
        <label>Title (English)<input name="title_en" maxlength="200" placeholder="e.g. Annual gathering celebrated"></label>
        <label class="wide">मजकूर (मराठी) / Text<textarea name="body_mr" rows="2" maxlength="2000"></textarea></label>
        <label class="wide">Text (English)<textarea name="body_en" rows="2" maxlength="2000"></textarea></label>
        <div class="wide"><button class="btn" type="submit">बातमी टाका / Add news</button></div>
      </form>
      <table class="list"><tbody>${news.length ? news.map(n => `
        <tr data-news="${esc(n.id)}" class="${n.published ? '' : 'hidden-item'}">
          <td class="nowrap">${esc(fmtDate(n.news_date))}</td>
          <td><b>${esc(n.title_mr)}</b>${n.title_en ? `<br><small class="muted">${esc(n.title_en)}</small>` : ''}${n.body_mr ? `<br><small>${esc(n.body_mr)}</small>` : ''}</td>
          <td class="right"><label class="check"><input type="checkbox" class="npub" ${n.published ? 'checked' : ''}> दाखवा</label>
            <button class="btn small danger ghost n-del">हटवा</button></td></tr>`).join('')
        : '<tr><td class="empty">अजून बातम्या नाहीत. बातमी नसेल तर वेबसाइटवर फक्त “महत्त्वाच्या तारखा” दिसतील. / No news yet.</td></tr>'}</tbody></table>
    </section>

    <section class="card">
      <h2>डाउनलोड<small>Downloadable forms and notices (PDF)</small></h2>
      <p class="muted">रिकामा प्रवेश अर्ज वेबसाइटवर नेहमी उपलब्ध असतो. इतर फॉर्म, परिपत्रके किंवा सूचना PDF म्हणून येथे टाका.
        <small>The blank admission form is always on the website. Add other forms, circulars or notices as PDF here.</small></p>
      <form class="web-upload" id="dForm">
        <input type="file" name="file" accept="application/pdf" required aria-label="PDF">
        <input name="title_mr" maxlength="200" required placeholder="नाव (मराठी), उदा. वसतिगृह नियमावली">
        <input name="title_en" maxlength="200" placeholder="Title (English), e.g. Hostel rules">
        <button class="btn" type="submit">PDF टाका / Add PDF</button>
      </form>
      <table class="list"><tbody>${downloads.length ? downloads.map(d => `
        <tr data-id="${esc(d.id)}" class="${d.published ? '' : 'hidden-item'}"><td>📄</td>
          <td><b>${esc(d.title_mr)}</b><br><small class="muted">${esc(d.title_en)} · ${esc(d.file_name)} · ${esc(fmtDate(d.created_at))}</small></td>
          <td class="right"><a class="btn small ghost" href="${esc(db.publicUrl(d.file_path))}" target="_blank" rel="noopener">उघडा</a>
            <label class="check"><input type="checkbox" class="dpub" ${d.published ? 'checked' : ''}> दाखवा</label>
            <button class="btn small danger ghost d-del">हटवा</button></td></tr>`).join('')
        : '<tr><td class="empty">अजून PDF नाहीत. / No PDFs yet.</td></tr>'}</tbody></table>
    </section>`;

  const busy = (form, on) => form.querySelector('button').disabled = on;
  // Save a new top photo, then remove the older ones so only one is kept.
  const setHero = async (blob, caption_mr, caption_en) => {
    await db.addGalleryPhoto(blob, 'hero', caption_mr || null, caption_en || null);
    for (const old of heroes) await db.deleteGallery(old);
    toast('मुख्य फोटो बदलला. / Top photo changed.'); renderWebsite();
  };
  document.getElementById('heroFile').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      if (!file.type.startsWith('image/')) throw new Error('फक्त फोटो चालतात. / Photos only.');
      await setHero(await resizeImage(file, 1800));
    } catch (ex) { toast(ex.message, 'err'); }
  };
  const heroReset = document.getElementById('heroReset');
  if (heroReset) heroReset.onclick = async () => {
    try { for (const old of heroes) await db.deleteGallery(old); toast('मूळ फोटो परत लावला. / Original photo restored.'); renderWebsite(); }
    catch (ex) { toast(ex.message, 'err'); }
  };
  const imp = document.getElementById('gImport');
  if (imp) imp.onclick = async () => {
    imp.disabled = true;
    try {
      // Oldest first, so the building photo ends up newest and shows first on the website.
      for (const [i, [file, section, mr, en]] of [...BUILT_IN_PHOTOS.entries()].reverse()) {
        imp.textContent = `आणत आहे… ${BUILT_IN_PHOTOS.length - i}/${BUILT_IN_PHOTOS.length}`;
        const res = await fetch(`../images/school/${file}.jpg`);
        if (!res.ok) throw new Error('फोटो मिळाला नाही. / Could not load ' + file);
        await db.addGalleryPhoto(await res.blob(), section, mr, en);
      }
      toast('मूळ फोटो गॅलरीत आले. / Built-in photos added to the gallery.'); renderWebsite();
    } catch (ex) { toast(ex.message, 'err'); imp.disabled = false; imp.textContent = 'पुन्हा प्रयत्न करा / Try again'; }
  };
  document.getElementById('gForm').onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    if (!f.section.value) { toast('फोटो कोणत्या विभागात जाईल ते निवडा. / Choose the section.', 'err'); f.section.focus(); return; }
    webState.section = f.section.value; busy(f, true);
    try {
      for (const file of f.files.files) {
        if (!file.type.startsWith('image/')) throw new Error('फक्त फोटो चालतात. / Photos only.');
        await db.addGalleryPhoto(await resizeImage(file, 1600), f.section.value, f.caption_mr.value.trim() || null, f.caption_en.value.trim() || null);
      }
      toast('फोटो वेबसाइटवर टाकले. / Photos added.'); renderWebsite();
    } catch (ex) { toast(ex.message, 'err'); busy(f, false); }
  };
  document.getElementById('vForm').onsubmit = async e => {
    e.preventDefault(); const f = e.target; const file = f.file.files[0];
    const btn = f.querySelector('button');
    try {
      if (!file || !file.type.startsWith('video/')) throw new Error('व्हिडिओ फाइल निवडा. / Choose a video file.');
      if (file.size > VIDEO_MAX_MB * 1024 * 1024) throw new Error(`हा व्हिडिओ ${Math.round(file.size / 1048576)} MB आहे; ${VIDEO_MAX_MB} MB पर्यंतच चालतो. तो WhatsApp वर स्वतःला पाठवून लहान करा किंवा छोटा भाग टाका. / This video is ${Math.round(file.size / 1048576)} MB; the limit is ${VIDEO_MAX_MB} MB.`);
      busy(f, true); btn.textContent = 'तपासत आहे… / Checking…';
      const poster = await videoPoster(file);
      btn.textContent = `अपलोड होत आहे (${Math.round(file.size / 1048576)} MB)… पान बंद करू नका / Uploading, keep this page open`;
      await db.addGalleryVideo(file, poster, f.section.value, f.caption_mr.value.trim() || null, f.caption_en.value.trim() || null);
      toast('व्हिडिओ वेबसाइटवर टाकला. / Video added.'); renderWebsite();
    } catch (ex) { toast(ex.message, 'err'); busy(f, false); btn.textContent = 'व्हिडिओ टाका / Add video'; }
  };
  document.getElementById('dForm').onsubmit = async e => {
    e.preventDefault(); const f = e.target; const file = f.file.files[0]; busy(f, true);
    try {
      if (file.type !== 'application/pdf') throw new Error('फक्त PDF फाइल चालते. / PDF files only.');
      if (file.size > 5 * 1024 * 1024) throw new Error('फाइल 5 MB पेक्षा मोठी आहे. / File is larger than 5 MB.');
      await db.addDownload(file, file.name, f.title_mr.value.trim(), f.title_en.value.trim() || null);
      toast('PDF वेबसाइटवर टाकली. / PDF added.'); renderWebsite();
    } catch (ex) { toast(ex.message, 'err'); busy(f, false); }
  };
  app.querySelectorAll('.web-item').forEach(fig => {
    const id = fig.dataset.id, item = gallery.find(g => g.id === id);
    fig.querySelectorAll('.cap').forEach(inp => inp.onchange = async () => {
      try { await db.updateGallery(id, { [inp.dataset.k]: inp.value.trim() || null }); toast('जतन झाले. / Saved.'); } catch (ex) { toast(ex.message, 'err'); }
    });
    fig.querySelector('.sec').onchange = async e => {
      try { await db.updateGallery(id, { section: e.target.value }); toast('विभाग बदलला. / Section changed.'); renderWebsite(); } catch (ex) { toast(ex.message, 'err'); }
    };
    fig.querySelector('.pub').onchange = async e => {
      try { await db.updateGallery(id, { published: e.target.checked }); fig.classList.toggle('hidden-item', !e.target.checked); } catch (ex) { toast(ex.message, 'err'); }
    };
    const heroBtn = fig.querySelector('.g-hero');
    if (heroBtn) heroBtn.onclick = async () => {
      heroBtn.disabled = true;
      try {
        const res = await fetch(db.publicUrl(item.file_path));
        if (!res.ok) throw new Error('फोटो मिळाला नाही. / Could not load the photo.');
        await setHero(await res.blob(), item.caption_mr, item.caption_en);
      } catch (ex) { toast(ex.message, 'err'); heroBtn.disabled = false; }
    };
    fig.querySelector('.g-del').onclick = async () => {
      if (!confirm(isVideo(item.file_path) ? 'हा व्हिडिओ हटवायचा का? / Delete this video?' : 'हा फोटो हटवायचा का? / Delete this photo?')) return;
      try { await db.deleteGallery(item); renderWebsite(); } catch (ex) { toast(ex.message, 'err'); }
    };
  });
  document.getElementById('nForm').onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    const v = k => f[k].value.trim() || null;
    busy(f, true);
    try {
      await db.addNews({ news_date: f.news_date.value, title_mr: v('title_mr'), title_en: v('title_en'), body_mr: v('body_mr'), body_en: v('body_en') });
      toast('बातमी वेबसाइटवर टाकली. / News added.'); renderWebsite();
    } catch (ex) { toast(ex.message, 'err'); busy(f, false); }
  };
  app.querySelectorAll('tr[data-news]').forEach(tr => {
    const item = news.find(n => n.id === tr.dataset.news);
    tr.querySelector('.npub').onchange = async e => {
      try { await db.updateNews(item.id, { published: e.target.checked }); tr.classList.toggle('hidden-item', !e.target.checked); } catch (ex) { toast(ex.message, 'err'); }
    };
    tr.querySelector('.n-del').onclick = async () => {
      if (!confirm(`"${item.title_mr}" हटवायचे का? / Delete?`)) return;
      try { await db.deleteNews(item); renderWebsite(); } catch (ex) { toast(ex.message, 'err'); }
    };
  });
  app.querySelectorAll('tr[data-id]').forEach(tr => {
    const item = downloads.find(d => d.id === tr.dataset.id);
    tr.querySelector('.dpub').onchange = async e => {
      try { await db.updateDownload(item.id, { published: e.target.checked }); tr.classList.toggle('hidden-item', !e.target.checked); } catch (ex) { toast(ex.message, 'err'); }
    };
    tr.querySelector('.d-del').onclick = async () => {
      if (!confirm(`"${item.title_mr}" हटवायचे का? / Delete?`)) return;
      try { await db.deleteDownload(item); renderWebsite(); } catch (ex) { toast(ex.message, 'err'); }
    };
  });
}

// ---------------------------------------------------------------------
//  नोंदी: activity log (admin only)
// ---------------------------------------------------------------------
const ENTITY = { site_content: 'वेबसाइट मजकूर', students: 'विद्यार्थी', marks: 'गुण', student_documents: 'कागदपत्र', gallery: 'गॅलरी', news: 'बातमी', downloads: 'डाउनलोड' };
const ACTION = { insert: ['नवीन', 'green'], update: ['बदल', ''], delete: ['हटवले', 'red'] };
const fieldLabel = k => ALL_FIELDS.find(f => f.key === k)?.mr || { section: 'विभाग', marks_obtained: 'गुण', published: 'दाखवणे', caption_mr: 'मथळा', caption_en: 'caption', status: 'स्थिती' }[k] || k;
const activityState = { entity: '', q: '' };

async function renderActivity() {
  if (!isAdmin()) { app.innerHTML = '<div class="card error"><p>ही नोंद फक्त मुख्याध्यापक (admin) पाहू शकतात. / Only the admin can see the activity log.</p></div>'; return; }
  let rows = await db.listActivity(0, 200);
  let done = rows.length < 200;
  app.innerHTML = `
    <div class="page-head"><h1>नोंदी<small>Activity log — who changed what, and when</small></h1></div>
    <div class="card filters">
      <input type="search" id="aQ" placeholder="🔍 नाव, GR, कर्मचारी… / Search" value="${esc(activityState.q)}">
      <select id="aEnt"><option value="">सर्व / All</option>${Object.entries(ENTITY).map(([k, v]) => `<option value="${k}" ${activityState.entity === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
    </div>
    <p class="muted small">हजेरीतील बदल येथे नोंदवले जात नाहीत. नोंदी बदलता किंवा हटवता येत नाहीत. / Attendance changes are not logged. Log entries cannot be edited or deleted.</p>
    <div class="card table-card"><table class="list activity">
      <thead><tr><th>केव्हा / When</th><th>कोणी / Who</th><th>काय / What</th><th>तपशील / Details</th></tr></thead>
      <tbody id="aRows"></tbody></table></div>
    <p class="center"><button class="btn ghost" id="aMore" ${done ? 'hidden' : ''}>आणखी / Load more</button></p>`;
  const fmtWhen = iso => { const d = new Date(iso); return `${fmtDate(iso.slice(0, 10))} ${d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`; };
  const draw = () => {
    const q = normalize(activityState.q).trim();
    const shown = rows.filter(r => (!activityState.entity || r.entity === activityState.entity) &&
      (!q || normalize(`${r.summary} ${r.user_name}`).includes(q)));
    document.getElementById('aRows').innerHTML = shown.length ? shown.map(r => {
      const [act, cls] = ACTION[r.action] || [r.action, ''];
      return `<tr><td class="nowrap">${esc(fmtWhen(r.at))}</td><td>${esc(r.user_name || '—')}</td>
        <td><span class="pill ${cls}">${act}</span> ${esc(ENTITY[r.entity] || r.entity)}</td>
        <td>${r.student_id && r.action !== 'delete' ? `<a href="#/find/${esc(r.student_id)}">${esc(r.summary)}</a>` : esc(r.summary)}
          ${r.changed?.length && r.entity !== 'marks' ? `<br><small class="muted">बदललेली माहिती: ${r.changed.map(k => esc(fieldLabel(k))).join(', ')}</small>` : ''}</td></tr>`;
    }).join('') : '<tr><td colspan="4" class="empty">नोंदी नाहीत. / No entries.</td></tr>';
  };
  draw();
  document.getElementById('aQ').oninput = e => { activityState.q = e.target.value; draw(); };
  document.getElementById('aEnt').onchange = e => { activityState.entity = e.target.value; draw(); };
  document.getElementById('aMore').onclick = async e => {
    const more = await db.listActivity(rows.length, 200);
    rows = rows.concat(more); if (more.length < 200) e.target.hidden = true; draw();
  };
}

route();
