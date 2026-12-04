// Deciding which posts an advocate sees, based on who represents them.
// Some posts only make sense for certain House members: a thank-you for
// cosponsoring, or an ask written for members of a committee.
// Pure functions only (no page access), so they can be unit tested.

export const COMMITTEE_TOKEN = '{{committee}}';
export const LEADER_TOKEN = '{{leader}}';
export const HOUSE_LEADER_TOKEN = '{{houseleader}}';
// {{ask:wording for House leaders|wording for every other member}}
// The second wording may itself hold {{houseleader}}.
const ASK_TOKEN = /\{\{ask:([^|}]*)\|((?:[^{}]|\{\{[a-z]+\}\})*)\}\}/g;

/**
 * Turn data/campaign.json into quick lookups.
 *   cosponsors         Set of member ids
 *   committeeOf        Map of member id -> committee name
 *   committeeLeaderOf  Map of member id -> { role, id } for the leader of their own
 *                      party on that committee: the Chair for Republicans, the
 *                      Ranking Member for everyone else
 *   leaders            Set of member ids for House leaders and committee Chairs
 *                      and Ranking Members
 *   partyOf            Map of member id -> "R" or "D" for committee members, used
 *                      when the member data does not say which party a member sits with
 *   prioritySenators   Set of member ids for the senators advocates are also
 *                      invited to post to, once their post to the House is done:
 *                      everyone on the Senate committee, its leaders included
 *   senateLeaderOf     Map of senator id -> { role, id } for the leader of their
 *                      own party on the Senate committee: the Chair for
 *                      Republicans, the Ranking Member for everyone else. The
 *                      Chair and the Ranking Member themselves are not in it
 *   urge               who a representative who is not on a committee is asked
 *                      to urge: { republican, democrat }, each
 *                      { id, role, x?, fb?, ig?, li? } or missing
 */
