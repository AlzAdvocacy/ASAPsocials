// The page itself: ZIP lookup, the post library, the pop-up with instructions,
// and the celebration counter. Rules and wording live in js/lib/.

import { CONFIG } from './config.js';
import { parseDistricts, delegationFor, districtLabel, targetMembers, fullTitle } from './lib/members.js';
import { renderPost, xLength, X_LIMIT, blueskyLength, BLUESKY_LIMIT, QUOTE_ROOM, quoteFor, quoteAuthor, platformsFor, copyTextFor } from './lib/posttext.js';
import { indexCampaign, qualifies, isRestricted, tailorPost, usesLeader, committeeLeaderFor, usesHouseLeader, houseLeaderFor, senateAsksFor, senateWording, senatePostFor, applyRedirects, arrangePosts } from './lib/audience.js';
import { PLATFORMS, PLATFORM_ORDER, shareUrl, buildSteps, esc } from './lib/platforms.js';
import { postCounter, thankYou, neverDecrease } from './lib/celebrate.js';
import { loadCounts, recordShare, alreadyShared, sharedPlatforms, counterMode } from './counter.js';

const SAVED_ME = 'aimSocial.me';
// Posts this browser has shared to the advocate's senators: { "post-id:platform": time }.
// Kept apart from the share counter, which counts posts to the House.
const SENATE_SHARED = 'aimSocial.senateShared';
// Whether the offer to post to a Senate Finance senator is switched on for
// this visit: for everyone, or only on a staff preview link (?senate=preview).
const SENATE_OFFER_ON = CONFIG.senateOffer === 'on'
  || (CONFIG.senateOffer === 'preview' && new URLSearchParams(location.search).get('senate') === 'preview');
const $ = (id) => document.getElementById(id);

const ICONS = {
  x: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z"/></svg>',
  facebook: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.78-3.89 1.09 0 2.23.2 2.23.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.44 2.89h-2.34v6.99A10 10 0 0 0 22 12z"/></svg>',
  linkedin: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>',
  camera: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/></svg>',
  bluesky: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12 10.8c-1.087-2.114-4.046-6.053-6.798-7.995C2.566.944 1.561 1.266.902 1.565.139 1.908 0 3.08 0 3.768c0 .69.378 5.65.624 6.479.815 2.736 3.713 3.66 6.383 3.364.136-.02.275-.039.415-.056-.138.022-.276.04-.415.056-3.912.58-7.387 2.005-2.83 7.078 5.013 5.19 6.87-1.113 7.823-4.308.953 3.195 2.05 9.271 7.733 4.308 4.267-4.308 1.172-6.498-2.74-7.078a8.741 8.741 0 0 1-.415-.056c.14.017.279.036.415.056 2.67.297 5.568-.628 6.383-3.364.246-.828.624-5.79.624-6.478 0-.69-.139-1.861-.902-2.206-.659-.298-1.664-.62-4.3 1.24C16.046 4.748 13.087 8.687 12 10.8Z"/></svg>',
  instagram: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.4" cy="6.6" r="0.6" fill="currentColor"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>',
  copy: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
  download: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0-5-5m5 5 5-5M4 20h16"/></svg>',
  external: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  person: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0z"/></svg>',
  quote: '<svg viewBox="0 0 24 24" width="40" height="40" fill="currentColor" aria-hidden="true"><path d="M4 11c0-3.3 2.2-6 6-6v2.5c-2 0-3 1.3-3 3h3V17H4zm10 0c0-3.3 2.2-6 6-6v2.5c-2 0-3 1.3-3 3h3V17h-6z"/></svg>',
};

const ua = navigator.userAgent || '';
const IS_PHONE = /Android|iPhone|iPod/i.test(ua) || (/iPad|Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
const IS_APPLE = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || ua);
const PASTE_KEYS = IS_APPLE ? ['Command (⌘)', 'V'] : ['Ctrl', 'V'];
const CAN_COPY_IMAGE = Boolean(window.isSecureContext && navigator.clipboard && navigator.clipboard.write && window.ClipboardItem);
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const state = {
  posts: [],
  campaign: null, // who qualifies for the posts that are limited to some advocates
  rank: new Map(), // a random number per post, set once per visit, that decides the order of the cards
  spot: Math.random(), // set once per visit: where in the top rows the featured post lands
  columns: 0, // how many cards fit across, as last drawn
  data: null,
  delegation: null,
  zip: { status: 'empty', value: '', options: [], error: '', offerManual: false },
  counts: {},
  total: 0,
  filter: 'All',
  modal: null,
};

/* ---------------------------------------------------------------- helpers */

function readSaved() {
  try {
    return JSON.parse(localStorage.getItem(SAVED_ME));
  } catch {
    return null;
  }
}

function writeSaved(value) {
  try {
    if (value) localStorage.setItem(SAVED_ME, JSON.stringify(value));
    else localStorage.removeItem(SAVED_ME);
  } catch {
    /* Storage unavailable: the ZIP code just will not be remembered. */
  }
}

let toastTimer;
function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 4500);
}

function initials(member) {
  const first = member.name.trim()[0] || '';
  const last = member.last.trim()[0] || '';
  return (first + last).toUpperCase();
}

function isLocal() {
  return counterMode() === 'local';
}

/* ------------------------------------------------------------- ZIP lookup */

const shardCache = new Map();
function getShard(digit) {
  if (!shardCache.has(digit)) {
    const load = fetch(`data/zips/${digit}.json`).then((res) => {
      if (!res.ok) throw new Error('ZIP list unavailable');
      return res.json();
    });
    load.catch(() => shardCache.delete(digit));
    shardCache.set(digit, load);
  }
  return shardCache.get(digit);
}

function memberRow(member, place) {
  return `<li class="member">
    <span class="alz-avatar alz-avatar--md" aria-hidden="true">${esc(initials(member))}</span>
    <span class="member__text"><strong>${esc(fullTitle(member))}</strong><span>${esc(place)}</span></span>
  </li>`;
}

/**
 * Who the posts in the library tag: "house", "senate" or "all".
 * The page wording and the list of members shown follow this, so a House-only
 * library talks about "your representative" and does not list senators.
 */
function taggedKind() {
  const kinds = new Set(state.posts.map((p) => p.targets || 'all'));
  if (kinds.size === 1 && kinds.has('house')) return 'house';
  if (kinds.size === 1 && kinds.has('senate')) return 'senate';
  return 'all';
}
const WHO = { house: 'your representative', senate: 'your senators', all: 'your members of Congress' };
function whoLabel() {
  return WHO[taggedKind()];
}

