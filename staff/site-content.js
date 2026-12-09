// Text on the public website that the admin can change (staff area → वेबसाइट मजकूर).
// SITE_SCHEMA describes the editor; SITE_DEFAULTS is the text the website shows until the admin saves changes.
// A field is two-language ({ mr, en }) unless t says otherwise:
//   t: 'text'  one value for both languages (numbers, email)      long: true  a bigger box
//   t: 'list'  rows that can be added, removed and moved; `item` lists the fields of one row
//   t: 'select' a choice from `options`

export const ICONS = [
  ['book', 'पुस्तक / Book'], ['bed', 'पलंग / Bed'], ['bowl', 'भोजन / Meal'], ['heart', 'आरोग्य / Health'],
  ['school', 'शाळा / School'], ['board', 'फळा / Board'], ['ball', 'खेळ / Sports'], ['home', 'घर / Home'],
  ['lotus', 'कमळ / Lotus'], ['check', 'बरोबर / Tick'],
];

export const SITE_SCHEMA = [
  { id: 'header', mr: 'सर्वात वरचा पट्टा', en: 'Top bar', fields: [
    { k: 'brand', mr: 'शाळेचे छोटे नाव', en: 'Short school name' },
    { k: 'place', mr: 'गाव व पत्ता (छोटा)', en: 'Place (short)' },
  ] },
  { id: 'hero', mr: 'मुख्य भाग (मोठ्या फोटोशेजारी)', en: 'Main section next to the big photo', fields: [
    { k: 'eyebrow', mr: 'नावावरील छोटी ओळ', en: 'Small line above the name' },
    { k: 'title', mr: 'शाळेचे नाव (पहिला भाग)', en: 'School name (first part)' },
    { k: 'title_em', mr: 'शाळेचे नाव (रंगीत दुसरा भाग)', en: 'School name (coloured second part)' },
    { k: 'lead', mr: 'नावाखालील वाक्य', en: 'Sentence under the name', long: true },
    { k: 'facts', t: 'list', mr: 'मुख्य माहिती (मोठा शब्द + छोटी ओळ)', en: 'Key facts (big word + small line)', add: 'माहिती जोडा / Add fact', item: [
      { k: 'big', mr: 'मोठा शब्द', en: 'Big word' },
      { k: 'small', mr: 'छोटी ओळ', en: 'Small line' },
    ] },
  ] },
  { id: 'about', mr: 'आमच्याबद्दल', en: 'About', fields: [
    { k: 'intro', mr: 'शाळेची ओळख', en: 'About the school', long: true },
    { k: 'features', t: 'list', mr: 'वैशिष्ट्ये', en: 'Highlights', add: 'वैशिष्ट्य जोडा / Add highlight', item: [
      { k: 'icon', t: 'select', mr: 'चिन्ह', en: 'Icon', options: ICONS },
      { k: 'text', mr: 'मजकूर', en: 'Text' },
    ] },
  ] },
  { id: 'dates', mr: 'महत्त्वाच्या तारखा (सूचना विभागात)', en: 'Important dates (in Notices)', fields: [
    { k: 'items', t: 'list', mr: 'तारखा', en: 'Dates', add: 'तारीख जोडा / Add date', item: [
      { k: 'day', t: 'text', mr: 'दिवस (अंक)', en: 'Day (number)' },
      { k: 'month', mr: 'महिना व वर्ष', en: 'Month and year' },
      { k: 'title', mr: 'काय आहे', en: 'What happens' },
    ] },
  ] },
  { id: 'admissions', mr: 'प्रवेश', en: 'Admissions', fields: [
    { k: 'steps', t: 'list', mr: 'प्रवेशाच्या पायऱ्या', en: 'Admission steps', add: 'पायरी जोडा / Add step', item: [
      { k: 'text', mr: 'पायरी', en: 'Step' },
    ] },
    { k: 'docs', t: 'list', mr: 'आवश्यक कागदपत्रे', en: 'Documents needed', add: 'कागदपत्र जोडा / Add document', item: [
      { k: 'text', mr: 'कागदपत्र', en: 'Document' },
    ] },
    { k: 'note', mr: 'कागदपत्रांखालील टीप', en: 'Note under the documents' },
  ] },
  { id: 'trust', mr: 'संस्था', en: 'The trust', fields: [
    { k: 'name', mr: 'संस्थेचे नाव', en: 'Name of the trust' },
    { k: 'facts', t: 'list', mr: 'संस्थेची माहिती', en: 'Details', add: 'माहिती जोडा / Add detail', item: [
      { k: 'label', mr: 'शीर्षक', en: 'Label' },
      { k: 'value', mr: 'माहिती', en: 'Detail', long: true },
    ] },
    { k: 'people', t: 'list', mr: 'पदाधिकारी', en: 'Office-bearers', add: 'पदाधिकारी जोडा / Add person', item: [
      { k: 'name', mr: 'नाव', en: 'Name' },
      { k: 'role', mr: 'पद', en: 'Post' },
    ] },
  ] },
  { id: 'contact', mr: 'संपर्क', en: 'Contact', fields: [
    { k: 'address', mr: 'शाळेचा पत्ता', en: 'School address', long: true },
    { k: 'items', t: 'list', mr: 'फोन व ईमेल', en: 'Phone numbers and email', add: 'फोन / ईमेल जोडा / Add phone or email', item: [
      { k: 'kind', t: 'select', mr: 'प्रकार', en: 'Type', options: [['phone', 'फोन / Phone'], ['email', 'ईमेल / Email']] },
      { k: 'label', mr: 'शीर्षक (उदा. मोबाईल)', en: 'Label (e.g. Mobile)' },
      { k: 'value', t: 'text', mr: 'नंबर किंवा ईमेल', en: 'Number or email' },
      { k: 'note', mr: 'खालील छोटी ओळ (ऐच्छिक)', en: 'Small line below (optional)' },
    ] },
  ] },
  { id: 'footer', mr: 'तळटीप (पानाच्या शेवटी)', en: 'Footer (bottom of the page)', fields: [
    { k: 'name', mr: 'शाळेचे नाव', en: 'School name' },
    { k: 'line', mr: 'नावाखालील ओळ', en: 'Line under the name' },
    { k: 'runby', mr: 'संचालक संस्था ओळ', en: 'Run-by line' },
  ] },
];

