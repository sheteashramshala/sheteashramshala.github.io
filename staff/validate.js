// Shared input checks, used by the staff area and the public enquiry form.

// name@domain.tld — letters/digits and . _ % + - before the @, a real domain
// after it (each part starts and ends with a letter or digit), and a 2+ letter ending.
// No spaces, no ".." anywhere, no dot at the start or end of the name part.
const EMAIL_RE = /^[A-Za-z0-9](?:[A-Za-z0-9._%+-]*[A-Za-z0-9_%+-])?@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;

export function isValidEmail(value) {
  const v = String(value ?? '').trim();
  return v.length <= 254 && !v.includes('..') && EMAIL_RE.test(v);
}

// Indian mobile number: 10 digits starting with 6, 7, 8 or 9.
export function isValidMobile(value) {
  return /^[6-9][0-9]{9}$/.test(String(value ?? '').trim());
}

export const MESSAGES = {
  email: 'योग्य ईमेल लिहा, उदा. name@gmail.com / Enter a valid email, e.g. name@gmail.com',
  mobile: '१० अंकी मोबाईल क्रमांक लिहा (६, ७, ८ किंवा ९ ने सुरू) / Enter a 10-digit mobile number',
};
