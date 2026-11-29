import type { NextFunction, Request, Response } from 'express';

interface RateBucket {
  timestamps: number[];
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message: string;
}) {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    // Use Express req.ip (governed by app's trust proxy setting) rather than raw x-forwarded-for
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const cutoff = now - options.windowMs;

    let bucket = buckets.get(clientIp);
    if (!bucket) {
      bucket = { timestamps: [] };
      buckets.set(clientIp, bucket);
    }

    bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

    if (bucket.timestamps.length >= options.maxRequests) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((bucket.timestamps[0] + options.windowMs - now) / 1000)
      );
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: options.message,
        retryAfterSeconds: retryAfterSec,
      });
      return;
    }

    bucket.timestamps.push(now);

    if (buckets.size > 1000) {
      for (const [ip, entry] of buckets.entries()) {
        if (entry.timestamps.every((ts) => ts <= cutoff)) {
          buckets.delete(ip);
        }
      }
    }

    next();
  };
}
