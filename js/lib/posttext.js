// Filling a post with the advocate's members of Congress, platform by platform.
// Pure functions only (no page access), so they can be unit tested.

import { fullTitle } from './members.js';

export const MEMBERS_TOKEN = '{{members}}';
export const MEMBERS_PLACEHOLDER = '[your members of Congress]';
export const LEADER_TOKEN = '{{leader}}';
export const LEADER_PLACEHOLDER = '[your committee\u2019s Chair or Ranking Member]';
export const HOUSE_LEADER_TOKEN = '{{houseleader}}';
export const HOUSE_LEADER_PLACEHOLDER = '[House leadership]';
// What {{houseleader}} says when there is nobody to name for this representative.
export const HOUSE_LEADER_FALLBACK = 'leadership';
export const X_LIMIT = 280;
export const BLUESKY_LIMIT = 300;

/**
 * How one member appears in the post on one platform.
 *
 * X and Instagram turn "@handle" into a real tag on their own, so we write the handle.
 * Facebook, LinkedIn and Bluesky only create a tag when the person picks the account from
 * the platform's own list while typing, so we write the member's name and the
 * instructions walk the advocate through tagging.
 *
 * Returns { text, live } where live is true when the text will become a tag by itself.
 */
export function mentionFor(member, platform) {
  if (platform === 'x' && member.x) return { text: `@${member.x}`, live: true };
  if (platform === 'instagram' && member.ig) return { text: `@${member.ig}`, live: true };
  return { text: fullTitle(member), live: false };
}

function joinNames(parts) {
  if (parts.length <= 1) return parts.join('');
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** The wording used for a post on a platform, before members are filled in. */
export function templateFor(post, platform) {
  const byPlatform = post.textByPlatform || {};
  // Bluesky posts are short like X posts, so a post's X wording is used there too
  // unless it has wording of its own.
  const short = platform === 'bluesky' ? byPlatform.bluesky || byPlatform.x : byPlatform[platform];
  return short || post.text || '';
}

/** Length the way Bluesky counts it: each visible character is one. */
export function blueskyLength(text) {
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    return [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text)].length;
  }
  return [...text].length;
}

/**
 * Build the final post for a platform.
 * Returns { text, segments } where segments lets the page highlight each tag:
 *   [{ text: "Thank you " }, { text: "@SenExample", member, live: true }, ...]
 * With no members yet (ZIP not entered) the token becomes a visible placeholder.
 * extras.leader ({ role, member }) fills {{leader}}, the committee Chair or
 * Ranking Member a committee post also tags.
 * extras.houseLeader ({ role, member }) fills {{houseleader}}, the leader the
 * representative is asked to urge: the Speaker, the Minority Leader, or their
 * committee's Chair or Ranking Member.
 * Without one it reads "leadership" once members are known.
 */
export function renderPost(post, members, platform, extras = {}) {
  const full = buildPost(post, members, platform, extras, 'full', false);
  // X and Bluesky posts have a length limit. Naming the House leader makes a
  // post longer, so room is made for the tag one step at a time:
  //   1. the leader in full: "Minority Leader @RepJeffries"
  //   2. the leader in short: the tag alone, or "Leader Jeffries" where a name is written out
  //   3. also the advocate's own members in short, where a name is written out
  //      because no account is on file: "Rep. Smith" for "Rep. Christopher H. Smith"
  //   4. as a last resort the leader is left out and the post says "leadership"
  // A post that names no leader goes straight to step 3.
  const tooLong = (built) => (platform === 'x' && xLength(built.text) > X_LIMIT)
    || (platform === 'bluesky' && blueskyLength(built.text) > BLUESKY_LIMIT);
  if (!tooLong(full)) return full;
  for (const [leaderForm, shortNames] of (extras.houseLeader ? [['short', false], ['short', true]] : [['full', true]])) {
    const built = buildPost(post, members, platform, extras, leaderForm, shortNames);
    if (!tooLong(built)) return built;
  }
  return buildPost(post, members, platform, extras, 'none', true);
}

