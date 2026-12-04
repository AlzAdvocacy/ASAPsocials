// Turning a ZIP code into an advocate's members of Congress.
// Pure functions only (no page access), so they can be unit tested.

/** "IL3|IL5" -> [{ state: "IL", district: "3" }, { state: "IL", district: "5" }] */
export function parseDistricts(value) {
  if (!value) return [];
  return value.split('|').map((key) => ({ state: key.slice(0, 2), district: key.slice(2) }));
}

/**
 * The delegation for one district: two senators (none for DC and territories) and one House member.
 *
 * standIn is set for a district whose advocates post to one of their senators
 * in place of their representative (see "redirects" in data/campaign.json).
 * In that district rep is null, the posts tag the stand-in alone, and the seat
 * is not reported as vacant.
 */
export function delegationFor(data, state, district) {
  const st = data.states[state];
  if (!st) return null;
  const rep = st.rep[String(district)] || null;
  const standIn = (data.standIns && data.standIns[`${state}${district}`]) || null;
  return {
    state,
    stateName: st.name,
    district: String(district),
    senators: st.sen,
    rep,
    vacant: !rep && !standIn,
    standIn,
  };
}

/** "IL-05", or "At-large" wording for single-district states and territories. */
export function districtLabel(data, state, district) {
  const st = data.states[state];
  const seats = st ? Object.keys(st.rep).length : 0;
  if (String(district) === '0' || seats <= 1) return `${st ? st.name : state} (at-large)`;
  return `${st ? st.name : state}, District ${district}`;
}

/**
 * Which members a post should tag.
 * targets: "all" (default), "senate" or "house".
 * If the chosen chamber has nobody (for example a Senate post for a DC resident),
 * fall back to everyone the advocate has, so a post is never left untagged.
 */
export function targetMembers(delegation, targets = 'all') {
  if (!delegation) return [];
  // A district that posts to a senator in place of its representative tags that senator alone.
  if (delegation.standIn) return [delegation.standIn];
  const senators = delegation.senators || [];
  const rep = delegation.rep ? [delegation.rep] : [];
  let chosen;
  if (targets === 'senate') chosen = senators;
  else if (targets === 'house') chosen = rep;
  else chosen = [...senators, ...rep];
  return chosen.length ? chosen : [...senators, ...rep];
}

export function fullTitle(member) {
  return `${member.title} ${member.name}`;
}
