// Token Radar — the dashboard.
//
// Reads window.RADAR (written by main.ts) and renders five views behind a hash router: Overview,
// Rankings, Discover, Compare, and a full Protocol page. No network, no framework, no build step.
// Every number comes from the same model main.ts ran; where the snapshot carries no evidence the
// page prints UNKNOWN rather than a comfortable default.
(function () {
  'use strict';

  var D = window.RADAR;
  if (!D) return;
  var view = document.getElementById('view');
  var navEl = document.getElementById('nav');
  var crumbEl = document.getElementById('crumb');
  var footEl = document.getElementById('sidefoot');
  var searchEl = document.getElementById('q');

  var S = { q: '', route: 'overview', slug: null, cmp: [] };
  var store = { watch: [] };

  // Formatting
  var nf = new Intl.NumberFormat('en-US');
  function usd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    var a = Math.abs(n);
    if (a >= 1e12) return '$' + (n / 1e12).toFixed(2) + 'T';
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + nf.format(Math.round(n));
  }
  function pct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function age(d) {
    if (d === null || d === undefined) return 'unknown';
    if (d >= 365) return (d / 365).toFixed(1) + 'y';
    return Math.round(d) + 'd';
  }
  function num(n, dp) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    return n.toFixed(dp === undefined ? 1 : dp);
  }
  function cls(n) { return n === null || n === undefined ? 'dim' : n >= 0 ? 'pos' : 'neg'; }
  function riskCls(level) { return 'badge ' + level; }

  // DOM helper
  function h(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined) return;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c === null || c === undefined || c === false) continue;
      if (Array.isArray(c)) c.forEach(function (x) { if (x) node.appendChild(x); });
      else if (typeof c === 'string' || typeof c === 'number') node.appendChild(document.createTextNode(String(c)));
      else node.appendChild(c);
    }
    return node;
  }
  function frag(children) { var f = document.createDocumentFragment(); children.forEach(function (c) { if (c) f.appendChild(c); }); return f; }

  // ── Model mirror: the category multiple, for recomputation on the page ────
  var CATM = {
    'liquid staking': 1.35, 'liquid restaking': 1.3, 'restaking': 1.3, 'perpetual': 1.3,
    'derivative': 1.25, 'dex': 1.25, 'dexs': 1.25, 'lending': 1.2, 'cdp': 1.15,
    'collateral market': 1.15, 'yield': 1.1, 'basis trading': 1.1, 'leveraged farm': 1.1,
    'rwa': 1.1, 'stablecoin': 1.05, 'insurance': 1.0, 'bridge': 0.85, 'canonical bridge': 0.85,
    'chain': 0.8, 'cex': 0.7, 'risk curator': 0.75, 'curator': 0.75,
    'onchain capital allocator': 0.7, 'allocator': 0.7, 'governance incentive': 0.65,
    'payments': 0.9, 'cefi': 0.9
  };
  function catMult(cat) {
    if (!cat) return 1;
    var hay = cat.toLowerCase(), bk = '', bv = 1;
    Object.keys(CATM).forEach(function (k) {
      if (hay.indexOf(k) >= 0 && k.length > bk.length) { bk = k; bv = CATM[k]; }
    });
    return bv;
  }
  function recompute(row) {
    var m = D.model;
    var g = Math.min(m.growth_cap, Math.max(m.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var gm = 1 + (g / 100) * m.growth_weight;
    var a = row.age_days === null || row.age_days === undefined ? m.unknown_age_days : row.age_days;
    var mm = m.maturity_floor + (Math.min(Math.max(a, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
    if (row.age_days !== null && row.age_days !== undefined && row.age_days < m.young_days) mm = Math.max(m.maturity_floor * 0.5, mm - m.young_penalty);
    var cm = row.category_multiple === undefined ? catMult(row.category) : row.category_multiple;
    return Math.max(1, Math.min(m.value_cap_usd, Math.round(row.tvl_usd * cm * m.base_multiple * gm * mm)));
  }

  // ── Watchlist, kept in localStorage where the browser allows it ───────────
  try { store.watch = JSON.parse(localStorage.getItem('tr-watch') || '[]'); } catch (e) { store.watch = []; }
  function saveWatch() { try { localStorage.setItem('tr-watch', JSON.stringify(store.watch)); } catch (e) {} }
  function isWatched(slug) { return store.watch.indexOf(slug) >= 0; }
  function toggleWatch(slug, name) {
    var i = store.watch.indexOf(slug);
    if (i >= 0) { store.watch.splice(i, 1); toast('Removed ' + name + ' from watchlist'); }
    else { store.watch.push(slug); toast('Added ' + name + ' to watchlist'); }
    saveWatch(); render();
  }
  function toast(msg) {
    var t = h('div', { class: 'toast', role: 'status', text: msg });
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2200);
  }

  // Filtering
  var BANDS = { all: [0, Infinity], micro: [0, 2.5e7], small: [2.5e7, 1e8], mid: [1e8, 5e8], large: [5e8, Infinity] };

  function matchQ(r, q) {
    if (!q) return true;
    return [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase().indexOf(q) >= 0;
  }
  function filtered(opts) {
    opts = opts || {};
    var q = S.q.trim().toLowerCase();
    var band = BANDS[opts.size || 'all'] || BANDS.all;
    return D.rows.filter(function (r) {
      if (!matchQ(r, q)) return false;
      if (opts.category && opts.category !== 'all' && (r.category || 'Other') !== opts.category) return false;
      if (opts.chain && opts.chain !== 'all' && (r.chains || []).indexOf(opts.chain) < 0) return false;
      if (opts.risk && opts.risk !== 'all' && r.risk_level !== opts.risk) return false;
      if (r.tvl_usd < band[0] || r.tvl_usd >= band[1]) return false;
      return true;
    });
  }
  function sorted(list, key, dir) {
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'intel') { av = a.intelligence_score; bv = b.intelligence_score; }
      else if (key === 'risk') { av = a.risk_score; bv = b.risk_score; }
      else if (key === 'rank') { av = a.rank; bv = b.rank; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -dir;
      if (av > bv) return dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  // Shared components
  function kpi(label, value, note, tone) {
    return h('div', { class: 'kpi' + (tone ? ' ' + tone : '') },
      h('span', { text: label }), h('b', { text: value }),
      note ? h('em', { text: note }) : null);
  }
  function meter(pctVal, tone) {
    var w = Math.max(2, Math.min(100, pctVal));
    return h('div', { class: 'meter' },
      h('div', { class: 'track' }, h('i', { class: tone || '', style: 'width:' + w + '%' })),
      h('span', { class: 'num', text: num(pctVal) }));
  }
  function riskBadge(level, score) {
    return h('span', { class: riskCls(level), text: level + (score !== undefined ? ' ' + score : '') });
  }
  function barList(items, valueKey, labelKey, fmt) {
    var max = Math.max.apply(null, items.map(function (i) { return i[valueKey]; }).concat([1]));
    return h('div', { class: 'bars' }, items.map(function (i) {
      return h('div', { class: 'bar-row' },
        h('span', { text: i[labelKey], title: i[labelKey] }),
        h('div', { class: 'track' }, h('i', { style: 'width:' + Math.max(2, (i[valueKey] / max) * 100) + '%' })),
        h('b', { text: fmt ? fmt(i[valueKey]) : nf.format(i[valueKey]) }));
    }));
  }
  function emptyState(title, msg, action) {
    return h('div', { class: 'card' }, h('div', { class: 'empty' },
      h('h3', { text: title }), h('p', { text: msg }),
      action ? h('button', { class: 'btn primary', type: 'button', text: action.label, onclick: action.fn }) : null));
  }

  // Navigation
  var ROUTES = [
    { id: 'overview', label: 'Overview', icon: '◈' },
    { id: 'rankings', label: 'Rankings', icon: '≡' },
    { id: 'discover', label: 'Discover', icon: '◎' },
    { id: 'compare', label: 'Compare', icon: '⇄' },
    { id: 'watchlist', label: 'Watchlist', icon: '☆' }
  ];

  function buildNav() {
    navEl.textContent = '';
    navEl.appendChild(h('div', { class: 'nav-lbl', text: 'Intelligence' }));
    ROUTES.forEach(function (r) {
      navEl.appendChild(h('a', {
        href: '#' + r.id,
        'aria-current': S.route === r.id ? 'page' : null,
        onclick: function (e) { e.preventDefault(); go(r.id); }
      }, h('i', { 'aria-hidden': 'true', text: r.icon }), h('span', { text: r.label })));
    });
    footEl.textContent = '';
    footEl.appendChild(h('span', { text: 'snapshot ' + D.as_of }));
    footEl.appendChild(h('span', { text: D.model_version }));
    footEl.appendChild(h('span', { text: D.board_size + ' rows' }));
  }

  function crumb(parts) {
    crumbEl.textContent = '';
    parts.forEach(function (p, i) {
      if (i) crumbEl.appendChild(h('span', { text: '/' }));
      crumbEl.appendChild(p.href ? h('a', { href: p.href, text: p.label }) : h('b', { text: p.label }));
    });
  }

  function go(route, slug) {
    S.route = route;
    S.slug = slug || null;
    var hash = '#' + route + (slug ? '/' + slug : '');
    if (window.location.hash !== hash) window.history.pushState(null, '', hash);
    render();
    view.scrollTop = 0;
    window.scrollTo(0, 0);
  }

  // ── VIEW: Overview ────────────────────────────────────────────────────────
  function viewOverview() {
    var a = D.aggregates;
    var top = sorted(D.rows, 'intel', -1).slice(0, 8);
    var sigs = D.signals.slice(0, 6);

    crumb([{ label: 'Overview' }]);

    return frag([
      h('div', { class: 'page-head' },
        h('div', null,
          h('h1', { text: 'See the signal before the market' }),
          h('p', { class: 'sub', text: D.board_size + ' pre-token protocols scored from a sealed DefiLlama snapshot of ' + nf.format(a.total_protocols) + ' protocols, dated ' + D.as_of + '. Every figure below is computed from that one file: no live feed, no estimate dressed as a fact.' })
        ),
        h('div', { class: 'tags' },
          h('span', { class: 'tag', text: 'Snapshot ' + D.as_of }),
          h('span', { class: 'tag', text: D.model_version })
        )
      ),

      h('div', { class: 'kpis' },
        kpi('Protocols tracked', nf.format(a.total_protocols), 'in the sealed snapshot'),
        kpi('Board TVL', usd(a.board_tvl_usd), 'across ' + a.pre_token_count + ' pre-token protocols'),
        kpi('Emerging', nf.format(a.emerging_count), 'score ≥60 and risk ≤40', 'accent'),
        kpi('High risk', nf.format(a.high_risk_count), 'risk score ≥61', 'danger'),
        kpi('Avg intelligence', num(a.avg_intelligence), 'of 100, board-wide'),
        kpi('Avg risk', num(a.avg_risk), 'of 100, higher is riskier', 'warn')
      ),

      h('div', { class: 'grid-2' },
        h('div', { class: 'card' },
          h('div', { class: 'card-head' }, h('h2', { text: 'Intelligence score distribution' }),
            h('span', { class: 'dim', text: '0–100' })),
          h('div', { class: 'card-body' },
            barList(a.score_bands, 'count', 'label'),
            h('p', { class: 'sub', style: 'margin-top:12px', text: 'Six weighted components: liquidity depth, growth momentum, category quality, longevity, ecosystem breadth and data completeness. A component with no input is excluded and its weight redistributed, never scored at a default.' }))),

        h('div', { class: 'card' },
          h('div', { class: 'card-head' }, h('h2', { text: 'Risk distribution' }),
            h('span', { class: 'dim', text: 'higher = riskier' })),
          h('div', { class: 'card-body' },
            barList(a.risk_bands, 'count', 'label'),
            h('p', { class: 'sub', style: 'margin-top:12px', text: 'No protocol is marked low-risk on missing evidence: the snapshot carries no audit, ownership or contract data, so every protocol carries an explicit unverifiable-security charge and those five dimensions print as UNKNOWN.' })))
      ),

      h('div', { class: 'grid-2' },
        h('div', { class: 'card' },
          h('div', { class: 'card-head' }, h('h2', { text: 'Category composition' })),
          h('div', { class: 'card-body' }, barList(a.categories.slice(0, 9), 'count', 'name'))),
        h('div', { class: 'card' },
          h('div', { class: 'card-head' }, h('h2', { text: 'Chain composition' })),
          h('div', { class: 'card-body' }, barList(a.chains.slice(0, 9), 'count', 'name')))
      ),

      h('div', { class: 'card' },
        h('div', { class: 'card-head' },
          h('h2', { text: 'Top ranked by intelligence' }),
          h('a', { href: '#rankings', onclick: function (e) { e.preventDefault(); go('rankings'); }, text: 'All rankings →' })),
        h('div', { class: 'card-body tight' },
          h('div', { class: 'tw' }, h('table', null,
            h('thead', null, h('tr', null,
              h('th', { text: 'Rank' }), h('th', { text: 'Protocol' }), h('th', { text: 'TVL' }),
              h('th', { text: '7d' }), h('th', { text: 'Intelligence' }), h('th', { text: 'Risk' }))),
            h('tbody', null, top.map(function (r) {
              return h('tr', { class: 'click', onclick: function () { go('protocol', r.slug); } },
                h('td', { class: 'num', text: '#' + r.rank }),
                h('td', null, h('div', { class: 'proto' },
                  h('b', { text: r.name }),
                  h('span', { text: (r.category || 'Other') + ' · ' + (r.chains[0] || 'unnamed') }))),
                h('td', { class: 'num', text: usd(r.tvl_usd) }),
                h('td', { class: 'num ' + cls(r.change_7d), text: pct(r.change_7d) }),
                h('td', null, meter(r.intelligence_score)),
                h('td', null, riskBadge(r.risk_level, r.risk_score)));
            })))))),

      h('div', { class: 'card' },
        h('div', { class: 'card-head' },
          h('h2', { text: 'Latest discovery signals' }),
          h('a', { href: '#discover', onclick: function (e) { e.preventDefault(); go('discover'); }, text: 'All signals →' })),
        h('div', { class: 'card-body' }, h('div', { class: 'signals' }, sigs.map(signalCard))))
    ]);
  }

  // ── VIEW: Rankings ────────────────────────────────────────────────────────
  var rk = { category: 'all', chain: 'all', size: 'all', risk: 'all', sort: 'rank', dir: 1 };

  function viewRankings() {
    crumb([{ label: 'Rankings' }]);
    var cats = Array.from(new Set(D.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(D.rows.reduce(function (x, r) { return x.concat(r.chains || []); }, []))).sort();
    var list = sorted(filtered(rk), rk.sort, rk.dir);
    var maxImp = list.length ? list[0].implied_value_usd || 1 : 1;

    function sel(id, label, opts, val, on) {
      var s = h('select', { id: id, 'aria-label': label }, opts.map(function (o) {
        return h('option', { value: o.v, text: o.t, selected: o.v === val ? 'selected' : null });
      }));
      s.addEventListener('change', function () { on(s.value); render(); });
      return h('div', { class: 'ctl' }, h('label', { for: id, text: label }), s);
    }
    function th(key, label) {
      return h('th', null, h('button', {
        type: 'button',
        onclick: function () { if (rk.sort === key) rk.dir = -rk.dir; else { rk.sort = key; rk.dir = key === 'name' ? 1 : -1; } render(); }
      }, label, rk.sort === key ? h('span', { 'aria-hidden': 'true', text: rk.dir < 0 ? ' ▾' : ' ▴' }) : null));
    }

    return frag([
      h('div', { class: 'page-head' },
        h('div', null,
          h('h1', { text: 'Protocol rankings' }),
          h('p', { class: 'sub', text: 'Every pre-token protocol on the board, ranked by implied launch value. Select a row for the full protocol page: score breakdown, valuation scenarios, risk evidence and the activity plan.' }))
      ),
      h('div', { class: 'card' },
        h('div', { class: 'controls' },
          sel('rk-cat', 'Category', [{ v: 'all', t: 'All categories' }].concat(cats.map(function (c) { return { v: c, t: c }; })), rk.category, function (v) { rk.category = v; }),
          sel('rk-chain', 'Chain', [{ v: 'all', t: 'All chains' }].concat(chains.map(function (c) { return { v: c, t: c }; })), rk.chain, function (v) { rk.chain = v; }),
          sel('rk-size', 'TVL', [{ v: 'all', t: 'Any TVL' }, { v: 'micro', t: 'Under $25M' }, { v: 'small', t: '$25M–$100M' }, { v: 'mid', t: '$100M–$500M' }, { v: 'large', t: 'Over $500M' }], rk.size, function (v) { rk.size = v; }),
          sel('rk-risk', 'Risk', [{ v: 'all', t: 'Any risk' }, { v: 'low', t: 'Low' }, { v: 'moderate', t: 'Moderate' }, { v: 'elevated', t: 'Elevated' }, { v: 'high', t: 'High' }, { v: 'critical', t: 'Critical' }], rk.risk, function (v) { rk.risk = v; }),
          h('span', { class: 'count', text: list.length + ' of ' + D.board_size + ' rows' })
        ),
        h('div', { class: 'tw' }, h('table', null,
          h('thead', null, h('tr', null,
            th('rank', 'Rank'), th('name', 'Protocol'), h('th', { text: 'Category' }),
            th('intel', 'Intelligence'), th('tvl', 'TVL'), th('growth', '7d'),
            th('risk', 'Risk'), th('age', 'Age'), th('implied', 'Implied value'), h('th', { text: '' }))),
          h('tbody', null, list.length === 0
            ? h('tr', null, h('td', { colspan: '10' }, h('div', { class: 'empty' },
                h('h3', { text: 'No protocol matches those filters' }),
                h('p', { text: 'Widen the category, chain, TVL band or risk filter to see the board again.' }))))
            : list.map(function (r) {
                return h('tr', { class: 'click', onclick: function () { go('protocol', r.slug); } },
                  h('td', { class: 'num', text: '#' + r.rank }),
                  h('td', null, h('div', { class: 'proto' },
                    h('b', { text: r.name }),
                    h('span', { text: (r.chains || []).slice(0, 2).join(', ') || 'unnamed chain' }))),
                  h('td', { class: 'dim', text: r.category || 'Other' }),
                  h('td', null, meter(r.intelligence_score)),
                  h('td', { class: 'num', text: usd(r.tvl_usd) }),
                  h('td', { class: 'num ' + cls(r.change_7d), text: pct(r.change_7d) }),
                  h('td', null, riskBadge(r.risk_level, r.risk_score)),
                  h('td', { class: 'num dim', text: age(r.age_days) }),
                  h('td', null, h('div', { class: 'meter' },
                    h('div', { class: 'track' }, h('i', { style: 'width:' + Math.max(2, (r.implied_value_usd / maxImp) * 100) + '%' })),
                    h('span', { class: 'num', text: usd(r.implied_value_usd) }))),
                  h('td', null, h('button', {
                    class: 'btn', type: 'button', text: isWatched(r.slug) ? '★' : '☆',
                    'aria-label': (isWatched(r.slug) ? 'Remove ' : 'Add ') + r.name + ' to watchlist',
                    onclick: function (e) { e.stopPropagation(); toggleWatch(r.slug, r.name); }
                  })));
              }))
        ))
      )
    ]);
  }

  // ── VIEW: Discover ────────────────────────────────────────────────────────
  var disc = { type: 'all' };
  var SIG_LABEL = {
    'high-momentum': 'High momentum', 'new-discovery': 'New discovery',
    'ecosystem-growth': 'Ecosystem growth', 'unusual-activity': 'Unusual activity',
    'high-risk': 'High risk', 'long-pre-token': 'Long pre-token'
  };

  function signalCard(s) {
    return h('div', { class: 'sig ' + s.severity },
      h('div', { class: 'sig-body' },
        h('div', { class: 'sig-top' },
          h('b', { text: s.name }),
          h('span', { class: 'badge ' + s.severity, text: SIG_LABEL[s.signal_type] || s.signal_type }),
          h('span', { class: 'dim', text: (s.chains || []).slice(0, 2).join(', ') }),
          h('a', { href: '#protocol/' + s.slug, style: 'margin-left:auto;font-size:11.5px', text: 'Open →',
            onclick: function (e) { e.preventDefault(); go('protocol', s.slug); } })),
        h('div', { class: 'sig-h', text: s.headline }),
        h('div', { class: 'sig-ev' }, (s.evidence || []).map(function (e) { return h('span', { text: e }); }))));
  }

  function viewDiscover() {
    crumb([{ label: 'Discover' }]);
    var types = ['all'].concat(Object.keys(SIG_LABEL));
    var list = D.signals.filter(function (s) { return disc.type === 'all' || s.signal_type === disc.type; });
    var counts = {};
    D.signals.forEach(function (s) { counts[s.signal_type] = (counts[s.signal_type] || 0) + 1; });

    return frag([
      h('div', { class: 'page-head' },
        h('div', null,
          h('h1', { text: 'Alpha discovery' }),
          h('p', { class: 'sub', text: 'Signals derived from observable change in the snapshot: a protocol that grew, one that appeared, one that spread across chains, one that moved sharply, one that carries risk. Each signal states its evidence and nothing more — a signal is a reason to look, never a prediction.' }))
      ),
      h('div', { class: 'card' },
        h('div', { class: 'controls' },
          h('div', { class: 'ctl' }, h('label', { text: 'Signal class' }),
            h('div', { class: 'pills' }, types.map(function (t) {
              return h('button', {
                type: 'button', 'aria-pressed': disc.type === t ? 'true' : 'false',
                text: t === 'all' ? 'All (' + D.signals.length + ')' : (SIG_LABEL[t] || t) + ' (' + (counts[t] || 0) + ')',
                onclick: function () { disc.type = t; render(); }
              });
            }))),
          h('span', { class: 'count', text: list.length + ' signals' })),
        h('div', { class: 'card-body' },
          list.length === 0
            ? h('div', { class: 'empty' }, h('h3', { text: 'No signal in this class' }),
                h('p', { text: 'The snapshot produced no observation of this kind. Pick another class.' }))
            : h('div', { class: 'signals' }, list.map(signalCard)))
      )
    ]);
  }

  // ── VIEW: Compare ─────────────────────────────────────────────────────────
  function viewCompare() {
    crumb([{ label: 'Compare' }]);
    var picked = S.cmp.map(function (slug) {
      return D.rows.filter(function (r) { return r.slug === slug; })[0];
    }).filter(Boolean);

    var options = sorted(D.rows, 'intel', -1).slice(0, 120);

    var addSel = h('select', { 'aria-label': 'Add a protocol to compare' },
      h('option', { value: '', text: 'Add a protocol…' }),
      options.map(function (r) {
        return h('option', { value: r.slug, text: r.name + ' — ' + usd(r.tvl_usd) + ' TVL' });
      }));
    addSel.addEventListener('change', function () {
      if (addSel.value && S.cmp.indexOf(addSel.value) < 0 && S.cmp.length < 5) {
        S.cmp.push(addSel.value); render();
      } else if (S.cmp.length >= 5) { toast('Compare holds at most five protocols'); }
    });

    var METRICS = [
      { k: 'TVL', f: function (r) { return r.tvl_usd; }, fmt: usd, hi: 'max' },
      { k: '7d growth', f: function (r) { return r.change_7d; }, fmt: pct, hi: 'max' },
      { k: 'Intelligence', f: function (r) { return r.intelligence_score; }, fmt: function (v) { return num(v); }, hi: 'max' },
      { k: 'Risk', f: function (r) { return r.risk_score; }, fmt: function (v) { return String(v); }, hi: 'min' },
      { k: 'Age', f: function (r) { return r.age_days; }, fmt: age, hi: 'max' },
      { k: 'Implied value', f: function (r) { return r.implied_value_usd; }, fmt: usd, hi: 'max' },
      { k: 'Chains', f: function (r) { return (r.chains || []).length; }, fmt: function (v) { return String(v); }, hi: 'max' },
      { k: 'Category', f: function (r) { return r.category; }, fmt: function (v) { return v || 'Other'; }, hi: null }
    ];

    function cellClass(metric, row) {
      if (!metric.hi || picked.length < 2) return '';
      var vals = picked.map(function (r) { var v = metric.f(r); return v === null || v === undefined ? null : v; }).filter(function (v) { return v !== null; });
      if (vals.length < 2) return '';
      var best = metric.hi === 'max' ? Math.max.apply(null, vals) : Math.min.apply(null, vals);
      var mine = metric.f(row);
      if (mine === null || mine === undefined) return '';
      return mine === best ? 'best' : '';
    }

    return frag([
      h('div', { class: 'page-head' },
        h('div', null,
          h('h1', { text: 'Compare protocols' }),
          h('p', { class: 'sub', text: 'Two to five protocols side by side on the metrics the snapshot actually carries. The best value in each row is marked; metrics the snapshot cannot answer are absent rather than guessed.' }))
      ),
      h('div', { class: 'card' },
        h('div', { class: 'controls' },
          h('div', { class: 'ctl' }, h('label', { text: 'Add protocol' }), addSel),
          picked.length ? h('button', { class: 'btn', type: 'button', text: 'Clear all', onclick: function () { S.cmp = []; render(); } }) : null,
          h('span', { class: 'count', text: picked.length + ' / 5 selected' })),
        h('div', { class: 'card-body tight' },
          picked.length === 0
            ? h('div', { class: 'empty' },
                h('h3', { text: 'Pick two to five protocols' }),
                h('p', { text: 'Use the selector above. A useful comparison is two protocols in the same category with different TVL, or the same protocol across two risk bands.' }))
            : h('div', { class: 'cmp' }, h('table', null,
                h('thead', null, h('tr', null,
                  h('th', { text: 'Metric' }),
                  picked.map(function (r) {
                    return h('th', null, h('div', { class: 'proto' },
                      h('b', { text: r.name }),
                      h('span', { text: '#' + r.rank + ' · ' + (r.category || 'Other') })));
                  }))),
                h('tbody', null, METRICS.map(function (m) {
                  return h('tr', null,
                    h('td', { class: 'dim', text: m.k }),
                    picked.map(function (r) {
                      var v = m.f(r);
                      return h('td', { class: 'num ' + cellClass(m, r), text: v === null || v === undefined ? '—' : m.fmt(v) });
                    }));
                }), h('tr', null,
                  h('td', { class: 'dim', text: 'Risk level' }),
                  picked.map(function (r) { return h('td', null, riskBadge(r.risk_level, r.risk_score)); })),
                  h('tr', null,
                  h('td', { class: 'dim', text: '' }),
                  picked.map(function (r) {
                    return h('td', null,
                      h('button', { class: 'btn', type: 'button', text: 'Open →', onclick: function () { go('protocol', r.slug); } }),
                      h('button', { class: 'btn', type: 'button', text: '✕', 'aria-label': 'Remove ' + r.name,
                        style: 'margin-left:6px', onclick: function () { S.cmp = S.cmp.filter(function (x) { return x !== r.slug; }); render(); } }));
                  }))
                )))
        ))
    ]);
  }

  // ── VIEW: Watchlist ───────────────────────────────────────────────────────
  function viewWatchlist() {
    crumb([{ label: 'Watchlist' }]);
    var rows = D.rows.filter(function (r) { return isWatched(r.slug); });
    return frag([
      h('div', { class: 'page-head' },
        h('div', null,
          h('h1', { text: 'Watchlist' }),
          h('p', { class: 'sub', text: 'Protocols you are tracking. The list is kept in this browser only: there is no account and no server, so it does not follow you to another device, and no alert can be delivered to you. What the list gives you is a short board to re-read each time the snapshot is rebuilt.' }))
      ),
      rows.length === 0
        ? emptyState('Nothing on the watchlist yet',
            'Open any protocol from Rankings or Discover and press the star. The list persists in this browser.',
            { label: 'Go to rankings', fn: function () { go('rankings'); } })
        : h('div', { class: 'card' }, h('div', { class: 'tw' }, h('table', null,
            h('thead', null, h('tr', null,
              h('th', { text: 'Rank' }), h('th', { text: 'Protocol' }), h('th', { text: 'TVL' }),
              h('th', { text: '7d' }), h('th', { text: 'Intelligence' }), h('th', { text: 'Risk' }), h('th', { text: '' }))),
            h('tbody', null, rows.map(function (r) {
              return h('tr', { class: 'click', onclick: function () { go('protocol', r.slug); } },
                h('td', { class: 'num', text: '#' + r.rank }),
                h('td', null, h('div', { class: 'proto' }, h('b', { text: r.name }), h('span', { text: r.category || 'Other' }))),
                h('td', { class: 'num', text: usd(r.tvl_usd) }),
                h('td', { class: 'num ' + cls(r.change_7d), text: pct(r.change_7d) }),
                h('td', null, meter(r.intelligence_score)),
                h('td', null, riskBadge(r.risk_level, r.risk_score)),
                h('td', null, h('button', { class: 'btn', type: 'button', text: '★',
                  onclick: function (e) { e.stopPropagation(); toggleWatch(r.slug, r.name); } })));
            })))))
    ]);
  }

  // ── VIEW: Protocol detail ─────────────────────────────────────────────────
  // Why this protocol sits where it does: every clause derives from the row and the board, so each
  // sentence can be checked against the numbers printed beside it.
  function explainRank(r) {
    var peers = D.rows.filter(function (x) { return (x.category || 'Other') === (r.category || 'Other'); });
    var peerVals = peers.map(function (x) { return x.implied_value_usd; }).sort(function (a, b) { return a - b; });
    var median = peerVals.length ? peerVals[Math.floor(peerVals.length / 2)] : r.implied_value_usd;
    var peerRank = peers.filter(function (x) { return x.implied_value_usd > r.implied_value_usd; }).length + 1;
    var cm = r.category_multiple === undefined ? catMult(r.category) : r.category_multiple;
    var beats = D.board_size - r.rank;

    // The counterfactual: what the same TVL would imply at the baseline multiple of 1.0.
    var atBaseline = cm === 0 ? r.implied_value_usd : Math.round((r.implied_value_usd / cm) * 1);

    var lines = [];
    lines.push('Ranked #' + r.rank + ' of ' + D.board_size + ', ahead of ' + beats + ' protocol' + (beats === 1 ? '' : 's') + ' on implied value.');

    // Which input carried the rank: TVL is the dominant term by construction, so name its share.
    lines.push('Its ' + usd(r.tvl_usd) + ' of TVL is the largest single term: at the board\'s base multiple of ×' + D.model.base_multiple + ', that alone is ' + usd(r.tvl_usd * D.model.base_multiple) + ' before any adjustment.');

    // The category term, stated as what it cost or earned against the neutral baseline.
    if (cm > 1) {
      lines.push('Its category (' + (r.category || 'Other') + ') earns a ×' + cm.toFixed(2) + ' multiple — above the 1.0 baseline — because a venue with fee flow has a claim a buyer can price.');
    } else if (cm < 1) {
      lines.push('Its category (' + (r.category || 'Other') + ') carries a ×' + cm.toFixed(2) + ' multiple, below the 1.0 baseline: at a neutral multiple the same TVL would imply ' + usd(atBaseline) + ' instead of ' + usd(r.implied_value_usd) + '. The model is saying this venue hands out less float than its TVL suggests.');
    } else {
      lines.push('Its category (' + (r.category || 'Other') + ') scores at the 1.0 baseline: the model has no claim that it is worth more or less per dollar of TVL.');
    }

    // Momentum and maturity, named with their direction.
    var g = r.change_7d;
    lines.push(g === null
      ? 'No seven-day change is recorded, so the growth term contributes nothing and the value rests on TVL, category and age alone.'
      : 'Seven-day TVL change of ' + pct(g) + ' gives a growth multiplier of ×' + r.growth_multiplier + (g < 0 ? ', which pulls the value down.' : ', which lifts it.'));

    lines.push('Its maturity multiplier is ×' + r.maturity_multiplier + (r.age_days === null ? ' — computed from the unknown-age fallback of ' + D.model.unknown_age_days + ' days, because no listing date is recorded.' : ' over ' + age(r.age_days) + ' with no token on record.'));

    // The peer comparison, which is the part a reader can act on.
    if (peers.length > 1) {
      lines.push('Among the ' + peers.length + ' ' + (r.category || 'Other') + ' protocols on the board it ranks #' + peerRank + ' by implied value; the category median is ' + usd(median) + '.');
    }

    return lines;
  }

  function viewProtocol(slug) {
    var r = D.rows.filter(function (x) { return x.slug === slug; })[0];
    if (!r) {
      crumb([{ label: 'Not found' }]);
      return emptyState('No such protocol', 'That slug is not on this board. It may be a live-token protocol, which the board sets aside.',
        { label: 'Back to rankings', fn: function () { go('rankings'); } });
    }
    crumb([{ label: 'Rankings', href: '#rankings' }, { label: r.name }]);

    var rec = recompute(r);
    var agrees = rec === r.implied_value_usd;
    var cm = r.category_multiple === undefined ? catMult(r.category) : r.category_multiple;

    // Score parts
    var parts = r.intelligence_parts || [];
    var scoreCard = h('div', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', { text: 'Intelligence score' }),
        h('span', { class: 'num', style: 'color:var(--green);font-size:16px', text: num(r.intelligence_score) + ' / 100' })),
      h('div', { class: 'card-body' },
        h('div', { class: 'bars' }, parts.map(function (p) {
          var w = p.score === null ? 0 : Math.max(2, p.score);
          return h('div', { class: 'bar-row' },
            h('span', { text: p.label, title: p.note }),
            h('div', { class: 'track' }, h('i', { style: 'width:' + w + '%' })),
            h('b', { text: p.score === null ? 'excl.' : num(p.score) }));
        })),
        h('div', { class: 'rows', style: 'margin-top:12px' }, parts.map(function (p) {
          return h('div', { class: 'row' },
            h('span', { text: p.label + ' · weight ' + num(p.weight) + '%' }),
            h('b', { text: p.score === null ? 'excluded — ' + p.note : num(p.points) + ' pts · ' + p.note }));
        })),
        (r.intelligence_excluded || []).length
          ? h('p', { class: 'sub', style: 'margin-top:10px', text: 'Excluded for missing input, with their weight redistributed: ' + r.intelligence_excluded.join(', ') + '.' })
          : null));

    // Risk
    var riskCard = h('div', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', { text: 'Risk assessment' }),
        riskBadge(r.risk_level, r.risk_score)),
      h('div', { class: 'card-body' },
        h('div', { class: 'rows' }, (r.risk_factors || []).map(function (f) {
          return h('div', { class: 'row' },
            h('span', { text: f.label + (f.known ? '' : ' (unverifiable)') }),
            h('b', { style: f.known ? '' : 'color:var(--warn)', text: f.points + ' / ' + f.max }));
        })),
        h('h4', { style: 'margin:16px 0 8px', text: 'Not verifiable from the snapshot' }),
        h('ul', { class: 'unknown-list' }, (r.risk_unknown || []).map(function (u) {
          return h('li', { text: u + ' — UNKNOWN' });
        })),
        h('p', { class: 'sub', style: 'margin-top:10px', text: 'These dimensions are not in the sealed snapshot. They are printed as unknown rather than assumed safe, and the score carries an explicit charge for the gap.' })));

    // Valuation
    var sc = r.scenarios || [];
    var valCard = h('div', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', { text: 'Valuation' }),
        h('span', { class: 'dim', text: 'model estimate' })),
      h('div', { class: 'card-body' },
        h('div', { class: 'eq', text: 'implied = round( TVL × category × ' + D.model.base_multiple + ' × growth × maturity )' }),
        h('div', { class: 'rows', style: 'margin-top:12px' },
          h('div', { class: 'row' }, h('span', { text: 'TVL' }), h('b', { text: usd(r.tvl_usd) })),
          h('div', { class: 'row' }, h('span', { text: 'Category multiple' }), h('b', { text: '×' + cm.toFixed(2) })),
          h('div', { class: 'row' }, h('span', { text: 'Growth multiplier' }), h('b', { text: '×' + r.growth_multiplier })),
          h('div', { class: 'row' }, h('span', { text: 'Maturity multiplier' }), h('b', { text: '×' + r.maturity_multiplier })),
          h('div', { class: 'row total' }, h('span', { text: 'Implied value' }), h('b', { text: usd(r.implied_value_usd) }))),
        h('h4', { style: 'margin:16px 0 8px', text: 'Scenarios' }),
        h('div', { class: 'rows' }, sc.map(function (s) {
          return h('div', { class: 'row' },
            h('span', { text: s.label + ' · category ×' + s.category_multiple + ', growth ' + pct(s.growth_pct) }),
            h('b', { text: usd(s.implied_value_usd) }));
        })),
        h('p', { class: 'sub', style: 'margin-top:10px', text: 'The page recomputes this row as ' + usd(rec) + (agrees ? ', the same number board.json carries.' : ' — which differs from the board, so the data would be stale.') + ' This is a model estimate, never a market capitalization or a promise of a future price.' })));

    // Activity plan
    var planCard = h('div', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', { text: 'Activity plan' }),
        h('span', { class: 'dim', text: 'derived from the record' })),
      h('div', { class: 'card-body' },
        h('ol', { class: 'steps' }, (r.farm_steps || []).map(function (s) {
          var at = s.indexOf(' Cost: ');
          return h('li', null,
            h('b', { text: at >= 0 ? s.slice(0, at) : s }),
            h('span', { class: 'cost', text: at >= 0 ? s.slice(at + 1) : '' }));
        })),
        h('p', { class: 'sub', style: 'margin-top:14px', text: 'These are normal protocol interactions with their estimated cost and time. They are not an airdrop claim, a reward promise or a guarantee of any allocation: the snapshot records no campaign, and a protocol that records no token may never issue one.' })));

    // Record
    var recCard = h('div', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', { text: 'Record' })),
      h('div', { class: 'card-body' }, h('div', { class: 'rows' },
        h('div', { class: 'row' }, h('span', { text: 'First tracked' }), h('b', { text: r.listed_at || 'not recorded' })),
        h('div', { class: 'row' }, h('span', { text: 'Age with no token' }), h('b', { text: age(r.age_days) })),
        h('div', { class: 'row' }, h('span', { text: 'Market cap on record' }), h('b', { text: r.mcap_usd === null ? 'none — records no token' : usd(r.mcap_usd) })),
        h('div', { class: 'row' }, h('span', { text: 'Chains' }), h('b', { text: (r.chains || []).join(', ') || 'unnamed' })),
        h('div', { class: 'row' }, h('span', { text: 'Snapshot' }), h('b', { text: D.as_of }))),
        h('p', { class: 'sub', style: 'margin-top:10px', text: 'The snapshot records no token for this protocol. That is a statement about DefiLlama\'s record at ' + D.as_of + ', not proof that no token exists.' })));

    // Why this ranks here
    var whyCard = h('div', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', { text: 'Why this ranks here' }),
        h('span', { class: 'dim', text: 'every clause is checkable' })),
      h('div', { class: 'card-body' },
        h('ol', { class: 'why' }, explainRank(r).map(function (line) {
          return h('li', { text: line });
        })),
        h('p', { class: 'sub', style: 'margin-top:12px', text: 'Each sentence above follows from the row printed beside it. Change any input in the snapshot and the sentence changes with it: there is no hand-written ranking anywhere in this board.' })));

    return frag([
      h('div', { class: 'detail-head' },
        h('div', { class: 'detail-title' },
          h('div', { class: 'tags' },
            h('span', { class: 'tag', text: 'Rank #' + r.rank + ' of ' + D.board_size }),
            h('span', { class: 'tag', text: r.category || 'Other' }),
            riskBadge(r.risk_level, r.risk_score),
            h('span', { class: 'badge unknown', text: 'no token on record' })),
          h('h1', { text: r.name }),
          h('p', { class: 'sub', text: (r.chains || []).join(' · ') || 'unnamed chain' })),
        h('div', { style: 'display:flex;gap:8px' },
          h('button', { class: 'btn', type: 'button', text: isWatched(r.slug) ? '★ Watching' : '☆ Watch',
            onclick: function () { toggleWatch(r.slug, r.name); } }),
          h('button', { class: 'btn', type: 'button', text: 'Compare',
            onclick: function () { if (S.cmp.indexOf(r.slug) < 0) S.cmp.push(r.slug); go('compare'); } }))
      ),
      h('div', { class: 'kpis' },
        kpi('TVL', usd(r.tvl_usd), 'snapshot ' + D.as_of),
        kpi('Implied value', usd(r.implied_value_usd), 'model estimate', 'accent'),
        kpi('7d growth', pct(r.change_7d), 'seven-day TVL change'),
        kpi('Intelligence', num(r.intelligence_score), 'of 100'),
        kpi('Risk', String(r.risk_score), r.risk_level, r.risk_score >= 61 ? 'danger' : r.risk_score >= 41 ? 'warn' : ''),
        kpi('Age', age(r.age_days), 'with no token on record')),
      h('div', { class: 'grid-2' }, scoreCard, riskCard),
      whyCard,
      h('div', { class: 'grid-2' }, valCard, recCard),
      planCard
    ]);
  }

  // Router
  function parseHash() {
    var raw = window.location.hash.replace(/^#/, '');
    if (!raw) return { route: 'overview', slug: null };
    var parts = raw.split('/');
    return { route: parts[0] || 'overview', slug: parts[1] || null };
  }

  function render() {
    buildNav();
    view.textContent = '';
    view.setAttribute('aria-busy', 'true');
    var node;
    if (S.route === 'protocol') node = viewProtocol(S.slug);
    else if (S.route === 'rankings') node = viewRankings();
    else if (S.route === 'discover') node = viewDiscover();
    else if (S.route === 'compare') node = viewCompare();
    else if (S.route === 'watchlist') node = viewWatchlist();
    else { S.route = 'overview'; node = viewOverview(); }
    view.appendChild(node);
    view.setAttribute('aria-busy', 'false');
  }

  // Global search: typing filters the rankings view rather than opening a separate page.
  searchEl.addEventListener('input', function () {
    S.q = searchEl.value;
    if (S.route !== 'rankings') { S.route = 'rankings'; }
    render();
  });
  searchEl.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { searchEl.value = ''; S.q = ''; render(); }
  });

  window.addEventListener('popstate', function () {
    var p = parseHash();
    S.route = p.route; S.slug = p.slug;
    render();
  });

  var initial = parseHash();
  S.route = initial.route; S.slug = initial.slug;
  render();
})();
