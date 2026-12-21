import {
  getSharedSermon,
  isFirebaseAdminConfigured,
  saveSharedSermon,
} from './_lib/firebaseAdmin.mjs';
import { CORS_HEADERS, jsonResponse, optionsResponse } from './_lib/prompts.mjs';

export function OPTIONS() {
  return optionsResponse();
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderSharedSermonHtml(sermon) {
  const metaParts = [
    sermon.preacher,
    sermon.church,
    sermon.series ? `Series: ${sermon.series}` : '',
    sermon.sermonDate,
  ].filter(Boolean);

  const ogDesc =
    sermon.summary ||
    (sermon.keyTakeaways[0] ? sermon.keyTakeaways[0] : 'Structured bilingual sermon notes from Sermon Voicenote');

  const renderBullets = (title, items) =>
    !items || items.length === 0
      ? ''
      : `<section class="card"><h2>${escapeHtml(title)}</h2><ul>${items
          .map((i) => `<li>${escapeHtml(i)}</li>`)
          .join('')}</ul></section>`;

  const scripturesHtml =
    !sermon.scriptures || sermon.scriptures.length === 0
      ? ''
      : `<section class="card"><h2>Scripture References</h2>${sermon.scriptures
          .map(
            (sc) => `
          <div class="verse">
            <div class="vref">${escapeHtml(sc.reference)}</div>
            ${sc.context ? `<div class="vctx">${escapeHtml(sc.context)}</div>` : ''}
            ${sc.quote ? `<blockquote>“${escapeHtml(sc.quote)}”</blockquote>` : ''}
          </div>`
          )
          .join('')}</section>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(sermon.title)} — Sermon Voicenote</title>
  <meta property="og:title" content="${escapeHtml(sermon.title)}" />
  <meta property="og:description" content="${escapeHtml(ogDesc.slice(0, 220))}" />
  <meta property="og:type" content="article" />
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #FAF7F2; color: #1C1917; margin: 0; padding: 24px 16px 64px; line-height: 1.65; }
    .wrap { max-width: 720px; margin: 0 auto; }
    .hero { background: #08101E; color: #FAF7F2; border-radius: 18px; padding: 26px 22px; margin-bottom: 18px; }
    .badge { display: inline-block; background: rgba(217, 119, 6, 0.22); color: #FCD34D; font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 999px; margin-bottom: 10px; }
    h1 { margin: 0 0 8px; font-size: 24px; line-height: 1.25; }
    .meta { color: #CBD5E1; font-size: 13px; }
    .card { background: #FFFFFF; border: 1px solid #E6DDD0; border-radius: 14px; padding: 20px; margin-bottom: 14px; }
    h2 { margin: 0 0 10px; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; color: #9A3412; }
    ul { padding-left: 18px; margin: 0; }
    li { margin-bottom: 8px; font-size: 15px; }
    .verse { background: #FEF3C7; border-left: 3px solid #B45309; padding: 10px 14px; border-radius: 8px; margin-bottom: 10px; }
    .vref { font-weight: 800; color: #78350F; font-size: 14px; }
    .vctx { font-size: 13px; color: #44403C; margin-top: 2px; }
    blockquote { margin: 6px 0 0; font-style: italic; color: #292524; font-size: 13px; }
    .footer { text-align: center; margin-top: 28px; color: #8A8178; font-size: 13px; }
    .cta { display: inline-block; margin-top: 10px; background: #9A3412; color: #FFFFFF; text-decoration: none; font-weight: 700; padding: 11px 20px; border-radius: 999px; font-size: 14px; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="hero">
      ${sermon.languages ? `<div class="badge">${escapeHtml(sermon.languages)}</div>` : ''}
      <h1>${escapeHtml(sermon.title)}</h1>
      ${metaParts.length ? `<div class="meta">${escapeHtml(metaParts.join(' • '))}</div>` : ''}
    </div>
    ${sermon.summary ? `<section class="card"><h2>Summary</h2><p style="margin:0;font-size:15px;">${escapeHtml(sermon.summary)}</p></section>` : ''}
    ${renderBullets('Key Takeaways', sermon.keyTakeaways)}
    ${scripturesHtml}
    ${renderBullets('Action Points', sermon.actionPoints)}
    ${renderBullets('Prayer Points', sermon.prayerPoints)}
    <div class="footer">
      <div>Shared with <strong>Sermon Voicenote</strong> · Multilingual AI Sermon Journal</div>
      <a class="cta" href="https://sermon-voicenote.vercel.app">Open Sermon Voicenote</a>
    </div>
  </div>
</body>
</html>`;
}

export async function GET(request) {
  const url = new URL(request.url);
  const id = (url.searchParams.get('id') || '').trim();
  if (!id) {
    return jsonResponse({ error: 'Missing sermon share id.' }, 400);
  }

  try {
    const sermon = await getSharedSermon(id);
    if (!sermon) {
      return new Response(
        '<!DOCTYPE html><html><body style="font-family:sans-serif;text-align:center;padding:60px;background:#FAF7F2;color:#1C1917;"><h2>Sermon note not found</h2><p>This shared sermon link may have expired or does not exist.</p><a href="https://sermon-voicenote.vercel.app" style="color:#9A3412;font-weight:700;">Open Sermon Voicenote</a></body></html>',
        { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
      );
    }

    if (url.searchParams.get('format') === 'json') {
      return jsonResponse({ ok: true, sermon });
    }

    return new Response(renderSharedSermonHtml(sermon), {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
        ...CORS_HEADERS,
      },
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unable to load shared sermon.' },
      500
    );
  }
}

export async function POST(request) {
  if (!isFirebaseAdminConfigured()) {
    return jsonResponse({ error: 'Sharing service is not configured.' }, 503);
  }

  try {
    const body = await request.json();
    if (!body?.title && !body?.summary) {
      return jsonResponse({ error: 'Sermon content is required to create a share link.' }, 400);
    }

    const saved = await saveSharedSermon(body);
    const shareUrl = `https://sermon-voicenote.vercel.app/s/${saved.shareId}`;

    return jsonResponse({
      ok: true,
      id: saved.shareId,
      url: shareUrl,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unable to publish share link.' },
      500
    );
  }
}
