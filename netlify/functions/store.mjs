import { createHmac, timingSafeEqual } from "node:crypto";
import { getStore } from "@netlify/blobs";

const COOKIE_NAME = "sv_admin_session";
const SESSION_TTL_SECONDS = 12 * 60 * 60;
const DATA_KEY = "site-store.json";
const MAX_BODY_BYTES = 5 * 1024 * 1024;

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function hasValidSession(request) {
  const secret = process.env.SV_SESSION_SECRET;
  if (!secret) return false;

  const cookieHeader = request.headers.get("cookie") || "";
  const cookie = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`))
    ?.slice(COOKIE_NAME.length + 1);
  if (!cookie) return false;

  const [issuedAtText, signature] = cookie.split(".");
  const issuedAt = Number(issuedAtText);
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isInteger(issuedAt) || issuedAt > now || now - issuedAt > SESSION_TTL_SECONDS) {
    return false;
  }

  const expected = createHmac("sha256", secret).update(String(issuedAt)).digest("base64url");
  const a = Buffer.from(signature || "");
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function normalizeStore(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Некорректный формат данных");
  }
  return {
    taps: value.taps && typeof value.taps === "object" ? value.taps : {},
    photos: value.photos && typeof value.photos === "object" ? value.photos : {},
    settings: value.settings && typeof value.settings === "object" ? value.settings : {},
  };
}

async function getInitialStore(request) {
  const initialUrl = new URL("/taps.json", request.url);
  const response = await fetch(initialUrl, { cache: "no-store" });
  if (!response.ok) throw new Error(`Не удалось прочитать taps.json: HTTP ${response.status}`);
  return normalizeStore(await response.json());
}

export default async function handler(request) {
  try {
    if (request.method !== "GET" && request.method !== "POST") {
      return jsonResponse({ error: "Метод не поддерживается" }, 405);
    }

    const store = getStore({ name: "sintezvkusa", consistency: "strong" });

    if (request.method === "GET") {
      let data = await store.get(DATA_KEY, { type: "json" });
      if (!data) {
        data = await getInitialStore(request);
        await store.setJSON(DATA_KEY, data);
      }
      return jsonResponse(normalizeStore(data));
    }

    if (!hasValidSession(request)) {
      return jsonResponse({ error: "Войдите в панель администратора" }, 401);
    }

    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > MAX_BODY_BYTES) {
      return jsonResponse({ error: "Данные слишком большие для одного сохранения" }, 413);
    }

    const text = await request.text();
    if (Buffer.byteLength(text, "utf8") > MAX_BODY_BYTES) {
      return jsonResponse({ error: "Данные слишком большие для одного сохранения" }, 413);
    }

    let data;
    try {
      data = normalizeStore(JSON.parse(text));
    } catch (error) {
      return jsonResponse({ error: error.message || "Некорректный JSON" }, 400);
    }

    await store.setJSON(DATA_KEY, data);
    return jsonResponse({ ok: true });
  } catch (error) {
    console.error("[store] Ошибка Netlify Blobs:", error);
    return jsonResponse({ error: "Не удалось прочитать или сохранить данные" }, 500);
  }
}
