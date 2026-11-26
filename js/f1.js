// f1.js – Bereich "Privates": aktuelle Formel-1-Wertungen (Fahrer und Konstrukteure)
//
// Datenquelle: Jolpica-F1 (https://github.com/jolpica/jolpica-f1), die kostenlose, Ergast-kompatible API.
// Kein API-Key nötig. Endpunkte:
//   /ergast/f1/current/driverstandings.json
//   /ergast/f1/current/constructorstandings.json
//   /ergast/f1/current/results.json?limit=100&offset=N   (alle Rennergebnisse, server-seitig paginiert)
//
// DATENKOMBINATION: Die Fahrerwertung kennt nur die Punkte. Aus den Rennergebnissen (zweiter Endpunkt,
// mehrere Seiten) wird pro Fahrer die Form der letzten Rennen berechnet und mit der Wertung verbunden.
import { h, clear } from './dom.js';
import { F1 } from './config.js';
import { cachedJson } from './http.js';
import { drawF1Chart } from './charts.js';

/* ---------- Daten laden und umformen ---------- */

function standingsList(json, key) {
  const list = json?.MRData?.StandingsTable?.StandingsLists?.[0];
  if (!list?.[key]) throw new Error('Unerwartetes Antwortformat der F1-API');
  return list;
}

/** Fahrerwertung: verschachtelte Ergast-Antwort -> flache Liste. */
export function parseDriverStandings(json) {
  const list = standingsList(json, 'DriverStandings');
  return {
    season: list.season,
    round: Number(list.round),
    rows: list.DriverStandings.map((s) => ({
      position: Number(s.position),
      driverId: s.Driver.driverId,
      name: `${s.Driver.givenName} ${s.Driver.familyName}`,
      team: s.Constructors?.[0]?.name ?? '–',
      teamId: s.Constructors?.[0]?.constructorId ?? '',
      points: Number(s.points),
      wins: Number(s.wins),
    })),
  };
}

/** Konstrukteurswertung: gleiches Zielformat wie bei den Fahrern. */
export function parseConstructorStandings(json) {
  const list = standingsList(json, 'ConstructorStandings');
  return {
    season: list.season,
    round: Number(list.round),
    rows: list.ConstructorStandings.map((s) => ({
      position: Number(s.position),
      name: s.Constructor.name,
      team: s.Constructor.nationality ?? '',
      teamId: s.Constructor.constructorId,
      points: Number(s.points),
      wins: Number(s.wins),
    })),
  };
}

/** Rennergebnisse (eine Seite) -> flache Liste { round, race, driverId, finish }. finish ist null bei Ausfall. */
export function parseResults(json) {
  const table = json?.MRData?.RaceTable?.Races;
  if (!Array.isArray(table)) throw new Error('Unerwartetes Antwortformat der F1-API');
  const results = table.flatMap((race) =>
    (race.Results ?? []).map((r) => ({
      round: Number(race.round),
      race: race.raceName,
      driverId: r.Driver.driverId,
      finish: /^\d+$/.test(r.positionText ?? r.position) ? Number(r.position) : null,
    }))
  );
  return { total: Number(json.MRData.total ?? 0), results };
}

/**
 * Lädt ALLE Rennergebnisse der Saison. Die API liefert höchstens 100 Einträge pro Anfrage
 * (server-seitige Pagination über limit/offset); ein Rennen kann über zwei Seiten verteilt sein.
 */
export async function fetchSeasonResults({ maxPages = 8 } = {}) {
  const limit = 100;
  const all = [];
  let total = Infinity;
  for (let page = 0; page < maxPages && page * limit < total; page++) {
    const url = `${F1.baseUrl}/current/results.json?limit=${limit}&offset=${page * limit}`;
    const { data } = await cachedJson(url, { ttl: F1.cacheTtlMs });
    const parsed = parseResults(data);
    total = parsed.total;
    all.push(...parsed.results);
    if (parsed.results.length === 0) break;
  }
  return all;
}

