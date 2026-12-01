// The counter is always a celebration: every count, including zero, gets
// warm, upbeat wording. No sad, cold or discouraging states anywhere.
// Pure functions only (no page access), so they can be unit tested.

const TIERS = [
  { min: 1000, emoji: '🏆' },
  { min: 500, emoji: '🚀' },
  { min: 250, emoji: '💪' },
  { min: 100, emoji: '🔥' },
  { min: 50, emoji: '🌟' },
  { min: 25, emoji: '🙌' },
  { min: 10, emoji: '🎉' },
  { min: 1, emoji: '✨' },
];

const MILESTONES = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000];

export function formatCount(n) {
  return Number(n).toLocaleString('en-US');
}

/** Emoji and wording for one post's counter. */
export function postCounter(count, { local = false } = {}) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (local) {
    // The shared counter is not connected, so only this person's own shares are known.
    if (n === 0) return { emoji: '🌱', label: 'Ready for your voice', count: 0 };
    return { emoji: '✨', label: n === 1 ? 'You shared this' : `You shared this ${formatCount(n)} times`, count: n };
  }
  if (n === 0) return { emoji: '🌱', label: 'Be the first to share this', count: 0 };
  const tier = TIERS.find((t) => n >= t.min);
  return {
    emoji: tier.emoji,
    label: n === 1 ? 'Shared 1 time' : `Shared ${formatCount(n)} times`,
    count: n,
  };
}

/** The next milestone to rally toward, and how far along we are. */
export function nextMilestone(total) {
  const n = Math.max(0, Math.floor(Number(total) || 0));
  let goal = MILESTONES.find((m) => m > n);
  if (!goal) goal = Math.ceil((n + 1) / 50000) * 50000;
  const previous = [...MILESTONES].reverse().find((m) => m <= n) || 0;
  const span = goal - previous;
  return {
    goal,
    remaining: goal - n,
    // Never show an empty bar: a movement that is starting still shows a start.
    percent: Math.max(6, Math.min(100, Math.round(((n - previous) / span) * 100))),
  };
}

/** Headline wording for the whole library's counter. */
export function movementMessage(total, { local = false } = {}) {
  const n = Math.max(0, Math.floor(Number(total) || 0));
  const { goal, remaining } = nextMilestone(n);
  if (n === 0) {
    return {
      emoji: '🌱',
      headline: 'Every movement starts with one voice',
      detail: local ? 'Share a post and add yours!' : 'Share a post and get us started!',
    };
  }
  if (local) {
    return {
      emoji: '💜',
      headline: n === 1 ? 'You have shared 1 post' : `You have shared ${formatCount(n)} posts`,
      detail: 'Thank you for speaking up. Every post gets noticed! ✨',
    };
  }
  const tier = TIERS.find((t) => n >= t.min);
  return {
    emoji: '💜',
    headline: n === 1 ? '1 post shared by advocates' : `${formatCount(n)} posts shared by advocates`,
    detail:
      remaining === 1
        ? `Just 1 more to reach ${formatCount(goal)}! ${tier.emoji}`
        : `Only ${formatCount(remaining)} more to reach ${formatCount(goal)}! ${tier.emoji}`,
  };
}

/** The thank-you shown right after an advocate confirms a post. */
export function thankYou(count, { local = false } = {}) {
  const n = Math.max(1, Math.floor(Number(count) || 1));
  if (local) return 'Your post is counted. Thank you for adding your voice to the movement.';
  if (n === 1) return 'You are the very first advocate to share this post. Way to lead!';
  if (MILESTONES.includes(n)) return `You just pushed this post to ${formatCount(n)} shares. That is a milestone!`;
  return `That makes ${formatCount(n)} shares for this post. Every one of them gets noticed.`;
}

/** Counts only ever go up on screen, even if a refresh returns an older number. */
export function neverDecrease(previous, incoming) {
  return Math.max(Number(previous) || 0, Number(incoming) || 0);
}
