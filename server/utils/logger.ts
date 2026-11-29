import { maskSensitiveData } from './errorSanitizer.js';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogContext {
  requestId?: string;
  route?: string;
  durationMs?: number;
  statusCode?: number;
  [key: string]: unknown;
}

class StructuredLogger {
  private format(level: LogLevel, message: string, context?: LogContext): string {
    const timestamp = new Date().toISOString();
    const cleanMsg = maskSensitiveData(message);
    const cleanContext = context ? maskSensitiveData(context) : undefined;

    if (process.env.NODE_ENV === 'production') {
      return JSON.stringify({
        timestamp,
        level: level.toUpperCase(),
        message: cleanMsg,
        ...(cleanContext ? { context: cleanContext } : {}),
      });
    }

    const ctxSuffix = cleanContext ? ` | ${JSON.stringify(cleanContext)}` : '';
    return `[${timestamp}] [${level.toUpperCase()}] ${cleanMsg}${ctxSuffix}`;
  }

  /** Logs informational server events. */
  info(message: string, context?: LogContext): void {
    console.info(this.format('info', message, context));
  }

  /** Logs non-fatal operational warnings. */
  warn(message: string, context?: LogContext): void {
    console.warn(this.format('warn', message, context));
  }

  /** Logs scrubbed operational errors without leaking credentials or PII. */
  error(message: string, error?: unknown, context?: LogContext): void {
    const errInfo = error instanceof Error ? { name: error.name, message: error.message } : error;

    console.error(
      this.format('error', message, {
        ...context,
        ...(errInfo ? { error: errInfo } : {}),
      })
    );
  }

  /** Logs verbose diagnostics outside production. */
  debug(message: string, context?: LogContext): void {
    if (process.env.NODE_ENV !== 'production') {
      console.debug(this.format('debug', message, context));
    }
  }
}

export const logger = new StructuredLogger();
export default logger;
