// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { parseDistricts, delegationFor, targetMembers, districtLabel } from '../js/lib/members.js';
import {
  renderPost, mentionFor, xLength, MEMBERS_PLACEHOLDER, HOUSE_LEADER_PLACEHOLDER, templateFor, blueskyLength, BLUESKY_LIMIT,
  QUOTE_ROOM, quoteFor, quoteAuthor, xLimitFor, platformsFor, copyTextFor,
} from '../js/lib/posttext.js';
import { PLATFORM_ORDER, shareUrl, buildSteps } from '../js/lib/platforms.js';
import { postCounter, movementMessage, nextMilestone, thankYou, neverDecrease } from '../js/lib/celebrate.js';
import { indexCampaign, qualifies, isRestricted, tailorPost, repFacts, arrangePosts, isCommitteePost, committeeLeaderFor, usesLeader, houseLeaderFor, usesHouseLeader, prioritySenatorsFor, senateAsksFor, senateWording, directAsk, urgeAsk, senatePostFor, applyRedirects, findHouseMember } from '../js/lib/audience.js';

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

test('Bluesky opens with the post written and fills in names for the advocate to tag', () => {
  assert.equal(PLATFORM_ORDER[PLATFORM_ORDER.length - 1], 'bluesky', 'Bluesky is the last option');
  assert.equal(shareUrl('bluesky', "Alzheimer's & more #ENDALZ"), 'https://bsky.app/intent/compose?text=Alzheimer%27s%20%26%20more%20%23ENDALZ');

  // No Bluesky accounts are on file, so the member's name is written, like LinkedIn.
  assert.deepEqual(mentionFor(rep, 'bluesky'), { text: 'Rep. Cy Three', live: false });
  const post = { id: 'p', text: 'A long version for Facebook. {{members}}', textByPlatform: { x: 'Short. {{members}}' } };
  assert.equal(templateFor(post, 'bluesky'), 'Short. {{members}}', 'the short X wording is used on Bluesky');
  assert.equal(templateFor({ ...post, textByPlatform: { x: 'Short.', bluesky: 'Its own.' } }, 'bluesky'), 'Its own.');
  assert.equal(templateFor(post, 'facebook'), post.text);
  assert.equal(renderPost(post, [rep], 'bluesky').text, 'Short. Rep. Cy Three');

  assert.equal(blueskyLength('abc'), 3);
  const steps = buildSteps({ platform: 'bluesky', device: 'computer', hasImage: true, canCopyImage: true, members: [rep], pasteKeys: ['Ctrl', 'V'] });
  assert.deepEqual(steps.steps.map((s) => s.title), ['Copy the image', 'Open Bluesky with your post already written', 'Add the image', 'Tag your members of Congress', 'Post', 'Come back and celebrate']);
});

