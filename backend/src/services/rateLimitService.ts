import { redisConnection } from "../config/redis";

export interface RateLimitResult {
  allowed: boolean;
  used: number;
  limit: number;
  nextWindowStart: number;
  nextAllowedSendAt: number;
}

const HOUR_MS = 60 * 60 * 1000;

function getHourWindow(): number {
  return Math.floor(Date.now() / HOUR_MS) * HOUR_MS;
}

export async function reserveSendSlot(
  sender: string,
  requestedLimit?: number
):Promise<RateLimitResult> {
  
  const minimumDelay =
    Number(process.env.MIN_EMAIL_DELAY_MS) || 2000;
const limit =
  requestedLimit ||
  Number(process.env.MAX_EMAILS_PER_HOUR) ||
  100;
  const now = Date.now();
  const hourWindow = getHourWindow();
  const nextWindowStart = hourWindow + HOUR_MS;

  const counterKey = `email-rate:${sender}:${hourWindow}`;
  const timingKey = `email-timing:${sender}`;

  const script = `
    local count = tonumber(redis.call("GET", KEYS[1]) or "0")
    local maximum = tonumber(ARGV[1])

    if count >= maximum then
      return {0, count, 0}
    end

    local currentTime = tonumber(ARGV[2])
    local delay = tonumber(ARGV[3])

    local previousSend =
      tonumber(redis.call("GET", KEYS[2]) or "0")

    local allowedTime = currentTime

    if previousSend + delay > allowedTime then
      allowedTime = previousSend + delay
    end

    local updatedCount = redis.call("INCR", KEYS[1])

    redis.call(
      "EXPIRE",
      KEYS[1],
      tonumber(ARGV[4])
    )

    redis.call(
      "SET",
      KEYS[2],
      allowedTime
    )

    redis.call(
      "EXPIRE",
      KEYS[2],
      tonumber(ARGV[4])
    )

    return {1, updatedCount, allowedTime}
  `;

  const ttlSeconds = Math.ceil(
    (nextWindowStart - now) / 1000
  ) + 60;

  const result = (await redisConnection.eval(
    script,
    2,
    counterKey,
    timingKey,
    limit,
    now,
    minimumDelay,
    ttlSeconds
  )) as [number, number, number];

  const allowed = Number(result[0]) === 1;
  const used = Number(result[1]);
  const nextAllowedSendAt = Number(result[2]);

  return {
    allowed,
    used,
    limit,
    nextWindowStart,
    nextAllowedSendAt,
  };
}