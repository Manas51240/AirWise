import crypto from 'node:crypto';

export interface SafeErrorResponse {
  error: string;
  code: string;
  requestId: string;
  details?: unknown;
}

const SENSITIVE_PATTERNS: RegExp[] = [
  /bearer\s+[a-z0-9_.-]+/gi,
  /gemini_api_key[^\s,;]+/gi,
  /password[=:][^\s,;]+/gi,
  /AIza[0-9A-Za-z\-_]{20,}/g,
  /AQ\.[0-9A-Za-z\-_.]{20,}/g,
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
];

const REDACTED_KEYS = new Set([
  'password',
  'token',
  'secret',
  'session',
  'cookie',
  'key',
  'apikey',
  'api_key',
  'gemini_api_key',
  'authorization',
]);

/**
 * Strips API keys, tokens, credentials, and email addresses from arbitrary strings.
 * @param input Raw string that may contain sensitive values.
 * @returns Sanitized string with secrets replaced by `[REDACTED]`.
 */
export function sanitizeSensitiveString(input: string): string {
  let sanitized = input;
  for (const pattern of SENSITIVE_PATTERNS) {
    sanitized = sanitized.replace(pattern, '[REDACTED]');
  }
  return sanitized;
}

/**
 * Recursively masks sensitive keys and patterns in logs or error payloads.
 * @param input Any value (primitive, array, or object).
 * @returns Deeply scrubbed copy safe for structured logging.
 */
export function maskSensitiveData<T>(input: T): T {
  if (typeof input === 'string') {
    return sanitizeSensitiveString(input) as unknown as T;
  }
  if (input === null || typeof input !== 'object') {
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => maskSensitiveData(item)) as unknown as T;
  }

  const masked: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (REDACTED_KEYS.has(key.toLowerCase())) {
      masked[key] = '[REDACTED]';
    } else {
      masked[key] = maskSensitiveData(value);
    }
  }
  return masked as T;
}

/**
 * Produces a safe, consistent API error response with a unique request ID
 * and zero internal stack-trace or secret exposure.
 */
export function formatSafeErrorResponse(
  error: unknown,
  fallbackMessage = 'An unexpected server error occurred.',
  fallbackCode = 'INTERNAL_ERROR',
  details?: unknown
): { body: SafeErrorResponse; status: number } {
  const requestId = `req_${crypto.randomBytes(6).toString('hex')}`;
  let message = fallbackMessage;
  let code = fallbackCode;
  let status = 500;

  if (error instanceof Error) {
    const explicitStatus = (error as Error & { statusCode?: number }).statusCode;
    if (error.name === 'ZodError') {
      message = 'Request validation failed.';
      code = 'VALIDATION_ERROR';
      status = 400;
    } else if (error instanceof SyntaxError) {
      message = 'Malformed JSON request payload.';
      code = 'MALFORMED_PAYLOAD';
      status = 400;
    } else if (explicitStatus && explicitStatus >= 400 && explicitStatus < 600) {
      message = sanitizeSensitiveString(error.message);
      code = explicitStatus === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR';
      status = explicitStatus;
    }
  }

  return {
    status,
    body: {
      error: message,
      code,
      requestId,
      ...(details !== undefined ? { details } : {}),
    },
  };
}