/** The advocate's members that at least one post in the library tags. */
function taggedMembers() {
  if (!state.delegation) return [];
  const seen = new Map();
  const kinds = state.posts.length ? state.posts.map((p) => p.targets || 'all') : ['all'];
  for (const kind of new Set(kinds)) {
    for (const m of targetMembers(state.delegation, kind)) seen.set(m.id, m);
  }
  const d = state.delegation;
  // Keep the usual order: senators first, then the representative.
  return [...d.senators, ...(d.rep ? [d.rep] : [])].filter((m) => seen.has(m.id));
}

/** Mark where the advocate is in the "How to post" steps at the top of the page. */
function renderHowto() {
  const current = state.modal ? 3 : state.delegation ? 2 : 1;
  document.querySelectorAll('[data-howto]').forEach((li) => {
    const n = Number(li.dataset.howto);
    const done = n < current;
    li.classList.toggle('is-done', done);
    li.classList.toggle('is-current', n === current);
    if (n === current) li.setAttribute('aria-current', 'step');
    else li.removeAttribute('aria-current');
    li.querySelector('.howto__num').innerHTML = done ? ICONS.check : String(n);
  });
  document.querySelectorAll('[data-who]').forEach((el) => {
    el.textContent = whoLabel();
  });
}

function zipWidgetHtml(prefix, { heading = 'h2', inModal = false } = {}) {
  const z = state.zip;
  const H = heading;
  const kind = taggedKind();

  if (z.status === 'found' && state.delegation && !inModal) {
    const d = state.delegation;
    const senators = new Set(d.senators.map((m) => m.id));
    const rows = taggedMembers().map((m) =>
      memberRow(m, senators.has(m.id) ? `U.S. Senate, ${d.stateName}` : `U.S. House, ${districtLabel(state.data, d.state, d.district)}`));
    const title = d.standIn ? 'Your senator'
      : kind === 'house' && d.rep ? 'Your representative' : kind === 'senate' && d.senators.length ? 'Your senators' : 'Your members of Congress';
    return `
      <${H} class="zip__title">${title}</${H}>
      <ul class="members">${rows.join('')}</ul>
      ${d.vacant ? `<p class="alz-hint">The U.S. House seat for ${esc(districtLabel(state.data, d.state, d.district))} is vacant right now, so posts will tag your senators.</p>` : ''}
      ${!d.senators.length && kind !== 'house' ? `<p class="alz-hint">${esc(d.stateName)} is represented in the U.S. House and does not have senators.</p>` : ''}
      <p class="zip__ok">${ICONS.check}<span>Tagged in every post below.</span></p>
      <button type="button" class="alz-btn alz-btn--ghost alz-btn--sm" data-zip-reset>Change ZIP code</button>`;
  }

  if (z.status === 'choose') {
    const options = z.options.map((o) => {
      const rep = state.data.states[o.state].rep[o.district];
      const standIn = state.data.standIns && state.data.standIns[`${o.state}${o.district}`];
      return `<button type="button" class="zip__option" data-zip-option="${esc(o.state)}:${esc(o.district)}">
        <strong>${standIn ? esc(fullTitle(standIn)) : rep ? esc(fullTitle(rep)) : 'Seat currently vacant'}</strong>
        <span>${esc(districtLabel(state.data, o.state, o.district))}</span>
      </button>`;
    });
    return `
      <${H} class="zip__title">Who is your representative?</${H}>
      <p class="zip__intro">${z.value ? `ZIP code ${esc(z.value)} covers more than one congressional district.` : 'Choose your U.S. representative.'} Pick yours and you are all set.</p>
      <div class="zip__options">${options.join('')}</div>
      <p class="alz-hint">Not sure? <a href="${esc(CONFIG.findYourRepUrl)}" target="_blank" rel="noopener noreferrer">Look it up on house.gov</a> (opens in a new tab), then come back and choose.</p>
      <button type="button" class="alz-btn alz-btn--ghost alz-btn--sm" data-zip-reset>Use a different ZIP code</button>`;
  }

  if (z.status === 'manual') {
    const states = Object.entries(state.data.states)
      .filter(([, s]) => Object.keys(s.rep).length || s.sen.length)
      .sort((a, b) => a[1].name.localeCompare(b[1].name))
      .map(([abbr, s]) => `<option value="${esc(abbr)}">${esc(s.name)}</option>`);
    return `
      <${H} class="zip__title">Choose your state</${H}>
      <div class="alz-field">
        <label class="alz-label" for="${prefix}-state">State or territory</label>
        <select class="alz-select" id="${prefix}-state" data-zip-state>
          <option value="">Select one</option>${states.join('')}
        </select>
      </div>
      <button type="button" class="alz-btn alz-btn--ghost alz-btn--sm" data-zip-reset>Enter a ZIP code instead</button>`;
  }

  return `
    <${H} class="zip__title">${inModal ? `First, find ${whoLabel()}` : 'Start here: enter your ZIP code'}</${H}>
    ${inModal ? `<p class="zip__intro">Enter your ZIP code and we will tag ${whoLabel()} in this post.</p>` : ''}
    <form class="zip__form" data-zip-form novalidate>
      <div class="alz-field">
        <label class="alz-label" for="${prefix}-zip">Your ZIP code</label>
        <div class="zip__row">
          <input class="alz-input zip__input" id="${prefix}-zip" name="zip" type="text" inputmode="numeric" autocomplete="postal-code" maxlength="5" placeholder="5 digits" value="${esc(z.value || '')}" aria-describedby="${prefix}-zip-hint${z.error ? ` ${prefix}-zip-error` : ''}" ${z.error ? 'aria-invalid="true"' : ''}>
          <button class="alz-btn alz-btn--primary alz-btn--md" type="submit">Find</button>
        </div>
        <span class="alz-hint" id="${prefix}-zip-hint">We find ${whoLabel()} as soon as you type the fifth digit.</span>
        ${z.error ? `<span class="alz-error-text" id="${prefix}-zip-error">${esc(z.error)}</span>` : ''}
      </div>
    </form>
    ${z.offerManual ? '<button type="button" class="alz-btn alz-btn--secondary alz-btn--sm" data-zip-manual>Choose my state instead</button>' : ''}`;
}

