/** Mirrors ``app.auth.constants`` / ``app.auth.validation`` in FastAPI. */

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

/** Same text as FastAPI ``PASSWORD_REQUIREMENTS_MESSAGE``. */
export const PASSWORD_REQUIREMENTS_MESSAGE =
  "password must be 10–128 characters and include uppercase, lowercase, a digit, and a special character";

export function isValidNewPassword(password: string): boolean {
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
    return false;
  }
  if (!/[A-Z]/.test(password)) return false;
  if (!/[a-z]/.test(password)) return false;
  if (!/\d/.test(password)) return false;
  if (!/[^A-Za-z0-9]/.test(password)) return false;
  return true;
}

/** 0–4 meter aligned with backend requirement groups (length, case, digit, special). */
export function passwordStrengthScore(password: string): number {
  if (!password) return 0;
  let score = 0;
  if (password.length >= PASSWORD_MIN_LENGTH && password.length <= PASSWORD_MAX_LENGTH) {
    score += 1;
  }
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return score;
}

export type PasswordRequirement = {
  id: string;
  labelKey: string;
  met: boolean;
};

export function getPasswordRequirements(password: string): PasswordRequirement[] {
  return [
    {
      id: "length",
      labelKey: "settings.security.reqLength",
      met: password.length >= PASSWORD_MIN_LENGTH && password.length <= PASSWORD_MAX_LENGTH,
    },
    {
      id: "upper",
      labelKey: "settings.security.reqUpper",
      met: /[A-Z]/.test(password),
    },
    {
      id: "lower",
      labelKey: "settings.security.reqLower",
      met: /[a-z]/.test(password),
    },
    {
      id: "digit",
      labelKey: "settings.security.reqDigit",
      met: /\d/.test(password),
    },
    {
      id: "special",
      labelKey: "settings.security.reqSpecial",
      met: /[^A-Za-z0-9]/.test(password),
    },
  ];
}

export function passwordsMatch(password: string, confirm: string): boolean {
  return password.length > 0 && password === confirm;
}
