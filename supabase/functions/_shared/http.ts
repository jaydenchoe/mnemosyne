import { timingSafeEqual } from "node:crypto";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, mcp-protocol-version, x-agent",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function respond(body: unknown, status = 200, headers?: Record<string, string>) {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", ...headers },
  });
}

export function authorized(request: Request, secretName: string, allowQueryToken = false) {
  const expected = Deno.env.get(secretName);
  const supplied = request.headers.get("Authorization")?.match(/^Bearer (.+)$/i)?.[1] ??
    (allowQueryToken ? new URL(request.url).searchParams.get("token") ?? undefined : undefined);
  if (!expected || !supplied) return false;
  const encoder = new TextEncoder();
  const left = encoder.encode(expected);
  const right = encoder.encode(supplied);
  return left.byteLength === right.byteLength && timingSafeEqual(left, right);
}

export function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function nonblank(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function uuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

export function isoDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}