function renderZip({ focus } = {}) {
  renderHowto();
  $('zip-hero').innerHTML = zipWidgetHtml('hero');
  const modalSlot = document.querySelector('[data-zip-slot]');
  if (modalSlot) modalSlot.innerHTML = zipWidgetHtml('modal', { heading: 'h3', inModal: true });
  if (focus) {
    const scope = focus === 'modal' ? modalSlot : $('zip-hero');
    const target = scope && scope.querySelector('input, select, .zip__option');
    if (target) {
      target.focus();
      if (target.setSelectionRange) target.setSelectionRange(target.value.length, target.value.length);
    }
  }
}

function widgetOf(el) {
  return el.closest('[data-zip-slot]') ? 'modal' : 'hero';
}

function setDelegation(stateAbbr, district, zip) {
  const delegation = delegationFor(state.data, stateAbbr, district);
  if (!delegation) return false;
  state.delegation = delegation;
  state.zip = { status: 'found', value: zip || '', options: [], error: '' };
  if (state.modal) state.modal.senate = null;
  writeSaved({ zip: zip || '', state: stateAbbr, district: String(district) });
  renderZip();
  refreshLibrary();
  if (state.modal && !qualifies(state.modal.post, currentRep(), state.campaign)) {
    // The open post turned out not to fit this advocate's representative.
    closeModal();
    toast(NOT_FOR_YOU);
  } else if (state.modal) renderModal({ focusHow: true });
  return true;
}

async function lookupZip(zip, source) {
  state.zip = { ...state.zip, status: 'loading', value: zip, error: '' };
  let shard;
  try {
    shard = await getShard(zip[0]);
  } catch {
    state.zip = { status: 'empty', value: zip, options: [], error: 'We could not load the ZIP code list. Check your connection and try again.' };
    renderZip({ focus: source });
    return;
  }
  if (state.zip.value !== zip || state.zip.status !== 'loading') return; // a newer entry replaced this one
  const districts = parseDistricts(shard[zip]).filter((d) => state.data.states[d.state]);

  if (!districts.length) {
    state.zip = {
      status: 'empty',
      value: zip,
      options: [],
      error: `We could not match ZIP code ${zip}. Check the number, or choose your state instead.`,
      offerManual: true,
    };
    renderZip({ focus: source });
  } else if (districts.length === 1) {
    setDelegation(districts[0].state, districts[0].district, zip);
  } else {
    state.zip = { status: 'choose', value: zip, options: districts, error: '' };
    renderZip({ focus: source });
  }
}

function resetZip(source) {
  state.delegation = null;
  if (state.modal) state.modal.senate = null;
  state.zip = { status: 'empty', value: '', options: [], error: '' };
  writeSaved(null);
  renderZip({ focus: source });
  refreshLibrary();
  if (state.modal) renderModal();
}

/* ---------------------------------------------------------------- counter */

function applyCounts(result) {
  for (const [id, n] of Object.entries(result.counts || {})) {
    state.counts[id] = neverDecrease(state.counts[id], n);
  }
  state.total = neverDecrease(state.total, result.total);
}

function chipHtml(postId, large = false) {
  const c = postCounter(state.counts[postId] || 0, { local: isLocal() });
  return `<span class="count-chip${large ? ' count-chip--lg' : ''}${c.count ? '' : ' count-chip--start'}">
    <span class="count-chip__emoji" aria-hidden="true">${c.emoji}</span><span>${esc(c.label)}</span>
  </span>`;
}

async function refreshCounts() {
  applyCounts(await loadCounts());
  document.querySelectorAll('[data-chip]').forEach((el) => {
    el.innerHTML = chipHtml(el.dataset.chip);
  });
}

/* ---------------------------------------------------------------- library */

function segmentsHtml(segments) {
  return segments
    .map((s) => {
      if (s.placeholder) return `<mark class="tag tag--placeholder">${esc(s.text)}</mark>`;
      if (s.member) return `<mark class="tag${s.live ? ' tag--live' : ''}">${esc(s.text)}</mark>`;
      return esc(s.text);
    })
    .join('');
}

/** The advocate's House member, or null before a ZIP code is entered or when the seat is vacant. */
function currentRep() {
  return (state.delegation && state.delegation.rep) || null;
}

/** The posts this advocate should see. Posts limited to some advocates stay hidden until they qualify. */
function visiblePosts() {
  return arrangePosts(state.posts.filter((p) => qualifies(p, currentRep(), state.campaign)), state.rank, {
    featuredCategory: CONFIG.featuredCategory,
    slots: gridColumns() * (CONFIG.featuredRows || 2),
    spot: state.spot,
  });
}

/** How many cards fit across the library right now (1 on a phone, up to 3 on a computer). */
function gridColumns() {
  const grid = $('grid');
  const tracks = grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').filter((t) => t && t !== 'none') : [];
  return Math.max(1, tracks.length);
}

/** The post with {{committee}} replaced by the representative's committee. */
function filled(post) {
  return tailorPost(post, currentRep(), state.campaign);
}

/** The committee Chair or Ranking Member a committee post also tags, or null. */
function leaderFor(post) {
  return usesLeader(post) ? committeeLeaderFor(currentRep(), state.campaign, state.data) : null;
}

/** The finished post for one platform: worded for this representative, with every tag filled in. */
function rendered(post, platform) {
  return renderPost(filled(post), membersForPost(post), platform, { leader: leaderFor(post), houseLeader: houseLeaderOf(post) });
}

/**
 * The House leader the post asks this representative to urge: the Speaker,
 * the Minority Leader, or their committee's Chair or Ranking Member, or null
 * when the post names nobody.
 */
function houseLeaderOf(post) {
  return usesHouseLeader(filled(post)) ? houseLeaderFor(currentRep(), state.campaign, state.data) : null;
}

/** Everyone the post tags on a platform: the advocate's members, the committee leader on a committee post, and the House leader they are asked to urge. */
/* ------------------------------------------------------ priority senators */

/** The posts to offer for the advocate's priority senators: one ask per senator. */
function senateAsks() {
  return SENATE_OFFER_ON ? senateAsksFor(state.delegation, state.campaign, state.data) : [];
}

function senateShares() {
  try {
    return JSON.parse(localStorage.getItem(SENATE_SHARED)) || {};
  } catch {
    return {};
  }
}

/** The name a Senate post is remembered under: the post, the senator and the platform. */
function senateShareKey(post, ask, platform) {
  return `${post.id}:${ask.key}:${platform}`;
}

