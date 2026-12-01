// Talks to the shared counter. If the counter cannot be reached, falls back to
// counts kept in this browser only, so the tool never breaks for an advocate.

import { CONFIG } from './config.js';

const LOCAL_COUNTS = 'aimSocial.localCounts';
const SHARED_FLAGS = 'aimSocial.shared';

let mode = 'shared'; // becomes 'local' when the shared counter is unreachable

function readJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Private browsing or storage disabled: carry on without saving. */
  }
}

async function request(options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONFIG.counterTimeout);
  try {
    const res = await fetch(CONFIG.counterUrl, { ...options, signal: controller.signal });
    if (!res.ok) throw new Error(`Counter replied ${res.status}`);
    const body = await res.json();
    if (!body || typeof body.counts !== 'object') throw new Error('Counter reply not understood');
    return body;
  } finally {
    clearTimeout(timer);
  }
}

function localTotals() {
  const counts = readJson(LOCAL_COUNTS, {});
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return { counts, total };
}

/** 'shared' when counts come from the shared counter, 'local' when this browser only. */
export function counterMode() {
  return mode;
}

/** Current counts: { counts: { postId: number }, total: number } */
export async function loadCounts() {
  if (!CONFIG.counterUrl) {
    mode = 'local';
    return localTotals();
  }
  try {
    const body = await request({ method: 'GET', cache: 'no-store' });
    mode = 'shared';
    return { counts: body.counts, total: Number(body.total) || 0 };
  } catch {
    mode = 'local';
    return localTotals();
  }
}

/** Has this browser already counted this post on this platform? */
export function alreadyShared(postId, platform) {
  return Boolean(readJson(SHARED_FLAGS, {})[`${postId}:${platform}`]);
}

/** Every platform this browser has counted for a post. */
export function sharedPlatforms(postId) {
  const flags = readJson(SHARED_FLAGS, {});
  return Object.keys(flags)
    .filter((k) => k.startsWith(`${postId}:`))
    .map((k) => k.slice(postId.length + 1));
}

/**
 * Add one share. Each browser counts once per post per platform.
 * Returns { counts, total, counted } where counted is false for a repeat.
 */
export async function recordShare(postId, platform) {
  if (alreadyShared(postId, platform)) {
    return { ...(await loadCounts()), counted: false };
  }
  const flags = readJson(SHARED_FLAGS, {});
  flags[`${postId}:${platform}`] = Date.now();
  writeJson(SHARED_FLAGS, flags);

  if (mode === 'shared') {
    try {
      // Sent as plain text so the browser makes one simple request
      // (Google Apps Script cannot answer the extra permission check JSON triggers).
      const body = await request({
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ postId, platform }),
      });
      return { counts: body.counts, total: Number(body.total) || 0, counted: true };
    } catch {
      mode = 'local';
    }
  }
  const counts = readJson(LOCAL_COUNTS, {});
  counts[postId] = (counts[postId] || 0) + 1;
  writeJson(LOCAL_COUNTS, counts);
  return { ...localTotals(), counted: true };
}
