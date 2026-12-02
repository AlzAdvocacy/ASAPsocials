#!/usr/bin/env node
// Builds the lookup data the tool uses:
//   data/members.json   current members of Congress with their social handles
//   data/zips/0-9.json  ZIP code -> congressional district(s), split by first digit
//
// Sources (both public, both on GitHub):
//   unitedstates/congress-legislators   members and official social accounts
//   OpenSourceActivismTech/us-zipcodes-congress (zccd.csv)   Census ZCTA -> district
//
// Usage:
//   node scripts/build-data.mjs              download the sources, then build
//   node scripts/build-data.mjs <folder>     build from files already saved in <folder>
//
// Staff corrections live in data/handle-overrides.json and are applied last,
// so they survive every rebuild.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const SOURCES = {
  'legislators-current.json':
    'https://raw.githubusercontent.com/unitedstates/congress-legislators/gh-pages/legislators-current.json',
  'legislators-social-media.json':
    'https://raw.githubusercontent.com/unitedstates/congress-legislators/gh-pages/legislators-social-media.json',
  'zccd.csv':
    'https://raw.githubusercontent.com/OpenSourceActivismTech/us-zipcodes-congress/master/zccd.csv',
};

const STATE_NAMES = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado',
  CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho',
  IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana',
  ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota',
  MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada',
  NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina',
  ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania',
  RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas',
  UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia',
  WI: 'Wisconsin', WY: 'Wyoming',
  DC: 'District of Columbia', PR: 'Puerto Rico', GU: 'Guam', VI: 'U.S. Virgin Islands',
  AS: 'American Samoa', MP: 'Northern Mariana Islands',
};
const TERRITORIES = new Set(['DC', 'GU', 'VI', 'AS', 'MP']);

// Handles are inserted into post text, so only accept the characters each
// platform actually allows. Anything else is dropped and reported.
const HANDLE_RULES = {
  x: /^[A-Za-z0-9_]{1,15}$/,
  fb: /^[A-Za-z0-9.\-]{1,80}$/,
  ig: /^[A-Za-z0-9_.]{1,30}$/,
  li: /^https:\/\/(www\.)?linkedin\.com\/(in|company|showcase)\/[A-Za-z0-9\-_%.]+\/?$/,
};

async function load(name, localDir) {
  if (localDir) return readFile(path.join(localDir, name), 'utf8');
  const res = await fetch(SOURCES[name]);
  if (!res.ok) throw new Error(`Could not download ${name}: HTTP ${res.status}`);
  return res.text();
}

function titleFor(type, state) {
  if (type === 'sen') return 'Sen.';
  if (state === 'PR') return 'Resident Commissioner';
  if (TERRITORIES.has(state)) return 'Del.';
  return 'Rep.';
}

/**
 * The party a member sits with in Congress, as "R" or "D". An independent is
 * listed under the party they caucus with. The posts use this to decide which
 * House leader a representative is asked to urge.
 */
function caucusOf(term) {
  const side = term.party === 'Independent' ? term.caucus : term.party;
  if (side === 'Republican') return 'R';
  if (side === 'Democrat') return 'D';
  return null;
}

function cleanHandle(kind, value, who, problems) {
  if (value === undefined || value === null || value === '') return null;
  const v = String(value).trim().replace(/^@/, '');
  if (HANDLE_RULES[kind].test(v)) return v;
  problems.push(`${who}: ignored ${kind} value "${value}" (unexpected characters)`);
  return null;
}