function markSenateShared(post, ask, platform) {
  const flags = senateShares();
  flags[senateShareKey(post, ask, platform)] = Date.now();
  try {
    localStorage.setItem(SENATE_SHARED, JSON.stringify(flags));
  } catch {
    /* Storage unavailable: the share just will not be remembered. */
  }
}

/**
 * The pop-up shows a post in one of two versions: the one that tags the
 * advocate's representative, or, after that is shared, the one for one of
 * their priority senators (m.senate holds that ask). A senator on the
 * committee is asked to urge its Chair or Ranking Member, who is tagged too.
 * The Chair and the Ranking Member themselves are asked directly.
 */
function modalRendered(platform = state.modal.platform) {
  const m = state.modal;
  if (!m.senate) return rendered(m.post, platform);
  return renderPost(senateWording(m.post, m.senate), m.senate.senators, platform, { houseLeader: m.senate.leader || undefined });
}

/** Has this version of the post in the pop-up been counted on a platform? */
function modalCounted(platform = state.modal.platform) {
  const m = state.modal;
  return m.senate ? Boolean(senateShares()[senateShareKey(m.post, m.senate, platform)]) : alreadyShared(m.post.id, platform);
}

function joinAnd(parts) {
  return parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/**
 * The next Senate post to offer once the post in the pop-up is shared:
 * { post, ask } for the first priority senator who has not had it on this
 * platform, or null.
 */
function nextSenateOffer() {
  const m = state.modal;
  const post = m && senatePostFor(m.post, state.posts);
  if (!post) return null;
  const shared = senateShares();
  const ask = senateAsks().find((a) => !shared[senateShareKey(post, a, m.platform)]);
  return ask ? { post, ask } : null;
}

/** Turn the pop-up to the post for the next priority senator. */
function postToSenators() {
  const m = state.modal;
  const offer = nextSenateOffer();
  if (!m || !offer) return;
  m.senate = offer.ask;
  m.post = offer.post;
  m.cheer = null;
  m.done = {};
  m.engaged = new Set();
  m.imageBlob = offer.post.image ? preparePng(offer.post.image) : null;
  if (m.imageBlob) m.imageBlob.catch(() => {});
  renderModal({ focusHow: true });
}

function tagTargets(post, platform = 'x') {
  // Read off the finished post, so the directions always match what the post says.
  const seen = new Map();
  const m = state.modal;
  const finished = m && m.post === post ? modalRendered(platform) : rendered(post, platform);
  for (const segment of finished.segments) {
    if (segment.member && !seen.has(segment.member.id)) seen.set(segment.member.id, segment.member);
  }
  return [...seen.values()];
}

function refreshLibrary() {
  renderFilters();
  renderGrid();
}

function membersForPost(post) {
  return targetMembers(state.delegation, post.targets);
}

function targetLabel(post) {
  if (state.delegation && state.delegation.standIn) return 'Tags your senator';
  if (post.targets === 'senate') return 'Tags your senators';
  if (post.targets === 'house') return 'Tags your representative';
  return 'Tags all your members';
}

function imageSize(post) {
  return { width: Number(post.imageWidth) || 1080, height: Number(post.imageHeight) || 1080 };
}
/** The platforms the post in the pop-up is offered on. A quote post made for X alone has only X. */
function modalPlatforms() {
  return platformsFor(state.modal.post, PLATFORM_ORDER);
}

/** The X post the post in the pop-up quotes on a platform, or null. */
function modalQuote(platform = state.modal.platform) {
  return quoteFor(state.modal.post, platform);
}

/** Who a quoted post is from, for the words on the page. */
function quotedAccount(quote) {
  return quoteAuthor(quote) || 'another account';
}

function imageIsSquare(post) {
  const { width, height } = imageSize(post);
  return width === height;
}

function renderFilters() {
  const categories = ['All', ...new Set(visiblePosts().map((p) => p.category).filter(Boolean))];
  // A filter can empty out when the ZIP code changes (for example "Say thank you").
  if (!categories.includes(state.filter)) state.filter = 'All';
  $('filters').innerHTML = categories
    .map((c) => `<button type="button" class="filter${c === state.filter ? ' is-active' : ''}" data-filter="${esc(c)}" aria-pressed="${c === state.filter}">${esc(c)}</button>`)
    .join('');
}

function renderGrid() {
  state.columns = gridColumns();
  const posts = visiblePosts().filter((p) => state.filter === 'All' || p.category === state.filter);
  $('grid').innerHTML = posts
    .map((post) => {
      const { segments } = rendered(post, 'x');
      const media = post.image
        ? `<img class="post-card__media${imageIsSquare(post) ? '' : ' post-card__media--fit'}" src="${esc(post.image)}" alt="${esc(post.imageAlt || '')}" loading="lazy" width="${imageSize(post).width}" height="${imageSize(post).height}">`
        : quoteFor(post, 'x')
          ? `<div class="post-card__media post-card__media--text">${ICONS.x}<span>Quote post on X</span><small>Your words go on top of a post from ${esc(quotedAccount(quoteFor(post, 'x')))}.</small></div>`
          : `<div class="post-card__media post-card__media--text">${ICONS.camera}<span>Add your own photo</span><small>A picture of you or your family makes this post yours.</small></div>`;
      return `<article class="alz-card alz-card--hover post-card" data-open="${esc(post.id)}">
        ${media}
        <div class="post-card__body">
          <div class="post-card__badges">
            <span class="alz-badge alz-badge--purple">${esc(post.category || 'Post')}</span>
            <span class="alz-badge alz-badge--neutral">${esc(targetLabel(post))}</span>
            ${platformsFor(post, PLATFORM_ORDER).length < PLATFORM_ORDER.length ? `<span class="alz-badge alz-badge--neutral" data-only>${esc(platformsFor(post, PLATFORM_ORDER).map((k) => PLATFORMS[k].name).join(', '))} only</span>` : ''}
          </div>
          <h3 class="post-card__title">${esc(post.title)}</h3>
          <p class="post-card__text">${segmentsHtml(segments)}</p>
          <div class="post-card__foot">
            <span data-chip="${esc(post.id)}">${chipHtml(post.id)}</span>
            <button type="button" class="alz-btn alz-btn--primary alz-btn--md" data-open-btn="${esc(post.id)}">Share this post</button>
          </div>
        </div>
      </article>`;
    })
    .join('');
  const tagged = taggedMembers();
  const taggedName = tagged.length === 1 ? `${fullTitle(tagged[0])} is` : 'Your members are';
  $('library-sub').textContent = state.delegation
    ? `${taggedName} tagged in every post. Click Share this post and we walk you through posting, step by step.`
    : `Click Share this post on any post. We tag ${whoLabel()} and walk you through posting, step by step.`;
}

/* ------------------------------------------------------------------ modal */

async function preparePng(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Image unavailable');
  const blob = await res.blob();
  if (blob.type === 'image/png') return blob;
  // Clipboards only accept PNG, so convert other formats.
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0);
  return new Promise((resolve, reject) => {
    canvas.toBlob((png) => (png ? resolve(png) : reject(new Error('Could not convert image'))), 'image/png');
  });
}

