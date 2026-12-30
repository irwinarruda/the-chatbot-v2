import { hasLetter } from "~/modules/identity/domain/bsuid";
import {
  addDigitNine,
  isValidPhoneNumber,
  sanitizePhoneNumber,
} from "~/modules/identity/domain/phone-number";

describe("IdentityValues", () => {
  test("normalizes phone numbers and distinguishes BSUID addresses", () => {
    expect(hasLetter("BR.13491208655302741918")).toBe(true);
    expect(hasLetter("user.98765432109876543210")).toBe(true);
    expect(hasLetter("5511984444444")).toBe(false);
    const brazilianWithoutNine = "551184444444";
    expect(addDigitNine(brazilianWithoutNine)).toBe("5511984444444");
    expect(addDigitNine("5511984444444")).toBe("5511984444444");
    expect(addDigitNine("+1 (555) 123-4567")).toBe("15551234567");
    expect(addDigitNine("123")).toBe("123");
    expect(sanitizePhoneNumber("+55 (11) 98444-4444")).toBe("5511984444444");
    expect(isValidPhoneNumber("1234567")).toBe(false);
    expect(isValidPhoneNumber("12345678")).toBe(true);
    expect(isValidPhoneNumber("1".repeat(16))).toBe(false);
  });
});
