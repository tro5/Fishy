const DEFAULT_TIMEOUT_MS = 15_000;

export async function fetchJson<T>(url: string, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    const body = await res.json();
    if (!res.ok) {
      throw new Error(body?.reason ?? body?.error?.message ?? `HTTP ${res.status}`);
    }
    return body as T;
  } catch (e) {
    if (controller.signal.aborted) throw new Error('Request timed out');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/** Formats a Date as the UTC hour string Open-Meteo expects: `YYYY-MM-DDTHH:00`. */
export function utcHourString(d: Date): string {
  return `${d.toISOString().slice(0, 13)}:00`;
}

/** Rounds to the nearest whole hour. */
export function nearestHour(d: Date): Date {
  const HOUR = 3_600_000;
  return new Date(Math.round(d.getTime() / HOUR) * HOUR);
}