const NOT_FOR_YOU = 'That post is written for a different member of Congress. Here are the posts for yours.';

function openModal(postId, trigger) {
  const post = state.posts.find((p) => p.id === postId);
  if (!post) return;
  // A link can point at a post that is limited to some advocates. Before a ZIP
  // code is entered we cannot tell, so the pop-up opens and asks for it first.
  if (isRestricted(post) && state.delegation && !qualifies(post, currentRep(), state.campaign)) {
    toast(NOT_FOR_YOU);
    return;
  }
  state.modal = {
    post,
    platform: platformsFor(post, PLATFORM_ORDER)[0],
    device: IS_PHONE ? 'phone' : 'computer',
    done: {},
    engaged: new Set(),
    cheer: null,
    imageBlob: post.image ? preparePng(post.image) : null,
    trigger: trigger || null,
  };
  if (state.modal.imageBlob) state.modal.imageBlob.catch(() => {});
  renderHowto();
  renderModal();
  const dialog = $('post-modal');
  if (!dialog.open) dialog.showModal();
  document.documentElement.classList.add('modal-open');
  history.replaceState(null, '', `#post=${encodeURIComponent(post.id)}`);
}

function closeModal() {
  const dialog = $('post-modal');
  if (dialog.open) dialog.close();
}

function onModalClosed() {
  const trigger = state.modal && state.modal.trigger;
  state.modal = null;
  renderHowto();
  document.documentElement.classList.remove('modal-open');
  history.replaceState(null, '', location.pathname + location.search);
  if (trigger && document.contains(trigger)) trigger.focus();
}

function renderPlatforms() {
  const m = state.modal;
  const shared = m.senate ? PLATFORM_ORDER.filter((k) => modalCounted(k)) : sharedPlatforms(m.post.id);
  $('platforms').innerHTML = modalPlatforms().map((key) => {
    const p = PLATFORMS[key];
    const active = key === m.platform;
    const done = shared.includes(key);
    return `<button type="button" role="tab" id="tab-${key}" class="platform${active ? ' is-active' : ''}" data-platform="${key}" aria-selected="${active}" tabindex="${active ? 0 : -1}">
      <span class="platform__icon platform__icon--${key}">${ICONS[key]}</span>
      <span class="platform__text">
        <span class="platform__name">${esc(p.name)}</span>
        <span class="platform__kind">${done ? `${ICONS.check} Shared` : p.clickToPost ? 'One-click post' : 'Copy and paste'}</span>
      </span>
    </button>`;
  }).join('');
}

function renderPreview() {
  const m = state.modal;
  const members = tagTargets(m.post, m.platform);
  const { text, segments } = modalRendered();
  const name = PLATFORMS[m.platform].name;

  let meta = '';
  const quote = modalQuote();
  if (m.platform === 'x') {
    // The quoted post rides along as a link, which X counts too.
    const length = xLength(text) + (quote ? QUOTE_ROOM : 0);
    const over = length > X_LIMIT;
    meta = `<p class="preview__meta${over ? ' is-over' : ''}">${length} of ${X_LIMIT} characters${quote ? ', counting the quoted post' : ''}${over ? '. This is over the limit for standard X accounts, so trim a few words before you post.' : ''}</p>`;
  } else if (m.platform === 'bluesky') {
    const length = blueskyLength(text);
    const over = length > BLUESKY_LIMIT;
    meta = `<p class="preview__meta${over ? ' is-over' : ''}">${length} of ${BLUESKY_LIMIT} characters${over ? '. This is over the limit for Bluesky, so trim a few words before you post.' : ''}</p>`;
  }

  let tagging = '';
  if (members.length) {
    const chips = members.map((mem) => {
      let detail;
      if (m.platform === 'x') detail = mem.x ? `@${mem.x}` : 'name only';
      else if (m.platform === 'instagram') detail = mem.ig ? `@${mem.ig}` : 'name only';
      else detail = 'you tag while posting';
      return `<li class="alz-tag"><strong>${esc(fullTitle(mem))}</strong><span>${esc(detail)}</span></li>`;
    });
    tagging = `<div class="tagging"><p class="tagging__label">Tagging in this post</p><ul class="tagging__list">${chips.join('')}</ul></div>`;
  }

  $('modal-post').innerHTML = `
    <div class="preview">
      <div class="preview__head">
        <span class="preview__avatar" aria-hidden="true">${ICONS.person}</span>
        <span class="preview__who"><strong>Your post on ${esc(name)}</strong><span>Preview</span></span>
      </div>
      <p class="preview__text">${segmentsHtml(segments)}</p>
      ${quote
        ? `<div class="preview__own-photo" id="preview-quote">${ICONS.x}<p><strong>Quotes a post from ${esc(quotedAccount(quote))}.</strong> That post shows under your words on X, so no picture is needed. <a href="${esc(quote)}" target="_blank" rel="noopener noreferrer">See the post</a></p></div>`
        : m.post.image
        ? `<img class="preview__image" src="${esc(m.post.image)}" alt="${esc(m.post.imageAlt || '')}" width="${imageSize(m.post).width}" height="${imageSize(m.post).height}">`
        : `<div class="preview__own-photo">${ICONS.camera}<p><strong>Add a photo of your own.</strong> This post has no graphic, so a picture of you or your family goes here. The steps show you when to add it.</p></div>`}
    </div>
    ${meta}
    ${tagging}`;
}

