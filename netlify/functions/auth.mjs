import { createHmac, timingSafeEqual } from "node:crypto";

const COOKIE_NAME = "sv_admin_session";
const SESSION_TTL_SECONDS = 12 * 60 * 60;

function jsonResponse(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

function secureEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  return a.length === b.length && timingSafeEqual(a, b);
}

function sessionCookie(value, requestUrl, maxAge) {
  const secure = new URL(requestUrl).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE_NAME}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export default async function handler(request) {
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405, { Allow: "POST" });
  }

  const secret = process.env.SV_SESSION_SECRET;
  if (!secret || !process.env.SV_ADMIN_USERNAME || !process.env.SV_ADMIN_PASSWORD) {
    console.error("Set SV_SESSION_SECRET, SV_ADMIN_USERNAME and SV_ADMIN_PASSWORD in Netlify.");
    return jsonResponse({ error: "Админка ещё не настроена в Netlify" }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Некорректный JSON" }, 400);
  }

  if (body.logout === true) {
    return jsonResponse(
      { ok: true },
      200,
      { "Set-Cookie": sessionCookie("", request.url, 0) },
    );
  }

  if (
    !secureEqual(body.username || "", process.env.SV_ADMIN_USERNAME) ||
    !secureEqual(body.password || "", process.env.SV_ADMIN_PASSWORD)
  ) {
    return jsonResponse({ error: "Неверный логин или пароль" }, 401);
  }

  const issuedAt = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", secret).update(String(issuedAt)).digest("base64url");
  const cookie = `${issuedAt}.${signature}`;

  return jsonResponse(
    { ok: true, expiresIn: SESSION_TTL_SECONDS },
    200,
    { "Set-Cookie": sessionCookie(cookie, request.url, SESSION_TTL_SECONDS) },
  );
}
