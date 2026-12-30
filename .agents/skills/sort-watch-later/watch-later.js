// Injected into https://www.youtube.com/playlist?list=WL. Defines window.WL.
window.WL = (() => {
  const sl = ms => new Promise(z => setTimeout(z, ms));
  const els = () => [...document.querySelectorAll('ytd-playlist-video-renderer')];
  const idOf = r => (r.querySelector('#video-title')?.href || '').match(/v=([^&]+)/)?.[1];
  const ids = () => els().map(idOf);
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
      return { p: i + 1, id: idOf(r), t: r.querySelector('#video-title')?.textContent.trim(), k: a?.getAttribute('href') ? c : c.split(/ and | e | y /)[0] };
    });
    for (let i = 0; i < S.rows.length; i += 5)
      await Promise.all(S.rows.slice(i, i + 5).map(async r => { r.d = await date(r.id); }));
    S.status = 'read';
  }
  // Read-only. Works out the target order and the fewest moves.
  function plan() {
    const v = r => r.d ? +new Date(r.d) : Infinity, g = new Map();
    const cmp = (a, b) => v(a) === v(b) ? a.p - b.p : v(a) - v(b);
    S.rows.forEach(r => g.set(r.k, [...(g.get(r.k) || []), r]));
    const B = [...g.values()]; B.forEach(b => b.sort(cmp)); B.sort((a, b) => cmp(a[0], b[0]));
    const T = B.flat(); S.target = T.map(r => r.id);
    localStorage.setItem('wl_target_tmp', JSON.stringify(S.target));
    let best = [0, 0];
    for (let i = 0; i < T.length;) { let j = i + 1; while (j < T.length && T[j].p > T[j - 1].p) j++; if (j - i > best[1] - best[0]) best = [i, j]; i = j; }
    S.moves = [...S.target.slice(0, best[0]).reverse().map(id => [id, 'top']), ...S.target.slice(best[1]).map(id => [id, 'bottom'])];
    return { videos: T.length, header: header(), channels: B.length, moves: S.moves.length, noDate: S.rows.filter(r => !r.d).map(r => r.p + ' ' + r.t),
      blocks: B.map(b => `${b[0].k} (${b.length}): ${b.map(r => (r.d || '?').slice(0, 10)).join(', ')}`.slice(0, 900)) };
  }
  // Current order, in chunks small enough for the tool's output limits.
  const backup = () => { const o = []; for (let i = 0; i < S.rows.length; i += 50) o.push(S.rows.slice(i, i + 50).map(r => r.id).join(' ')); return o; };

  async function move(id, w) {
    const there = () => ids().at(w === 'top' ? 0 : -1) === id;
    for (let a = 0; a < 3; a++) {
      if ((w === 'bottom' || !find(id)) && !await full()) return 'notfull';
      if (there()) return 'ok';
      const r = find(id); if (!r) return 'notfound';
      const sig = ids().slice(0, 100).join();
      r.scrollIntoView({ block: 'center' }); await sl(400);
      r.querySelector('#menu button').click(); await sl(700);
      const it = [...document.querySelectorAll('ytd-menu-popup-renderer ytd-menu-service-item-renderer, ytd-menu-popup-renderer yt-list-item-view-model')]
        .find(e => e.innerText.trim() === 'Move to ' + w && e.offsetParent);
      if (!it) { document.body.click(); await sl(800); continue; }
      it.click();
      for (let k = 0; k < 40; k++) {
        await sl(250);
        if (w === 'top') { if (there()) { await sl(600); return 'ok'; } continue; }
        const c = ids();
        if (c.length < S.n || c.at(-1) === id || c.slice(0, 100).join() !== sig) {
          await sl(500); if (!await full()) return 'notfull';
          if (there()) return 'ok';
        }
      }
    }
    return 'fail';
  }
  // Changes the playlist order. Stops at the first move that does not land.
  async function run(a = 0, b = S.moves.length) {
    S.status = 'moving';
    for (const [id, w] of S.moves.slice(a, b)) {
      const x = await move(id, w);
      if (x !== 'ok') { S.status = `stopped: ${x} ${id} ${w}`; return S.status; }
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