test('every platform and device produces steps that end with the confirm button', () => {
  for (const platform of PLATFORM_ORDER) {
    for (const device of ['computer', 'phone']) {
      for (const hasImage of [true, false]) {
        for (const canCopyImage of [true, false]) {
          const result = buildSteps({ platform, device, hasImage, canCopyImage, members: [sen1, sen2, rep], pasteKeys: ['Ctrl', 'V'] });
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
          // A post with no graphic invites the advocate's own photo on every platform.
          const titles = result.steps.map((s) => s.title);
          assert.equal(titles.some((title) => /photo of your own/.test(title)), !hasImage, `${platform} ${device} own-photo step`);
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

test('posts limited to some advocates only show when the representative qualifies', () => {
  const index = indexCampaign({
    cosponsors: [{ id: 'C3' }, { id: 'D4' }],
    committees: [{ key: 'ec', name: 'Energy & Commerce', members: [{ id: 'D4' }, { id: 'E5' }] }],
  });
  const onlyCosponsor = { id: 'C3' };
  const committeeCosponsor = { id: 'D4' };
  const onlyCommittee = { id: 'E5' };
  const neither = { id: 'F6' };

  const open = { id: 'a', text: '{{members}}' };
  const thank = { id: 'b', text: '{{members}}', audience: { cosponsor: true } };
  const committee = { id: 'c', text: '{{members}} {{committee}}', audience: { committee: true } };
  const both = { id: 'd', text: '{{members}}', audience: { committee: true, cosponsor: true } };
  const offCommittee = { id: 'e', text: '{{members}}', audience: { committee: false } };

  assert.equal(isRestricted(open), false);
  assert.equal(isRestricted(thank), true);

  // Posts for everyone always show, even before a ZIP code is entered.
  assert.equal(qualifies(open, null, index), true);
  assert.equal(qualifies(open, neither, null), true);

  // Limited posts stay hidden with no representative, a vacant seat or no campaign file.
  for (const post of [thank, committee, both]) {
    assert.equal(qualifies(post, null, index), false);
    assert.equal(qualifies(post, committeeCosponsor, null), false);
  }

  assert.deepEqual([onlyCosponsor, committeeCosponsor, onlyCommittee, neither].map((r) => qualifies(thank, r, index)), [true, true, false, false]);
  assert.deepEqual([onlyCosponsor, committeeCosponsor, onlyCommittee, neither].map((r) => qualifies(committee, r, index)), [false, true, true, false]);
  assert.deepEqual([onlyCosponsor, committeeCosponsor, onlyCommittee, neither].map((r) => qualifies(both, r, index)), [false, true, false, false]);
  assert.deepEqual([onlyCosponsor, committeeCosponsor, onlyCommittee, neither].map((r) => qualifies(offCommittee, r, index)), [true, false, false, true]);

  assert.deepEqual(repFacts(committeeCosponsor, index), { cosponsor: true, committee: 'Energy & Commerce', leader: false });
  const filledPost = tailorPost({ ...committee, textByPlatform: { x: 'short {{committee}}' } }, onlyCommittee, index);
  assert.equal(filledPost.text, '{{members}} Energy & Commerce');
  assert.equal(filledPost.textByPlatform.x, 'short Energy & Commerce');
  assert.equal(committee.text, '{{members}} {{committee}}', 'the original post is not changed');
});

test('committee posts tag the Chair for Republicans and the Ranking Member for Democrats', () => {
  const data = { states: { XX: { rep: {
    1: { id: 'R1', name: 'Rae Red', title: 'Rep.', x: 'RepRed' },
    2: { id: 'D1', name: 'Dee Blue', title: 'Rep.', x: 'RepBlue' },
    3: { id: 'CH', name: 'Cal Chair', title: 'Rep.', x: 'ChairCal', ig: null },
    4: { id: 'RM', name: 'Ria Ranking', title: 'Rep.', x: null },
    5: { id: 'ZZ', name: 'Zed Other', title: 'Rep.', x: 'RepZed' },
  } } } };
  const index = indexCampaign({
    leaders: [{ id: 'CH' }, { id: 'RM' }],
    committees: [{ key: 'c', name: 'Ways & Means', chair: { id: 'CH' }, rankingMember: { id: 'RM' },
      members: [{ id: 'R1', party: 'R' }, { id: 'D1', party: 'D' }] }],
  });
  const red = data.states.XX.rep[1];
  const blue = data.states.XX.rep[2];
  const other = data.states.XX.rep[5];

  const forRed = committeeLeaderFor(red, index, data);
  assert.equal(forRed.role, 'Chair');
  assert.equal(forRed.member.id, 'CH');
  const forBlue = committeeLeaderFor(blue, index, data);
  assert.equal(forBlue.role, 'Ranking Member');
  assert.equal(forBlue.member.id, 'RM');
  assert.equal(committeeLeaderFor(other, index, data), null);
  assert.equal(committeeLeaderFor(null, index, data), null);

  const post = { id: 'p', text: '{{members}}, please urge {{leader}} to include it.', audience: { committee: true } };
  assert.equal(usesLeader(post), true);
  assert.equal(usesLeader({ text: '{{members}}' }), false);
  // A handle becomes "Chair @handle"; with no handle the name is written out.
  assert.equal(renderPost(post, [red], 'x', { leader: forRed }).text, '@RepRed, please urge Chair @ChairCal to include it.');
  assert.equal(renderPost(post, [blue], 'x', { leader: forBlue }).text, '@RepBlue, please urge Ranking Member Ria Ranking to include it.');
  assert.equal(renderPost(post, [red], 'facebook', { leader: forRed }).text, 'Rep. Rae Red, please urge Chair Cal Chair to include it.');
  // The leader is a tag like any other, so the page can highlight it and walk the advocate through tagging.
  const tags = renderPost(post, [red], 'x', { leader: forRed }).segments.filter((s) => s.member);
  assert.deepEqual(tags.map((s) => [s.text, s.live]), [['@RepRed', true], ['@ChairCal', true]]);
  // Before a ZIP code is entered there is nobody to name yet.
  assert.match(renderPost(post, [], 'x').text, /\[your committee\u2019s Chair or Ranking Member\]/);
});

test('the ask is worded for leaders or for every other member', () => {
  const index = indexCampaign({ leaders: [{ id: 'SP' }], cosponsors: [], committees: [] });
  const post = {
    id: 'p',
    text: '{{members}}, {{ask:please include|please urge leadership to include}} it. {{ask:Thanks.|Thank you.}}',
    textByPlatform: { x: '{{members}} {{ask:include|urge leadership to include}} it' },
  };
  const speaker = tailorPost(post, { id: 'SP' }, index);
  assert.equal(speaker.text, '{{members}}, please include it. Thanks.');
  assert.equal(speaker.textByPlatform.x, '{{members}} include it');
  const anyone = tailorPost(post, { id: 'ZZ' }, index);
  assert.equal(anyone.text, '{{members}}, please urge leadership to include it. Thank you.');
  assert.equal(anyone.textByPlatform.x, '{{members}} urge leadership to include it');
  // Before a ZIP code is entered, the wording for every other member is shown.
  assert.equal(tailorPost(post, null, index).text, anyone.text);
  assert.equal(tailorPost(post, null, null).text, anyone.text);

  // The wording for every other member can name the House leader to urge.
  // That part is left for renderPost, which knows the platform.
  const naming = { id: 'n', text: '{{members}}, {{ask:please include|please urge {{houseleader}} to include}} it. {{ask:A|B}}' };
  assert.equal(tailorPost(naming, { id: 'ZZ' }, index).text, '{{members}}, please urge {{houseleader}} to include it. B');
  assert.equal(tailorPost(naming, { id: 'SP' }, index).text, '{{members}}, please include it. A');
  assert.ok(usesHouseLeader(tailorPost(naming, { id: 'ZZ' }, index)));
  assert.ok(!usesHouseLeader(tailorPost(naming, { id: 'SP' }, index)), 'a leader is asked directly, so nobody else is named');
  assert.ok(!usesLeader(naming), '{{houseleader}} is not the committee {{leader}}');
});

test('each representative is asked to urge the right leader', () => {
  const member = (id, name, last, caucus, x) => ({ id, name, last, title: 'Rep.', caucus, x, fb: x, ig: x.toLowerCase() });
  const johnson = member('SP', 'Mike Johnson', 'Johnson', 'R', 'RepMikeJohnson');
  const jeffries = member('DL', 'Hakeem S. Jeffries', 'Jeffries', 'D', 'RepJeffries');
  const chair = member('CH', 'Jane Chair', 'Chair', 'R', 'RepChair');
  const ranking = member('RM', 'Rae Ranking', 'Ranking', 'D', 'RepRanking');
  const house = { states: { ZZ: { name: 'Zedland', sen: [], rep: { 1: johnson, 2: jeffries, 3: chair, 4: ranking } } } };
  const index = indexCampaign({
    leaders: [{ id: 'SP' }, { id: 'DL' }, { id: 'CH' }, { id: 'RM' }],
    urge: {
      republican: { id: 'SP', name: 'Mike Johnson', role: 'Speaker', x: 'SpeakerJohnson' },
      democrat: { id: 'DL', name: 'Hakeem S. Jeffries', role: 'Minority Leader' },
    },
    committees: [{ name: 'Ways & Means', chair: { id: 'CH' }, rankingMember: { id: 'RM' }, members: [{ id: 'R-ON', party: 'R' }, { id: 'D-ON', party: 'D' }] }],
  });
  const urged = (rep) => {
    const leader = houseLeaderFor(rep, index, house);
    return leader ? `${leader.role} ${leader.member.name}` : null;
  };
  // A Republican on a committee is asked to urge that committee's Chair.
  assert.equal(urged({ id: 'R-ON', caucus: 'R' }), 'Chair Jane Chair');
  // A Democrat on a committee is asked to urge that committee's Ranking Member.
  assert.equal(urged({ id: 'D-ON', caucus: 'D' }), 'Ranking Member Rae Ranking');
  // A Republican who is not on a committee is asked to urge the Speaker.
  assert.equal(urged({ id: 'R-OFF', caucus: 'R' }), 'Speaker Mike Johnson');
  // A Democrat who is not on a committee is asked to urge the Minority Leader.
  assert.equal(urged({ id: 'D-OFF', caucus: 'D' }), 'Minority Leader Hakeem S. Jeffries');
  // The same leader the committee posts tag, so a committee member hears one name throughout.
  for (const rep of [{ id: 'R-ON', caucus: 'R' }, { id: 'D-ON', caucus: 'D' }]) {
    assert.deepEqual(houseLeaderFor(rep, index, house), committeeLeaderFor(rep, index, house));
  }
  // A committee member's party in campaign.json is used when the member data does not say.
  assert.equal(urged({ id: 'R-ON' }), 'Chair Jane Chair');
  assert.equal(urged({ id: 'D-ON' }), 'Ranking Member Rae Ranking');
  // Nobody to name: no representative, no party on file, or a leader themselves.
  assert.equal(urged(null), null);
  assert.equal(urged({ id: 'UNKNOWN' }), null);
  for (const id of ['SP', 'DL', 'CH', 'RM']) assert.equal(urged({ id, caucus: 'R' }), null, id);

  // The leader wears the role as a title, and the Speaker's own X account is
  // used in place of his office account. Other platforms keep the account on file.
  const speaker = houseLeaderFor({ id: 'R-OFF', caucus: 'R' }, index, house);
  assert.equal(speaker.member.title, 'Speaker');
  assert.equal(speaker.member.x, 'SpeakerJohnson');
  assert.equal(speaker.member.ig, 'repmikejohnson');
  assert.equal(johnson.x, 'RepMikeJohnson', 'the member data itself is not changed');

  // Without the urge list in campaign.json, only committee members have somebody to urge.
  const noUrge = indexCampaign({ leaders: [], committees: [{ name: 'W', chair: { id: 'CH' }, rankingMember: { id: 'RM' }, members: [{ id: 'R-ON', party: 'R' }] }] });
  assert.equal(houseLeaderFor({ id: 'R-OFF', caucus: 'R' }, noUrge, house), null);
  assert.equal(houseLeaderFor({ id: 'R-ON', caucus: 'R' }, noUrge, house).role, 'Chair');
});

test('a district can post to one of its senators in place of its representative', () => {
  const rep = { id: 'REP', name: 'Out Ofit', last: 'Ofit', title: 'Rep.', caucus: 'D', x: 'RepOfit' };
  const other = { id: 'OTH', name: 'Still Here', last: 'Here', title: 'Rep.', caucus: 'D', x: 'RepHere' };
  const senior = { id: 'S1', name: 'Senior One', last: 'One', title: 'Sen.', x: 'SenOne' };
  const junior = { id: 'S2', name: 'Junior Two', last: 'Two', title: 'Sen.', x: 'SenTwo' };
  const raw = { generated: '2026-12-01', states: { ZZ: { name: 'Zedland', sen: [senior, junior], rep: { 1: other, 2: rep } } } };
  const campaign = {
    redirects: [{ state: 'ZZ', district: '2', representative: { id: 'REP', name: 'Out Ofit' }, postTo: { id: 'S2', name: 'Junior Two' } }],
    committees: [{ name: 'Ways & Means', chair: { id: 'CH' }, rankingMember: { id: 'RM' }, members: [{ id: 'REP', party: 'D' }] }],
    cosponsors: [{ id: 'REP' }],
  };
  const redirected = applyRedirects(raw, campaign);
  const index = indexCampaign(campaign);

  // The representative is out of the seat, so nothing can show or tag them. The data passed in is untouched.
  assert.equal(redirected.states.ZZ.rep['2'], null);
  assert.equal(findHouseMember(redirected, 'REP'), null);
  assert.ok(!JSON.stringify(redirected).includes('Ofit'));
  assert.equal(raw.states.ZZ.rep['2'], rep);
  assert.equal(redirected.generated, '2026-12-01');
  assert.deepEqual(Object.keys(redirected.states.ZZ.rep), ['1', '2'], 'the district is still there to be chosen');

  // That district's posts tag the stand-in alone, whatever a post is set to tag.
  const there = delegationFor(redirected, 'ZZ', '2');
  assert.equal(there.rep, null);
  assert.equal(there.standIn, junior);
  assert.equal(there.vacant, false, 'the seat is not reported as vacant');
  for (const targets of ['house', 'senate', 'all', undefined]) assert.deepEqual(targetMembers(there, targets), [junior]);
  // The post asks the senator to urge leadership, and names nobody else.
  const post = { id: 'p', targets: 'house', text: '{{members}}, {{ask:please include|please urge {{houseleader}} to include}} the #ASAPAct.' };
  const worded = tailorPost(post, there.rep, index);
  assert.equal(houseLeaderFor(there.rep, index, redirected), null);
  assert.equal(renderPost(worded, targetMembers(there, post.targets), 'x', { houseLeader: null }).text, '@SenTwo, please urge leadership to include the #ASAPAct.');
  assert.equal(renderPost(worded, targetMembers(there, post.targets), 'facebook').text, 'Sen. Junior Two, please urge leadership to include the #ASAPAct.');
  // The posts written for some House members are not shown there.
  assert.equal(qualifies({ audience: { committee: true } }, there.rep, index), false);
  assert.equal(qualifies({ audience: { cosponsor: true } }, there.rep, index), false);

  // The district next door is untouched.
  const next = delegationFor(redirected, 'ZZ', '1');
  assert.equal(next.rep, other);
  assert.equal(next.standIn, null);
  assert.deepEqual(targetMembers(next, 'house'), [other]);

  // A redirect stops applying when the seat changes hands or the senator is gone.
  const newRep = { ...raw, states: { ZZ: { ...raw.states.ZZ, rep: { 1: other, 2: { ...rep, id: 'NEW', name: 'New Member' } } } } };
  assert.equal(delegationFor(applyRedirects(newRep, campaign), 'ZZ', '2').standIn, null);
  assert.equal(delegationFor(applyRedirects(newRep, campaign), 'ZZ', '2').rep.id, 'NEW');
  const noSenator = { ...raw, states: { ZZ: { ...raw.states.ZZ, sen: [senior] } } };
  assert.equal(delegationFor(applyRedirects(noSenator, campaign), 'ZZ', '2').rep, rep);
  // With no redirects the data comes back as it was.
  assert.equal(applyRedirects(raw, {}), raw);
  assert.equal(applyRedirects(raw, null), raw);
  assert.equal(delegationFor(raw, 'ZZ', '2').standIn, null);
});

test('advocates are offered a post for each of their priority senators', () => {
  const sen = (id, name, last, caucus, x) => ({ id, name, last, title: 'Sen.', caucus, x });
  const chair = sen('CH', 'Mike Chair', 'Chair', 'R', 'SenChair');
  const ranking = sen('RM', 'Rae Ranking', 'Ranking', 'D', 'SenRanking');
  const red = sen('R1', 'Red One', 'One', 'R', 'SenRedOne');
  const blue = sen('D1', 'Blue One', 'One', 'D', null);
  const blueToo = sen('D2', 'Blue Two', 'Two', 'D', 'SenBlueTwo');
  const other = sen('X1', 'Not Onit', 'Onit', 'R', 'SenOnit');
  const data = { states: {
    AA: { name: 'A', sen: [chair, other], rep: {} },
    BB: { name: 'B', sen: [ranking, blue], rep: {} },
    CC: { name: 'C', sen: [red, other], rep: {} },
    DD: { name: 'D', sen: [blue, blueToo], rep: {} },
    EE: { name: 'E', sen: [red, blueToo], rep: {} },
  } };
  const index = indexCampaign({ senateCommittee: {
    name: 'Finance', chair: { id: 'CH' }, rankingMember: { id: 'RM' },
    members: [{ id: 'R1', party: 'R' }, { id: 'D1', party: 'D' }, { id: 'D2', party: 'D' }],
  } });
  const asks = (senators) => senateAsksFor({ senators, rep: { id: 'REP' } }, index, data)
    .map((a) => `${a.senators.map((s) => s.id).join('+')}:${a.kind}:${a.leader ? `${a.leader.role} ${a.leader.member.name}` : 'direct'}`);

  // The priority senators are everyone on the committee, its leaders included.
  assert.deepEqual(prioritySenatorsFor({ senators: [chair, other] }, index).map((s) => s.id), ['CH']);
  assert.deepEqual(prioritySenatorsFor({ senators: [red, blueToo] }, index).map((s) => s.id), ['R1', 'D2']);
  // A Republican member is asked to urge the Chair, a Democratic member the Ranking Member.
  assert.deepEqual(asks([red, other]), ['R1:chair:Chair Mike Chair']);
  assert.deepEqual(asks([other, blue]), ['D1:ranking:Ranking Member Rae Ranking']);
  // The Chair and the Ranking Member are asked directly by their own constituents.
  assert.deepEqual(asks([chair, other]), ['CH:direct:direct']);
  assert.deepEqual(asks([ranking, blue]), ['RM:direct:direct', 'D1:ranking:Ranking Member Rae Ranking']);
  // One post per senator, so two members from one state get a post each.
  assert.deepEqual(asks([blue, blueToo]), ['D1:ranking:Ranking Member Rae Ranking', 'D2:ranking:Ranking Member Rae Ranking']);
  assert.deepEqual(asks([red, blueToo]), ['R1:chair:Chair Mike Chair', 'D2:ranking:Ranking Member Rae Ranking']);
  // Each ask has a name of its own, used to remember that its post was shared.
  const keys = senateAsksFor({ senators: [blue, blueToo] }, index, data).map((a) => a.key);
  assert.deepEqual(keys, ['d1', 'd2']);
  // Nobody to offer: no senator on the committee, no senators (D.C.), no ZIP code yet, no committee on file.
  assert.deepEqual(asks([other]), []);
  assert.deepEqual(asks([]), []);
  assert.deepEqual(senateAsksFor(null, index, data), []);
  assert.deepEqual(senateAsksFor({ senators: [red] }, indexCampaign({}), data), []);
  // The leader wears the role as a title, so they read "Chair Mike Chair" where a name is written out.
  assert.equal(senateAsksFor({ senators: [red] }, index, data)[0].leader.member.title, 'Chair');
  assert.equal(chair.title, 'Sen.', 'the member data itself is not changed');

  // The wording: urge the leader for a member, ask directly for a leader.
  const post = {
    id: 'p',
    text: '{{members}}, {{ask:please include|please urge {{houseleader}} to include}} the #ASAPAct.',
    textByPlatform: { x: '{{members}} {{ask:include|urge {{houseleader}} to include}} it' },
  };
  assert.equal(directAsk(post).text, '{{members}}, please include the #ASAPAct.');
  assert.equal(directAsk(post).textByPlatform.x, '{{members}} include it');
  assert.equal(urgeAsk(post).text, '{{members}}, please urge {{houseleader}} to include the #ASAPAct.');
  assert.equal(post.text.includes('{{ask:'), true, 'the post itself is not changed');
  const say = (senators, platform) => {
    const ask = senateAsksFor({ senators }, index, data)[0];
    return renderPost(senateWording(post, ask), ask.senators, platform, { houseLeader: ask.leader || undefined }).text;
  };
  assert.equal(say([red], 'facebook'), 'Sen. Red One, please urge Chair Mike Chair to include the #ASAPAct.');
  assert.equal(say([red], 'x'), '@SenRedOne urge Chair @SenChair to include it');
  assert.equal(say([blue], 'x'), 'Sen. Blue One urge Ranking Member @SenRanking to include it');
  assert.equal(say([chair], 'facebook'), 'Sen. Mike Chair, please include the #ASAPAct.');
  assert.equal(say([ranking], 'x'), '@SenRanking include it');

  // Which post is offered for senators.
  const everyone = { id: 'gap', text: '{{members}}, {{ask:please include|please urge {{houseleader}} to include}} it.' };
  const committee = { id: 'committee-gap', senate: 'gap', audience: { committee: true }, text: '{{members}}, as a member of the {{committee}} Committee, please urge {{leader}} to include it.' };
  const thanks = { id: 'thanks', audience: { cosponsor: true }, text: 'Thank you, {{members}}. {{ask:Let’s go.|Please urge {{houseleader}} to act.}}' };
  const optedOut = { id: 'house-only', senate: false, text: '{{members}}, {{ask:please include|please urge {{houseleader}} to include}} it.' };
  const all = [everyone, committee, thanks, optedOut];
  assert.equal(senatePostFor(everyone, all), everyone, 'a post for everyone is offered as it is');
  assert.equal(senatePostFor(committee, all), everyone, 'a committee post hands over to the post it names');
  assert.equal(senatePostFor(thanks, all), null, 'a thank-you for cosponsoring is about the House member');
  assert.equal(senatePostFor(optedOut, all), null);
  assert.equal(senatePostFor({ ...committee, senate: 'missing' }, all), null);
  assert.equal(senatePostFor({ ...committee, senate: 'thanks' }, all), null, 'never hands over to a limited post');
  // A post that would name somebody it cannot fill in is not offered.
  assert.equal(senatePostFor({ id: 'odd', text: '{{members}}, please urge {{leader}} to act.' }, all), null);
  assert.equal(senatePostFor(null, all), null);
});

test('the House leader is tagged, and named as fully as the post has room for', () => {
  const member = { id: 'M1', name: 'Cy Three', last: 'Three', title: 'Rep.', x: 'RepThree', ig: 'repthree' };
  const speaker = { role: 'Speaker', member: { id: 'SP', name: 'Mike Johnson', last: 'Johnson', title: 'Speaker', x: 'SpeakerJohnson', ig: 'RepMikeJohnson' } };
  const majority = { role: 'Chair', member: { id: 'CH', name: 'Brett Guthrie', last: 'Guthrie', title: 'Chair', x: 'RepGuthrie', ig: 'repguthrie' } };
  const ranking = { role: 'Ranking Member', member: { id: 'RM', name: 'Richard E. Neal', last: 'Neal', title: 'Ranking Member', x: 'RepRichardNeal', ig: null } };
  const minority = { role: 'Minority Leader', member: { id: 'DL', name: 'Hakeem S. Jeffries', last: 'Jeffries', title: 'Minority Leader', x: 'RepJeffries', ig: null } };
  const post = { id: 'p', text: '{{members}}, please urge {{houseleader}} to include the #ASAPAct in the year-end package.' };
  const on = (platform, houseLeader, p = post, members = [member]) => renderPost(p, members, platform, { houseLeader }).text;

  // X and Instagram tag the leader. The role is written before the tag unless the account name already says it.
  assert.equal(on('x', speaker), '@RepThree, please urge @SpeakerJohnson to include the #ASAPAct in the year-end package.');
  assert.equal(on('x', majority), '@RepThree, please urge Chair @RepGuthrie to include the #ASAPAct in the year-end package.');
  assert.equal(on('x', ranking), '@RepThree, please urge Ranking Member @RepRichardNeal to include the #ASAPAct in the year-end package.');
  assert.equal(on('x', minority), '@RepThree, please urge Minority Leader @RepJeffries to include the #ASAPAct in the year-end package.');
  assert.equal(on('instagram', speaker), '@repthree, please urge Speaker @RepMikeJohnson to include the #ASAPAct in the year-end package.');
  // Where the advocate tags by hand, and where no account is on file, the name is written out with the role.
  assert.equal(on('facebook', speaker), 'Rep. Cy Three, please urge Speaker Mike Johnson to include the #ASAPAct in the year-end package.');
  assert.equal(on('linkedin', majority), 'Rep. Cy Three, please urge Chair Brett Guthrie to include the #ASAPAct in the year-end package.');
  assert.equal(on('instagram', ranking), '@repthree, please urge Ranking Member Richard E. Neal to include the #ASAPAct in the year-end package.');
  assert.equal(on('instagram', minority), '@repthree, please urge Minority Leader Hakeem S. Jeffries to include the #ASAPAct in the year-end package.');
  // The leader is a tag like any other, so the page can list them among the people to tag.
  const tagged = renderPost(post, [member], 'x', { houseLeader: majority }).segments.filter((s) => s.member).map((s) => s.member.id);
  assert.deepEqual(tagged, ['M1', 'CH']);

  // Nobody to name: "leadership" once members are known, a placeholder before that.
  assert.equal(on('x', null), '@RepThree, please urge leadership to include the #ASAPAct in the year-end package.');
  assert.equal(on('x', null, post, []), `${MEMBERS_PLACEHOLDER}, please urge ${HOUSE_LEADER_PLACEHOLDER} to include the #ASAPAct in the year-end package.`);
  assert.ok(renderPost(post, [], 'x').segments.some((s) => s.placeholder && s.text === HOUSE_LEADER_PLACEHOLDER));

  // A post too long for X with the role keeps the tag and drops the role...
  const filler = (n) => 'x'.repeat(n);
  const long = (n) => ({ id: 'l', text: `${filler(n)} {{members}}, urge {{houseleader}} to include it.` });
  const base = xLength(on('x', null, long(0))); // the length with "leadership" and no filler
  const roomy = on('x', minority, long(280 - base - 18));
  assert.ok(roomy.includes('urge Minority Leader @RepJeffries to') && xLength(roomy) === 280);
  const tight = on('x', minority, long(280 - base - 17));
  assert.ok(tight.includes('urge @RepJeffries to') && xLength(tight) <= 280, 'the role is dropped when it does not fit');
  // ...and one too long even for the tag goes back to "leadership", so it is never longer than before.
  const tighter = on('x', minority, long(280 - base - 1));
  assert.ok(tighter.includes('urge leadership to') && xLength(tighter) <= 280);
  assert.equal(renderPost(long(280 - base - 1), [member], 'x', { houseLeader: minority }).segments.filter((s) => s.member).length, 1);
  // On Bluesky, where the name is written out, the short form is "Leader Jeffries".
  const skyBase = blueskyLength(on('bluesky', null, long(0)));
  const sky = on('bluesky', minority, long(BLUESKY_LIMIT - skyBase - 10));
  assert.ok(sky.includes('urge Leader Jeffries to') && blueskyLength(sky) <= BLUESKY_LIMIT);
  // A Ranking Member keeps the whole role, since "Member Neal" would not read right.
  const skyRanking = on('bluesky', ranking, long(BLUESKY_LIMIT - skyBase - 10));
  assert.ok(skyRanking.includes('urge Ranking Member Neal to') && blueskyLength(skyRanking) <= BLUESKY_LIMIT);
  const skyChair = on('bluesky', majority, long(BLUESKY_LIMIT - skyBase - 5));
  assert.ok(skyChair.includes('urge Chair Guthrie to') && blueskyLength(skyChair) <= BLUESKY_LIMIT);
  // Platforms with no limit always get the full name.
  assert.ok(on('facebook', minority, long(400)).includes('urge Minority Leader Hakeem S. Jeffries to'));

  // A member with no X account is written out by name, which takes more room.
  // Before the leader's tag is given up, that name is shortened to make room for it.
  const noHandle = { id: 'M2', name: 'Christopher H. Smith', last: 'Smith', title: 'Rep.', x: null };
  const nameBase = xLength(on('x', null, long(0), [noHandle]));
  const squeezed = on('x', speaker, long(280 - nameBase - 2), [noHandle]);
  assert.ok(squeezed.includes('Rep. Smith, urge @SpeakerJohnson to') && xLength(squeezed) <= 280, squeezed);
  // With room to spare the full name stays.
  assert.ok(on('x', speaker, long(100), [noHandle]).includes('Rep. Christopher H. Smith, urge @SpeakerJohnson to'));
});

test('committee posts come first and the rest follow the shuffle', () => {
  const posts = [
    { id: 'a' },
    { id: 'c1', audience: { committee: true } },
    { id: 'b', audience: { cosponsor: true } },
    { id: 'c2', audience: { committee: true, cosponsor: true } },
    { id: 'd', audience: { committee: false } },
  ];
  assert.deepEqual(posts.map(isCommitteePost), [false, true, false, true, false]);

  const rank = new Map([['a', 0.9], ['c1', 0.8], ['b', 0.1], ['c2', 0.2], ['d', 0.5]]);
  assert.deepEqual(arrangePosts(posts, rank).map((p) => p.id), ['c2', 'c1', 'b', 'd', 'a']);

  // With no shuffle the file order is kept, committee posts still first.
  assert.deepEqual(arrangePosts(posts, null).map((p) => p.id), ['c1', 'c2', 'a', 'b', 'd']);
  // The list handed in is not changed.
  assert.deepEqual(posts.map((p) => p.id), ['a', 'c1', 'b', 'c2', 'd']);

  // Whatever the shuffle, committee posts never fall below the others.
  for (let run = 0; run < 200; run++) {
    const random = new Map(posts.map((p) => [p.id, Math.random()]));
    const order = arrangePosts(posts, random).map((p) => p.id);
    assert.deepEqual(order.slice(0, 2).sort(), ['c1', 'c2']);
    assert.equal(order.length, posts.length);
  }
});

test('one story post always lands near the top, behind any committee posts', () => {
  const posts = [
    { id: 'a', category: 'Take action' },
    { id: 'b', category: 'Take action' },
    { id: 's1', category: 'Share your story' },
    { id: 'c', category: 'Take action' },
    { id: 'd', category: 'Say thank you' },
    { id: 's2', category: 'Share your story' },
    { id: 'e', category: 'Take action' },
    { id: 'f', category: 'Take action' },
    { id: 'g', category: 'Take action' },
  ];
  const committee = [
    { id: 'k1', category: 'Take action', audience: { committee: true } },
    { id: 'ks', category: 'Share your story', audience: { committee: true } },
  ];
  const options = { featuredCategory: 'Share your story', slots: 6, spot: 0.5 };
  const ids = (list) => list.map((p) => p.id);

  // File order, with the first story post moved to the middle of the top 6.
  assert.deepEqual(ids(arrangePosts(posts, null, options)), ['a', 'b', 'c', 's1', 'd', 's2', 'e', 'f', 'g']);
  // Whichever story post the shuffle ranks first is the one that is featured.
  const rank = new Map(ids(posts).map((id, i) => [id, id === 's2' ? -1 : i]));
  assert.equal(arrangePosts(posts, rank, { ...options, spot: 0 })[0].id, 's2');
  // With committee posts, the story post sits right behind them, whatever the spot.
  for (const spot of [0, 0.5, 0.99]) {
    assert.deepEqual(ids(arrangePosts([...posts, ...committee], null, { ...options, spot })).slice(0, 3), ['k1', 'ks', 's1']);
  }
  // No featured category: nothing is moved.
  assert.deepEqual(ids(arrangePosts(posts, null)), ids(posts));
  // A category with no posts: nothing is moved.
  assert.deepEqual(ids(arrangePosts(posts, null, { ...options, featuredCategory: 'Nope' })), ids(posts));

  // Whatever the shuffle and the layout, a story post is in the first two rows.
  for (let run = 0; run < 300; run++) {
    const random = new Map(ids(posts).map((id) => [id, Math.random()]));
    for (const columns of [1, 2, 3]) {
      const order = ids(arrangePosts(posts, random, { featuredCategory: 'Share your story', slots: columns * 2, spot: Math.random() }));
      const first = order.findIndex((id) => id.startsWith('s'));
      assert.ok(first < columns * 2, `story post at ${first} with ${columns} across`);
      assert.equal(new Set(order).size, posts.length);
    }
  }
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

  // Who qualifies for the limited posts.
  const campaign = JSON.parse(await readFile(new URL('../data/campaign.json', import.meta.url), 'utf8'));
  const houseIds = new Set(Object.values(members.states).flatMap((s) => Object.values(s.rep)).filter(Boolean).map((r) => r.id));
  const listed = [...campaign.cosponsors, ...campaign.committees.flatMap((c) => c.members)];
  for (const m of listed) assert.ok(houseIds.has(m.id), `${m.name} (${m.id}) in campaign.json is a current House member`);
  const seats = campaign.committees.flatMap((c) => c.members.map((m) => m.id));
  assert.equal(new Set(seats).size, seats.length, 'nobody is listed on two committees');
  for (const p of posts) {
    const usesCommittee = JSON.stringify(p).includes('{{committee}}');
    if (usesCommittee) assert.equal(p.audience && p.audience.committee, true, `${p.id} names a committee, so it must be limited to committee members`);
    if (p.audience) assert.equal(p.targets, 'house', `${p.id} is limited by House member, so it must tag the House member`);
    if (usesLeader(p)) assert.equal(p.audience && p.audience.committee, true, `${p.id} tags a committee leader, so it must be limited to committee members`);
  }
  for (const c of campaign.committees) {
    assert.ok(houseIds.has(c.chair.id) && houseIds.has(c.rankingMember.id), `${c.name} has a Chair and Ranking Member on file`);
    for (const m of c.members) assert.ok(['R', 'D'].includes(m.party), `${m.name} has a party`);
  }
  for (const m of campaign.leaders) assert.ok(houseIds.has(m.id), `${m.name} in leaders is a current House member`);
  // Every post still fits X and Bluesky for every wording: leaders, other members,
  // and each committee with its Chair or Ranking Member tagged.
  const index = indexCampaign(campaign);
  const longHandle = { id: 'LONG', name: 'Marjorie Taylor Greene Jr., III', title: 'Rep.', x: 'RepStricklandWA' };
  const variants = [{ rep: null, leader: null }, { rep: { id: campaign.leaders[0].id }, leader: null }];
  // One representative of each kind the House leader wording has: a Republican
  // and a Democrat who are not on either committee.
  const reps = Object.values(members.states).flatMap((s) => Object.values(s.rep)).filter(Boolean);
  for (const side of ['R', 'D']) {
    variants.push({ rep: reps.find((r) => r.caucus === side && !index.committeeOf.has(r.id) && !index.leaders.has(r.id)), leader: null });
  }
  for (const c of campaign.committees) {
    for (const party of ['R', 'D']) {
      const member = c.members.find((m) => m.party === party);
      variants.push({ rep: member, leader: committeeLeaderFor(member, index, members) });
    }
  }
  for (const p of posts) {
    for (const v of variants) {
      if (v.rep && !qualifies(p, v.rep, index) && p.audience) continue;
      const tailored = tailorPost(p, v.rep, index);
      const houseLeader = usesHouseLeader(tailored) ? houseLeaderFor(v.rep, index, members) : null;
      const onX = renderPost(tailored, [longHandle], 'x', { leader: v.leader, houseLeader }).text;
      const onSky = renderPost(tailored, [longHandle], 'bluesky', { leader: v.leader, houseLeader }).text;
      // Wherever a House leader can be named, the post tags them.
      if (houseLeader && !p.textByPlatform) assert.ok(onX.includes(`@${houseLeader.member.x}`), `${p.id} tags ${houseLeader.role} ${houseLeader.member.name} on X`);
      assert.ok(!/\{\{/.test(onX + onSky), `${p.id} has no unfilled token`);
      assert.ok(xLength(onX) <= xLimitFor(p), `${p.id} is ${xLength(onX)} characters on X`);
      assert.ok(blueskyLength(onSky) <= BLUESKY_LIMIT, `${p.id} is ${blueskyLength(onSky)} characters on Bluesky`);
    }
  }
  assert.ok(index.cosponsors.size > 200);

  // Who each kind of representative is asked to urge.
  assert.deepEqual(Object.keys(campaign.urge), ['republican', 'democrat']);
  assert.deepEqual(Object.values(campaign.urge).map((u) => u.role), ['Speaker', 'Minority Leader']);
  // The accounts the posts tag for the Speaker and the Minority Leader are
  // written down here, so a rebuild of the member data cannot change them.
  // The Speaker's are his Speaker accounts, not his office accounts as a member.
  assert.deepEqual([campaign.urge.republican.x, campaign.urge.republican.fb, campaign.urge.republican.ig], ['SpeakerJohnson', 'SpeakerJohnson', 'speakermjohnson']);
  assert.deepEqual([campaign.urge.democrat.x, campaign.urge.democrat.fb, campaign.urge.democrat.ig], ['RepJeffries', 'RepJeffries', 'repjeffries']);
  for (const u of Object.values(campaign.urge)) {
    assert.ok(houseIds.has(u.id), `${u.name} is a current House member`);
    assert.ok(index.leaders.has(u.id), `${u.name} is on the leaders list, so their own constituents ask them directly`);
  }
  // Every House member's party side is on file, and it agrees with the committee lists.
  for (const r of reps) assert.ok(['R', 'D'].includes(r.caucus), `${r.name} has a party side`);
  const byId = new Map(reps.map((r) => [r.id, r]));
  for (const cm of campaign.committees.flatMap((c) => c.members)) assert.equal(byId.get(cm.id).caucus, cm.party, `${cm.name} matches campaign.json`);
  // Every member who is not a leader is asked to urge one of the three, and no leader is asked to urge anybody.
  const asked = { Speaker: 0, 'Minority Leader': 0, Chair: 0, 'Ranking Member': 0 };
  for (const r of reps) {
    const leader = houseLeaderFor(r, index, members);
    assert.equal(Boolean(leader), !index.leaders.has(r.id), r.name);
    if (!leader) continue;
    asked[leader.role] += 1;
    const onCommittee = index.committeeOf.has(r.id);
    const expected = r.caucus === 'D' ? (onCommittee ? 'Ranking Member' : 'Minority Leader') : (onCommittee ? 'Chair' : 'Speaker');
    assert.equal(leader.role, expected, r.name);
    // A committee member is pointed at the leader of their own committee.
    if (onCommittee) {
      const committee = campaign.committees.find((c) => c.name === index.committeeOf.get(r.id));
      assert.equal(leader.member.id, (r.caucus === 'D' ? committee.rankingMember : committee.chair).id, r.name);
    }
  }
  assert.ok(asked.Speaker > 100 && asked['Minority Leader'] > 100 && asked.Chair > 40 && asked['Ranking Member'] > 30);
  // Nobody is asked to urge the Majority Leader, and he is not on the leaders list.
  assert.ok(!/S001176/.test(JSON.stringify([campaign.urge, campaign.leaders])));

  // Every post, for every House member who sees it: wherever the post names a
  // leader, X tags that leader's proper account, and so does Instagram when an
  // Instagram account is on file for them. Facebook's directions point at the
  // proper Page for the Speaker and the Minority Leader.
  const proper = {
    Speaker: { x: '@SpeakerJohnson', instagram: '@speakermjohnson', fb: 'SpeakerJohnson' },
    'Minority Leader': { x: '@RepJeffries', instagram: '@repjeffries', fb: 'RepJeffries' },
  };
  let tagsChecked = 0;
  for (const r of reps) {
    const leader = houseLeaderFor(r, index, members);
    if (!leader) continue;
    // A Chair or Ranking Member is tagged with the accounts in the member data.
    const want = proper[leader.role] || { x: `@${leader.member.x}`, instagram: leader.member.ig ? `@${leader.member.ig}` : leader.member.name, fb: leader.member.fb };
    assert.ok(leader.member.x, `${leader.role} ${leader.member.name} has an X account on file`);
    assert.equal(leader.member.fb, want.fb, `${leader.role} Facebook Page`);
    for (const p of posts) {
      if (!qualifies(p, r, index)) continue;
      const tailored = tailorPost(p, r, index);
      if (!usesHouseLeader(tailored)) continue;
      for (const platform of ['x', 'instagram']) {
        const text = renderPost(tailored, [r], platform, { houseLeader: leader }).text;
        assert.ok(text.includes(want[platform]), `${p.id} for ${r.name} on ${platform} tags ${want[platform]}`);
        assert.ok(!/Scalise/i.test(text) || r.id === 'S001176', `${p.id} for ${r.name} does not name the Majority Leader`);
        if (platform === 'x') assert.ok(xLength(text) <= xLimitFor(p), `${p.id} for ${r.name} is ${xLength(text)} characters on X`);
        tagsChecked += 1;
      }
    }
  }
  assert.ok(tagsChecked > 10000);
  // The priority senators are the Senate Finance Committee: a Chair, a Ranking
  // Member and 25 members, every one a current senator, listed once.
  const senators = Object.values(members.states).flatMap((s) => s.sen);
  const senatorById = new Map(senators.map((s) => [s.id, s]));
  const finance = campaign.senateCommittee;
  assert.equal(finance.name, 'Finance');
  const roster = [finance.chair, finance.rankingMember, ...finance.members];
  assert.equal(roster.length, 27);
  assert.equal(new Set(roster.map((s) => s.id)).size, roster.length, 'nobody is listed twice');
  for (const s of roster) assert.ok(senatorById.has(s.id), `${s.name} (${s.id}) is a current senator`);
  assert.equal(senatorById.get(finance.chair.id).caucus, 'R');
  assert.equal(senatorById.get(finance.rankingMember.id).caucus, 'D');
  // Each member's party agrees with the member data, where an independent is
  // listed under the party they caucus with.
  for (const s of finance.members) assert.equal(senatorById.get(s.id).caucus, s.party, `${s.name} matches members.json`);
  assert.equal(index.prioritySenators.size, 27);

  // Every post but the cosponsor thank-yous has a version for senators.
  for (const p of posts) {
    const forSenate = senatePostFor(p, posts);
    if (p.audience && p.audience.cosponsor) {
      assert.equal(forSenate, null, `${p.id} is about the House member`);
      continue;
    }
    assert.ok(forSenate, `${p.id} has a version for senators`);
    assert.ok(!forSenate.audience, `${p.id} hands over to a post for everyone`);
    if (p.senate) assert.equal(forSenate.id, p.senate);
  }
  // Every priority senator, every post: the senator is asked the right thing,
  // the post fits X and Bluesky, and on X both the senator and the leader are tagged.
  let senatePosts = 0;
  const senateAsked = { direct: 0, chair: 0, ranking: 0 };
  for (const st of Object.values(members.states)) {
    for (const ask of senateAsksFor({ senators: st.sen }, index, members)) {
      const [senator] = ask.senators;
      senateAsked[ask.kind] += 1;
      const isLeader = [finance.chair.id, finance.rankingMember.id].includes(senator.id);
      assert.equal(ask.kind, isLeader ? 'direct' : senator.caucus === 'R' ? 'chair' : 'ranking', senator.name);
      if (ask.leader) assert.equal(ask.leader.member.id, (senator.caucus === 'R' ? finance.chair : finance.rankingMember).id, senator.name);
      assert.ok(senator.x, `${senator.name} has an X account on file`);
      for (const p of posts.filter((q) => senatePostFor(q, posts) === q)) {
        const wording = senateWording(p, ask);
        const onX = renderPost(wording, ask.senators, 'x', { houseLeader: ask.leader || undefined }).text;
        const onSky = renderPost(wording, ask.senators, 'bluesky', { houseLeader: ask.leader || undefined }).text;
        assert.ok(!/\{\{/.test(onX + onSky), `${p.id} for ${senator.name} leaves no blank`);
        assert.ok(xLength(onX) <= xLimitFor(p), `${p.id} for ${senator.name} is ${xLength(onX)} characters on X`);
        assert.ok(blueskyLength(onSky) <= BLUESKY_LIMIT, `${p.id} for ${senator.name} is over on Bluesky`);
        assert.ok(onX.includes(`@${senator.x}`), `${p.id} tags ${senator.name} on X`);
        // A post that names the leader tags the Chair or Ranking Member. A post
        // that says "leadership" tags the senator and nobody else.
        if (ask.leader && usesHouseLeader(p)) {
          assert.ok(onX.includes(`@${ask.leader.member.x}`), `${p.id} for ${senator.name} tags the ${ask.leader.role} on X`);
        } else if (ask.leader) {
          assert.ok(/ask leadership/.test(onX), `${p.id} asks ${senator.name} to ask leadership`);
          // An account written into the wording itself, such as the advocate being quoted, is not a member of Congress.
          const written = templateFor(p, 'x').match(/@\w+/g) || [];
          assert.deepEqual(onX.match(/@\w+/g).filter((tag) => !written.includes(tag)), [`@${senator.x}`], `${p.id} for ${senator.name} tags the senator alone`);
        } else {
          assert.ok(!/urge|leadership/i.test(onX), `${p.id} asks ${senator.name} directly`);
        }
        assert.ok(!/Speaker|Jeffries|Guthrie|Pallone/.test(onX), `${p.id} for ${senator.name} names no House leader`);
        assert.ok(!usesHouseLeader(p) || !/leadership/.test(onX), `${p.id} for ${senator.name} names the leader to urge`);
        senatePosts += 1;
      }
    }
  }
  assert.deepEqual(senateAsked, { direct: 2, chair: 13, ranking: 12 });
  // The offer is switched on for everyone, on a staff preview link only, or off.
  const { CONFIG: settings } = await import('../js/config.js');
  assert.ok(['on', 'preview', 'off'].includes(settings.senateOffer), settings.senateOffer);
  assert.ok(senatePosts > 300);

  // Districts that post to a senator in place of their representative: each
  // names a sitting representative and a sitting senator of the same state,
  // and once applied the representative is nowhere in the data the page uses.
  assert.ok(Array.isArray(campaign.redirects));
  const redirected = applyRedirects(members, campaign);
  for (const r of campaign.redirects) {
    const seat = members.states[r.state].rep[r.district];
    assert.equal(seat && seat.id, r.representative.id, `${r.representative.name} holds ${r.state}-${r.district}`);
    assert.ok(members.states[r.state].sen.some((s) => s.id === r.postTo.id), `${r.postTo.name} is a senator for ${r.state}`);
    assert.equal(findHouseMember(redirected, r.representative.id), null, `${r.representative.name} is not on the page`);
    const there = delegationFor(redirected, r.state, r.district);
    assert.equal(there.standIn.id, r.postTo.id);
    for (const p of posts) {
      if (!qualifies(p, there.rep, index)) continue;
      assert.ok(!p.audience, `${p.id} is a post for everyone`);
      for (const platform of ['x', 'instagram', 'facebook', 'bluesky']) {
        const text = renderPost(tailorPost(p, there.rep, index), targetMembers(there, p.targets), platform, { houseLeader: null }).text;
        assert.ok(!text.includes(seat.last) && !text.includes(seat.x), `${p.id} on ${platform} does not name ${seat.name}`);
        assert.ok(/(urge|ask) leadership/i.test(text), `${p.id} on ${platform} asks the senator to go to leadership`);
        assert.ok(!/\{\{|Speaker|Jeffries|Neal|Guthrie|Pallone/.test(text), `${p.id} on ${platform} names nobody else`);
        if (platform === 'x') {
          assert.ok(text.includes(`@${there.standIn.x}`), `${p.id} tags ${there.standIn.name} on X`);
          assert.ok(xLength(text) <= xLimitFor(p), `${p.id} is ${xLength(text)} characters on X`);
        }
        if (platform === 'bluesky') assert.ok(blueskyLength(text) <= BLUESKY_LIMIT, `${p.id} fits Bluesky`);
      }
    }
  }
  assert.deepEqual(campaign.redirects.map((r) => `${r.state}-${r.district} ${r.representative.name} -> ${r.postTo.name}`), ['CA-34 Jimmy Gomez -> Adam B. Schiff']);

  // The Instagram account speakerjohnson belongs to somebody else.
  assert.ok(!/"ig":\s*"speakerjohnson"/i.test(JSON.stringify(campaign)));
  // The ask in a post for everyone is one of two kinds. Most name the House
  // leader to urge. The posts added on December 5 say "ask leadership" and tag
  // the advocate's own member and no other member of Congress.
  let memberOnly = 0;
  for (const p of posts) {
    assert.ok(!/urge leadership/.test(JSON.stringify(p)), `${p.id} names the House leader`);
    if (p.audience) continue;
    if (usesHouseLeader(p)) continue;
    assert.ok(/\|[^|}]*ask leadership[^|}]*\}\}/.test(p.text), `${p.id} names the House leader or says "ask leadership"`);
    memberOnly += 1;
    for (const r of reps) {
      const onX = renderPost(tailorPost(p, r, index), [r], 'x', { houseLeader: null }).text;
      const written = templateFor(p, 'x').match(/@\w+/g) || [];
      assert.deepEqual((onX.match(/@\w+/g) || []).filter((tag) => !written.includes(tag)), r.x ? [`@${r.x}`] : [], `${p.id} for ${r.name} tags their own member alone on X`);
      assert.equal(/ask leadership/.test(onX), !index.leaders.has(r.id), `${p.id} for ${r.name}`);
      assert.ok(xLength(onX) <= xLimitFor(p), `${p.id} for ${r.name} is ${xLength(onX)} characters on X`);
      const onSky = renderPost(tailorPost(p, r, index), [r], 'bluesky', { houseLeader: null }).text;
      assert.ok(blueskyLength(onSky) <= BLUESKY_LIMIT, `${p.id} for ${r.name} is ${blueskyLength(onSky)} characters on Bluesky`);
    }
  }
  assert.equal(memberOnly, 8);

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

test('a long post with no leader in it writes a member with no account in short', () => {
  const noAccount = { id: 'N1', name: 'Jonathan L. Jackson', last: 'Jackson', title: 'Rep.' };
  const filler = 'x'.repeat(240);
  const post = { id: 'long', text: `${filler} {{members}}, please ask leadership.` };
  const onX = renderPost(post, [noAccount], 'x').text;
  assert.ok(onX.includes('Rep. Jackson, please ask leadership.') && !onX.includes('Jonathan'));
  assert.ok(xLength(onX) <= 280);
  // Where there is room, the name stays in full.
  assert.ok(renderPost({ id: 'short', text: 'Hello {{members}}.' }, [noAccount], 'x').text.includes('Rep. Jonathan L. Jackson'));
  assert.ok(renderPost(post, [noAccount], 'facebook').text.includes('Rep. Jonathan L. Jackson'), 'only X and Bluesky have a limit');
});

test('a quote post carries the quoted post on X, and only on X', () => {
  const quote = 'https://x.com/ALZIMPACT/status/2128506612633489701';
  const post = { id: 'q', text: 'Hello {{members}}.', quote, image: 'a.png' };
  assert.equal(quoteFor(post, 'x'), quote);
  for (const platform of ['facebook', 'linkedin', 'instagram', 'bluesky']) assert.equal(quoteFor(post, platform), null, platform);
  assert.equal(quoteFor({ id: 'plain', text: 'Hi' }, 'x'), null);
  assert.equal(quoteAuthor(quote), '@ALZIMPACT');
  assert.equal(quoteAuthor('https://example.com/ALZIMPACT/status/1'), '');
  // The link opens X with the words and the quoted post's address.
  const link = new URL(shareUrl('x', 'Hello @RepOne.', quote));
  assert.equal(link.origin + link.pathname, 'https://x.com/intent/post');
  assert.equal(link.searchParams.get('text'), 'Hello @RepOne.');
  assert.equal(link.searchParams.get('url'), quote);
  assert.ok(!shareUrl('x', 'Hello').includes('url='), 'a plain post has no quoted post');
  assert.ok(!shareUrl('bluesky', 'Hello', quote).includes('x.com%2FALZIMPACT'), 'only X quotes');
  // A copied X post ends with the address, so pasting it makes the quote too.
  assert.equal(copyTextFor(post, 'x', 'Hello @RepOne.'), `Hello @RepOne. ${quote}`);
  assert.equal(copyTextFor(post, 'facebook', 'Hello Rep. One.'), 'Hello Rep. One.');
  // The quoted post counts toward the X limit, so the words get less room.
  assert.equal(xLimitFor(post), 280 - QUOTE_ROOM);
  assert.equal(xLimitFor({ id: 'plain', text: 'Hi' }), 280);
  const noAccount = { id: 'N1', name: 'Jonathan L. Jackson', last: 'Jackson', title: 'Rep.' };
  const long = { id: 'l', quote, text: `${'x'.repeat(225)} {{members}}, thank you.` };
  const onX = renderPost(long, [noAccount], 'x').text;
  assert.ok(onX.includes('Rep. Jackson, thank you.') && xLength(onX) <= xLimitFor(long), onX);
  assert.ok(renderPost({ ...long, quote: undefined }, [noAccount], 'x').text.includes('Rep. Jonathan L. Jackson'), 'without a quote the full name fits');
  // The directions on X swap the picture steps for a check of the quoted post.
  const members = [{ id: 'A1', name: 'Jane One', title: 'Rep.', x: 'RepOne' }];
  for (const device of ['computer', 'phone']) {
    const titles = buildSteps({ platform: 'x', device, hasImage: false, members, quote: '@ALZIMPACT' }).steps.map((s) => s.title);
    assert.ok(titles.includes('Check the quoted post'), device);
    assert.ok(!titles.some((t) => /image|photo/i.test(t)), `${device}: no picture steps`);
  }
  assert.ok(buildSteps({ platform: 'x', device: 'computer', hasImage: true, members }).steps.some((s) => s.title === 'Add the image'), 'a plain post keeps its picture steps');
});

test('a post can be limited to some platforms', () => {
  assert.deepEqual(platformsFor({ id: 'p', platforms: ['x'] }, PLATFORM_ORDER), ['x']);
  assert.deepEqual(platformsFor({ id: 'p', platforms: ['bluesky', 'x'] }, PLATFORM_ORDER), ['x', 'bluesky'], 'in the usual order');
  assert.deepEqual(platformsFor({ id: 'p' }, PLATFORM_ORDER), PLATFORM_ORDER);
  assert.deepEqual(platformsFor({ id: 'p', platforms: ['nowhere'] }, PLATFORM_ORDER), PLATFORM_ORDER, 'a list with nothing usable in it is ignored');
});

test('the shipped quote posts are set up for X', async () => {
  const posts = JSON.parse(await readFile(new URL('../data/posts.json', import.meta.url), 'utf8')).posts;
  const quotes = posts.filter((p) => p.quote);
  assert.deepEqual(quotes.map((p) => `${p.id} ${quoteAuthor(p.quote)}`), ['asap-science-forward @ALZIMPACT', 'asap-join-dalma @dalma_riquelme']);
  for (const p of posts) {
    if (p.platforms) {
      assert.ok(Array.isArray(p.platforms) && p.platforms.length && p.platforms.every((k) => PLATFORM_ORDER.includes(k)), `${p.id} names real platforms`);
    }
    if (p.quote) assert.ok(platformsFor(p, PLATFORM_ORDER).includes('x'), `${p.id} quotes a post, so it is offered on X`);
    // A post with no graphic that is not a quote post asks for the advocate's own photo everywhere.
    if (!p.image && p.quote) assert.deepEqual(p.platforms, ['x'], `${p.id} has no graphic for the other platforms`);
  }
  // The post that quotes the AIM video keeps its own wording and graphic everywhere but X.
  const science = posts.find((p) => p.id === 'asap-science-forward');
  assert.ok(templateFor(science, 'x').includes('@joannepikedrph'));
  for (const platform of ['facebook', 'linkedin', 'instagram', 'bluesky']) {
    assert.ok(!templateFor(science, platform).includes('@joannepikedrph'), platform);
  }
  assert.ok(science.image);
});
