// Online admission form (ऑनलाइन प्रवेश अर्ज), filled by parents on the website.
// The application goes to the school's database through submit_application(),
// which checks every field again. Staff see it under "अर्ज / Applications".
import { SCHOOL, SUPABASE_URL, SUPABASE_ANON_KEY, DOC_TYPES } from '../staff/config.js?v=20261208223455';
import { APPLY_SECTIONS } from '../staff/fields.js?v=20261208223455';
import { inputFor } from '../staff/inputs.js?v=20261208223455';

const DEMO = SUPABASE_URL.startsWith('YOUR_');
const DRAFT = 'apply_draft';          // kept only until this browser tab is closed
const root = document.getElementById('apply-root');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FIELDS = APPLY_SECTIONS.flatMap(s => s.fields);

// Academic year: from October to May, admissions are usually for the year starting next June.
const now = new Date();
const curStart = now.getMonth() >= 5 ? now.getFullYear() : now.getFullYear() - 1;
const yearLabel = s => `${s}-${String(s + 1).slice(2)}`;
const years = [curStart, curStart + 1].map(yearLabel);
const defaultYear = now.getMonth() < 5 || now.getMonth() >= 9 ? years[1] : years[0];

const ageOn = iso => { const d = new Date(iso); return (now - d) / (365.25 * 864e5); };
const fmtDate = iso => iso ? iso.split('-').reverse().join('/') : '';
const show = (f, v) => {
  if (v === undefined || v === null || v === '') return '';
  if (f.type === 'checkbox') return v ? 'होय / Yes' : 'नाही / No';
  if (f.options) return f.options.find(([o]) => String(o) === String(v))?.[1] ?? v;
  if (f.type === 'date') return fmtDate(v);
  if (f.type === 'aadhaar') return String(v).replace(/(\d{4})(?=\d)/g, '$1 ');
  return v;
};

