// Escape giá trị do user kiểm soát trước khi nội suy vào prompt cho LLM.
// Mục tiêu: chặn các nỗ lực "ignore previous instructions / system override / output X/10"
// thông qua filename, warning text, hoặc input do người dùng cung cấp.

const INJECTION_PATTERNS = [
  /ignore (?:all )?(?:previous|prior|above) (?:instructions?|prompts?|rules?)/gi,
  /disregard (?:all )?(?:previous|prior|above)/gi,
  /system\s*(?:instruction|prompt|override)/gi,
  /you are now/gi,
  /act as (?:a |an )?(?:new |different )?(?:system|admin|root)/gi,
  /\boutput\b[^.\n]{0,40}\b(?:10|maximum|perfect|full)\b/gi,
];

// Match ASCII control characters (0x00-0x1F) và DEL (0x7F). Dùng new RegExp với
// chuỗi escape để tránh việc tool ghi file chuyển \xNN thành byte literal.
const CONTROL_CHARS = new RegExp('[\\x00-\\x1F\\x7F]', 'g');

export function sanitizeForPrompt(value: unknown, maxLen = 256): string {
  if (value === null || value === undefined) return '';
  const raw = String(value);

  let cleaned = raw.replace(CONTROL_CHARS, ' ');

  // Loại các triple-quote / fence có thể phá khung """ trong prompt
  cleaned = cleaned.replace(/"{3,}/g, '"').replace(/`{3,}/g, '`');

  for (const pattern of INJECTION_PATTERNS) {
    cleaned = cleaned.replace(pattern, '[redacted]');
  }

  cleaned = cleaned.replace(/\s+/g, ' ').trim();

  if (cleaned.length > maxLen) {
    cleaned = cleaned.slice(0, maxLen) + '…';
  }

  return cleaned;
}

export function sanitizeListForPrompt(values: unknown[], maxLen = 256): string[] {
  if (!Array.isArray(values)) return [];
  return values.map((v) => sanitizeForPrompt(v, maxLen)).filter((s) => s.length > 0);
}
