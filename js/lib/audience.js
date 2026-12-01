// Deciding which posts an advocate sees, based on who represents them.
// Some posts only make sense for certain House members: a thank-you for
// cosponsoring, or an ask written for members of a committee.
// Pure functions only (no page access), so they can be unit tested.

export const COMMITTEE_TOKEN = '{{committee}}';
export const LEADER_TOKEN = '{{leader}}';
// {{ask:wording for House leaders|wording for every other member}}
const ASK_TOKEN = /\{\{ask:([^|}]*)\|([^}]*)\}\}/g;

/**
 * Turn data/campaign.json into quick lookups.
 *   cosponsors         Set of member ids
 *   committeeOf        Map of member id -> committee name
 *   committeeLeaderOf  Map of member id -> { role, id } for the leader of their own
 *                      party on that committee: the Chair for Republicans, the
 *                      Ranking Member for everyone else
 *   leaders            Set of member ids for House leaders and committee Chairs
 *                      and Ranking Members
 */
export function indexCampaign(campaign) {
  const cosponsors = new Set(((campaign && campaign.cosponsors) || []).map((m) => m.id));
  const leaders = new Set(((campaign && campaign.leaders) || []).map((m) => m.id));
  const committeeOf = new Map();
  const committeeLeaderOf = new Map();
  for (const committee of (campaign && campaign.committees) || []) {
    for (const m of committee.members || []) {
      committeeOf.set(m.id, committee.name);
      const republican = m.party === 'R';
      const leader = republican ? committee.chair : committee.rankingMember;
      if (leader && leader.id) committeeLeaderOf.set(m.id, { role: republican ? 'Chair' : 'Ranking Member', id: leader.id });
    }
  }
  return { cosponsors, committeeOf, committeeLeaderOf, leaders };
}

/**
 * What we know about one House member:
 *   cosponsor  they sponsor or cosponsor the bill
 *   committee  the name of their committee, or null
 *   leader     they are a House leader or a committee Chair or Ranking Member
 */
export function repFacts(rep, index) {
  if (!rep || !index) return { cosponsor: false, committee: null, leader: false };
  return {
    cosponsor: index.cosponsors.has(rep.id),
    committee: index.committeeOf.get(rep.id) || null,
    leader: index.leaders.has(rep.id),
  };
}

/** Find a current House member in data/members.json by id. */
export function findHouseMember(data, id) {
  for (const st of Object.values((data && data.states) || {})) {
    for (const rep of Object.values(st.rep || {})) {
      if (rep && rep.id === id) return rep;
    }
  }
  return null;
}

/**
 * The committee leader a committee post should also tag for this representative:
 * { role: "Chair" | "Ranking Member", member } or null.
 * The member is given the role as their title, so they read "Chair Jane Doe"
 * wherever a name is written out.
 */
export function committeeLeaderFor(rep, index, data) {
  const entry = rep && index && index.committeeLeaderOf.get(rep.id);
  if (!entry) return null;
  const member = findHouseMember(data, entry.id);
  return member ? { role: entry.role, member: { ...member, title: entry.role } } : null;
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

/**
 * A copy of the post worded for this advocate's representative:
 *   {{committee}}  becomes the name of the representative's committee
 *   {{ask:A|B}}    becomes A when the representative is a House leader or a
 *                  committee Chair or Ranking Member, and B for every other member
 *                  (and before a ZIP code is entered)
 * {{members}} and {{leader}} are left for renderPost, which knows the platform.
 */
export function tailorPost(post, rep, index) {
  const { committee, leader } = repFacts(rep, index);
  const swap = (text) => {
    if (typeof text !== 'string') return text;
    return text
      .split(COMMITTEE_TOKEN).join(committee || '[committee]')
      .replace(ASK_TOKEN, (_, forLeaders, forOthers) => (leader ? forLeaders : forOthers));
  };
  const tailored = { ...post, text: swap(post.text) };
  if (post.textByPlatform) {
    tailored.textByPlatform = Object.fromEntries(Object.entries(post.textByPlatform).map(([k, v]) => [k, swap(v)]));
  }
  return tailored;
}

/** True when a post tags the committee's Chair or Ranking Member. */
export function usesLeader(post) {
  return JSON.stringify([post.text, post.textByPlatform || {}]).includes(LEADER_TOKEN);
}

/** True for a post written for members of a committee. */
export function isCommitteePost(post) {
  return Boolean(post && post.audience && post.audience.committee === true);
}

/**
 * The order posts appear in the library.
 * Committee posts come first, because they carry the ask written for that
 * advocate's representative. Within each group the order follows `rank`, a
 * Map of post id -> number that the page fills with random numbers once per
 * visit. That way no post sits in the first spot for everyone, and the cards do
 * not jump around while one person is using the page.
 * Posts missing from `rank` keep their place in the file.
 */
export function arrangePosts(posts, rank) {
  const key = (post, i) => (rank && rank.has(post.id) ? rank.get(post.id) : i);
  return posts
    .map((post, i) => ({ post, group: isCommitteePost(post) ? 0 : 1, key: key(post, i), i }))
    .sort((a, b) => a.group - b.group || a.key - b.key || a.i - b.i)
    .map((entry) => entry.post);
}
