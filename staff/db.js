// Data layer: Supabase when configured, otherwise a demo store in this browser.
import { SUPABASE_URL, SUPABASE_ANON_KEY, isVideo, posterPath, videoExt } from './config.js?v=20261209225204';

export const DEMO = !SUPABASE_URL || SUPABASE_URL.startsWith('YOUR_');

const SYSTEM_FIELDS = ['id', 'created_at', 'updated_at', 'updated_by'];
const clean = obj => Object.fromEntries(Object.entries(obj).filter(([k]) => !SYSTEM_FIELDS.includes(k)));

function friendlyError(err) {
  const msg = err?.message || String(err);
  if (/lc_no/.test(msg)) return new Error('हा दाखला क्रमांक आधीच दुसऱ्या विद्यार्थ्याला दिला आहे. / This certificate number is already used.');
  if (err?.code === '23505' || /duplicate key|already exists/i.test(msg)) {
    return new Error('हा जनरल रजिस्टर क्रमांक आधीच वापरला आहे. / This GR number is already used.');
  }
  if (/Invalid login credentials/i.test(msg)) return new Error('ईमेल किंवा पासवर्ड चुकीचा आहे. / Wrong email or password.');
  if (/already registered|already been registered|User already exists/i.test(msg)) return new Error('या ईमेलचे खाते आधीच आहे. लॉगिन करा. / An account with this email already exists: please log in.');
  if (/Signups not allowed|signup.*disabled/i.test(msg)) return new Error('नवीन खाती सध्या बंद आहेत. मुख्याध्यापकांशी संपर्क साधा. / New accounts are switched off: ask the headmaster.');
  if (/Password should|weak password|password.*(characters|contain)/i.test(msg)) return new Error('पासवर्डमध्ये किमान ६ अक्षरे हवीत: लहान अक्षर (a-z), मोठे अक्षर (A-Z), अंक (0-9) व चिन्ह (उदा. @ # ! $) प्रत्येकी किमान एक. उदा. Shala@26 / Use 6+ characters with a small letter, a capital letter, a number and a symbol, e.g. Shala@26');
  if (/at least one admin/i.test(msg)) return new Error('किमान एक मुख्याध्यापक (admin) असणे आवश्यक आहे. / At least one admin is needed.');
  if (/cannot remove yourself/i.test(msg)) return new Error('तुम्ही स्वतःला काढू शकत नाही. / You cannot remove yourself.');
  if (/Email not confirmed/i.test(msg)) return new Error('हे खाते अजून पुष्टी (confirm) केलेले नाही. Supabase मध्ये Authentication → Users मध्ये हा user उघडून Confirm करा. / This account is not confirmed yet: confirm the user in Supabase → Authentication → Users.');
  if (/rate limit|too many/i.test(msg)) return new Error('खूप वेळा प्रयत्न झाले. ५ मिनिटांनी पुन्हा प्रयत्न करा. / Too many attempts, try again in 5 minutes.');
  if (/row-level security|permission denied/i.test(msg)) return new Error('ही क्रिया करण्याची परवानगी नाही. / You do not have permission to do this.');
  if (/Failed to fetch|NetworkError/i.test(msg)) return new Error('इंटरनेट जोडणी तपासा. / Check the internet connection.');
  return new Error(msg);
}

