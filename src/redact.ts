/** Common text masking for recorded operations and native chat titles. */
export const redactText = (text: string) =>
  text
    .replace(/\bBearer\s+[^\s"',}]+/gi, "Bearer [REDACTED]")
    .replace(
      /((?:password|passwd|secret|token|api[_-]?key)\s*[=:]\s*)(?:"[^"\n]*"|'[^'\n]*'|[^\s,;}]+)/gi,
      "$1[REDACTED]",
    )
    .replace(/\bsk-[A-Za-z0-9_-]{16,}/g, "[REDACTED]");
