// Deciding which posts an advocate sees, based on who represents them.
// Some posts only make sense for certain House members: a thank-you for
// cosponsoring, or an ask written for members of a committee.
// Pure functions only (no page access), so they can be unit tested.

export const COMMITTEE_TOKEN = '{{committee}}';

/**
 * Turn data/campaign.json into quick lookups.
 * Returns { cosponsors: Set of member ids, committeeOf: Map of member id -> committee name }.
 */
export function indexCampaign(campaign) {
  const cosponsors = new Set(((campaign && campaign.cosponsors) || []).map((m) => m.id));
  const committeeOf = new Map();
  for (const committee of (campaign && campaign.committees) || []) {
    for (const m of committee.members || []) committeeOf.set(m.id, committee.name);
  }
  return { cosponsors, committeeOf };
}

/** What we know about one House member: { cosponsor, committee } (committee is a name or null). */
export function repFacts(rep, index) {
  if (!rep || !index) return { cosponsor: false, committee: null };
  return {
    cosponsor: index.cosponsors.has(rep.id),
    committee: index.committeeOf.get(rep.id) || null,
  };
}

/** True when a post is limited to some advocates. */
export function isRestricted(post) {
  const a = post && post.audience;
  return Boolean(a && (a.cosponsor !== undefined || a.committee !== undefined));
}

/**
 * Should this advocate see this post?
 * A post with no "audience" is for everyone. A restricted post needs a known
 * representative who matches every rule in its audience:
 *   cosponsor: true   the representative cosponsors the bill
 *   committee: true   the representative sits on one of the committees
 *   committee: false  the representative does not
 * With no representative (no ZIP code yet, or a vacant seat) restricted posts stay hidden.
 */
export function qualifies(post, rep, index) {
  if (!isRestricted(post)) return true;
  if (!rep || !index) return false;
  const facts = repFacts(rep, index);
  const a = post.audience;
  if (a.cosponsor !== undefined && Boolean(a.cosponsor) !== facts.cosponsor) return false;
  if (a.committee !== undefined && Boolean(a.committee) !== Boolean(facts.committee)) return false;
  return true;
}

/** A copy of the post with {{committee}} replaced by the representative's committee name. */
export function fillCommittee(post, rep, index) {
  const { committee } = repFacts(rep, index);
  const swap = (text) => (typeof text === 'string' ? text.split(COMMITTEE_TOKEN).join(committee || '[committee]') : text);
  const filled = { ...post, text: swap(post.text) };
  if (post.textByPlatform) {
    filled.textByPlatform = Object.fromEntries(Object.entries(post.textByPlatform).map(([k, v]) => [k, swap(v)]));
  }
  return filled;
}