const b = (mr, en) => ({ mr, en });

export const SITE_DEFAULTS = {
  header: {
    brand: b('शकुंतलाबाई शेटे आश्रमशाळा', 'Shakuntalabai Shete Ashram School'),
    place: b('अंजनगाव (खे), ता. माढा, जि. सोलापूर', 'Anjangaon (Khe), Madha, Solapur'),
  },
  hero: {
    eyebrow: b('निवासी आश्रमशाळा · स्थापना १९९९', 'Residential ashram school · since 1999'),
    title: b('कै. सौ. शकुंतलाबाई शेटे', 'Late Sau. Shakuntalabai Shete'),
    title_em: b('प्राथमिक आश्रमशाळा', 'Primary Ashram School'),
    lead: b('इयत्ता १ ली ते ७ वी. अंजनगाव (खे) येथे मुले व मुली शिकतात, राहतात आणि घडतात.', 'Grades 1 to 7. At Anjangaon (Khe), boys and girls study, live and grow.'),
    facts: [
      { big: b('1999', '1999'), small: b('स्थापना', 'Founded') },
      { big: b('१ ली – ७ वी', 'Grades 1–7'), small: b('प्राथमिक व उच्च प्राथमिक', 'Primary & upper primary') },
      { big: b('निवासी', 'Residential'), small: b('मुले व मुलींसाठी वसतिगृह', 'Hostel for boys & girls') },
      { big: b('मराठी', 'Marathi'), small: b('माध्यम', 'medium') },
      { big: b('VJNT', 'VJNT'), small: b('खाजगी अनुदानित', 'Private aided') },
    ],
  },
  about: {
    intro: b('जून १९९९ पासून अंजनगाव (खे), ता. माढा, जि. सोलापूर येथे विमुक्त जाती व भटक्या जमाती (VJNT) मुला-मुलींसाठी खाजगी अनुदानित निवासी आश्रमशाळा. श्री नंदिकेश्वर बहुउद्देशिय ग्रामीण विकास संस्था यांच्यामार्फत चालवली जाते.',
      'Since June 1999 at Anjangaon (Khe), Taluka Madha, District Solapur: a government-aided residential school for Vimukta Jati and Nomadic Tribes (VJNT) children, run by Shri Nandikeshwar Multipurpose Rural Development Organisation'),
    features: [
      { icon: 'book', text: b('इयत्ता १ ली ते ७ वी, मराठी माध्यम', 'Grades 1 to 7, Marathi medium') },
      { icon: 'bed', text: b('मुले व मुलींसाठी सुरक्षित वसतिगृह', 'A safe hostel for boys and girls') },
      { icon: 'bowl', text: b('दररोज पौष्टिक भोजन', 'Nutritious meals every day') },
      { icon: 'heart', text: b('नियमित आरोग्य तपासणी', 'Regular health check-ups') },
    ],
  },
  dates: {
    items: [
      { day: '15', month: b('जून २०२६', 'June 2026'), title: b('शैक्षणिक वर्ष २०२६–२७ सुरू', 'Academic year 2026–27 begins') },
      { day: '30', month: b('एप्रिल २०२७', 'April 2027'), title: b('शैक्षणिक वर्ष २०२६–२७ समाप्त', 'Academic year 2026–27 ends') },
    ],
  },
  admissions: {
    steps: [
      { text: b('ऑनलाइन किंवा शाळेत प्रवेश अर्ज भरा.', 'Fill in the admission form online or at the school.') },
      { text: b('शाळा अर्ज तपासून तुम्हाला फोन करेल.', 'The school checks the form and calls you.') },
      { text: b('मूळ कागदपत्रे घेऊन शाळेत या.', 'Bring the original documents to the school.') },
      { text: b('प्रवेश व वसतिगृहात व्यवस्था.', 'Admission and a place in the hostel.') },
    ],
    docs: [
      { text: b('जन्म दाखला', 'Birth certificate') },
      { text: b('आधार कार्ड (विद्यार्थी व पालक)', 'Aadhaar card (student and parent)') },
      { text: b('जातीचा दाखला', 'Caste certificate') },
      { text: b('मागील शाळेचा दाखला (असल्यास)', 'Previous leaving certificate (if any)') },
      { text: b('उत्पन्नाचा दाखला / रेशन कार्ड', 'Income certificate / ration card') },
      { text: b('विद्यार्थ्याचे २ फोटो', '2 photos of the student') },
    ],
    note: b('नेमकी यादी प्रवेशापूर्वी शाळेकडून खात्री करून घ्या.', 'Please confirm the exact list with the school.'),
  },
  trust: {
    name: b('श्री नंदिकेश्वर बहुउद्देशिय ग्रामीण विकास संस्था', 'Shri Nandikeshwar Multipurpose Rural Development Organisation'),
    facts: [
      { label: b('पत्ता', 'Address'), value: b('मु. पो. उपळाई बु॥, ता. माढा, जि. सोलापूर', 'At & Post Upalai Bu., Taluka Madha, District Solapur') },
      { label: b('नोंदणी क्रमांक', 'Registration no.'), value: b('एफ् ४१०१ (सोलापूर), दि. ३/४/१९९६', 'F-4101 (Solapur), dated 3/4/1996') },
      { label: b('शासन मान्यता आदेश', 'Government recognition'), value: b('शासन निर्णय क्र. विभशा-११९७/प्र.क्र.१८२/मावक-६, मंत्रालय विस्तार भवन, मुंबई ४०००३२, दि. १९ मे १९९९', 'Order no. VIBHSHA-1197/Pra.Kra.182/MAVAK-6, Mantralaya Extension, Mumbai 400032, dated 19 May 1999') },
      { label: b('व्यवस्थापन', 'Management'), value: b('विमुक्त जाती व भटक्या जमाती (VJNT) खाजगी अनुदानित', 'VJNT Private Aided') },
      { label: b('नियंत्रण कार्यालय', 'Supervising office'), value: b('विशेष जिल्हा समाज कल्याण अधिकारी, सोलापूर', 'Special District Social Welfare Officer, Solapur') },
      { label: b('UDISE', 'UDISE'), value: b('27300401006', '27300401006') },
    ],
    people: [
      { name: b('श्री. विजयकुमार रामलिंग शेटे', 'Shri Vijaykumar Ramling Shete'), role: b('अध्यक्ष', 'President') },
      { name: b('श्री. दादा रंगनाथ गोरे', 'Shri Dada Ranganath Gore'), role: b('उपाध्यक्ष', 'Vice-President') },
      { name: b('सौ. अन्नपूर्णा विजयकुमार शेटे', 'Smt. Annapurna Vijaykumar Shete'), role: b('सचिव', 'Secretary') },
      { name: b('श्री. सुभाष श्रीधर सातपुते', 'Shri Subhash Shridhar Satpute'), role: b('खजिनदार', 'Treasurer') },
      { name: b('श्री. सुधीर महादेव शेटे', 'Shri Sudhir Mahadev Shete'), role: b('सहसचिव', 'Joint Secretary') },
      { name: b('श्री. चंद्रशेखर ज्ञानदेव शेटे', 'Shri Chandrashekhar Dnyandev Shete'), role: b('सदस्य', 'Member') },
      { name: b('श्री. काशिनाथ शिवशंकर शेटे', 'Shri Kashinath Shivshankar Shete'), role: b('सदस्य', 'Member') },
      { name: b('सौ. पद्मीणी रामहरि शिंदे', 'Smt. Padmini Ramhari Shinde'), role: b('सदस्य', 'Member') },
      { name: b('सौ. चंपाबाई भगवान जाधव', 'Smt. Champabai Bhagwan Jadhav'), role: b('सदस्य', 'Member') },
    ],
  },
  contact: {
    address: b('कै. सौ. शकुंतलाबाई शेटे प्राथमिक आश्रमशाळा, अंजनगाव (खे), ता. माढा, जि. सोलापूर', 'Late Sau. Shakuntalabai Shete Primary Ashram School, Anjangaon (Khe), Taluka Madha, District Solapur'),
    items: [
      { kind: 'phone', label: b('मोबाईल', 'Mobile'), value: '94233 33001', note: b('मुख्याध्यापक: श्री. सुजीत महादेव क्षीरसागर', 'Headmaster: Shri Sujit Mahadev Kshirsagar') },
      { kind: 'phone', label: b('दूरध्वनी (संस्था)', 'Phone (trust office)'), value: '(02183) 244025', note: b('', '') },
      { kind: 'email', label: b('ईमेल', 'Email'), value: 'sspasanjangaon@gmail.com', note: b('', '') },
    ],
  },
  footer: {
    name: b('कै. सौ. शकुंतलाबाई शेटे प्राथमिक आश्रमशाळा', 'Late Sau. Shakuntalabai Shete Primary Ashram School'),
    line: b('अंजनगाव (खे), ता. माढा, जि. सोलापूर · UDISE 27300401006', 'Anjangaon (Khe), Madha, Solapur · UDISE 27300401006'),
    runby: b('संचालित: श्री नंदिकेश्वर बहुउद्देशिय ग्रामीण विकास संस्था', 'Run by Shri Nandikeshwar Multipurpose Rural Development Organisation'),
  },
};

// Saved text may be missing sections added later: fill those from the defaults.
export const withDefaults = saved => {
  const out = structuredClone(SITE_DEFAULTS);
  for (const sec of SITE_SCHEMA) for (const f of sec.fields) {
    const v = saved?.[sec.id]?.[f.k];
    if (v !== undefined && v !== null) out[sec.id][f.k] = v;
  }
  return out;
};

// tel: link for a phone number as typed ("94233 33001", "(02183) 244025", "+91 …").
export const telHref = v => {
  let d = String(v || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) return 'tel:' + d;
  if (d.startsWith('0')) d = d.slice(1);
  return d ? 'tel:+91' + d : '';
};