export function indexCampaign(campaign) {
  const cosponsors = new Set(((campaign && campaign.cosponsors) || []).map((m) => m.id));
  const leaders = new Set(((campaign && campaign.leaders) || []).map((m) => m.id));
  const committeeOf = new Map();
  const committeeLeaderOf = new Map();
  const partyOf = new Map();
  for (const committee of (campaign && campaign.committees) || []) {
    for (const m of committee.members || []) {
      committeeOf.set(m.id, committee.name);
      if (m.party === 'R' || m.party === 'D') partyOf.set(m.id, m.party);
      const republican = m.party === 'R';
      const leader = republican ? committee.chair : committee.rankingMember;
      if (leader && leader.id) committeeLeaderOf.set(m.id, { role: republican ? 'Chair' : 'Ranking Member', id: leader.id });
    }
  }
  const urge = {};
  for (const key of ['republican', 'democrat']) {
    const entry = campaign && campaign.urge && campaign.urge[key];
    if (entry && entry.id && entry.role) urge[key] = entry;
  }
  const prioritySenators = new Set();
  const senateLeaderOf = new Map();
  const senate = campaign && campaign.senateCommittee;
  if (senate) {
    for (const leader of [senate.chair, senate.rankingMember]) if (leader && leader.id) prioritySenators.add(leader.id);
    for (const m of senate.members || []) {
      prioritySenators.add(m.id);
      const republican = m.party === 'R';
      const leader = republican ? senate.chair : senate.rankingMember;
      if (leader && leader.id && leader.id !== m.id) senateLeaderOf.set(m.id, { role: republican ? 'Chair' : 'Ranking Member', id: leader.id });
    }
  }
  return { cosponsors, committeeOf, committeeLeaderOf, leaders, partyOf, urge, prioritySenators, senateLeaderOf };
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

/**
 * Apply the "redirects" in data/campaign.json: districts whose advocates post
 * to one of their senators in place of their representative.
 *
 * Returns a copy of the member data in which each redirected representative is
 * taken out of their seat, so nothing on the page can show or tag them, with
 * standIns added: a map of district ("CA34") to the senator who takes the
 * posts. The data passed in is not changed.
 *
 * A redirect only applies while the representative it names still holds the
 * seat and the senator it names still serves that state. When either changes,
 * the district goes back to working like any other.
 */
export function applyRedirects(data, campaign) {
  const redirects = (campaign && campaign.redirects) || [];
  if (!data || !data.states || !redirects.length) return data;
  const states = { ...data.states };
  const standIns = { ...(data.standIns || {}) };
  for (const redirect of redirects) {
    const st = states[redirect.state];
    const district = String(redirect.district);
    const rep = st && st.rep ? st.rep[district] : null;
    const senator = st ? (st.sen || []).find((s) => s.id === (redirect.postTo && redirect.postTo.id)) : null;
    if (!rep || !redirect.representative || rep.id !== redirect.representative.id || !senator) continue;
    states[redirect.state] = { ...st, rep: { ...st.rep, [district]: null } };
    standIns[`${redirect.state}${district}`] = senator;
  }
  return { ...data, states, standIns };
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

/**
 * The leader this representative is asked to urge in the posts for everyone:
 * { role, member } or null. This is what {{houseleader}} becomes.
 *
 *   a Republican on one of the committees   that committee's Chair
 *   a Democrat on one of the committees     that committee's Ranking Member
 *   any other Republican                    the Speaker
 *   any other Democrat                      the Minority Leader
 *
 * "Republican" and "Democrat" mean the party a member sits with in Congress,
 * so an independent follows the party they caucus with. The Speaker and the
 * Minority Leader are set under "urge" in data/campaign.json, and each
 * committee's Chair and Ranking Member are listed with the committee.
 *
 * Returns null when there is nobody to name: no representative, a
 * representative whose party is not on file, or a representative who is a
 * leader themselves (they are asked directly, so the post never needs it).
 * The post then says "leadership".
 *
 * The member is given the role as their title, so they read "Speaker Mike
 * Johnson" wherever a name is written out. An account listed with the role in
 * campaign.json (for example the Speaker's own X account) is used in place of
 * the member's personal office account.
 */
export function houseLeaderFor(rep, index, data) {
  if (!rep || !index) return null;
  if (index.leaders.has(rep.id)) return null;
  // A committee member is asked to urge the leader of their own party on that committee.
  if (index.committeeOf.has(rep.id)) return committeeLeaderFor(rep, index, data);
  const side = rep.caucus || index.partyOf.get(rep.id) || null;
  const key = side === 'R' ? 'republican' : side === 'D' ? 'democrat' : null;
  const entry = key && index.urge && index.urge[key];
  if (!entry || entry.id === rep.id) return null;
  const member = findHouseMember(data, entry.id);
  if (!member) return null;
  const accounts = {};
  for (const kind of ['x', 'fb', 'ig', 'li']) {
    if (typeof entry[kind] === 'string' && entry[kind]) accounts[kind] = entry[kind];
  }
  return { role: entry.role, member: { ...member, ...accounts, title: entry.role } };
}

/** True when a post, as worded for this advocate, names the House leader to urge. */
export function usesHouseLeader(post) {
  return JSON.stringify([post.text, post.textByPlatform || {}]).includes(HOUSE_LEADER_TOKEN);
}

/** Find a current senator in data/members.json by id. */
export function findSenator(data, id) {
  for (const st of Object.values((data && data.states) || {})) {
    for (const senator of st.sen || []) {
      if (senator && senator.id === id) return senator;
    }
  }
  return null;
}

/**
 * The advocate's senators who are on the Senate committee in
 * data/campaign.json, in the usual order. Empty when neither is, when the
 * advocate has no senators (D.C. and the territories), or before a ZIP code
 * is entered.
 */
export function prioritySenatorsFor(delegation, index) {
  if (!delegation || !index || !index.prioritySenators) return [];
  return (delegation.senators || []).filter((senator) => index.prioritySenators.has(senator.id));
}

/**
 * The posts to offer for an advocate's priority senators: one ask, and so one
 * post, per senator, in the usual order. Each ask is
 * { key, kind, senators, leader }.
 *
 *   kind "direct"    the senator is the committee's Chair or Ranking Member
 *                    and is asked directly. leader is null.
 *   kind "chair"     a Republican member, asked to urge the Chair, who is
 *                    tagged too. leader is { role, member }.
 *   kind "ranking"   a Democratic member, asked to urge the Ranking Member.
 *
 * key names the senator and is used to remember that the post was shared.
 * senators holds that one senator. One post per senator keeps every post
 * within the length limits and gives each senator a post of their own. Most
 * advocates have one ask or none.
 */
export function senateAsksFor(delegation, index, data) {
  return prioritySenatorsFor(delegation, index).map((senator) => {
    const entry = index.senateLeaderOf.get(senator.id);
    const leaderMember = entry ? findSenator(data, entry.id) : null;
    const kind = !entry || !leaderMember ? 'direct' : entry.role === 'Chair' ? 'chair' : 'ranking';
    return {
      key: String(senator.id).toLowerCase(),
      kind,
      senators: [senator],
      leader: kind === 'direct' ? null : { role: entry.role, member: { ...leaderMember, title: entry.role } },
    };
  });
}

/**
 * A copy of the post that asks directly: every {{ask:A|B}} becomes A, the
 * wording with no "urge somebody" in it. This is how a post reads for a
 * senator who leads the committee.
 */
export function directAsk(post) {
  return swapAsk(post, (direct) => direct);
}

/**
 * A copy of the post that asks the member to urge a leader: every
 * {{ask:A|B}} becomes B, which holds {{houseleader}} for the leader's tag.
 * This is how a post reads for a senator who is asked to urge the committee's
 * Chair or Ranking Member.
 */
export function urgeAsk(post) {
  return swapAsk(post, (direct, urge) => urge);
}

function swapAsk(post, choose) {
  const swap = (text) => (typeof text === 'string' ? text.replace(ASK_TOKEN, (_, direct, urge) => choose(direct, urge)) : text);
  const copy = { ...post, text: swap(post.text) };
  if (post.textByPlatform) {
    copy.textByPlatform = Object.fromEntries(Object.entries(post.textByPlatform).map(([k, v]) => [k, swap(v)]));
  }
  return copy;
}

/** The wording of a post for one Senate ask: urging the leader, or asking directly. */
export function senateWording(post, ask) {
  return ask && ask.leader ? urgeAsk(post) : directAsk(post);
}

/**
 * The post to offer for an advocate's senators after they share `post`, or
 * null when there is none.
 *
 *   a post for everyone        the same post
 *   a post with "senate": id   the post with that id (a committee post points
 *                              at the post for everyone on the same subject)
 *   any other limited post     none (a thank-you for cosponsoring is about the
 *                              House member)
 *
 * A post only qualifies if neither wording names anybody but the members it
 * tags and the leader to urge.
 */
export function senatePostFor(post, posts) {
  if (!post) return null;
  let target = null;
  if (typeof post.senate === 'string') target = (posts || []).find((p) => p.id === post.senate) || null;
  else if (!isRestricted(post) && post.senate !== false) target = post;
  if (!target || isRestricted(target)) return null;
  const texts = (copy) => JSON.stringify([copy.text, copy.textByPlatform || {}]);
  if (/\{\{(?!members\}\})/.test(texts(directAsk(target)))) return null;
  if (/\{\{(?!members\}\}|houseleader\}\})/.test(texts(urgeAsk(target)))) return null;
  return target;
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
 * {{members}}, {{leader}} and {{houseleader}} are left for renderPost, which
 * knows the platform.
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
 *
 * 1. Committee posts come first, because they carry the ask written for that
 *    advocate's representative.
 * 2. One post from the featured category (for example "Share your story") is
 *    then given a guaranteed spot near the top:
 *      - right behind the committee posts, when the advocate has any
 *      - otherwise somewhere in the first `slots` cards, picked by `spot`
 *    Which post it is follows the shuffle, so it changes from visit to visit.
 * 3. Everything else follows `rank`, a Map of post id -> number that the page
 *    fills with random numbers once per visit. That way no post sits in the
 *    first spot for everyone, and the cards do not jump around while one person
 *    is using the page. Posts missing from `rank` keep their place in the file.
 *
 * options:
 *   featuredCategory  the category to guarantee a spot for (none if left out)
 *   slots             how many cards make up the top of the page (two rows' worth)
 *   spot              a number from 0 up to 1, set once per visit, that picks the slot
 */
export function arrangePosts(posts, rank, options = {}) {
  const key = (post, i) => (rank && rank.has(post.id) ? rank.get(post.id) : i);
  const sorted = posts
    .map((post, i) => ({ post, key: key(post, i), i }))
    .sort((a, b) => a.key - b.key || a.i - b.i)
    .map((entry) => entry.post);
  const committee = sorted.filter(isCommitteePost);
  const rest = sorted.filter((post) => !isCommitteePost(post));

  const { featuredCategory, slots = 1, spot = 0 } = options;
  const at = featuredCategory ? rest.findIndex((post) => post.category === featuredCategory) : -1;
  if (at !== -1) {
    const [featured] = rest.splice(at, 1);
    const room = Math.max(1, Math.min(Math.floor(slots) || 1, rest.length + 1));
    const slot = committee.length ? 0 : Math.min(room - 1, Math.floor(Math.max(0, Math.min(spot, 0.999999)) * room));
    rest.splice(slot, 0, featured);
  }
  return [...committee, ...rest];
}