/** "Speaker Johnson", "Leader Jeffries", "Chair Guthrie", "Ranking Member Neal": the short way to write a leader's name. */
function shortLeaderName({ role, member }) {
  const title = /leader$/i.test(String(role).trim()) ? 'Leader' : String(role).trim();
  const last = member.last || String(member.name).trim().split(/\s+/).pop();
  return `${title} ${last}`;
}

/** "Rep. Smith": the short way to write out a member with no account on the platform. */
function shortMemberName(member) {
  const last = member.last || String(member.name).trim().split(/\s+/).pop();
  return `${member.title} ${last}`;
}

function buildPost(post, members, platform, extras, leaderForm, shortNames) {
  const template = templateFor(post, platform);
  const segments = [];

  let mentionSegments;
  if (!members || !members.length) {
    mentionSegments = [{ text: MEMBERS_PLACEHOLDER, placeholder: true }];
  } else {
    const mentions = members.map((m) => {
      const mention = { ...mentionFor(m, platform), member: m };
      if (shortNames && !mention.live) mention.text = shortMemberName(m);
      return mention;
    });
    const allHandles = mentions.every((m) => m.live);
    mentionSegments = [];
    if (allHandles) {
      mentions.forEach((m, i) => {
        if (i) mentionSegments.push({ text: ' ' });
        mentionSegments.push(m);
      });
    } else {
      // Mixed handles and names (or all names): read as a sentence list.
      const joined = joinNames(mentions.map((_, i) => `\u0000${i}\u0000`));
      joined.split('\u0000').forEach((part, i) => {
        if (i % 2) mentionSegments.push(mentions[Number(part)]);
        else if (part) mentionSegments.push({ text: part });
      });
    }
  }

  // The committee leader a committee post also tags: "Chair @handle" where the
  // platform makes tags by itself, "Chair Jane Doe" where the advocate tags by hand.
  let leaderSegments;
  if (!extras.leader) {
    leaderSegments = [{ text: LEADER_PLACEHOLDER, placeholder: true }];
  } else {
    const mention = { ...mentionFor(extras.leader.member, platform), member: extras.leader.member };
    leaderSegments = mention.live ? [{ text: `${extras.leader.role} ` }, mention] : [mention];
  }

  // The leader the representative is asked to urge: "Minority Leader
  // @handle" where the platform makes tags by itself, "Minority Leader Jane Doe"
  // where the advocate tags by hand. The role is left off when the account
  // name already says it, as in @SpeakerJohnson.
  let houseLeaderSegments;
  if (extras.houseLeader && leaderForm !== 'none') {
    const short = leaderForm === 'short';
    const mention = { ...mentionFor(extras.houseLeader.member, platform), member: extras.houseLeader.member };
    const saysRole = /speaker|leader/i.test(mention.text);
    if (short && !mention.live) mention.text = shortLeaderName(extras.houseLeader);
    houseLeaderSegments = mention.live && !saysRole && !short ? [{ text: `${extras.houseLeader.role} ` }, mention] : [mention];
  } else if (members && members.length) {
    houseLeaderSegments = [{ text: HOUSE_LEADER_FALLBACK }];
  } else {
    houseLeaderSegments = [{ text: HOUSE_LEADER_PLACEHOLDER, placeholder: true }];
  }

  template.split(/(\{\{members\}\}|\{\{leader\}\}|\{\{houseleader\}\})/).forEach((piece) => {
    if (piece === MEMBERS_TOKEN) segments.push(...mentionSegments);
    else if (piece === LEADER_TOKEN) segments.push(...leaderSegments);
    else if (piece === HOUSE_LEADER_TOKEN) segments.push(...houseLeaderSegments);
    else if (piece) segments.push({ text: piece });
  });

  return { text: segments.map((s) => s.text).join(''), segments };
}

/**
 * Length the way X counts it: links count as 23 characters and most emoji as 2.
 * Close enough to warn an advocate before they hit the limit.
 */
export function xLength(text) {
  const withoutLinks = text.replace(/https?:\/\/\S+/g, 'x'.repeat(23));
  let length = 0;
  for (const ch of withoutLinks) {
    length += ch.codePointAt(0) > 0xffff ? 2 : 1;
  }
  return length;
}
