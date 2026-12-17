"use strict";

const rawBase = (window.YEYINTZ_API_BASE || window.WEB_FFMPEG_API_URL || window.FFMPEG_API_URL || "").replace(/\/+$/, "");
export const apiBase = rawBase;

export function apiUrl(path) {
  return apiBase + (String(path || "").startsWith("/") ? path : `/${path}`);
}

export function apiFetch(path, options = {}) {
  return fetch(apiUrl(path), { ...options, credentials: options.credentials ?? "include" });
}
