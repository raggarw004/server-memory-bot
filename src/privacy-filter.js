const sensitivePatterns = [
  /\b(?:password|passwd|pwd)\s*[:=]\s*\S+/i,
  /\b(?:api[_ -]?key|secret|token)\s*[:=]\s*\S+/i,
  /\b[A-Za-z0-9_-]{24}\.[A-Za-z0-9_-]{6}\.[A-Za-z0-9_-]{20,}\b/,
  /\bsk-[A-Za-z0-9_-]{20,}\b/,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /\b(?:\d[ -]*?){13,19}\b/
];

export function looksSensitive(text) {
  return sensitivePatterns.some((pattern) => pattern.test(text));
}
