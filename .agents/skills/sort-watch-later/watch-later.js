// Injected into https://www.youtube.com/playlist?list=WL. Defines window.WL.
window.WL = (() => {
  const sl = ms => new Promise(z => setTimeout(z, ms));
  const els = () => [...document.querySelectorAll('ytd-playlist-video-renderer')];
  const idOf = r => (r.querySelector('#video-title')?.href || '').match(/v=([^&]+)/)?.[1];
  const ids = () => els().map(idOf);
  const data = e => e.data || e.polymerController?.data;
  const find = id => els().find(r => idOf(r) === id);
  const header = () => +(document.body.innerText.match(/([\d.,]+) v[ií]deos?\b/i)?.[1].replace(/\D/g, '') || 0);
  const S = { log: [], status: 'idle', n: 0 };

  // Scroll until the row count reaches the header count or stops growing.
  async function loadAll() {
    let last = -1, still = 0;
    while (still < 6) {
      const n = els().length;
      if (n && n >= header() && header()) break;
      still = n === last ? still + 1 : 0; last = n;
      window.scrollTo(0, 0); await sl(60); window.scrollTo(0, 1e7); await sl(800);
    }
    return (S.n = els().length);
  }
  // Over 100 videos, YouTube collapses the list to 100 after each move: reload it all.
  async function full() {
    for (let k = 0; k < 60; k++) {
      if (els().length >= S.n) return true;
      window.scrollTo(0, 0); await sl(60); window.scrollTo(0, 1e7); await sl(300);
    }
    return false;
  }
  async function date(id) {
    for (let k = 0; k < 4; k++) {
      try {
        const d = (await (await fetch('/watch?v=' + id)).text()).match(/"publishDate":"([^"]+)"/)?.[1];
        if (d) return d;
      } catch (e) {}
      await sl(1500);
    }
    return null;
  }
  // Read-only. Run in the background, then poll WL.S.status until 'read'.
  async function read() {
    S.status = 'reading';
    await loadAll();
    S.rows = els().map((r, i) => {
      const a = r.querySelector('ytd-channel-name a'), c = a?.textContent.trim() || '?';
      // A collab ("X and Y") has no channel link: it goes under X.
      return { p: i + 1, id: idOf(r), sid: data(r)?.setVideoId, t: r.querySelector('#video-title')?.textContent.trim(), k: a?.getAttribute('href') ? c : c.split(/ and | e | y /)[0] };
    });
    for (let i = 0; i < S.rows.length; i += 5)
      await Promise.all(S.rows.slice(i, i + 5).map(async r => { r.d = await date(r.id); }));
    S.status = 'read';
  }
  // Picks the videos that stay put: one run per channel, already oldest to newest, and
  // no two runs overlapping. Searches for the largest total.
  function keep(groups) {
    const ends = new Map();
    groups.forEach((g, k) => {
      const q = g.map((r, i) => ({ p: r.p, i })).sort((a, b) => a.p - b.p);
      q.forEach((s, a) => {
        const L = [];
        for (let b = a; b < q.length; b++) {
          let m = b === a ? [s.i] : null;
          for (let c = a; c < b; c++) if (L[c] && q[c].i < q[b].i && (!m || L[c].length >= m.length)) m = [...L[c], q[b].i];
          L[b] = m;
          if (m) ends.set(q[b].p, [...(ends.get(q[b].p) || []), { k, from: s.p, m }]);
        }
      });
    });
    const n = groups.flat().length, best = [[{ w: 0, runs: [], used: new Set() }]];
    for (let p = 1; p <= n; p++) {
      // Two states differ only by the used channels that still have videos ahead.
      const ahead = groups.map(g => g.filter(r => r.p > p).length), all = new Map();
      const add = x => {
        const key = [...x.used].filter(k => ahead[k]).sort().join();
        if (!(all.get(key)?.w >= x.w)) all.set(key, x);
      };
      best[p - 1].forEach(add);
      for (const c of ends.get(p) || []) for (const x of best[c.from - 1])
        if (!x.used.has(c.k)) add({ w: x.w + c.m.length, runs: [...x.runs, c], used: new Set(x.used).add(c.k) });
      // If there are too many, drop the ones that can keep the fewest videos in the end.
      const top = x => x.w + ahead.reduce((t, m, k) => t + (x.used.has(k) ? 0 : m), 0);
      best[p] = [...all.values()].map(x => [top(x), x]).sort((a, b) => b[0] - a[0] || b[1].w - a[1].w).slice(0, 400).map(x => x[1]);
    }
    return best[n][0].runs;
  }
  // Read-only. Works out the target order and the fewest moves: [id, id to place it after].
  function plan() {
    const v = r => r.d ? +new Date(r.d) : Infinity, g = new Map();
    const cmp = (a, b) => v(a) === v(b) ? a.p - b.p : v(a) - v(b);
    S.rows.forEach(r => g.set(r.k, [...(g.get(r.k) || []), r]));
    const G = [...g.values()]; G.forEach(b => b.sort(cmp));
    const runs = keep(G), stay = new Set(runs.flatMap(c => c.m.map(i => G[c.k][i].id)));
    // Channels keep their current place. One with nothing in place goes last.
    const B = [...runs.map(c => G[c.k]), ...G.filter((_, k) => !runs.some(c => c.k === k))];
    const T = B.flat(); S.target = T.map(r => r.id);
    localStorage.setItem('wl_target_tmp', JSON.stringify(S.target));
    S.moves = T.map((r, i) => [r.id, T[i - 1]?.id ?? null]).filter(([id]) => !stay.has(id));
    return { videos: T.length, header: header(), channels: B.length, moves: S.moves.length, noDate: S.rows.filter(r => !r.d).map(r => r.p + ' ' + r.t),
      moving: S.moves.map(([id]) => { const r = S.rows.find(x => x.id === id); return `${r.p} ${r.k}: ${r.t}`.slice(0, 120); }),
      blocks: B.map(b => `${b[0].k} (${b.length}): ${b.map(r => (r.d || '?').slice(0, 10)).join(', ')}`.slice(0, 900)) };
  }
  // Current order, in chunks small enough for the tool's output limits.
  const backup = () => { const o = []; for (let i = 0; i < S.rows.length; i += 50) o.push(S.rows.slice(i, i + 50).map(r => r.id).join(' ')); return o; };

  // Places a video right after another one (after = null: at the top). "Move to top" sends
  // "move after nothing": naming a video in that request makes it land after that video.
  async function move(id, after) {
    const sid = x => S.rows.find(r => r.id === x)?.sid;
    const there = () => { const c = ids(), i = c.indexOf(id); return i >= 0 && (after ? c[i - 1] === after : i === 0); };
    if (!sid(id) || (after && !sid(after))) return 'noid';
    for (let a = 0; a < 3; a++) {
      if ((!find(id) || (after && !find(after))) && !await full()) return 'notfull';
      if (there()) return 'ok';
      const r = find(id); if (!r) return 'notfound';
      r.scrollIntoView({ block: 'center' }); await sl(400);
      r.querySelector('#menu button').click(); await sl(700);
      const act = e => data(e)?.serviceEndpoint?.playlistEditEndpoint?.actions?.[0];
      const it = [...document.querySelectorAll('ytd-menu-popup-renderer ytd-menu-service-item-renderer')]
        .find(e => e.offsetParent && act(e)?.action === 'ACTION_MOVE_VIDEO_AFTER' && act(e).setVideoId === sid(id));
      if (!it) { document.body.click(); await sl(800); continue; }
      if (after) act(it).movedSetVideoIdPredecessor = sid(after); else delete act(it).movedSetVideoIdPredecessor;
      it.click();
      for (let k = 0; k < 40; k++) {
        await sl(250);
        if (there()) { await sl(600); return 'ok'; }
        if ((!find(id) || (after && !find(after))) && !await full()) return 'notfull';
      }
    }
    return 'fail';
  }
  // Changes the playlist order. Stops at the first move that does not land.
  async function run(a = 0, b = S.moves.length) {
    S.status = 'moving';
    for (const [id, after] of S.moves.slice(a, b)) {
      const x = await move(id, after);
      if (x !== 'ok') { S.status = `stopped: ${x} ${id} after ${after}`; return S.status; }
      S.log.push(id);
    }
    return (S.status = 'done');
  }
  // Read-only. After a page reload, compare with the saved target.
  async function verify() {
    await loadAll();
    const T = JSON.parse(localStorage.getItem('wl_target_tmp') || '[]'), c = ids(), k = c.filter(x => T.includes(x));
    return { header: header(), listed: c.length, target: T.length, added: c.filter(x => !T.includes(x)), missing: T.filter(x => !c.includes(x)), orderOk: k.join() === T.filter(x => c.includes(x)).join() };
  }
  const progress = () => [S.status, S.log.length, S.moves?.length];
  // Keep s at 35 or less, so the tool call does not time out.
  async function wait(s = 30) { for (let i = 0; i < s && /^(reading|moving)$/.test(S.status); i++) await sl(1000); return progress(); }
  return { S, read, plan, backup, run, verify, wait, progress, cleanup: () => localStorage.removeItem('wl_target_tmp') };
})();
'WL ready'
