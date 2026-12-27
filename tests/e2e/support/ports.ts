import { createHmac } from "node:crypto";

export const APP_PORT = 4390;
export const BACKEND_PORT = 4391;
export const APP_URL = `http://127.0.0.1:${APP_PORT}`;
export const BACKEND_URL = `http://127.0.0.1:${BACKEND_PORT}`;

/** Signs tokens for the throwaway local backend only. It is not a secret of any real system. */
export const JWT_SECRET = "careerforge-local-e2e-only-not-a-real-secret";

const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

export function signJwt(claims: object): string {
  const body = `${part({ alg: "HS256", typ: "JWT" })}.${part(claims)}`;
  return `${body}.${createHmac("sha256", JWT_SECRET).update(body).digest("base64url")}`;
}

export function readJwt(token: string): Record<string, unknown> | null {
  const [head, body, signature] = token.split(".");
  if (!signature) return null;
  const expected = createHmac("sha256", JWT_SECRET).update(`${head}.${body}`).digest("base64url");
  if (signature !== expected) return null;
  const claims = JSON.parse(Buffer.from(body, "base64url").toString()) as Record<string, unknown>;
  return Number(claims.exp) * 1000 > Date.now() ? claims : null;
}

const FAR = 4_102_444_800;
export const ANON_KEY = signJwt({ role: "anon", iss: "e2e", exp: FAR });
export const SERVICE_KEY = signJwt({ role: "service_role", iss: "e2e", exp: FAR });
