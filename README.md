# ASAPsocials

Post for the ASAP Act: a single-page tool advocates use to share a ready-made social post that tags their Member of Congress. Field staff link to it from the emails built in the ASAPsocialEmail repo.

Everything lives in `index.html`. There is no build step. Open the file in a browser or host it on any static web host.

## How It Works for an Advocate

1. **Choose Who to Tag.** They pick their state and see the House and Senate leaders and committee members from that state. If their own Member is not listed, they type in the handle.
2. **Pick Your Post.** They see the posts that fit that Member, with the handle already filled in.
3. **Make It Yours and Share It.** They can edit the words, add their story where a post calls for one, and open X, Bluesky, or Threads with the post ready to go, or copy it for Facebook, LinkedIn, or Instagram.

## Where the Content Lives

All in the main script of `index.html`:

| Name | What it holds |
|---|---|
| `POSTS` | Every post. `general` is the wording for leaders and all other Members. `committee` is the wording for Members on House Energy & Commerce, House Ways & Means, or Senate Finance. A post with `committee: null` is not offered for committee members |
| `MEMBERS` | The leaders and committee members advocates can pick, with X handle and cosponsor status |
| `AS_OF` | The date the cosponsor column was last checked. It shows in the page footer |
| `ACTION_LINK` | Optional link added to the end of the Personal Story post. Empty by default |

Post tokens: `{M}` is the Member's handle, `{CS}` and `{CL}` are the committee name without and with its chamber, `{STORY}` and `{STORY_OPT}` are the advocate's story, and `{LINK}` is the action link.

## Keeping It Current

- **Cosponsors.** When a Member signs on, change their `c` to `true` in `MEMBERS` and update `AS_OF`. Members who cosponsor see the Thank a Cosponsor post first, and Members who do not never see it.
- **Images.** See `images/README.md`.