async function main() {
  const localDir = process.argv[2] ? path.resolve(process.argv[2]) : null;
  const today = new Date().toISOString().slice(0, 10);

  const legislators = JSON.parse(await load('legislators-current.json', localDir));
  const social = JSON.parse(await load('legislators-social-media.json', localDir));
  const zccd = await load('zccd.csv', localDir);
  const overridesFile = JSON.parse(
    await readFile(path.join(ROOT, 'data', 'handle-overrides.json'), 'utf8'),
  );
  const overrides = overridesFile.members || {};

  const socialById = new Map(social.map((s) => [s.id.bioguide, s.social || {}]));
  const problems = [];
  const states = {};
  const seenIds = new Set();

  for (const person of legislators) {
    const term = person.terms[person.terms.length - 1];
    // The source file is the authority on who is currently serving. A listed
    // end date in the past (for example an appointed senator awaiting a
    // special election result) is reported for review, not dropped.
    if (term.end < today) {
      problems.push(`${person.name.official_full || person.name.last} (${term.state}): listed term ended ${term.end}. Confirm who holds this seat.`);
    }
    const state = term.state;
    if (!STATE_NAMES[state]) {
      problems.push(`Skipped ${person.id.bioguide}: unknown state "${state}"`);
      continue;
    }
    const id = person.id.bioguide;
    seenIds.add(id);
    const name = person.name.official_full || `${person.name.first} ${person.name.last}`;
    const title = titleFor(term.type, state);
    const who = `${title} ${name} (${id})`;
    const s = socialById.get(id) || {};
    const member = {
      id,
      name,
      last: person.name.last,
      title,
      caucus: caucusOf(term),
      x: cleanHandle('x', s.twitter, who, problems),
      fb: cleanHandle('fb', s.facebook, who, problems),
      ig: cleanHandle('ig', s.instagram, who, problems),
      li: null,
    };

    const fix = overrides[id];
    if (fix) {
      for (const kind of ['x', 'fb', 'ig', 'li']) {
        if (!(kind in fix)) continue;
        member[kind] = fix[kind] === null ? null : cleanHandle(kind, fix[kind], `${who} override`, problems);
      }
      if (typeof fix.name === 'string' && fix.name.trim()) member.name = fix.name.trim();
    }

    states[state] ||= { name: STATE_NAMES[state], sen: [], rep: {} };
    if (term.type === 'sen') {
      member.rank = term.state_rank || '';
      states[state].sen.push(member);
    } else {
      states[state].rep[String(term.district)] = member;
    }
  }

  for (const id of Object.keys(overrides)) {
    if (!seenIds.has(id)) problems.push(`Override for ${id} matches no current member`);
  }

  // Senior senator first, then alphabetical, so the order is stable.
  for (const st of Object.values(states)) {
    st.sen.sort((a, b) => (a.rank === 'senior' ? -1 : b.rank === 'senior' ? 1 : a.last.localeCompare(b.last)));
    for (const m of st.sen) delete m.rank;
  }
  for (const [abbr, name] of Object.entries(STATE_NAMES)) {
    states[abbr] ||= { name, sen: [], rep: {} };
  }

  // ZIP -> districts
  const zips = new Map();
  const lines = zccd.split(/\r?\n/).slice(1);
  for (const line of lines) {
    if (!line.trim()) continue;
    const [, state, zip, cd] = line.split(',');
    if (!/^\d{5}$/.test(zip) || !STATE_NAMES[state] || !/^\d+$/.test(cd)) {
      problems.push(`Skipped ZIP row "${line}"`);
      continue;
    }
    const key = `${state}${Number(cd)}`;
    if (!zips.has(zip)) zips.set(zip, new Set());
    zips.get(zip).add(key);
  }

  // Record every district that appears in the ZIP file, so the tool can tell
  // a vacant seat apart from a district that does not exist.
  const districtsInZips = new Set();
  for (const set of zips.values()) for (const key of set) districtsInZips.add(key);
  const vacant = [];
  for (const key of districtsInZips) {
    const state = key.slice(0, 2);
    const district = key.slice(2);
    if (!states[state].rep[district]) vacant.push(key);
  }
  vacant.sort();

  const shards = Array.from({ length: 10 }, () => ({}));
  for (const [zip, set] of [...zips.entries()].sort()) {
    shards[Number(zip[0])][zip] = [...set].sort().join('|');
  }

  await mkdir(path.join(ROOT, 'data', 'zips'), { recursive: true });
  for (let i = 0; i < 10; i++) {
    await writeFile(path.join(ROOT, 'data', 'zips', `${i}.json`), JSON.stringify(shards[i]));
  }

  const members = {
    generated: today,
    sources: {
      members: 'github.com/unitedstates/congress-legislators (public domain)',
      zips: 'github.com/OpenSourceActivismTech/us-zipcodes-congress zccd.csv (U.S. Census ZCTA data, 119th Congress districts)',
    },
    vacant,
    states,
  };
  await writeFile(path.join(ROOT, 'data', 'members.json'), JSON.stringify(members));

  // Coverage report
  const all = Object.values(states).flatMap((s) => [...s.sen, ...Object.values(s.rep)]);
  const count = (k) => all.filter((m) => m[k]).length;
  const multi = [...zips.values()].filter((s) => s.size > 1).length;
  console.log(`Members: ${all.length} (${all.filter((m) => m.title === 'Sen.').length} senators)`);
  console.log(`Handles on file: X ${count('x')}, Facebook ${count('fb')}, Instagram ${count('ig')}, LinkedIn ${count('li')}`);
  console.log(`ZIP codes: ${zips.size} (${multi} cover more than one district)`);
  console.log(`House seats with no current member: ${vacant.length ? vacant.join(', ') : 'none'}`);
  const missing = all.filter((m) => !m.x);
  if (missing.length) {
    console.log(`\nNo X handle on file for ${missing.length} members:`);
    for (const m of missing) console.log(`  ${m.title} ${m.name} (${m.id})`);
  }
  if (problems.length) {
    console.log(`\n${problems.length} item(s) to review:`);
    for (const p of problems.slice(0, 40)) console.log(`  ${p}`);
    if (problems.length > 40) console.log(`  ...and ${problems.length - 40} more`);
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