function actionHtml(a, ctx) {
  const m = state.modal;
  const variant = a.secondary ? 'alz-btn--secondary' : a.action === 'confirm' ? 'alz-btn--donate' : 'alz-btn--primary';
  const cls = `alz-btn ${variant} alz-btn--md step__btn`;
  if (a.action === 'open') {
    return `<a class="${cls}" href="${esc(shareUrl(m.platform, ctx.text, modalQuote()))}" target="_blank" rel="noopener noreferrer" data-action="open">${ICONS.external}<span>${esc(a.label)}</span></a>`;
  }
  if (a.action === 'download-image') {
    const ext = (m.post.image.split('.').pop() || 'png').toLowerCase();
    return `<a class="${cls}" href="${esc(m.post.image)}" download="aim-${esc(m.post.id)}.${esc(ext)}" data-action="download-image">${ICONS.download}<span>${esc(a.label)}</span></a>`;
  }
  if (a.action === 'confirm') {
    const counted = modalCounted();
    const ready = m.engaged.has(m.platform);
    if (counted) {
      return `<button type="button" class="${cls}" disabled>${ICONS.check}<span>Counted. Thank you!</span></button>`;
    }
    return `<button type="button" class="${cls}" data-action="confirm" ${ready ? '' : 'disabled'}><span>${esc(a.label)}</span><span aria-hidden="true">🎉</span></button>
      <span class="alz-hint step__wait" ${ready ? 'hidden' : ''}>This button switches on once you start the steps above.</span>`;
  }
  const icon = ICONS.copy;
  return `<button type="button" class="${cls}" data-action="${esc(a.action)}" data-label="${esc(a.label)}">${icon}<span>${esc(a.label)}</span></button>`;
}

// Move keyboard and screen reader focus to the new content, and show it from the top.
function focusTop(el) {
  el.focus({ preventScroll: true });
  for (const scroller of document.querySelectorAll('.modal__body, .modal__frame')) scroller.scrollTop = 0;
}

function renderHow({ focus } = {}) {
  const m = state.modal;
  const how = $('modal-how');
  const p = PLATFORMS[m.platform];

  if (!state.delegation) {
    how.innerHTML = `<div class="zip zip--modal" data-zip-slot>${zipWidgetHtml('modal', { heading: 'h3', inModal: true })}</div>`;
    return;
  }

  if (m.cheer) {
    const others = modalPlatforms().filter((k) => !modalCounted(k) && !(PLATFORMS[k].needsImage && !m.post.image));
    // Once a post is shared, offer it for the advocate's next priority senator.
    const offer = nextSenateOffer();
    const offerSenate = Boolean(offer);
    const senateName = offer ? fullTitle(offer.ask.senators[0]) : '';
    how.innerHTML = `
      <div class="cheer" id="cheer" tabindex="-1">
        <p class="cheer__emoji" aria-hidden="true">🎉</p>
        <h3 class="cheer__title">Thank you for speaking up!</h3>
        <p class="cheer__text">${esc(m.cheer.message)}</p>
        ${m.senate ? '' : `<p class="cheer__chip">${chipHtml(m.post.id, true)}</p>`}
        ${offerSenate ? `<div class="cheer__senate">
          <h4 class="cheer__sub">${m.senate ? 'Now your other senator' : 'Now your senator'}</h4>
          <p class="cheer__text">${esc(senateName)} sits on the Senate Finance Committee, a key committee for the ASAP Act. Send them this same post.</p>
          <button type="button" class="alz-btn alz-btn--donate alz-btn--md" data-senators>Post to ${esc(senateName)}</button>
        </div>` : ''}
        ${others.length ? `
          <h4 class="cheer__sub">Keep the momentum going</h4>
          <p class="cheer__text">Share this same post in one more place:</p>
          <div class="cheer__platforms">${others.map((k) => `<button type="button" class="alz-btn alz-btn--secondary alz-btn--md" data-platform="${k}">${ICONS[k]}<span>${esc(PLATFORMS[k].name)}</span></button>`).join('')}</div>` : `
          <h4 class="cheer__sub">You shared this one everywhere <span aria-hidden="true">🏆</span></h4>`}
        <button type="button" class="alz-btn alz-btn--primary alz-btn--md" data-close>Choose another post</button>
      </div>`;
    if (focus) focusTop($('cheer'));
    return;
  }

  const members = tagTargets(m.post, m.platform);
  const { text } = modalRendered();
  // On X a quote post carries the quoted post where a picture would go.
  const quote = modalQuote();
  const result = buildSteps({
    platform: m.platform,
    device: m.device,
    hasImage: Boolean(m.post.image) && !quote,
    canCopyImage: CAN_COPY_IMAGE,
    members,
    pasteKeys: PASTE_KEYS,
    quote: quote ? quotedAccount(quote) : '',
  });

  const toggle = `
    <div class="device" role="group" aria-label="Show directions for">
      <button type="button" class="device__btn${m.device === 'computer' ? ' is-active' : ''}" data-device="computer" aria-pressed="${m.device === 'computer'}">Computer</button>
      <button type="button" class="device__btn${m.device === 'phone' ? ' is-active' : ''}" data-device="phone" aria-pressed="${m.device === 'phone'}">Phone</button>
    </div>`;

  if (!result.available) {
    how.innerHTML = `
      <div class="how__head"><h3 class="how__title" id="how-title" tabindex="-1">How to post on ${esc(p.name)}</h3></div>
      <div class="alz-alert alz-alert--warning"><div>${esc(result.reason)}</div></div>`;
    if (focus) focusTop($('how-title'));
    return;
  }

  const done = m.done[m.platform] || new Set();
  const counted = modalCounted();
  const steps = result.steps
    .map((s, i) => `
      <li class="step${done.has(i) || (counted && s.final) ? ' is-done' : ''}${s.final ? ' step--final' : ''}" data-step="${i}">
        <span class="step__num" aria-hidden="true"><span class="step__n">${i + 1}</span>${ICONS.check}</span>
        <div class="step__body">
          <h4 class="step__title"><span class="visually-hidden">Step ${i + 1}: </span>${esc(s.title)}</h4>
          <div class="step__text">${s.html}</div>
          ${s.actions ? `<div class="step__actions">${s.actions.map((a) => actionHtml(a, { text })).join('')}</div>` : ''}
        </div>
      </li>`)
    .join('');

  how.innerHTML = `
    <div class="how__head">
      <h3 class="how__title" id="how-title" tabindex="-1">How to post on ${esc(p.name)}</h3>
      ${toggle}
    </div>
    <p class="how__summary">${esc(p.summary)}</p>
    ${m.senate ? `<div class="alz-alert alz-alert--info" id="senate-note"><div>This version of the post tags ${esc(joinAnd(members.map(fullTitle)))}.</div></div>` : ''}
    ${counted ? `<div class="alz-alert alz-alert--success"><div>You already shared this post on ${esc(p.name)}. Thank you! Try another platform to reach even more people.</div></div>` : ''}
    <ol class="steps">${steps}</ol>
    <details class="help">
      <summary>Need a hand?</summary>
      <p>If a new tab did not open, your browser may have blocked it. Allow pop-ups for this page and try again. You can also copy the post and open ${esc(p.name)} yourself.</p>
      <div class="step__actions">
        <button type="button" class="alz-btn alz-btn--secondary alz-btn--sm" data-action="copy-text" data-label="Copy post text" data-help>${ICONS.copy}<span>Copy post text</span></button>
        ${m.post.image && !quote ? `<a class="alz-btn alz-btn--secondary alz-btn--sm" href="${esc(m.post.image)}" download="aim-${esc(m.post.id)}.${esc((m.post.image.split('.').pop() || 'png').toLowerCase())}" data-action="download-image" data-help>${ICONS.download}<span>Download image</span></a>` : ''}
      </div>
    </details>`;
  if (focus) focusTop($('how-title'));
}

