// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { parseDistricts, delegationFor, targetMembers, districtLabel } from '../js/lib/members.js';
import { renderPost, mentionFor, xLength, MEMBERS_PLACEHOLDER } from '../js/lib/posttext.js';
import { PLATFORM_ORDER, shareUrl, buildSteps } from '../js/lib/platforms.js';
import { postCounter, movementMessage, nextMilestone, thankYou, neverDecrease } from '../js/lib/celebrate.js';

const sen1 = { id: 'A1', name: 'Ada One', last: 'One', title: 'Sen.', x: 'SenOne', fb: 'SenatorOne', ig: 'sen.one', li: null };
const sen2 = { id: 'B2', name: 'Bo Two', last: 'Two', title: 'Sen.', x: null, fb: null, ig: null, li: null };
const rep = { id: 'C3', name: 'Cy Three', last: 'Three', title: 'Rep.', x: 'RepThree', fb: 'RepThree', ig: 'repthree', li: 'https://www.linkedin.com/in/rep-three/' };
const data = {
  states: {
    ZZ: { name: 'Zedland', sen: [sen1, sen2], rep: { 1: rep, 2: { ...rep, id: 'D4', name: 'Di Four' } } },
    DC: { name: 'District of Columbia', sen: [], rep: { 0: { ...rep, title: 'Del.' } } },
  },
};
const post = { id: 'p', text: 'Thank you {{members}} for listening. #ENDALZ', targets: 'all' };

test('ZIP values split into districts', () => {
  assert.deepEqual(parseDistricts('ZZ1|ZZ12'), [{ state: 'ZZ', district: '1' }, { state: 'ZZ', district: '12' }]);
  assert.deepEqual(parseDistricts(undefined), []);
});

test('delegation, vacancies and labels', () => {
  const d = delegationFor(data, 'ZZ', '1');
  assert.equal(d.senators.length, 2);
  assert.equal(d.rep.id, 'C3');
  assert.equal(delegationFor(data, 'ZZ', '9').vacant, true);
  assert.equal(delegationFor(data, 'QQ', '1'), null);
  assert.equal(districtLabel(data, 'ZZ', '2'), 'Zedland, District 2');
  assert.equal(districtLabel(data, 'DC', '0'), 'District of Columbia (at-large)');
});

test('targets choose the right members and never leave a post untagged', () => {
  const d = delegationFor(data, 'ZZ', '1');
  assert.equal(targetMembers(d, 'all').length, 3);
  assert.deepEqual(targetMembers(d, 'senate').map((m) => m.id), ['A1', 'B2']);
  assert.deepEqual(targetMembers(d, 'house').map((m) => m.id), ['C3']);
  // DC has no senators: a Senate post falls back to the delegate.
  assert.equal(targetMembers(delegationFor(data, 'DC', '0'), 'senate').length, 1);
  assert.deepEqual(targetMembers(null, 'all'), []);
});

test('each platform gets the right kind of tag', () => {
  assert.deepEqual(mentionFor(sen1, 'x'), { text: '@SenOne', live: true });
  assert.deepEqual(mentionFor(sen1, 'instagram'), { text: '@sen.one', live: true });
  assert.deepEqual(mentionFor(sen1, 'facebook'), { text: 'Sen. Ada One', live: false });
  assert.deepEqual(mentionFor(sen1, 'linkedin'), { text: 'Sen. Ada One', live: false });
  assert.deepEqual(mentionFor(sen2, 'x'), { text: 'Sen. Bo Two', live: false });
});

test('post text is filled in per platform', () => {
  assert.equal(renderPost(post, [sen1, rep], 'x').text, 'Thank you @SenOne @RepThree for listening. #ENDALZ');
  assert.equal(renderPost(post, [sen1, rep], 'instagram').text, 'Thank you @sen.one @repthree for listening. #ENDALZ');
  assert.equal(renderPost(post, [sen1, sen2, rep], 'facebook').text, 'Thank you Sen. Ada One, Sen. Bo Two and Rep. Cy Three for listening. #ENDALZ');
  // A missing handle becomes a name inside a readable list.
  assert.equal(renderPost(post, [sen1, sen2, rep], 'x').text, 'Thank you @SenOne, Sen. Bo Two and @RepThree for listening. #ENDALZ');
  assert.equal(renderPost(post, [], 'x').text, `Thank you ${MEMBERS_PLACEHOLDER} for listening. #ENDALZ`);
});

test('platform-specific wording wins when present', () => {
  const p = { ...post, textByPlatform: { x: 'Short {{members}}' } };
  assert.equal(renderPost(p, [rep], 'x').text, 'Short @RepThree');
  assert.equal(renderPost(p, [rep], 'facebook').text, 'Thank you Rep. Cy Three for listening. #ENDALZ');
});

test('X length counts links as 23 and emoji as 2', () => {
  assert.equal(xLength('hello'), 5);
  assert.equal(xLength('see https://example.org/a/very/long/address/indeed/yes'), 4 + 23);
  assert.equal(xLength('💜'), 2);
});