// ---------------------------------------------------------------------
//  Supabase backend
// ---------------------------------------------------------------------
async function supabaseBackend() {
  const { createClient } = window.supabase;            // staff/vendor/supabase.js (fixed version, kept with the site)
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const run = async q => {
    const { data, error } = await q;
    if (error) throw friendlyError(error);
    return data;
  };

  return {
    async currentUser() {
      const { data } = await sb.auth.getSession();
      const user = data.session?.user;
      if (!user) return null;
      const { data: staff } = await sb.from('staff').select('full_name, role').eq('user_id', user.id).maybeSingle();
      if (!staff) return { email: user.email, notStaff: true };
      return { email: user.email, name: staff.full_name, role: staff.role };
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw friendlyError(error);
    },
    async signOut() { await sb.auth.signOut(); },
    // A new account stays locked until an admin approves it (supabase/staff-approval.sql).
    async signUp(email, password, fullName) {
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { full_name: fullName } } });
      if (error) throw friendlyError(error);
      if (data.user && !data.user.identities?.length) throw friendlyError({ message: 'User already registered' });
      return { signedIn: Boolean(data.session) };
    },
    listPendingStaff: () => run(sb.rpc('pending_staff')),
    listStaffMembers: () => run(sb.rpc('list_staff')),
    approveStaff: (uid, role, name) => run(sb.rpc('approve_staff', { uid, new_role: role, name: name || null })),
    setStaffRole: (uid, role) => run(sb.rpc('set_staff_role', { uid, new_role: role })),
    removeAccount: uid => run(sb.rpc('remove_account', { uid })),

    listStudents: () => run(sb.from('students').select('*').order('grade').order('surname').order('first_name')),
    getStudent: id => run(sb.from('students').select('*').eq('id', id).single()),
    async saveStudent(student) {
      const row = clean(student);
      if (student.id) return run(sb.from('students').update(row).eq('id', student.id).select().single());
      return run(sb.from('students').insert(row).select().single());
    },
    deleteStudent: id => run(sb.from('students').delete().eq('id', id)),

    getStudentMarks: studentId => run(sb.from('marks').select('*').eq('student_id', studentId)),
    getMarks: (studentId, year, exam) =>
      run(sb.from('marks').select('*').eq('student_id', studentId).eq('academic_year', year).eq('exam', exam)),
    saveMarks: rows =>
      run(sb.from('marks').upsert(rows.map(clean), { onConflict: 'student_id,academic_year,exam,subject' })),

    // Photos live in a private bucket; the app shows them through short-lived signed links.
    async uploadPhoto(studentId, blob) {
      const path = `${studentId}.jpg`;
      const { error } = await sb.storage.from('student-photos')
        .upload(path, blob, { upsert: true, contentType: 'image/jpeg' });
      if (error) throw friendlyError(error);
      return path;
    },
    async photoUrl(path) {
      if (!path) return null;
      const { data, error } = await sb.storage.from('student-photos').createSignedUrl(path, 3600);
      return error ? null : data.signedUrl;
    },
    async deletePhoto(path) {
      if (path) await sb.storage.from('student-photos').remove([path]);
    },
    // Many photos at once (student list): one request, returns { path: url }.
    async photoUrls(paths) {
      if (!paths.length) return {};
      const { data, error } = await sb.storage.from('student-photos').createSignedUrls(paths, 3600);
      if (error) return {};
      return Object.fromEntries(data.filter(d => d.signedUrl).map(d => [d.path, d.signedUrl]));
    },

    // Attendance
    getAttendanceRange: (from, to) =>
      run(sb.from('attendance').select('student_id, date, status, note').gte('date', from).lte('date', to)),
    saveAttendance: rows =>
      run(sb.from('attendance').upsert(rows.map(clean), { onConflict: 'student_id,date' })),

    // Enquiries sent from the public website
    listEnquiries: () => run(sb.from('enquiries').select('*').order('created_at', { ascending: false })),
    setEnquiryStatus: (id, status) => run(sb.from('enquiries').update({ status }).eq('id', id)),
    deleteEnquiry: id => run(sb.from('enquiries').delete().eq('id', id)),

    // Online admission applications (sent by parents from forms/apply.html)
    listApplications: () => run(sb.from('applications').select('*').order('created_at', { ascending: false })),
    getApplication: id => run(sb.from('applications').select('*').eq('id', id).single()),
    updateApplication: (id, patch) => run(sb.from('applications').update(patch).eq('id', id)),
    deleteApplication: id => run(sb.from('applications').delete().eq('id', id)),

    // Marks for a whole academic year (result cards, reports)
    getMarksForYear: year => run(sb.from('marks').select('*').eq('academic_year', year)),

    // Student documents: private bucket "student-docs"
    listDocuments: studentId => run(sb.from('student_documents').select('*').eq('student_id', studentId).order('uploaded_at')),
    listAllDocumentTypes: () => run(sb.from('student_documents').select('student_id, doc_type')),
    async uploadDocument(studentId, docType, blob, fileName) {
      const ext = (fileName.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
      const path = `${studentId}/${crypto.randomUUID()}.${ext}`;
      const { error } = await sb.storage.from('student-docs').upload(path, blob, { contentType: blob.type });
      if (error) throw friendlyError(error);
      return run(sb.from('student_documents').insert({
        student_id: studentId, doc_type: docType, file_path: path, file_name: fileName, mime_type: blob.type, size_bytes: blob.size,
      }).select().single());
    },
    async documentUrl(doc) {
      const { data, error } = await sb.storage.from('student-docs').createSignedUrl(doc.file_path, 600);
      if (error) throw friendlyError(error);
      return data.signedUrl;
    },
    async deleteDocument(doc) {
      await run(sb.from('student_documents').delete().eq('id', doc.id));
      await sb.storage.from('student-docs').remove([doc.file_path]);
    },

    // Website gallery and downloads: public bucket "public-site"
    publicUrl: path => sb.storage.from('public-site').getPublicUrl(path).data.publicUrl,
    listGallery: () => run(sb.from('gallery').select('*').order('created_at', { ascending: false })),
    async addGalleryPhoto(blob, section, caption_mr, caption_en) {
      const path = `gallery/${crypto.randomUUID()}.jpg`;
      const { error } = await sb.storage.from('public-site').upload(path, blob, { contentType: 'image/jpeg' });
      if (error) throw friendlyError(error);
      return run(sb.from('gallery').insert({ file_path: path, section, caption_mr, caption_en }).select().single());
    },
    // A video is stored as gallery/<id>.<mp4|webm|mov>, with its cover picture next to it (see posterPath).
    async addGalleryVideo(file, poster, section, caption_mr, caption_en) {
      const path = `gallery/${crypto.randomUUID()}.${videoExt(file)}`;
      const up = await sb.storage.from('public-site').upload(posterPath(path), poster, { contentType: 'image/jpeg' });
      if (up.error) throw friendlyError(up.error);
      const { error } = await sb.storage.from('public-site').upload(path, file, { contentType: file.type || 'video/mp4' });
      if (error) { await sb.storage.from('public-site').remove([posterPath(path)]); throw friendlyError(error); }
      return run(sb.from('gallery').insert({ file_path: path, section, caption_mr, caption_en }).select().single());
    },
    updateGallery: (id, fields) => run(sb.from('gallery').update(fields).eq('id', id)),
    async deleteGallery(item) {
      await run(sb.from('gallery').delete().eq('id', item.id));
      await sb.storage.from('public-site').remove(isVideo(item.file_path) ? [item.file_path, posterPath(item.file_path)] : [item.file_path]);
    },
    // Website text edited by the admin: one row (slot 'main'); null means the website shows its built-in text.
    async getSiteContent() { return (await run(sb.from('site_content').select('data').eq('slot', 'main').maybeSingle()))?.data || null; },
    saveSiteContent: data => run(sb.from('site_content').upsert({ slot: 'main', data, updated_at: new Date().toISOString() }, { onConflict: 'slot' })),
    resetSiteContent: () => run(sb.from('site_content').delete().eq('slot', 'main')),
    listDownloads: () => run(sb.from('downloads').select('*').order('created_at', { ascending: false })),
    async addDownload(blob, fileName, title_mr, title_en) {
      const path = `downloads/${crypto.randomUUID()}.pdf`;
      const { error } = await sb.storage.from('public-site').upload(path, blob, { contentType: 'application/pdf' });
      if (error) throw friendlyError(error);
      return run(sb.from('downloads').insert({ file_path: path, file_name: fileName, title_mr, title_en }).select().single());
    },
    updateDownload: (id, fields) => run(sb.from('downloads').update(fields).eq('id', id)),
    async deleteDownload(item) {
      await run(sb.from('downloads').delete().eq('id', item.id));
      await sb.storage.from('public-site').remove([item.file_path]);
    },

    // News on the public website
    listNews: () => run(sb.from('news').select('*').order('news_date', { ascending: false }).order('created_at', { ascending: false })),
    addNews: item => run(sb.from('news').insert(item).select().single()),
    updateNews: (id, fields) => run(sb.from('news').update(fields).eq('id', id)),
    deleteNews: item => run(sb.from('news').delete().eq('id', item.id)),

    // Activity log (admin only; written by the database itself)
    listActivity: (from = 0, count = 100) =>
      run(sb.from('activity_log').select('*').order('at', { ascending: false }).range(from, from + count - 1)),
  };
}