/** Verbindet Wertung und Rennergebnisse: pro Fahrer die letzten n Platzierungen und der Schnitt. */
export function attachForm(rows, results, n = F1.formRaces) {
  const byDriver = new Map();
  for (const r of results) {
    if (!byDriver.has(r.driverId)) byDriver.set(r.driverId, []);
    byDriver.get(r.driverId).push(r);
  }
  return rows.map((row) => {
    const own = (byDriver.get(row.driverId) ?? []).sort((a, b) => a.round - b.round);
    const finished = own.filter((r) => r.finish !== null);
    const avg = finished.length ? finished.reduce((sum, r) => sum + r.finish, 0) / finished.length : null;
    return { ...row, form: own.slice(-n), avgFinish: avg };
  });
}

const ENDPOINTS = {
  drivers: { path: 'driverstandings', parse: parseDriverStandings, label: 'Fahrer', teamHeader: 'Team' },
  constructors: { path: 'constructorstandings', parse: parseConstructorStandings, label: 'Team', teamHeader: 'Nation' },
};

async function fetchStandings(kind) {
  const { path, parse } = ENDPOINTS[kind];
  const { data, fromCache } = await cachedJson(`${F1.baseUrl}/current/${path}.json`, { ttl: F1.cacheTtlMs });
  return { ...parse(data), fromCache };
}

/* ---------- Darstellung ---------- */

const state = { kind: 'drivers', query: '', page: 1, data: {} };

function renderHead(kind) {
  const { label, teamHeader } = ENDPOINTS[kind];
  const head = document.getElementById('f1-head');
  clear(head);
  head.append(
    h(
      'tr',
      {},
      h('th', { scope: 'col' }, 'Pos.'),
      h('th', { scope: 'col' }, label),
      h('th', { scope: 'col', class: 'hide-sm' }, teamHeader),
      h('th', { scope: 'col', class: 'num' }, 'Punkte'),
      kind === 'drivers' && state.hasForm ? h('th', { scope: 'col', class: 'hide-sm' }, `Form (letzte ${F1.formRaces})`) : null,
      h('th', { scope: 'col', class: 'num hide-sm' }, 'Rückstand'),
      h('th', { scope: 'col', class: 'num hide-sm' }, 'Siege')
    )
  );
  document.getElementById('f1-caption').textContent = kind === 'drivers' ? 'Fahrerwertung der aktuellen Formel-1-Saison' : 'Konstrukteurswertung der aktuellen Formel-1-Saison';
}

function formCell(r) {
  const pills = r.form.map((x) => {
    const cls = x.finish === null ? 'out' : x.finish === 1 ? 'win' : x.finish <= 3 ? 'podium' : x.finish <= 10 ? 'points' : 'none';
    const label = x.finish === null ? 'Ausfall' : `Platz ${x.finish}`;
    return h('span', { class: `pill pill--${cls}`, title: `${x.race}: ${label}` }, x.finish === null ? '✕' : x.finish);
  });
  const avg = r.avgFinish === null ? '' : `Ø Platz ${r.avgFinish.toFixed(1)}`;
  return h('td', { class: 'hide-sm form' }, h('span', { class: 'pills', 'aria-label': `Letzte Platzierungen, ${avg}` }, pills), h('small', {}, avg));
}

function row(r, leaderPoints, withForm) {
  const gap = r.position === 1 ? '–' : `−${Number((leaderPoints - r.points).toFixed(1))}`;
  return h(
    'tr',
    {},
    h('td', { class: 'pos' }, r.position),
    h('td', { class: 'driver' }, h('strong', {}, r.name), h('small', { class: 'show-sm' }, r.team)),
    h('td', { class: 'hide-sm' }, r.team),
    h('td', { class: 'num' }, r.points),
    withForm ? formCell(r) : null,
    h('td', { class: 'num hide-sm' }, gap),
    h('td', { class: 'num hide-sm' }, r.wins)
  );
}

/** Baut die Seitenzahlen: 1 … 4 [5] 6 … 12 */
function pageNumbers(current, total) {
  const sorted = [...new Set([1, total, current - 1, current, current + 1])].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const result = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) result.push('…');
    result.push(p);
  });
  return result;
}

