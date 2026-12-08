// Public blank admission form: built from the same field list as the staff area,
// so a change in staff/fields.js shows up here too. No student data is loaded.
import { SCHOOL } from '../staff/config.js?v=20261208221635';
import { SECTIONS } from '../staff/fields.js?v=20261208221635';

document.querySelector('[data-print]').addEventListener('click', () => window.print());

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const d = new Date();
const start = d.getMonth() >= 5 ? d.getFullYear() : d.getFullYear() - 1;

document.getElementById('form').innerHTML = `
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
    <h2>प्रवेश अर्ज <small>शैक्षणिक वर्ष ${start}-${String(start + 1).slice(2)}</small></h2>
    <div class="pf-photo">फोटो</div>
  </div>
  ${SECTIONS.filter(sec => !sec.editOnly).map(sec => `
    <h3>${sec.title}</h3>
    <table class="pf-table"><tbody>
      ${sec.fields.filter(f => f.type !== 'photo' && !f.editOnly).map(f =>
        `<tr><th>${f.mr}</th><td>${f.type === 'checkbox' ? 'होय / नाही' : ''}</td></tr>`).join('')}
    </tbody></table>`).join('')}
  <p class="pf-declare">मी असे जाहीर करतो/करते की वरील सर्व माहिती खरी व बरोबर आहे. शाळेच्या व वसतिगृहाच्या नियमांचे पालन करण्याची जबाबदारी मी स्वीकारतो/स्वीकारते.</p>
  <p class="pf-date">दिनांक: __________ &nbsp;&nbsp; ठिकाण: __________</p>
  <div class="pf-sign"><div>पालकाची सही</div><div>वर्गशिक्षकाची सही</div><div>मुख्याध्यापकाची सही व शिक्का</div></div>`;
