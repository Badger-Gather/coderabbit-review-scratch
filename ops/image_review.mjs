#!/usr/bin/env node
/* ops/image_review.mjs — DEF-6's one-screen review pass for override images
 * (11 November 2026, Session 14; the item is from DEFECTS.md N-17).
 *
 * WHY THIS EXISTS. Nothing in the pipeline inspects image CONTENT. The publish
 * leak audit checks an image's extension against an allowlist and moves on, so a
 * photograph of a real person committed into repo/assets/img/overrides/ — the
 * folder override images are unpacked into so a human can look before
 * committing — used to pass every check silently, against site rule 5, in the
 * folder that becomes a public GitHub repository. tools/precommit_check.py now
 * refuses a new overrides image that no reviewer has approved. This screen is
 * the looking: every image in the folder, side by side, each with its state,
 * and Approve or Reject on the ones still waiting.
 *
 * WHAT AN APPROVAL IS. Approving appends one line to tools/reviewed_images.txt:
 * the file's sha256 and its path, the shape sha256sum writes. The approval is
 * bound to the bytes that were looked at — change the picture afterwards and
 * the pre-commit check refuses it again, as a new picture. Rejecting writes
 * nothing and deletes nothing: the image stays where it is, unapproved, and the
 * check will refuse it; what happens to it next is the reviewer's own call,
 * made with their hands, not this tool's.
 *
 * WHAT THE STATES MEAN.
 *   waiting — new        not yet committed, not approved: the check refuses it.
 *   waiting — changed    approved once, but the bytes on disk are not the bytes
 *                        that were approved: the check refuses it.
 *   waiting — in repo    already committed before the review rule shipped. The
 *                        check never blocks these (DEF-6's Accept), but they
 *                        were never looked at either, so they wait here too;
 *                        approving one records the review and stops it waiting.
 *   reviewed             path and sha256 both stand on the list.
 *
 * THE SERVER. It binds 127.0.0.1 only, serves image bytes only for files under
 * repo/assets/img/overrides/ (every path is resolved and prefix-checked), and
 * answers two POSTs, /approve and /reject, for those same files. Nothing else
 * is routed. It runs until Ctrl-C; approvals are written as they are made, so
 * stopping it loses nothing.
 *
 * RUN IT.
 *   node ops/image_review.mjs           the screen (prints its local address)
 *   node ops/image_review.mjs --list    every image and its state, as text
 */
import http from 'node:http';
import { appendFileSync, existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const OVERRIDES = join(ROOT, 'repo', 'assets', 'img', 'overrides');
const PREFIX = 'repo/assets/img/overrides/';
const LIST = join(ROOT, 'tools', 'reviewed_images.txt');
const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
                '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml',
                '.avif': 'image/avif' };

function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