function renderPager(totalPages) {
  const nav = document.getElementById('f1-pager');
  clear(nav);
  if (totalPages <= 1) return;
  const go = (page) => {
    state.page = page;
    render();
  };
  const btn = (label, page, { disabled = false, current = false, aria } = {}) =>
    h('button', { type: 'button', class: 'pager__btn', disabled, 'aria-current': current ? 'page' : null, 'aria-label': aria, onclick: () => go(page) }, label);
  nav.append(btn('‹', state.page - 1, { disabled: state.page === 1, aria: 'Vorherige Seite' }));
  pageNumbers(state.page, totalPages).forEach((p) =>
    nav.append(p === '…' ? h('span', { class: 'pager__gap', 'aria-hidden': 'true' }, '…') : btn(String(p), p, { current: p === state.page, aria: `Seite ${p}` }))
  );
  nav.append(btn('›', state.page + 1, { disabled: state.page === totalPages, aria: 'Nächste Seite' }));
}

function render() {
  const current = state.data[state.kind];
  if (!current) return;
  const { rows, season, round } = current;

  document.getElementById('f1-title').textContent = `${state.kind === 'drivers' ? 'Fahrerwertung' : 'Konstrukteurswertung'} ${season} · nach Runde ${round}`;
  renderHead(state.kind);

  const q = state.query.trim().toLowerCase();
  const filtered = rows.filter((r) => !q || `${r.name} ${r.team}`.toLowerCase().includes(q));
  const totalPages = Math.max(1, Math.ceil(filtered.length / F1.pageSize));
  state.page = Math.min(state.page, totalPages);
  const pageRows = filtered.slice((state.page - 1) * F1.pageSize, state.page * F1.pageSize);
  const withForm = state.kind === 'drivers' && state.hasForm;

  const body = document.getElementById('f1-body');
  clear(body);
  if (pageRows.length === 0) body.append(h('tr', {}, h('td', { colspan: 6, class: 'empty' }, 'Keine Treffer.')));
  pageRows.forEach((r) => body.append(row(r, rows[0].points, withForm)));
  document.getElementById('f1-count').textContent = `${filtered.length} von ${rows.length} Einträgen · Seite ${state.page} von ${totalPages}`;
  renderPager(totalPages);

  drawF1Chart(state.kind, rows);

  document.querySelectorAll('#f1-tabs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kind === state.kind)));
}

function bindControls() {
  document.querySelectorAll('#f1-tabs button').forEach((btn) =>
    btn.addEventListener('click', () => {
      if (!state.data[btn.dataset.kind]) return;
      state.kind = btn.dataset.kind;
      state.page = 1;
      render();
    })
  );
  let timer;
  document.getElementById('f1-search').addEventListener('input', (e) => {
    clearTimeout(timer); // Debounce: nicht bei jedem Tastendruck neu rendern
    timer = setTimeout(() => {
      state.query = e.target.value;
      state.page = 1;
      render();
    }, 200);
  });
}

export async function initF1() {
  const status = document.getElementById('f1-status');
  if (!status) return;
  status.textContent = 'Wertungen werden geladen …';
  bindControls();

  // Beide Endpunkte parallel; fällt einer aus, bleibt der andere nutzbar.
  const kinds = Object.keys(ENDPOINTS);
  const results = await Promise.allSettled(kinds.map(fetchStandings));
  results.forEach((res, i) => {
    if (res.status === 'fulfilled') state.data[kinds[i]] = res.value;
    else {
      console.warn(`F1 (${kinds[i]}) konnte nicht geladen werden`, res.reason);
      document.querySelector(`#f1-tabs button[data-kind="${kinds[i]}"]`)?.setAttribute('disabled', '');
    }
  });

  if (!state.data.drivers && !state.data.constructors) {
    status.textContent = 'Die Wertungen sind gerade nicht verfügbar. Die offizielle Wertung findest du auf formula1.com.';
    status.classList.add('status--error');
    document.getElementById('f1-card').hidden = true;
    return;
  }

  state.kind = state.data.drivers ? 'drivers' : 'constructors';
  render();

  // Zweiter Schritt: Rennergebnisse nachladen und mit der Fahrerwertung kombinieren.
  // Scheitert das, bleibt die Wertung ohne Form-Spalte einfach bestehen.
  if (state.data.drivers) {
    try {
      const results = await fetchSeasonResults();
      state.data.drivers.rows = attachForm(state.data.drivers.rows, results);
      state.hasForm = true;
      render();
    } catch (error) {
      console.warn('F1-Rennergebnisse konnten nicht geladen werden', error);
    }
  }
  const cached = Object.values(state.data).every((d) => d.fromCache);
  status.textContent = `Live von der Jolpica-F1-API${cached ? ' (aus Cache)' : ''}.`;
}
