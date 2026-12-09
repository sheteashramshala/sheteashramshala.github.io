// =====================================================================
//  Staff area settings
// =====================================================================

// 1) Supabase keys: Dashboard → Project Settings → API.
//    The "anon public" key is safe to put here: the database only lets
//    logged-in staff see data (see supabase/schema.sql).
//    While these still say YOUR_..., the staff area runs in DEMO MODE:
//    data is kept only in this browser, and any email/password works.
export const SUPABASE_URL = 'https://myqzislprzouywpavdth.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_DpyZIwF2cLQsIA5KWafPpg_UoWNnEVl';   // public key: safe in the website

// 2) Letterhead details printed on the admission form.
export const SCHOOL = {
  name: 'कै. सौ. शकुंतलाबाई शेटे प्राथमिक आश्रमशाळा, अंजनगाव (खे)',
  place: 'ता. माढा, जि. सोलापूर',   // the name above already ends with अंजनगाव (खे)
  sanstha: 'श्री नंदिकेश्वर बहुउद्देशिय ग्रामीण विकास संस्था संचालित',
  approval: 'शासन मान्यता आदेश क्र. विभशा-११९७/प्र.क्र.१८२/मावक-६, दि. १९ मे १९९९',
  udise: '27300401006',
  email: 'sspasanjangaon@gmail.com',
  mobile: '9423333001',
};

// 3) Exams and their default maximum marks. Change to match the school.
export const EXAMS = [
  { name: 'घटक चाचणी १', max: 20 },
  { name: 'प्रथम सत्र परीक्षा', max: 50 },
  { name: 'घटक चाचणी २', max: 20 },
  { name: 'द्वितीय सत्र परीक्षा', max: 50 },
];

// 4) Subjects per grade (Maharashtra State Board, Marathi medium).
//    Check this list with the school and edit as needed.
const COMMON = ['कला', 'कार्यानुभव', 'आरोग्य व शारीरिक शिक्षण'];
export const SUBJECTS = {
  1: ['मराठी', 'इंग्रजी', 'गणित', ...COMMON],
  2: ['मराठी', 'इंग्रजी', 'गणित', ...COMMON],
  3: ['मराठी', 'इंग्रजी', 'गणित', 'परिसर अभ्यास', ...COMMON],
  4: ['मराठी', 'इंग्रजी', 'गणित', 'परिसर अभ्यास', ...COMMON],
  5: ['मराठी', 'इंग्रजी', 'हिंदी', 'गणित', 'परिसर अभ्यास भाग १', 'परिसर अभ्यास भाग २', ...COMMON],
  6: ['मराठी', 'इंग्रजी', 'हिंदी', 'गणित', 'सामान्य विज्ञान', 'इतिहास व नागरिकशास्त्र', 'भूगोल', ...COMMON],
  7: ['मराठी', 'इंग्रजी', 'हिंदी', 'गणित', 'सामान्य विज्ञान', 'इतिहास व नागरिकशास्त्र', 'भूगोल', ...COMMON],
};

// 5) Documents kept for each student. "required: true" ones are listed in the
//    "missing documents" report when a student does not have them yet.
export const DOC_TYPES = [
  { name: 'जन्म दाखला / Birth certificate', required: true },
  { name: 'आधार कार्ड / Aadhaar card', required: true },
  { name: 'जातीचा दाखला / Caste certificate', required: true },
  { name: 'मागील शाळेचा दाखला (LC) / Previous LC', required: false },
  { name: 'उत्पन्नाचा दाखला / Income certificate', required: false },
  { name: 'रेशन कार्ड / Ration card', required: false },
  { name: 'बँक पासबुक / Bank passbook', required: false },
  { name: 'वैद्यकीय प्रमाणपत्र / Medical certificate', required: false },
  { name: 'इतर / Other', required: false },
];

// 6) Grade bands printed on the result card (प्रगती पत्रक).
export const GRADE_BANDS = [
  { min: 91, grade: 'A1', remark: 'उत्कृष्ट' },
  { min: 81, grade: 'A2', remark: 'अतिशय चांगले' },
  { min: 71, grade: 'B1', remark: 'चांगले' },
  { min: 61, grade: 'B2', remark: 'चांगले' },
  { min: 51, grade: 'C1', remark: 'समाधानकारक' },
  { min: 41, grade: 'C2', remark: 'समाधानकारक' },
  { min: 33, grade: 'D', remark: 'अधिक प्रयत्न आवश्यक' },
  { min: 21, grade: 'E1', remark: 'विशेष मार्गदर्शन आवश्यक' },
  { min: 0, grade: 'E2', remark: 'विशेष मार्गदर्शन आवश्यक' },
];

// 7) Photo sections on the public website. Each box on the website shows the
//    photos of one section. "key" must not change once photos are uploaded.
export const GALLERY_SECTIONS = [
  { key: 'building', mr: 'शाळेची इमारत', en: 'School building' },
  { key: 'classrooms', mr: 'वर्ग', en: 'Classrooms' },
  { key: 'hostel', mr: 'वसतिगृह', en: 'Hostel' },
  { key: 'dining', mr: 'भोजनगृह', en: 'Dining hall' },
  { key: 'activities', mr: 'खेळ व उपक्रम', en: 'Sports & activities' },
];

// Videos in the website gallery. Files are stored as gallery/<id>.mp4 (or .webm/.mov),
// with a cover picture saved next to them as gallery/<id>-poster.jpg.
export const VIDEO_MAX_MB = 50;   // Supabase's free plan accepts files up to 50 MB
export const isVideo = path => /\.(mp4|webm|mov)$/i.test(path || '');
export const posterPath = path => path.replace(/\.(mp4|webm|mov)$/i, '-poster.jpg');
export const videoExt = file => ({ 'video/webm': 'webm', 'video/quicktime': 'mov' })[file.type] || 'mp4';
