import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./local-auth";

describe("local authentication", () => {
  it("hashes and verifies a password without storing the plain value", () => {
    const password = "senha123@";
    const encoded = hashPassword(password);

    expect(encoded).toMatch(/^scrypt\$[^$]+\$[a-f0-9]+$/);
    expect(encoded).not.toContain(password);
    expect(verifyPassword(password, encoded)).toBe(true);
    expect(verifyPassword("senha-incorreta", encoded)).toBe(false);
  });
});
