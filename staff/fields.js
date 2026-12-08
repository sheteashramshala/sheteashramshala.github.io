// The admission form, defined once. Used by the entry form, the student
// page, the printed form and the CSV export. To add a field: add it here
// AND as a column in supabase/schema.sql.

export const CATEGORIES = [
  ['VJ-A', 'विमुक्त जाती (अ) / VJ-A'],
  ['NT-B', 'भटक्या जमाती (ब) / NT-B'],
  ['NT-C', 'भटक्या जमाती (क) / NT-C'],
  ['NT-D', 'भटक्या जमाती (ड) / NT-D'],
  ['SBC', 'विशेष मागास प्रवर्ग / SBC'],
  ['OBC', 'इतर मागास वर्ग / OBC'],
  ['SC', 'अनुसूचित जाती / SC'],
  ['ST', 'अनुसूचित जमाती / ST'],
  ['OPEN', 'खुला / Open'],
];

const GRADES = [['1', '१ ली'], ['2', '२ री'], ['3', '३ री'], ['4', '४ थी'], ['5', '५ वी'], ['6', '६ वी'], ['7', '७ वी']];
const BLOOD = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map(b => [b, b]);

// type: text | date | number | select | textarea | checkbox | tel | aadhaar | photo
// editOnly: shown only when editing an existing student
export const SECTIONS = [
  { title: 'प्रवेश माहिती', en: 'Admission', fields: [
    { key: 'gr_no', mr: 'जनरल रजिस्टर क्रमांक', en: 'GR no.', required: true },
    { key: 'admission_date', mr: 'प्रवेश दिनांक', en: 'Admission date', type: 'date', required: true },
    { key: 'grade', mr: 'इयत्ता', en: 'Grade', type: 'select', options: GRADES, required: true },
    { key: 'roll_no', mr: 'हजेरी क्रमांक', en: 'Roll no.' },
    { key: 'photo_path', mr: 'विद्यार्थ्याचा फोटो', en: 'Student photo', type: 'photo' },
    { key: 'status', mr: 'स्थिती', en: 'Status', type: 'select', editOnly: true,
      options: [['active', 'शिकत आहे / Studying'], ['left', 'शाळा सोडली / Left']] },
  ]},
  { title: 'विद्यार्थ्याची माहिती', en: 'Student', fields: [
    { key: 'surname', mr: 'आडनाव', en: 'Surname', required: true },
    { key: 'first_name', mr: 'विद्यार्थ्याचे नाव', en: 'First name', required: true },
    { key: 'father_name', mr: 'वडिलांचे नाव', en: 'Father’s name' },
    { key: 'mother_name', mr: 'आईचे नाव', en: 'Mother’s name' },
    { key: 'name_en', mr: 'पूर्ण नाव (इंग्रजीत)', en: 'Full name in English' },
    { key: 'gender', mr: 'लिंग', en: 'Gender', type: 'select', required: true,
      options: [['M', 'मुलगा / Boy'], ['F', 'मुलगी / Girl']] },
    { key: 'dob', mr: 'जन्म दिनांक', en: 'Date of birth', type: 'date', required: true },
    { key: 'birth_place', mr: 'जन्म ठिकाण', en: 'Place of birth' },
    { key: 'mother_tongue', mr: 'मातृभाषा', en: 'Mother tongue', default: 'मराठी' },
    { key: 'nationality', mr: 'राष्ट्रीयत्व', en: 'Nationality', default: 'भारतीय' },
  ]},
  { title: 'शासकीय माहिती', en: 'Official details', fields: [
    { key: 'religion', mr: 'धर्म', en: 'Religion' },
    { key: 'caste', mr: 'जात', en: 'Caste' },
    { key: 'sub_caste', mr: 'पोटजात', en: 'Sub-caste' },
    { key: 'category', mr: 'प्रवर्ग', en: 'Category', type: 'select', options: CATEGORIES },
    { key: 'caste_cert_no', mr: 'जातीचा दाखला क्रमांक', en: 'Caste certificate no.' },
    { key: 'aadhaar', mr: 'आधार क्रमांक', en: 'Aadhaar no.', type: 'aadhaar' },
    { key: 'saral_id', mr: 'सरल / स्टुडंट आयडी', en: 'Saral student ID' },
    { key: 'apaar_id', mr: 'अपार आयडी', en: 'APAAR ID' },
  ]},
  { title: 'पूर्वीची शाळा', en: 'Previous school', fields: [
    { key: 'previous_school', mr: 'पूर्वीच्या शाळेचे नाव', en: 'Previous school' },
    { key: 'previous_grade', mr: 'पूर्वीची इयत्ता', en: 'Previous grade' },
    { key: 'previous_lc_no', mr: 'शाळा सोडल्याचा दाखला क्र.', en: 'Leaving certificate no.' },
  ]},
  { title: 'पालक व पत्ता', en: 'Parents & address', fields: [
    { key: 'parent_occupation', mr: 'पालकांचा व्यवसाय', en: 'Parent’s occupation' },
    { key: 'annual_income', mr: 'वार्षिक उत्पन्न (₹)', en: 'Annual income (₹)', type: 'number' },
    { key: 'guardian_name', mr: 'पालकाचे नाव (आई-वडील नसल्यास)', en: 'Guardian’s name (if not parent)' },
    { key: 'guardian_relation', mr: 'पालकाचे नाते', en: 'Relation' },
    { key: 'parent_mobile', mr: 'पालकांचा मोबाईल', en: 'Parent’s mobile', type: 'tel', required: true },
    { key: 'alt_mobile', mr: 'दुसरा मोबाईल', en: 'Other mobile', type: 'tel' },
    { key: 'address', mr: 'पत्ता', en: 'Address', type: 'textarea' },
    { key: 'village', mr: 'गाव', en: 'Village' },
    { key: 'taluka', mr: 'तालुका', en: 'Taluka' },
    { key: 'district', mr: 'जिल्हा', en: 'District' },
  ]},
  { title: 'वसतिगृह व आरोग्य', en: 'Hostel & health', fields: [
    { key: 'hostel_resident', mr: 'वसतिगृहात राहतो/राहते', en: 'Lives in hostel', type: 'checkbox', default: true },
    { key: 'hostel_join_date', mr: 'वसतिगृह प्रवेश दिनांक', en: 'Hostel joining date', type: 'date' },
    { key: 'room_no', mr: 'खोली क्रमांक', en: 'Room no.' },
    { key: 'local_guardian_name', mr: 'स्थानिक पालकाचे नाव', en: 'Local guardian' },
    { key: 'local_guardian_mobile', mr: 'स्थानिक पालकाचा मोबाईल', en: 'Local guardian’s mobile', type: 'tel' },
    { key: 'blood_group', mr: 'रक्तगट', en: 'Blood group', type: 'select', options: BLOOD },
    { key: 'health_notes', mr: 'आरोग्यविषयक नोंद', en: 'Health notes', type: 'textarea' },
  ]},
  { title: 'शाळा सोडल्यास', en: 'If the student leaves', editOnly: true, fields: [
    { key: 'leaving_date', mr: 'शाळा सोडल्याचा दिनांक', en: 'Leaving date', type: 'date' },
    { key: 'leaving_reason', mr: 'शाळा सोडण्याचे कारण', en: 'Reason', type: 'textarea' },
    { key: 'lc_no', mr: 'शाळा सोडल्याचा दाखला क्रमांक', en: 'Leaving certificate no.' },
    { key: 'lc_issue_date', mr: 'दाखला दिल्याचा दिनांक', en: 'Certificate issue date', type: 'date' },
    { key: 'progress', mr: 'अभ्यासातील प्रगती', en: 'Progress' },
    { key: 'conduct', mr: 'वर्तणूक', en: 'Conduct' },
    { key: 'lc_remarks', mr: 'शेरा', en: 'Remarks', type: 'textarea' },
  ]},
];

export const ALL_FIELDS = SECTIONS.flatMap(s => s.fields);

// Online admission form (forms/apply.html): fields only the school fills in are left out.
export const APPLY_SKIP = ['gr_no', 'admission_date', 'roll_no', 'photo_path', 'status', 'hostel_join_date', 'room_no'];
export const APPLY_SECTIONS = SECTIONS
  .filter(sec => !sec.editOnly)
  .map(sec => ({ ...sec, fields: sec.fields.filter(f => !APPLY_SKIP.includes(f.key) && !f.editOnly)
    .map(f => f.key === 'grade' ? { ...f, mr: 'प्रवेश हवी ती इयत्ता', en: 'Grade applying for' } : f) }))
  .filter(sec => sec.fields.length);
