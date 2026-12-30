export function addDigitNine(phoneNumber: string): string {
  const sanitized = sanitizePhoneNumber(phoneNumber);
  if (!sanitized.startsWith("55") || sanitized.length === 13) return sanitized;
  return `${sanitized.slice(0, 4)}9${sanitized.slice(4)}`;
}

export function sanitizePhoneNumber(phoneNumber: string): string {
  return phoneNumber.replace(/\D/g, "");
}

export function isValidPhoneNumber(phoneNumber: string): boolean {
  return phoneNumber.length >= 8 && phoneNumber.length <= 15;
}
