/** Shared auth types from the Remix router IO plan (Flow 1). */

export type CurrentUser = {
  id: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  /** Same-origin path to the authenticated user's avatar image, when set. */
  avatarUrl?: string;
  /** SSO provider photo URL when no stored avatar exists. */
  avatarFallbackUrl?: string;
  locale?: string;
};

export type UserProfile = {
  user_id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
  has_avatar: boolean;
  has_password: boolean;
  avatar_fallback_url?: string | null;
  locale?: string | null;
};

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export type AuthOutput = {
  user?: CurrentUser;
  redirectUrl?: string;
  message?: string;
};

/** FastAPI `TokenResponse` — tokens stay server-side in httpOnly session cookies. */
export type TokenResponse = {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token: string;
  organization: {
    org_id: string;
    name: string;
    tier: string;
    is_org_admin: boolean;
  };
  /** True when SSO auto-registered a new account (not password login). */
  is_new_user?: boolean;
  /** True when the account has no password yet (SSO users must complete signup). */
  needs_profile_completion?: boolean;
};

export type SsoUiProvider = "google" | "github" | "microsoft";
