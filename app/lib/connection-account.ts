/** Pure helpers for the connect-account experience: credential-field form
 *  models and humanized labels. */

export type ConnectionFieldMeta = {
  key: string;
  label: string;
  secret: boolean;
};

export type ConnectionFormField = {
  key: string;
  label: string;
  secret: boolean;
  required: boolean;
};

/**
 * Title-case a backend field label without downcasing acronyms:
 * "Bot token" → "Bot Token", "bot_token" → "Bot Token",
 * "Brave Search API key" → "Brave Search API Key".
 */
export function humanizeFieldLabel(labelOrKey: string): string {
  const words = labelOrKey.replace(/_/g, " ").trim().split(/\s+/);
  return words
    .map((word) => (word ? word.charAt(0).toUpperCase() + word.slice(1) : word))
    .join(" ");
}

/** Backend credential-field metadata → the connect dialog's form model.
 *  Every declared field is required (the backend rejects missing fields). */
export function connectionFormFields(fields: ConnectionFieldMeta[]): ConnectionFormField[] {
  return fields.map((field) => ({
    key: field.key,
    label: humanizeFieldLabel(field.label || field.key),
    secret: field.secret,
    required: true,
  }));
}
