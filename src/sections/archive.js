// Section F: the song archive. Searchable, sortable, keyboard-friendly.
import { el, clear } from '../util/dom.js';
import { num } from '../util/format.js';
import { archiveRows, uniqueLinks } from '../data/stats.js';
import { sectionShell, playerTag, spotifyLink } from './common.js';

const PAGE = 100;

const COLUMNS = [
  { key: 'round', label: 'Rd', num: true, sort: (a, b) => a.round - b.round || a.rank - b.rank },
  { key: 'theme', label: 'Theme', className: 'hide-sm', sort: (a, b) => a.theme.localeCompare(b.theme) || a.round - b.round },
  { key: 'track', label: 'Track', sort: (a, b) => a.track.localeCompare(b.track) },
  { key: 'artist', label: 'Artist', className: 'hide-sm', sort: (a, b) => a.artist.localeCompare(b.artist) || a.track.localeCompare(b.track) },
  { key: 'submitter', label: 'Submitted by', short: 'By', sort: null },
  { key: 'points', label: 'Pts', num: true, sort: (a, b) => a.points - b.points || b.round - a.round },
  { key: 'rank', label: 'Rank', num: true, sort: (a, b) => a.rank - b.rank || a.round - b.round },
];

export function renderArchive(model) {
  const { node, body } = sectionShell({
    id: 'archive',
    kicker: 'Section F · The Archive',
    title: 'Every song of the season',
    standfirst: `All ${num(model.submissions.length)} submissions. Search by track, artist, player or theme, and sort by any column.`,
  });
  const rows = archiveRows(model);
  if (!rows.length) {
    body.append(el('p', { class: 'muted' }, 'No songs yet.'));
    return { node };
  }
  const nameOf = (p) => model.displayName(p);
  COLUMNS.find((c) => c.key === 'submitter').sort = (a, b) => nameOf(a.submitter).localeCompare(nameOf(b.submitter)) || a.round - b.round;

  let query = '';
  let sortKey = 'round';
  let dir = 'descending';
  let limit = PAGE;

  if (model.seasonPlaylist) body.append(seasonPlayer(model.seasonPlaylist));

  const search = el('input', { type: 'search', id: 'archive-search', placeholder: 'Search songs, artists, players, themes…', 'aria-label': 'Search the archive', autocomplete: 'off' });
  const count = el('p', { class: 'archive-count', 'aria-live': 'polite' });
  body.append(el('div', { class: 'archive-tools' }, search, count));

  // Copy every Spotify link currently shown, in round order, each track once.
  let shown = rows;
  const copyBtn = el('button', { type: 'button', class: 'btn btn--solid' });
  const COPY_HINT = model.seasonPlaylist
    ? 'To build your own playlist (or one from a search), paste them into a new playlist in the Spotify desktop app.'
    : 'Paste them into a new playlist in the Spotify desktop app to hear them all.';
  const copyStatus = el('span', { class: 'copy-links__status', role: 'status' }, COPY_HINT);
  copyBtn.addEventListener('click', async () => {
    const links = uniqueLinks(shown);
    if (!links.length) return;
    const ok = await copyText(links.join('\n'));
    copyStatus.classList.toggle('is-done', ok);
    copyStatus.textContent = ok
      ? `Copied ${num(links.length)} links. In the Spotify desktop app, open a new playlist, click its track list and paste.`
      : 'Couldn’t reach the clipboard. Try again, or use a different browser.';
  });
  body.append(el('div', { class: 'copy-links' }, copyBtn, copyStatus));

  const thead = el('thead');
  const tbody = el('tbody');
  const table = el('table', { class: 'archive' }, el('caption', { class: 'visually-hidden' }, 'All submissions. Column headers sort the table.'), thead, tbody);
  const more = el('p', { class: 'archive-more' });
  body.append(el('div', { class: 'table-wrap' }, table), more);

  let debounce;
  search.addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => { query = search.value.trim().toLowerCase(); limit = PAGE; draw(); }, 120);
  });

  function header() {
    const tr = el('tr');
    for (const c of COLUMNS) {
      const active = sortKey === c.key;
      const th = el('th', { scope: 'col', class: [c.num ? 'num' : '', c.className || ''].join(' ').trim() || null, 'aria-sort': active ? dir : 'none' },
        el('button', { type: 'button', 'aria-label': `Sort by ${c.label}`, onclick: () => {
          if (sortKey === c.key) dir = dir === 'ascending' ? 'descending' : 'ascending';
          else { sortKey = c.key; dir = c.num && c.key !== 'rank' ? 'descending' : 'ascending'; }
          draw();
        } }, el('span', { class: c.short ? 'label-long' : null }, c.label), c.short ? el('span', { class: 'label-short', 'aria-hidden': 'true' }, c.short) : null, el('span', { class: 'arrow', 'aria-hidden': 'true' }, active ? (dir === 'ascending' ? '▲' : '▼') : '↕')));
      tr.append(th);
    }
    tr.append(el('th', { scope: 'col', class: 'hide-sm' }, el('span', { class: 'visually-hidden' }, 'Spotify link')));
    clear(thead).append(tr);
  }

  function draw() {
    header();
    const terms = query.split(/\s+/).filter(Boolean);
    const filtered = rows.filter((r) => {
      if (!terms.length) return true;
      const hay = `${r.track} ${r.artist} ${r.album} ${r.theme} ${r.submitter} ${nameOf(r.submitter)} r${r.round}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
    const col = COLUMNS.find((c) => c.key === sortKey);
    filtered.sort((a, b) => (dir === 'ascending' ? 1 : -1) * col.sort(a, b));
    count.textContent = terms.length ? `${num(filtered.length)} of ${num(rows.length)} songs` : `${num(rows.length)} songs`;
    shown = filtered;
    const n = uniqueLinks(filtered).length;
    const label = terms.length ? `Copy ${num(n)} Spotify ${n === 1 ? 'link' : 'links'}` : `Copy all ${num(n)} Spotify links`;
    if (label !== copyBtn.textContent) {
      // The search changed which songs are shown, so an earlier "Copied" message no longer applies.
      copyBtn.textContent = label;
      copyStatus.textContent = COPY_HINT;
      copyStatus.classList.remove('is-done');
    }
    copyBtn.disabled = n === 0;

    clear(tbody);
    for (const r of filtered.slice(0, limit)) {
      tbody.append(el('tr', null,
        el('td', { class: 'rd num' }, el('a', { href: `#rounds/${r.round}`, 'aria-label': `Round ${r.round}` }, String(r.round))),
        el('td', { class: 'theme-col hide-sm' }, r.theme),
        el('td', null, el('span', { class: 'track' }, r.track), el('span', { class: 'artist-sm' }, r.artist, ' ', spotifyLink(r.spotifyLink)),
          r.didNotVote ? el('span', { class: 'badge badge--alert', style: 'margin-left:6px' }, '⚠ no vote') : null),
        el('td', { class: 'hide-sm' }, r.artist),
        el('td', { class: 'by' }, playerTag(model, r.submitter)),
        el('td', { class: 'num' }, String(r.points)),
        el('td', { class: 'num' }, String(r.rank)),
        el('td', { class: 'hide-sm' }, spotifyLink(r.spotifyLink))));
    }
    if (!filtered.length) tbody.append(el('tr', null, el('td', { colspan: COLUMNS.length + 1, class: 'muted' }, 'No songs match that search.')));

    clear(more);
    if (filtered.length > limit) {
      more.append(el('button', { type: 'button', class: 'btn', onclick: () => { limit += PAGE * 2; draw(); } },
        `Show more (${num(filtered.length - limit)} to go)`));
    }
  }

  draw();
  return { node };
}

/** The whole season as an embedded Spotify player. Spotify serves the iframe; nothing loads until it's near the screen. */
function seasonPlayer(playlist) {
  return el('figure', { class: 'season-player' },
    el('figcaption', { class: 'season-player__head' },
      el('h3', null, 'The whole season in one playlist'),
      el('a', { href: playlist.url, target: '_blank', rel: 'noopener' }, 'Open in Spotify ↗')),
    el('iframe', {
      src: playlist.embed,
      title: 'Spotify player: the whole season playlist',
      loading: 'lazy',
      allow: 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture',
      allowfullscreen: '',
    }));
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for browsers without the async clipboard API.
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}
