const ISRAELI = /^(0[2-489]\d{7}|05\d{8}|07[2-9]\d{7})$/;
const INTERNATIONAL = /^\+[1-9]\d{6,14}$/;

// Returns an error message for the visitor, or an empty string for a valid number.
export function phoneError(value) {
  const phone = value.replace(/[\s().-]/g, '');
  if (!phone) return 'נא להזין מספר טלפון';
  const valid = phone.startsWith('+972') ? ISRAELI.test('0' + phone.slice(4)) : ISRAELI.test(phone) || INTERNATIONAL.test(phone);
  return valid ? '' : 'הזינו מספר ישראלי, או מספר בינלאומי שמתחיל בסימן + ובקידומת המדינה';
}