function renderModal({ focusHow } = {}) {
  const m = state.modal;
  $('modal-category').textContent = m.senate ? 'For your senator' : m.post.category || '';
  $('modal-title').textContent = m.post.title;
  renderPlatforms();
  renderPreview();
  renderHow({ focus: focusHow });
}

function selectPlatform(key, { focusTab } = {}) {
  const m = state.modal;
  m.platform = key;
  m.cheer = null;
  renderModal({ focusHow: !focusTab });
  if (focusTab) $(`tab-${key}`).focus();
}

/* ---------------------------------------------------------------- actions */

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers, or pages not served over a secure connection.
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    (document.querySelector('dialog[open]') || document.body).appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

async function copyImage() {
  const pending = state.modal.imageBlob;
  try {
    // Safari needs the image handed over as a promise, inside the click itself.
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pending })]);
    return true;
  } catch {
    try {
      const blob = await pending;
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return true;
    } catch {
      return false;
    }
  }
}

function flashLabel(button, label) {
  const span = button.querySelector('span');
  if (!span) return;
  const original = button.dataset.label || span.textContent;
  span.textContent = label;
  button.classList.add('is-flashed');
  setTimeout(() => {
    span.textContent = original;
    button.classList.remove('is-flashed');
  }, 2500);
}

function markStep(el) {
  const m = state.modal;
  m.engaged.add(m.platform);
  const step = el.closest('.step');
  if (step) {
    step.classList.add('is-done');
    (m.done[m.platform] ||= new Set()).add(Number(step.dataset.step));
  }
  const confirm = document.querySelector('[data-action="confirm"]');
  if (confirm) {
    confirm.disabled = false;
    const wait = document.querySelector('.step__wait');
    if (wait) wait.hidden = true;
  }
}

function celebrate() {
  if (REDUCED_MOTION) return;
  const layer = $('confetti');
  const pieces = ['💜', '🎉', '✨', '🙌', '⭐', '💜', '🎊'];
  const bits = [];
  for (let i = 0; i < 44; i++) {
    const bit = document.createElement('span');
    bit.className = 'confetti__bit';
    bit.textContent = pieces[i % pieces.length];
    bit.style.left = `${Math.random() * 100}%`;
    bit.style.fontSize = `${18 + Math.random() * 22}px`;
    bit.style.animationDelay = `${Math.random() * 0.5}s`;
    bit.style.animationDuration = `${1.8 + Math.random() * 1.4}s`;
    bit.style.setProperty('--drift', `${(Math.random() - 0.5) * 220}px`);
    bit.style.setProperty('--spin', `${(Math.random() - 0.5) * 540}deg`);
    bits.push(bit);
  }
  // The pop-up sits in the browser's top layer, so confetti is drawn inside it.
  const host = document.querySelector('dialog[open]') || document.body;
  host.appendChild(layer);
  layer.replaceChildren(...bits);
  setTimeout(() => layer.replaceChildren(), 3800);
}

async function confirmShare(button) {
  const m = state.modal;
  button.disabled = true;
  if (m.senate) {
    // A post to the Senate is remembered in this browser. The share counter counts posts to the House.
    markSenateShared(m.post, m.senate, m.platform);
    m.cheer = { message: `Your post to ${joinAnd(m.senate.senators.map(fullTitle))} is on its way. Thank you for going the extra step.` };
    renderPlatforms();
    renderHow({ focus: true });
    celebrate();
    return;
  }
  const result = await recordShare(m.post.id, m.platform);
  applyCounts(result);
  m.cheer = { message: thankYou(state.counts[m.post.id] || 1, { local: isLocal() }) };
  document.querySelectorAll('[data-chip]').forEach((el) => {
    el.innerHTML = chipHtml(el.dataset.chip);
  });
  renderPlatforms();
  renderHow({ focus: true });
  celebrate();
}

async function handleAction(el) {
  const m = state.modal;
  if (!m) return;
  const action = el.dataset.action;
  const members = membersForPost(m.post);

  if (action === 'copy-text') {
    const { text } = modalRendered();
    const ok = await copyText(copyTextFor(state.modal.post, state.modal.platform, text));
    if (ok) {
      flashLabel(el, 'Copied!');
      toast('Copied to your clipboard. Now paste it into your post.');
      markStep(el);
    } else {
      toast('We could not copy automatically. Select the post text on the left and copy it yourself.');
    }
  } else if (action === 'copy-image') {
    const ok = await copyImage();
    if (ok) {
      flashLabel(el, 'Image copied!');
      toast('Image copied to your clipboard. You will paste it in a moment.');
      markStep(el);
    } else {
      toast('This browser would not copy the image. Use the Download button instead.');
    }
  } else if (action === 'download-image') {
    toast(m.device === 'phone' ? 'Image saving. Look for it in your photos or downloads.' : 'Image saved to your Downloads folder.');
    markStep(el);
  } else if (action === 'open') {
    markStep(el);
  } else if (action === 'confirm') {
    await confirmShare(el);
  }
}

/* ----------------------------------------------------------------- events */

