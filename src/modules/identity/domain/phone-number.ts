export class PhoneNumberUtils {
  static addDigitNine(phoneNumber: string): string {
    const sanitized = PhoneNumberUtils.sanitize(phoneNumber);
    if (!sanitized.startsWith("55") || sanitized.length === 13)
      return sanitized;
    return `${sanitized.slice(0, 4)}9${sanitized.slice(4)}`;
  }

  static sanitize(phoneNumber: string): string {
    return phoneNumber.replace(/\D/g, "");
  }

  static isValid(phoneNumber: string): boolean {
    return phoneNumber.length >= 8 && phoneNumber.length <= 15;
  }
}