// ---------------------------------------------------------------------
//  Demo backend (localStorage) — for trying the app without an account
// ---------------------------------------------------------------------
function demoBackend() {
  const load = key => JSON.parse(localStorage.getItem(key) || '[]');
  const store = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const KEY_S = 'demo_students', KEY_M = 'demo_marks', KEY_A = 'demo_attendance', KEY_E = 'demo_enquiries', KEY_U = 'demo_user';

  if (!localStorage.getItem(KEY_S)) {
    store(KEY_S, [{
      id: crypto.randomUUID(), gr_no: 'नमुना-1', admission_date: '2026-06-15', grade: 3, roll_no: '1',
      status: 'active', surname: 'नमुना', first_name: 'विद्यार्थी', father_name: 'पालक', mother_name: 'आई',
      name_en: 'Sample Student', gender: 'M', dob: '2018-01-01', nationality: 'भारतीय', mother_tongue: 'मराठी',
      parent_mobile: '9000000000', village: 'अंजनगाव (खे)', taluka: 'माढा', district: 'सोलापूर',
      hostel_resident: true, created_at: new Date().toISOString(),
    }]);
  }

  const sortKey = s => `${s.grade}`.padStart(2, '0') + (s.surname || '') + (s.first_name || '');
  const KEY_D = 'demo_documents', KEY_G = 'demo_gallery', KEY_DL = 'demo_downloads', KEY_LOG = 'demo_activity';
  const toDataUrl = blob => new Promise((resolve, reject) => {
    const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsDataURL(blob);
  });
  // Browser storage is small (about 5 MB in all), so the demo refuses big files.
  const demoSize = blob => {
    if (blob.size > 1.5 * 1024 * 1024) throw new Error('डेमो मोडमध्ये १.५ MB पेक्षा मोठी फाइल ठेवता येत नाही. / Demo mode keeps files up to 1.5 MB only.');
  };
  const keep = (key, value) => {
    try { localStorage.setItem(key, value); }
    catch { throw new Error('ब्राउझरमधील जागा संपली (डेमो मोड). / Browser storage is full (demo mode).'); }
  };
  const studentLabel = id => {
    const s = load(KEY_S).find(x => x.id === id);
    return s ? `${[s.surname, s.first_name, s.father_name].filter(Boolean).join(' ')} (GR ${s.gr_no})` : '';
  };
  const log = (action, entity, entity_id, student_id, summary, changed = null) => {
    const u = JSON.parse(localStorage.getItem(KEY_U) || 'null');
    const all = load(KEY_LOG);
    all.push({ id: all.length + 1, at: new Date().toISOString(), user_name: u?.name || u?.email, action, entity, entity_id, student_id, summary, changed });
    store(KEY_LOG, all.slice(-2000));
  };

  return {
    async currentUser() {
      const u = JSON.parse(localStorage.getItem(KEY_U) || 'null');
      return u && { ...u, role: 'admin' };
    },
    async signIn(email) {
      localStorage.setItem(KEY_U, JSON.stringify({ email, name: email.split('@')[0] || 'Demo' }));
    },
    async signOut() { localStorage.removeItem(KEY_U); },
    // Demo mode: a sign-up waits in this browser until approved on the Staff page.
    async signUp(email, password, fullName) {
      const p = load('demo_pending');
      p.push({ user_id: crypto.randomUUID(), email, full_name: fullName, created_at: new Date().toISOString() });
      store('demo_pending', p);
      return { signedIn: false };
    },
    async listPendingStaff() { return load('demo_pending'); },
    async listStaffMembers() {
      const u = JSON.parse(localStorage.getItem(KEY_U) || 'null');
      return [...(u ? [{ user_id: 'me', email: u.email, full_name: u.name, role: 'admin' }] : []), ...load('demo_staff')];
    },
    async approveStaff(uid, role, name) {
      const p = load('demo_pending'), a = p.find(x => x.user_id === uid);
      store('demo_pending', p.filter(x => x.user_id !== uid));
      store('demo_staff', [...load('demo_staff'), { ...a, full_name: name || a.full_name, role }]);
    },
    async setStaffRole(uid, role) { store('demo_staff', load('demo_staff').map(s => s.user_id === uid ? { ...s, role } : s)); },
    async removeAccount(uid) {
      if (uid === 'me') throw friendlyError({ message: 'cannot remove yourself' });
      store('demo_pending', load('demo_pending').filter(x => x.user_id !== uid));
      store('demo_staff', load('demo_staff').filter(x => x.user_id !== uid));
    },

    async listStudents() { return load(KEY_S).sort((a, b) => sortKey(a).localeCompare(sortKey(b))); },
    async getStudent(id) {
      const s = load(KEY_S).find(x => x.id === id);
      if (!s) throw new Error('विद्यार्थी सापडला नाही. / Student not found.');
      return s;
    },
    async saveStudent(student) {
      const all = load(KEY_S);
      if (all.some(x => x.gr_no === student.gr_no && x.id !== student.id)) {
        throw friendlyError({ code: '23505' });
      }
      if (student.lc_no && all.some(x => x.lc_no === student.lc_no && x.id !== student.id)) {
        throw friendlyError({ code: '23505', message: 'students_lc_no_key' });
      }
      const now = new Date().toISOString();
      let saved;
      let changed = null;
      if (student.id) {
        const i = all.findIndex(x => x.id === student.id);
        const before = all[i];
        saved = all[i] = { ...all[i], ...clean(student), id: student.id, updated_at: now };
        changed = Object.keys(saved).filter(k => k !== 'updated_at' && JSON.stringify(saved[k] ?? null) !== JSON.stringify(before[k] ?? null)).sort();
      } else {
        saved = { ...clean(student), id: crypto.randomUUID(), created_at: now, updated_at: now };
        all.push(saved);
      }
      store(KEY_S, all);
      if (!changed || changed.length) log(student.id ? 'update' : 'insert', 'students', saved.id, saved.id, studentLabel(saved.id), changed);
      return saved;
    },
    async deleteStudent(id) {
      log('delete', 'students', id, id, studentLabel(id));
      store(KEY_D, load(KEY_D).filter(d => d.student_id !== id));
      store(KEY_S, load(KEY_S).filter(x => x.id !== id));
      store(KEY_M, load(KEY_M).filter(m => m.student_id !== id));
      store(KEY_A, load(KEY_A).filter(a => a.student_id !== id));
    },

    async getStudentMarks(studentId) { return load(KEY_M).filter(m => m.student_id === studentId); },
    async getMarks(studentId, year, exam) {
      return load(KEY_M).filter(m => m.student_id === studentId && m.academic_year === year && m.exam === exam);
    },
    async uploadPhoto(studentId, blob) {
      const dataUrl = await new Promise((resolve, reject) => {
        const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsDataURL(blob);
      });
      localStorage.setItem('demo_photo_' + studentId, dataUrl);
      return 'demo:' + studentId;
    },
    async photoUrl(path) {
      return path ? localStorage.getItem('demo_photo_' + path.replace('demo:', '')) : null;
    },
    async deletePhoto(path) {
      if (path) localStorage.removeItem('demo_photo_' + path.replace('demo:', ''));
    },
    async photoUrls(paths) {
      return Object.fromEntries(paths.map(p => [p, localStorage.getItem('demo_photo_' + p.replace('demo:', ''))]).filter(([, u]) => u));
    },

    async getAttendanceRange(from, to) {
      return load(KEY_A).filter(a => a.date >= from && a.date <= to);
    },
    async saveAttendance(rows) {
      const all = load(KEY_A);
      for (const r of rows) {
        const i = all.findIndex(a => a.student_id === r.student_id && a.date === r.date);
        if (i >= 0) all[i] = { ...all[i], ...r }; else all.push(r);
      }
      store(KEY_A, all);
    },

    async listEnquiries() {
      return load(KEY_E).sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async setEnquiryStatus(id, status) {
      store(KEY_E, load(KEY_E).map(e => e.id === id ? { ...e, status } : e));
    },
    async deleteEnquiry(id) {
      store(KEY_E, load(KEY_E).filter(e => e.id !== id));
    },

    async listApplications() {
      return load('demo_applications').sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async getApplication(id) {
      const a = load('demo_applications').find(x => x.id === id);
      if (!a) throw new Error('अर्ज सापडला नाही. / Application not found.');
      return a;
    },
    async updateApplication(id, patch) {
      store('demo_applications', load('demo_applications').map(a => a.id === id ? { ...a, ...patch } : a));
    },
    async deleteApplication(id) {
      store('demo_applications', load('demo_applications').filter(a => a.id !== id));
    },


    async getMarksForYear(year) { return load(KEY_M).filter(m => m.academic_year === year); },

    async listDocuments(studentId) { return load(KEY_D).filter(d => d.student_id === studentId); },
    async listAllDocumentTypes() { return load(KEY_D).map(({ student_id, doc_type }) => ({ student_id, doc_type })); },
    async uploadDocument(studentId, docType, blob, fileName) {
      demoSize(blob);
      const doc = { id: crypto.randomUUID(), student_id: studentId, doc_type: docType, file_path: 'demo', file_name: fileName,
        mime_type: blob.type, size_bytes: blob.size, uploaded_at: new Date().toISOString() };
      keep('demo_file_' + doc.id, await toDataUrl(blob));
      store(KEY_D, [...load(KEY_D), doc]);
      log('insert', 'student_documents', doc.id, studentId, `${studentLabel(studentId)} — ${docType} — ${fileName}`);
      return doc;
    },
    async documentUrl(doc) {
      const blob = await (await fetch(localStorage.getItem('demo_file_' + doc.id))).blob();
      return URL.createObjectURL(blob);
    },
    async deleteDocument(doc) {
      store(KEY_D, load(KEY_D).filter(d => d.id !== doc.id));
      localStorage.removeItem('demo_file_' + doc.id);
      log('delete', 'student_documents', doc.id, doc.student_id, `${studentLabel(doc.student_id)} — ${doc.doc_type} — ${doc.file_name}`);
    },

    publicUrl: path => localStorage.getItem('demo_file_' + path) || '',
    async listGallery() { return load(KEY_G).sort((a, b) => b.created_at.localeCompare(a.created_at)); },
    async addGalleryPhoto(blob, section, caption_mr, caption_en) {
      demoSize(blob);
      const item = { id: crypto.randomUUID(), created_at: new Date().toISOString(), section, caption_mr, caption_en, published: true };
      item.file_path = item.id;
      keep('demo_file_' + item.id, await toDataUrl(blob));
      store(KEY_G, [...load(KEY_G), item]);
      log('insert', 'gallery', item.id, null, caption_mr || caption_en || 'फोटो');
      return item;
    },
    async addGalleryVideo(file, poster, section, caption_mr, caption_en) {
      demoSize(file);
      const item = { id: crypto.randomUUID(), created_at: new Date().toISOString(), section, caption_mr, caption_en, published: true };
      item.file_path = `${item.id}.${videoExt(file)}`;
      keep('demo_file_' + item.file_path, await toDataUrl(file));
      keep('demo_file_' + posterPath(item.file_path), await toDataUrl(poster));
      store(KEY_G, [...load(KEY_G), item]);
      log('insert', 'gallery', item.id, null, caption_mr || caption_en || 'व्हिडिओ');
      return item;
    },
    async updateGallery(id, fields) {
      store(KEY_G, load(KEY_G).map(g => g.id === id ? { ...g, ...fields } : g));
      const g = load(KEY_G).find(x => x.id === id);
      log('update', 'gallery', id, null, g?.caption_mr || 'फोटो', Object.keys(fields));
    },
    async deleteGallery(item) {
      store(KEY_G, load(KEY_G).filter(g => g.id !== item.id));
      localStorage.removeItem('demo_file_' + item.file_path);
      if (isVideo(item.file_path)) localStorage.removeItem('demo_file_' + posterPath(item.file_path));
      log('delete', 'gallery', item.id, null, item.caption_mr || 'फोटो');
    },
    async getSiteContent() { return JSON.parse(localStorage.getItem('demo_site_content') || 'null'); },
    async saveSiteContent(data) { keep('demo_site_content', JSON.stringify(data)); log('update', 'site_content', null, null, 'वेबसाइट मजकूर'); },
    async resetSiteContent() { localStorage.removeItem('demo_site_content'); log('delete', 'site_content', null, null, 'वेबसाइट मजकूर'); },
    async listDownloads() { return load(KEY_DL).sort((a, b) => b.created_at.localeCompare(a.created_at)); },
    async addDownload(blob, fileName, title_mr, title_en) {
      demoSize(blob);
      const item = { id: crypto.randomUUID(), created_at: new Date().toISOString(), file_name: fileName, title_mr, title_en, published: true };
      item.file_path = item.id;
      keep('demo_file_' + item.id, await toDataUrl(blob));
      store(KEY_DL, [...load(KEY_DL), item]);
      log('insert', 'downloads', item.id, null, title_mr);
      return item;
    },
    async updateDownload(id, fields) {
      store(KEY_DL, load(KEY_DL).map(d => d.id === id ? { ...d, ...fields } : d));
      log('update', 'downloads', id, null, load(KEY_DL).find(x => x.id === id)?.title_mr, Object.keys(fields));
    },
    async deleteDownload(item) {
      store(KEY_DL, load(KEY_DL).filter(d => d.id !== item.id));
      localStorage.removeItem('demo_file_' + item.file_path);
      log('delete', 'downloads', item.id, null, item.title_mr);
    },

    async listNews() {
      return load('demo_news').sort((a, b) => b.news_date.localeCompare(a.news_date) || b.created_at.localeCompare(a.created_at));
    },
    async addNews(item) {
      const n = { id: crypto.randomUUID(), created_at: new Date().toISOString(), published: true, ...item };
      store('demo_news', [...load('demo_news'), n]); log('insert', 'news', n.id, null, n.title_mr); return n;
    },
    async updateNews(id, fields) {
      store('demo_news', load('demo_news').map(n => n.id === id ? { ...n, ...fields } : n));
      log('update', 'news', id, null, load('demo_news').find(n => n.id === id)?.title_mr, Object.keys(fields));
    },
    async deleteNews(item) { store('demo_news', load('demo_news').filter(n => n.id !== item.id)); log('delete', 'news', item.id, null, item.title_mr); },

    async listActivity(from = 0, count = 100) { return load(KEY_LOG).reverse().slice(from, from + count); },
    async saveMarks(rows) {
      const all = load(KEY_M);
      for (const r of rows) {
        const i = all.findIndex(m => m.student_id === r.student_id && m.academic_year === r.academic_year
          && m.exam === r.exam && m.subject === r.subject);
        const before = i >= 0 ? all[i].marks_obtained : undefined;
        if (i >= 0) all[i] = { ...all[i], ...r }; else all.push({ ...r, id: crypto.randomUUID() });
        if (before === undefined || before !== r.marks_obtained) {
          log(i >= 0 ? 'update' : 'insert', 'marks', null, r.student_id,
            `${studentLabel(r.student_id)} — ${r.exam} — ${r.subject}: ${before !== undefined ? `${before ?? ''} → ` : ''}${r.marks_obtained ?? ''}`,
            i >= 0 ? ['marks_obtained'] : null);
        }
      }
      store(KEY_M, all);
    },
  };
}

export const db = DEMO ? demoBackend() : await supabaseBackend();