test('share links carry the text for X and LinkedIn only', () => {
  const text = "Alzheimer's & more @SenOne #ENDALZ";
  assert.equal(shareUrl('x', text), 'https://x.com/intent/post?text=Alzheimer%27s%20%26%20more%20%40SenOne%20%23ENDALZ');
  assert.ok(shareUrl('linkedin', text).startsWith('https://www.linkedin.com/feed/?shareActive=true&text=Alzheimer%27s'));
  assert.equal(shareUrl('facebook', text), 'https://www.facebook.com/');
  assert.equal(shareUrl('instagram', text), 'https://www.instagram.com/');
});

test('every platform and device produces steps that end with the confirm button', () => {
  for (const platform of PLATFORM_ORDER) {
    for (const device of ['computer', 'phone']) {
      for (const hasImage of [true, false]) {
        for (const canCopyImage of [true, false]) {
          const result = buildSteps({ platform, device, hasImage, canCopyImage, members: [sen1, sen2, rep], pasteKeys: ['Ctrl', 'V'] });
          if (platform === 'instagram' && !hasImage) {
            assert.equal(result.available, false);
            continue;
          }
          assert.equal(result.available, true);
          const last = result.steps[result.steps.length - 1];
          assert.equal(last.actions[0].action, 'confirm');
          const actions = result.steps.flatMap((s) => (s.actions || []).map((a) => a.action));
          assert.ok(actions.includes('open'), `${platform} has an open button`);
          // Platforms without click-to-post must copy the text for the advocate.
          if (platform === 'facebook' || platform === 'instagram') assert.ok(actions.includes('copy-text'));
          // An image always comes with a way to get it.
          if (hasImage) assert.ok(actions.includes('download-image') || actions.includes('copy-image'));
          if (!hasImage) assert.ok(!actions.includes('download-image') && !actions.includes('copy-image'));
          if (device === 'phone') assert.ok(!actions.includes('copy-image'), 'phones save the image instead of copying it');
        }
      }
    }
  }
});

test('instructions escape member names', () => {
  const odd = { ...rep, name: 'Cy <b>Three</b>' };
  const html = buildSteps({ platform: 'facebook', device: 'computer', hasImage: false, canCopyImage: false, members: [odd] }).steps.map((s) => s.html).join('');
  assert.ok(!html.includes('<b>Three</b>'));
  assert.ok(html.includes('&lt;b&gt;Three&lt;/b&gt;'));
});

test('the counter is always upbeat', () => {
  const cold = ['🥶', '❄', '😢', '😞', '☹', '😭', '💔', '🧊'];
  for (const local of [false, true]) {
    for (const n of [0, 1, 2, 9, 10, 24, 25, 99, 100, 499, 500, 999, 1000, 123456, -5, NaN]) {
      const all = [postCounter(n, { local }), movementMessage(n, { local })].map((o) => JSON.stringify(o)).join(' ') + thankYou(n, { local });
      for (const sad of cold) assert.ok(!all.includes(sad));
      assert.ok(postCounter(n, { local }).count >= 0);
      assert.ok(postCounter(n, { local }).emoji);
    }
  }
  assert.equal(postCounter(0).label, 'Be the first to share this');
  assert.equal(postCounter(1).label, 'Shared 1 time');
  assert.equal(postCounter(1234).label, 'Shared 1,234 times');
});

test('milestones always lie ahead and counts never go down', () => {
  for (const n of [0, 4, 5, 99, 100, 99999, 100000, 250001]) {
    const m = nextMilestone(n);
    assert.ok(m.goal > n);
    assert.ok(m.remaining > 0);
    assert.ok(m.percent >= 6 && m.percent <= 100);
  }
  assert.equal(neverDecrease(10, 7), 10);
  assert.equal(neverDecrease(10, 12), 12);
  assert.equal(neverDecrease(undefined, 3), 3);
});

test('the shipped data files are consistent', async () => {
  const members = JSON.parse(await readFile(new URL('../data/members.json', import.meta.url), 'utf8'));
  const posts = JSON.parse(await readFile(new URL('../data/posts.json', import.meta.url), 'utf8')).posts;

  const ids = posts.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length, 'post ids are unique');
  for (const p of posts) {
    assert.match(p.id, /^[a-z0-9-]+$/);
    assert.ok(p.text.includes('{{members}}'), `${p.id} tags members`);
    assert.ok(['all', 'senate', 'house'].includes(p.targets || 'all'));
    if (p.image) await readFile(new URL(`../${p.image}`, import.meta.url));
  }

  let checked = 0;
  for (let digit = 0; digit < 10; digit++) {
    const shard = JSON.parse(await readFile(new URL(`../data/zips/${digit}.json`, import.meta.url), 'utf8'));
    for (const [zip, value] of Object.entries(shard)) {
      assert.equal(zip[0], String(digit));
      for (const d of parseDistricts(value)) {
        const st = members.states[d.state];
        assert.ok(st, `${zip} points at a known state`);
        assert.ok(st.rep[d.district] || members.vacant.includes(`${d.state}${d.district}`), `${zip} -> ${d.state}${d.district} has a member or is a listed vacancy`);
        checked++;
      }
    }
  }
  assert.ok(checked > 30000);
});