function loadReviewed() {
  const out = new Map();
  if (!existsSync(LIST)) return out;
  for (const line of readFileSync(LIST, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const parts = t.split(/\s+/, 2);
    if (parts.length === 2) out.set(parts[1], parts[0].toLowerCase());
  }
  return out;
}

function trackedSet() {
  try {
    const out = execFileSync('git', ['ls-files', '--', PREFIX],
      { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return new Set(out.split('\n').filter(Boolean));
  } catch {
    return new Set();
  }
}

function walk(dir, base, out) {
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, base, out);
    else out.push(full.slice(base.length + 1).split(sep).join('/'));
  }
  return out;
}

/* Every image in the folder with the state the pre-commit check will act on. */
function scan() {
  if (!existsSync(OVERRIDES)) return [];
  const reviewed = loadReviewed();
  const tracked = trackedSet();
  return walk(OVERRIDES, OVERRIDES, []).map((rel) => {
    const repoPath = PREFIX + rel;
    const full = join(OVERRIDES, rel);
    const hash = sha256(full);
    const approved = reviewed.get(repoPath);
    let state;
    if (approved === hash) state = 'reviewed';
    else if (approved !== undefined) state = 'changed';
    else if (tracked.has(repoPath)) state = 'in-repo';
    else state = 'new';
    return { rel, repoPath, full, hash, state, bytes: statSync(full).size };
  });
}

if (process.argv.includes('--list')) {
  const rows = scan();
  if (!rows.length) {
    console.log('image_review: no images under ' + PREFIX + ' — nothing is waiting for review.');
  } else {
    for (const r of rows) {
      const state = { reviewed: 'reviewed', changed: 'WAITING — changed since its review',
                      'in-repo': 'WAITING — in the repo, never reviewed', new: 'WAITING — new, never reviewed' }[r.state];
      console.log(state.padEnd(38) + ' ' + r.repoPath);
    }
    const waiting = rows.filter((r) => r.state !== 'reviewed').length;
    console.log(`image_review: ${rows.length} image(s), ${waiting} waiting. The screen: node ops/image_review.mjs`);
  }
  process.exit(0);
}

const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function page(rows, rejected) {
  const card = (r) => {
    const isImg = TYPES[extname(r.rel).toLowerCase()];
    const view = isImg
      ? `<img src="/img/${encodeURIComponent(r.rel)}" alt="">`
      : '<div class="noimg">Not an image file — read it in the folder before deciding.</div>';
    const stateLine = {
      reviewed: 'Reviewed. Its approval stands in tools/reviewed_images.txt.',
      changed: 'Waiting. Approved once, but the picture changed after its review, so the check refuses it as new.',
      'in-repo': 'Waiting. Already in the repo from before this review rule; the check never blocks it, but nobody has looked at it for the record.',
      new: 'Waiting. New and unapproved: the check will refuse a commit that carries it.'
    }[r.state];
    const acts = r.state === 'reviewed' ? '' : rejected.has(r.rel)
      ? '<p class="verdict">Rejected for this sitting. It stays unapproved; the check will refuse it.</p>'
      : `<div class="acts"><button data-act="approve" data-rel="${esc(r.rel)}">Approve</button>` +
        `<button data-act="reject" data-rel="${esc(r.rel)}">Reject</button></div>` +
        `<p class="verdict" hidden></p>`;
    return `<figure class="card" data-rel="${esc(r.rel)}">
      <div class="pic">${view}</div>
      <figcaption>
        <div class="name">${esc(r.rel)}</div>
        <div class="meta">${(r.bytes / 1024).toFixed(1)} KB · sha256 ${r.hash.slice(0, 12)}…</div>
        <p class="state">${stateLine}</p>
        ${acts}
      </figcaption>
    </figure>`;
  };
  const waiting = rows.filter((r) => r.state !== 'reviewed');
  const done = rows.filter((r) => r.state === 'reviewed');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Override Image Review</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 2rem; background: #faf8f5; color: #221d18; }
  h1 { font-size: 1.4rem; } h2 { font-size: 1.05rem; margin-top: 2.2rem; }
  .sub { max-width: 65ch; line-height: 1.45; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 1rem; }
  .card { margin: 0; background: #fff; border: 1px solid #d8d0c4; border-radius: 10px; overflow: hidden; }
  .pic { background: #efe9e0; min-height: 180px; display: flex; align-items: center; justify-content: center; }
  .pic img { max-width: 100%; max-height: 320px; display: block; }
  .noimg { padding: 1rem; font-size: .9rem; }
  figcaption { padding: .8rem 1rem 1rem; }
  .name { font-weight: 600; word-break: break-all; }
  .meta { font-size: .8rem; color: #6b6156; margin-top: .2rem; }
  .state { font-size: .9rem; line-height: 1.4; }
  .acts { display: flex; gap: .5rem; }
  button { font: inherit; padding: .45rem 1rem; border-radius: 8px; border: 1px solid #8f0000;
           background: #8f0000; color: #fff; cursor: pointer; }
  button[data-act="reject"] { background: #fff; color: #8f0000; }
  .verdict { font-size: .9rem; font-weight: 600; }
  .empty { font-size: 1rem; }
</style></head><body>
<h1>Override Image Review</h1>
<p class="sub">Every image under <code>repo/assets/img/overrides/</code>, side by side.
Approving records the picture's sha256 in <code>tools/reviewed_images.txt</code>, and the
pre-commit check then lets that exact picture be committed. Rejecting writes nothing:
the picture stays unapproved and the check refuses it. Nothing here deletes a file.</p>
<h2>Waiting for review (${waiting.length})</h2>
${waiting.length ? `<div class="grid">${waiting.map(card).join('\n')}</div>` : '<p class="empty">Nothing is waiting.</p>'}
<h2>Already reviewed (${done.length})</h2>
${done.length ? `<div class="grid">${done.map(card).join('\n')}</div>` : '<p class="empty">No image has been approved yet.</p>'}
<script>
  document.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button[data-act]');
    if (!b) return;
    const card = b.closest('.card');
    const verdict = card.querySelector('.verdict');
    b.disabled = true;
    const res = await fetch('/' + b.dataset.act, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rel: b.dataset.rel })
    }).then((r) => r.json()).catch(() => ({ ok: false }));
    card.querySelector('.acts')?.remove();
    verdict.hidden = false;
    verdict.textContent = res.ok
      ? (b.dataset.act === 'approve'
          ? 'Approved. Its sha256 now stands in tools/reviewed_images.txt; commit it and the check passes.'
          : 'Rejected for this sitting. It stays unapproved; the check will refuse it.')
      : 'That did not save. The server answered: ' + (res.error || 'no answer') + '. Nothing was recorded; reload the page and try again.';
  });
</script>
</body></html>`;
}

/* A rel path from the page is only ever a file inside the overrides folder. */
function inside(rel) {
  if (!rel || typeof rel !== 'string') return null;
  const full = resolve(OVERRIDES, rel);
  if (full !== OVERRIDES && !full.startsWith(OVERRIDES + sep)) return null;
  return existsSync(full) && statSync(full).isFile() ? full : null;
}

const LIST_HEADER =
  '# Reviewed override images (DEF-6). One approval per line: <sha256>  <path>, the shape\n' +
  '# sha256sum writes. Written by ops/image_review.mjs when a reviewer approves a picture\n' +
  '# on its screen; read by tools/precommit_check.py, which refuses a new file under\n' +
  '# repo/assets/img/overrides/ whose path and sha256 do not stand here. An approval is\n' +
  '# bound to the bytes reviewed: change the picture and it is reviewed again.\n';
const rejected = new Set();

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const send = (code, type, body) => { res.writeHead(code, { 'Content-Type': type }); res.end(body); };
  if (req.method === 'GET' && url.pathname === '/') {
    send(200, 'text/html; charset=utf-8', page(scan(), rejected));
    return;
  }
  if (req.method === 'GET' && url.pathname.startsWith('/img/')) {
    const full = inside(decodeURIComponent(url.pathname.slice(5)));
    const type = full && TYPES[extname(full).toLowerCase()];
    if (!type) { send(404, 'text/plain', 'not found'); return; }
    send(200, type, readFileSync(full));
    return;
  }
  if (req.method === 'POST' && (url.pathname === '/approve' || url.pathname === '/reject')) {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      let rel = null;
      try { rel = JSON.parse(body).rel; } catch { /* answered below */ }
      const full = rel && inside(rel);
      if (!full) { send(400, 'application/json', JSON.stringify({ ok: false, error: 'that file is not in the overrides folder' })); return; }
      if (url.pathname === '/reject') {
        rejected.add(rel);
        send(200, 'application/json', JSON.stringify({ ok: true }));
        return;
      }
      const repoPath = PREFIX + rel;
      const line = sha256(full) + '  ' + repoPath;
      const already = existsSync(LIST) && readFileSync(LIST, 'utf8').split('\n').some((l) => l.trim() === line);
      if (!already) appendFileSync(LIST, (existsSync(LIST) ? '' : LIST_HEADER) + line + '\n');
      send(200, 'application/json', JSON.stringify({ ok: true }));
    });
    return;
  }
  send(404, 'text/plain', 'not found');
});

server.listen(0, '127.0.0.1', () => {
  const rows = scan();
  const waiting = rows.filter((r) => r.state !== 'reviewed').length;
  console.log(`image_review: ${rows.length} image(s) under ${PREFIX}, ${waiting} waiting for review.`);
  console.log(`image_review: the screen is at http://127.0.0.1:${server.address().port}/ — Ctrl-C stops it; approvals are already written as they are made.`);
});
