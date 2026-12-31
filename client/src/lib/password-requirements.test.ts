import { describe, expect, it } from "vitest";
import { getPasswordRequirements, isPasswordValid } from "./password-requirements";

describe("password requirements", () => {
  it("accepts a password with all required characteristics", () => {
    expect(isPasswordValid("BiaBeauty2026")).toBe(true);
    expect(getPasswordRequirements("BiaBeauty2026").every(requirement => requirement.valid)).toBe(true);
  });

  it("rejects passwords missing length, case or number", () => {
    expect(isPasswordValid("senha123")).toBe(false);
    expect(isPasswordValid("SENHA123")).toBe(false);
    expect(isPasswordValid("Senhaabc")).toBe(false);
    expect(isPasswordValid("Bia26")).toBe(false);
  });
});
