/**
 * Who runs the service and how to reach them, for the privacy and account deletion pages.
 * Read on the server at request time (LEGAL_OPERATOR and SUPPORT_EMAIL in the web container's env).
 */
export interface LegalInfo {
  operator: string;
  email: string;
}

export function legalInfo(env: NodeJS.ProcessEnv = process.env): LegalInfo {
  return {
    operator: env.LEGAL_OPERATOR?.trim() || "Shaeen Adolt",
    email: env.SUPPORT_EMAIL?.trim() || "zashrafi@bk.ru",
  };
}

/** Put the operator and email into a text. */
export const fill = (text: string, info: LegalInfo) => text.replaceAll("{{operator}}", info.operator).replaceAll("{{email}}", info.email);
