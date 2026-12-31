const DEFAULT_HUB = 'geo';
const ALLOWED_HUBS = new Set(['ca', 'geo']);
const USER_RE = /^[a-z0-9_-]{2,24}$/;
const MAX_BODY_BYTES = 512 * 1024;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

function jsonResponse(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS
    }
  });
}

function normalizeUser(raw) {
  const u = String(raw || '').trim().toLowerCase();
  return USER_RE.test(u) ? u : null;
}

function normalizeHub(raw) {
  const h = String(raw || '').trim().toLowerCase();
  return ALLOWED_HUBS.has(h) ? h : DEFAULT_HUB;
}

function mergeProgress(existing, incoming) {
  if (!existing || typeof existing !== 'object') {
    return { ...incoming, updatedAt: Date.now() };
  }
  if (incoming.replace === true) {
    const clean = { ...incoming };
    delete clean.replace;
    return { ...clean, updatedAt: Date.now() };
  }

  const out = {
    answers: { ...(existing.answers || {}) },
    confidence: { ...(existing.confidence || {}) },
    qTime: { ...(existing.qTime || {}) },
    srs: { ...(existing.srs || {}) },
    firstAttempted: { ...(existing.firstAttempted || {}) },
    flagged: Array.from(new Set([...(existing.flagged || []), ...(incoming.flagged || [])])),
    sprintStart: incoming.sprintStart || existing.sprintStart,
    sprintDays: incoming.sprintDays || existing.sprintDays,
    negativeMarking: typeof incoming.negativeMarking === 'boolean' ? incoming.negativeMarking : existing.negativeMarking,
    darkMode: typeof incoming.darkMode === 'boolean' ? incoming.darkMode : existing.darkMode,
    updatedAt: Date.now()
  };

  const inSrs = incoming.srs || {};
  const exSrs = existing.srs || {};
  const inAns = incoming.answers || {};
  const inConf = incoming.confidence || {};
  const inTime = incoming.qTime || {};
  const inFirst = incoming.firstAttempted || {};

  for (const [id, ans] of Object.entries(inAns)) {
    const prevDue = (exSrs[id] && exSrs[id].nextDue) || 0;
    const nextDue = (inSrs[id] && inSrs[id].nextDue) || 0;
    if (out.answers[id] === undefined || nextDue >= prevDue) {
      out.answers[id] = ans;
      if (inConf[id] !== undefined) out.confidence[id] = inConf[id];
    }
  }
  for (const [id, s] of Object.entries(inSrs)) {
    const prevDue = (exSrs[id] && exSrs[id].nextDue) || 0;
    if (!out.srs[id] || (s && s.nextDue >= prevDue)) {
      out.srs[id] = s;
    }
  }
  for (const [id, t] of Object.entries(inTime)) {
    out.qTime[id] = Math.max(out.qTime[id] || 0, Number(t) || 0);
  }
  for (const [id, d] of Object.entries(inFirst)) {
    if (!out.firstAttempted[id] || String(d) < String(out.firstAttempted[id])) {
      out.firstAttempted[id] = d;
    }
  }
  return out;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/progress') {
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }
      if (!env.QUIZ_KV) {
        return jsonResponse({ ok: false, configured: false, error: 'QUIZ_KV binding not configured yet' }, 503);
      }
      const user = normalizeUser(url.searchParams.get('user'));
      if (!user) {
        return jsonResponse({ ok: false, error: 'Username must be 2–24 chars (a-z, 0-9, _, -)' }, 400);
      }
      const hub = normalizeHub(url.searchParams.get('hub'));
      const key = `${hub}:${user}`;

      if (request.method === 'GET') {
        const data = await env.QUIZ_KV.get(key, 'json');
        return jsonResponse({ ok: true, user, hub, found: !!data, data: data || null });
      }

      if (request.method === 'PUT' || request.method === 'POST') {
        const raw = await request.text();
        if (raw.length > MAX_BODY_BYTES) {
          return jsonResponse({ ok: false, error: 'Payload too large' }, 413);
        }
        let body;
        try { body = JSON.parse(raw); } catch (e) {
          return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
        }
        const existing = await env.QUIZ_KV.get(key, 'json');
        const merged = mergeProgress(existing, body);
        await env.QUIZ_KV.put(key, JSON.stringify(merged));
        return jsonResponse({ ok: true, user, hub, updatedAt: merged.updatedAt });
      }

      return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
    }

    return env.ASSETS.fetch(request);
  }
};