function bindEvents() {
  document.addEventListener('input', (e) => {
    const input = e.target.closest('.zip__input');
    if (!input) return;
    const digits = input.value.replace(/\D/g, '').slice(0, 5);
    if (digits !== input.value) input.value = digits;
    if (digits.length >= 1) getShard(digits[0]).catch(() => {});
    if (digits.length === 5) lookupZip(digits, widgetOf(input));
  });

  document.addEventListener('submit', (e) => {
    const form = e.target.closest('[data-zip-form]');
    if (!form) return;
    e.preventDefault();
    const input = form.querySelector('.zip__input');
    const digits = input.value.replace(/\D/g, '');
    if (digits.length === 5) {
      lookupZip(digits, widgetOf(input));
    } else {
      state.zip = { status: 'empty', value: digits, options: [], error: 'Please enter all 5 digits of your ZIP code.' };
      renderZip({ focus: widgetOf(input) });
    }
  });

  document.addEventListener('change', (e) => {
    const select = e.target.closest('[data-zip-state]');
    if (!select || !select.value) return;
    const st = state.data.states[select.value];
    const districts = Object.keys(st.rep).sort((a, b) => Number(a) - Number(b));
    const source = widgetOf(select);
    if (districts.length <= 1) {
      setDelegation(select.value, districts[0] || '0', '');
    } else {
      state.zip = { status: 'choose', value: '', options: districts.map((d) => ({ state: select.value, district: d })), error: '' };
      renderZip({ focus: source });
    }
  });

  document.addEventListener('click', (e) => {
    const t = e.target;

    const option = t.closest('[data-zip-option]');
    if (option) {
      const [st, district] = option.dataset.zipOption.split(':');
      setDelegation(st, district, state.zip.value);
      return;
    }
    const reset = t.closest('[data-zip-reset]');
    if (reset) return resetZip(widgetOf(reset));
    const manual = t.closest('[data-zip-manual]');
    if (manual) {
      const source = widgetOf(manual);
      state.zip = { status: 'manual', value: '', options: [], error: '' };
      renderZip({ focus: source });
      return;
    }

    const filter = t.closest('[data-filter]');
    if (filter) {
      state.filter = filter.dataset.filter;
      renderFilters();
      renderGrid();
      return;
    }

    const openBtn = t.closest('[data-open-btn]');
    if (openBtn) return openModal(openBtn.dataset.openBtn, openBtn);
    const card = t.closest('[data-open]');
    if (card && !t.closest('a, button')) {
      return openModal(card.dataset.open, card.querySelector('[data-open-btn]'));
    }

    if (t.closest('[data-senators]') && state.modal) return postToSenators();

    const platform = t.closest('[data-platform]');
    if (platform && state.modal) return selectPlatform(platform.dataset.platform);

    const device = t.closest('[data-device]');
    if (device && state.modal) {
      state.modal.device = device.dataset.device;
      renderHow();
      const again = document.querySelector(`[data-device="${state.modal.device}"]`);
      if (again) again.focus();
      return;
    }

    const action = t.closest('[data-action]');
    if (action) {
      if (action.tagName === 'BUTTON') e.preventDefault();
      handleAction(action);
      return;
    }

    if (t.closest('[data-close]') || t.closest('#modal-close')) return closeModal();
    if (t === $('post-modal')) closeModal(); // click on the dimmed area around the pop-up
  });

  // Arrow keys move between the platform tabs.
  $('platforms').addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key) || !state.modal) return;
    e.preventDefault();
    const offered = modalPlatforms();
    const i = offered.indexOf(state.modal.platform);
    let next = i;
    if (e.key === 'ArrowRight') next = (i + 1) % offered.length;
    if (e.key === 'ArrowLeft') next = (i - 1 + offered.length) % offered.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = offered.length - 1;
    selectPlatform(offered[next], { focusTab: true });
  });

  $('post-modal').addEventListener('close', onModalClosed);

  // Coming back from posting in another tab: pick up the latest counts.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refreshCounts();
  });
}

/* ------------------------------------------------------------------- init */

async function init() {
  bindEvents();
  // The featured post is placed by rows, so redraw when the number of cards per row changes.
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (state.posts.length && gridColumns() !== state.columns) renderGrid();
    }, 150);
  });
  $('library-status').textContent = 'Loading posts...';

  let postsFile;
  try {
    const [posts, members, campaign] = await Promise.all([
      fetch('data/posts.json').then((r) => (r.ok ? r.json() : Promise.reject(new Error('posts')))),
      fetch('data/members.json').then((r) => (r.ok ? r.json() : Promise.reject(new Error('members')))),
      // Without this file the posts limited to some advocates simply stay hidden.
      fetch('data/campaign.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    postsFile = posts;
    // Districts that post to a senator in place of their representative are set up here,
    // so the representative is never shown or tagged anywhere on the page.
    state.data = applyRedirects(members, campaign);
    state.campaign = campaign ? indexCampaign(campaign) : null;
  } catch {
    $('library-status').textContent = 'We could not load the posts. Please check your connection and reload the page.';
    return;
  }
  state.posts = (postsFile.posts || []).filter((p) => p && p.id && p.text);
  // Shuffle once per visit so the same posts are not always first for everyone.
  state.rank = new Map(state.posts.map((p) => [p.id, Math.random()]));
  $('library-status').textContent = state.posts.length ? '' : 'New posts are on the way. Please check back soon.';
  if (state.data.generated) {
    $('data-note').textContent = `Social media accounts shown are the official accounts on public record as of ${new Date(`${state.data.generated}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })} and can change.`;
  }

  // Returning visitor, or a ZIP code passed in the link (for example from an email).
  const params = new URLSearchParams(location.search);
  const linkZip = (params.get('zip') || '').replace(/\D/g, '').slice(0, 5);
  const saved = readSaved();
  if (saved && saved.state && (!linkZip || linkZip.length !== 5 || linkZip === saved.zip)) {
    const delegation = delegationFor(state.data, saved.state, saved.district);
    if (delegation) {
      state.delegation = delegation;
      state.zip = { status: 'found', value: saved.zip || '', options: [], error: '' };
    }
  }

  renderZip();
  renderFilters();
  renderGrid();

  if (!state.delegation && linkZip.length === 5) lookupZip(linkZip, null);

  applyCounts(await loadCounts());
  document.querySelectorAll('[data-chip]').forEach((el) => {
    el.innerHTML = chipHtml(el.dataset.chip);
  });

  const match = location.hash.match(/^#post=(.+)$/);
  if (match) openModal(decodeURIComponent(match[1]));
}

init();
