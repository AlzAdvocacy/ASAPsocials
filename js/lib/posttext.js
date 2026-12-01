// Filling a post with the advocate's members of Congress, platform by platform.
// Pure functions only (no page access), so they can be unit tested.

import { fullTitle } from './members.js';

export const MEMBERS_TOKEN = '{{members}}';
export const MEMBERS_PLACEHOLDER = '[your members of Congress]';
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
 */
export function renderPost(post, members, platform) {
  const template = templateFor(post, platform);
  const pieces = template.split(MEMBERS_TOKEN);
  const segments = [];

  let mentionSegments;
  if (!members || !members.length) {
    mentionSegments = [{ text: MEMBERS_PLACEHOLDER, placeholder: true }];
  } else {
    const mentions = members.map((m) => ({ ...mentionFor(m, platform), member: m }));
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

  pieces.forEach((piece, i) => {
    if (piece) segments.push({ text: piece });
    if (i < pieces.length - 1) segments.push(...mentionSegments);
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