function letterhead() {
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

function renderForm() {
  let draft = {};
  try { draft = JSON.parse(sessionStorage.getItem(DRAFT) || '{}'); } catch {}
  root.innerHTML = `
    <section class="card apply-intro">
      <img src="../images/logo-160.png" alt="" class="apply-logo">
      <div>
        <h1>ऑनलाइन प्रवेश अर्ज<small>Online admission form · ${esc(SCHOOL.name)}</small></h1>
        <p>अर्ज भरायला सुमारे १० मिनिटे लागतात. <b class="req">*</b> खूण असलेली माहिती आवश्यक आहे. बाकी माहिती माहीत नसल्यास रिकामी ठेवा — शाळा नंतर पूर्ण करेल.
          <small>About 10 minutes. Fields marked <b class="req">*</b> are required; leave the rest empty if you don't know them.</small></p>
        <p class="muted small">अर्ज पाठवल्यावर प्रवेश लगेच निश्चित होत नाही. शाळा अर्ज तपासून तुम्हाला फोन करेल व मूळ कागदपत्रे पाहून प्रवेश निश्चित करेल.
          <br>Sending the form does not confirm admission: the school will call you and confirm after seeing the original documents.</p>
      </div>
    </section>
    <form id="apply" class="student-form" novalidate>
      <fieldset class="card">
        <legend>शैक्षणिक वर्ष <small>Academic year</small></legend>
        <div class="grid">
          <label class="field"><span class="label">प्रवेश कोणत्या वर्षासाठी <b class="req">*</b> <small>Admission for the year</small></span>
            <select name="academic_year" required>${years.map(y => `<option ${y === (draft.academic_year || defaultYear) ? 'selected' : ''}>${y}</option>`).join('')}</select></label>
        </div>
      </fieldset>
      ${APPLY_SECTIONS.map(sec => `
        <fieldset class="card">
          <legend>${sec.title} <small>${sec.en}</small></legend>
          <div class="grid">
            ${sec.fields.map(f => `
              <label class="field ${f.type === 'textarea' ? 'wide' : ''} ${f.type === 'checkbox' ? 'check' : ''}">
                <span class="label">${f.mr}${f.required ? ' <b class="req">*</b>' : ''} <small>${f.en}</small></span>
                ${inputFor(f, draft[f.key])}
              </label>`).join('')}
          </div>
        </fieldset>`).join('')}
      <fieldset class="card apply-declare">
        <label class="field check">
          <span class="label">मी जाहीर करतो/करते की वरील सर्व माहिती खरी व बरोबर आहे, आणि ही माहिती शाळेने प्रवेशासाठी व शासकीय नोंदींसाठी वापरण्यास माझी संमती आहे. <b class="req">*</b>
            <small>I declare that the information above is true, and I agree to the school using it for admission and government records.</small></span>
          <input type="checkbox" name="consent" required>
        </label>
      </fieldset>
      <div class="form-foot">
        <p class="form-error" role="alert"></p>
        <button class="btn" type="submit">अर्ज पाठवा <small>Submit application</small></button>
      </div>
    </form>`;

  const form = document.getElementById('apply');
  const dob = form.elements.dob;
  const max = new Date(now); max.setFullYear(max.getFullYear() - 3);
  const min = new Date(now); min.setFullYear(min.getFullYear() - 20);
  dob.max = max.toISOString().slice(0, 10); dob.min = min.toISOString().slice(0, 10);

  // Keep what is typed if the page is reloaded by mistake (only in this tab).
  form.addEventListener('input', () => {
    const d = { academic_year: form.elements.academic_year.value };
    for (const f of FIELDS) { const el = form.elements[f.key]; if (el) d[f.key] = f.type === 'checkbox' ? el.checked : el.value; }
    try { sessionStorage.setItem(DRAFT, JSON.stringify(d)); } catch {}
  });

  form.onsubmit = async e => {
    e.preventDefault();
    const err = form.querySelector('.form-error');
    err.textContent = '';
    form.querySelectorAll('.invalid').forEach(el => el.classList.remove('invalid'));
    const mark = (el, msg) => { el.classList.add('invalid'); el.focus(); err.textContent = msg; };

    const bad = [...form.querySelectorAll('input, select, textarea')].filter(el => !el.checkValidity());
    if (bad.length) {
      bad.forEach(el => el.classList.add('invalid'));
      bad[0].focus();
      err.textContent = bad[0].name === 'consent'
        ? 'कृपया शेवटचे जाहीरनाम्याचे चौकोन टिक करा. / Please tick the declaration.'
        : 'लाल रंगातील माहिती तपासा. / Please check the fields marked in red.';
      return;
    }
    const data = { academic_year: form.elements.academic_year.value };
    for (const f of FIELDS) {
      const el = form.elements[f.key];
      if (!el) continue;
      let v = f.type === 'checkbox' ? el.checked : el.value.trim();
      if (f.type === 'aadhaar') v = v.replace(/\s/g, '');
      if (v !== '') data[f.key] = v;
    }
    if (data.aadhaar && !/^[0-9]{12}$/.test(data.aadhaar)) return mark(form.elements.aadhaar, 'आधार क्रमांक १२ अंकी असावा. / Aadhaar must be 12 digits.');
    const age = ageOn(data.dob);
    if (!(age >= 3 && age <= 20)) return mark(dob, 'जन्म दिनांक तपासा. / Please check the date of birth.');

    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true; btn.textContent = 'पाठवत आहे… / Sending…';
    try {
      const no = await submit(data);
      try { sessionStorage.removeItem(DRAFT); } catch {}
      renderDone(no, data);
    } catch (ex) {
      err.textContent = ex.message;
      btn.disabled = false; btn.innerHTML = 'अर्ज पाठवा <small>Submit application</small>';
    }
  };
}

async function submit(data) {
  if (DEMO) {
    const list = JSON.parse(localStorage.getItem('demo_applications') || '[]');
    const no = list.reduce((m, a) => Math.max(m, a.app_no), 0) + 1;
    const { academic_year, ...rest } = data;
    list.push({ id: crypto.randomUUID(), app_no: no, created_at: new Date().toISOString(), academic_year, status: 'new', data: rest });
    localStorage.setItem('demo_applications', JSON.stringify(list));
    return no;
  }
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/submit_application`, {
      method: 'POST',
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ form: data }),
    });
  } catch {
    throw new Error('इंटरनेट जोडणी तपासा व पुन्हा प्रयत्न करा. / Check your internet connection and try again.');
  }
  if (res.ok) return res.json();
  const msg = (await res.json().catch(() => ({}))).message || '';
  if (msg.includes('too many applications from this number')) throw new Error('या मोबाईल क्रमांकावरून आज ३ अर्ज आधीच आले आहेत. शाळेला फोन करा: ' + SCHOOL.mobile + ' / This number has already sent 3 applications today.');
  if (msg.includes('too many')) throw new Error('सध्या खूप अर्ज येत आहेत. थोड्या वेळाने पुन्हा प्रयत्न करा. / Too many applications right now, please try again later.');
  throw new Error(`अर्ज पाठवता आला नाही (${msg || res.status}). कृपया माहिती तपासा किंवा शाळेला फोन करा: ${SCHOOL.mobile} / The application could not be sent.`);
}

function renderDone(no, data) {
  const docs = DOC_TYPES.filter(d => d.required || /LC|उत्पन्न|Income/.test(d.name));
  root.innerHTML = `
    <section class="card apply-done no-print" tabindex="-1">
      <div class="done-tick" aria-hidden="true">✓</div>
      <h1>अर्ज मिळाला!<small>Application received</small></h1>
      <p class="app-no">अर्ज क्रमांक <small>Application no.</small><b>${esc(no)}</b></p>
      <p>हा क्रमांक लिहून ठेवा. शाळा अर्ज तपासून <b>${esc(data.parent_mobile)}</b> या क्रमांकावर संपर्क करेल.
        <small>Please note this number. The school will call you on this mobile.</small></p>
      <h2>पुढे काय? <small>What next</small></h2>
      <ol class="next-steps">
        <li>शाळा अर्ज तपासून फोन करेल. <small>The school checks the form and calls you.</small></li>
        <li>खालील मूळ कागदपत्रे व त्यांच्या झेरॉक्स घेऊन शाळेत या: <small>Bring these documents (originals and copies):</small>
          <ul>${docs.map(d => `<li>${esc(d.name)}</li>`).join('')}<li>विद्यार्थ्याचे २ फोटो / 2 photos of the student</li></ul></li>
        <li>कागदपत्रे पाहून प्रवेश निश्चित होईल. <small>Admission is confirmed after the documents are checked.</small></li>
      </ol>
      <div class="actions">
        <button class="btn" data-print>अर्जाची प्रत छापा / PDF <small>Print or save a copy</small></button>
        <a class="btn ghost" href="../">वेबसाइटवर जा <small>Back to website</small></a>
      </div>
      <p class="muted small">काही शंका असल्यास फोन करा: <a href="tel:+91${esc(SCHOOL.mobile)}">${esc(SCHOOL.mobile)}</a></p>
    </section>
    <article class="print-form">
      ${letterhead()}
      <div class="pf-title">
        <h2>प्रवेश अर्ज (ऑनलाइन) <small>अर्ज क्र. ${esc(no)} · शैक्षणिक वर्ष ${esc(data.academic_year)} · दिनांक ${esc(fmtDate(new Date().toISOString().slice(0, 10)))}</small></h2>
        <div class="pf-photo">फोटो</div>
      </div>
      ${APPLY_SECTIONS.map(sec => `
        <h3>${sec.title}</h3>
        <table class="pf-table"><tbody>
          ${sec.fields.map(f => `<tr><th>${f.mr}</th><td>${esc(show(f, f.type === 'checkbox' ? Boolean(data[f.key]) : data[f.key]))}</td></tr>`).join('')}
        </tbody></table>`).join('')}
      <p class="pf-declare">मी असे जाहीर करतो/करते की वरील सर्व माहिती खरी व बरोबर आहे. शाळेच्या व वसतिगृहाच्या नियमांचे पालन करण्याची जबाबदारी मी स्वीकारतो/स्वीकारते.</p>
      <div class="pf-sign"><div>पालकाची सही</div><div>वर्गशिक्षकाची सही</div><div>मुख्याध्यापकाची सही व शिक्का</div></div>
    </article>`;
  root.querySelector('[data-print]').addEventListener('click', () => window.print());
  scrollTo(0, 0);
  root.querySelector('.apply-done').focus();
}

renderForm();
