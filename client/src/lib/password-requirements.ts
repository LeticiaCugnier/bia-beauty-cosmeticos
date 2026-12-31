export type PasswordRequirement = { label: string; valid: boolean };

export function getPasswordRequirements(password: string): PasswordRequirement[] {
  return [
    { label: "Pelo menos 8 caracteres", valid: password.length >= 8 },
    { label: "Uma letra maiúscula", valid: /[A-Z]/.test(password) },
    { label: "Uma letra minúscula", valid: /[a-z]/.test(password) },
    { label: "Um número", valid: /[0-9]/.test(password) },
  ];
}

export function isPasswordValid(password: string) {
  return getPasswordRequirements(password).every(requirement => requirement.valid);
}
