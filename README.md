# AIM Social Post Library

A library of ready-to-share social media posts for Alzheimer's Impact Movement
advocates. An advocate enters a ZIP code, picks a post, and gets that post with
their own members of Congress tagged, plus step-by-step directions for X,
Facebook, LinkedIn, Instagram or Bluesky. A counter celebrates every share.

The posts are the ASAP Act posts from the November 2026 social media post
draft, reworded in December 2026 to ask members to help get ASAP across the
finish line in place of the year-end package, and each one tags the advocate's House member. Each post has
its graphic from the November 2026 set, except the 2 personal story posts, which
are text only. The copy and the graphics are both still marked as drafts for
review. The `placeholder-*.png` files in `assets/posts/` are no longer used.

## What an advocate does

1. **Enters a ZIP code.** The members the posts tag appear as soon as the fifth
   digit is typed. The posts tag House members only right now, so the page shows
   the advocate's representative and says "your representative" throughout. If a
   post is later set to tag senators, the page lists them and adjusts its wording
   on its own. The ZIP code is remembered for next time.
2. **Picks a post.** A pop-up opens with the post on the left and directions on
   the right.
3. **Chooses a platform** and follows the numbered steps.
4. **Clicks "I posted it!"** The counter goes up and confetti flies.

## What each platform allows

No social platform gives websites full control, so the tool does as much as each
one permits and writes the directions around the rest.

| | Post text | Tags | Image |
| --- | --- | --- | --- |
| **X** | Click to post: opens X with the post written | Real @handles, tagged automatically | Copied to the clipboard to paste in (computer), or saved to the phone |
| **LinkedIn** | Click to post: opens LinkedIn with the post written | Member names are filled in; the advocate turns each into a tag | Copied to the clipboard to paste in (computer), or saved to the phone |
| **Facebook** | Copied to the clipboard to paste | Member names are filled in; the advocate turns each into a tag, guided to the official Page | Download button |
| **Instagram** | Caption copied to the clipboard to paste | Real @handles, tagged automatically | Download button |
| **Bluesky** | Click to post: opens Bluesky with the post written | Member names are filled in; the advocate turns each into a tag | Copied to the clipboard to paste in (computer), or saved to the phone |

Things worth knowing before launch:

- **Facebook, LinkedIn and Bluesky tags cannot be pre-made.** These platforms only
  create a tag when the person picks the account from the platform's own list while
  typing. The tool fills in each member's name and the directions walk the
  advocate through tagging. For Facebook it shows the official Page to pick.
- **Bluesky accounts are not on file at all.** The member data has no Bluesky
  handles, and many members of Congress are not on Bluesky. The post carries the
  member's name and the directions tell the advocate to leave it as plain text
  if no account comes up. Bluesky posts are limited to 300 characters, so a post
  with a shorter X version uses that version on Bluesky too.
- **LinkedIn accounts are not in the public data.** Add them by hand in
  `data/handle-overrides.json` if you want the directions to point to them.
- **LinkedIn's click-to-post link is not documented by LinkedIn.** It works
  today, but LinkedIn could change it without notice. A "Copy post text" backup
  is always one click away under "Need a hand?".
- **No platform lets a website attach an image.** On a computer the tool copies
  the image so it can be pasted straight into X or LinkedIn. A download button
  is always offered.
- **The counter counts clicks on "I posted it!"**, not verified posts. Each
  browser counts once per post per platform. See "The counter" below.

## Run it

You need [Node.js](https://nodejs.org) 20 or newer. Nothing to install.

```bash
npm start
```

Then open http://localhost:8080. This serves the tool and the shared counter
together.

The tool itself is plain HTML, CSS and JavaScript with no build step, so it can
also be hosted as static files (for example on GitHub Pages). On a static host
the counter needs somewhere to live: see "The counter".

## Add or change posts

Edit `data/posts.json`. Each post looks like this:

```json
{
  "id": "spring-ask",
  "category": "Take action",
  "title": "Ask your members to act",
  "text": "Families in my community are counting on Congress. {{members}}, please support this bill. #ENDALZ",
  "textByPlatform": { "x": "Optional shorter wording for X. {{members}} #ENDALZ" },
  "targets": "all",
  "image": "assets/posts/spring-ask.png",
  "imageAlt": "Short description of the graphic"
}
```

- `{{members}}` is where tags go. It becomes @handles on X and Instagram, and
  names on Facebook and LinkedIn.
- `targets` is `"all"`, `"senate"` or `"house"`.
- `id` must be unique and should never change after launch, because counts are
  stored under it.
- `image` is optional. A square 1080 x 1080 PNG works on every platform.
  A post with no image asks the advocate to add a photo of their own: on its
  card, in its preview, and as a step in the directions. On Instagram, where
  every post needs a picture, the step is required rather than optional.
- **On X, do not start a post with `{{members}}`.** A post that begins with a
  tag is treated like a reply and reaches fewer people.
- Keep X posts short. Three tags can use around 50 of the 280 characters. The
  pop-up shows a running count and warns when a post is too long.

## The order of the posts

The order of the posts in `posts.json` does not decide the order on the page.

- **Committee posts come first** for advocates who qualify for them, because
  they carry the ask written for that advocate's representative.
- **Everything else is shuffled once per visit.** Each advocate gets a different
  order, so the same few posts are not the ones everybody picks. The order holds
  still while one person uses the page, including when they filter or enter a
  ZIP code, and changes the next time the page is loaded.
- The committee posts are shuffled among themselves in the same way.
- **One "Share your story" post is always near the top.** For most advocates it
  lands somewhere in the first 2 rows of cards (the first 6 on a computer, the
  first 2 on a phone). For advocates who see committee posts, it sits right
  behind them. Which story post it is, and which spot it takes, change from
  visit to visit. The category and the number of rows are set by
  `featuredCategory` and `featuredRows` in `js/config.js`.

The rule lives in `arrangePosts` in `js/lib/audience.js`.

## Posts that only some advocates see

Some posts only make sense for certain House members, so they appear only for
advocates whose representative qualifies. They stay hidden until a ZIP code is
entered.

| In `posts.json` | Who sees the post |
| --- | --- |
| `"audience": { "cosponsor": true }` | Advocates whose representative sponsors or cosponsors the ASAP Act |
| `"audience": { "committee": true }` | Advocates whose representative sits on House Energy & Commerce or House Ways & Means (not the Chairs or Ranking Members) |
| Both together | Advocates whose representative is on one of those committees and cosponsors |

In a committee post, `{{committee}}` becomes the name of the representative's
committee, and `{{leader}}` becomes that committee's Chair or Ranking Member,
tagged like any other member:

- **Republican representative:** the post asks them to urge the **Chair**.
- **Democratic representative:** the post asks them to urge the **Ranking Member**.

Each committee member's party, and each committee's Chair and Ranking Member,
are listed in `data/campaign.json`.

## The ask changes with who is being asked

The posts for everyone carry two wordings of the ask, written as
`{{ask:A|B}}` in `posts.json`. Wording B names the House leader that
representative is asked to urge:

| The advocate's representative is | The post asks them to |
| --- | --- |
| The Speaker, the House Democratic Leader, or a Chair or Ranking Member of Energy & Commerce or Ways & Means | Wording A: help get ASAP across the finish line |
| A Republican on Energy & Commerce or Ways & Means | Wording B: urge that committee's Chair, as in "please urge Chair @RepGuthrie to help get" |
| A Democrat on Energy & Commerce or Ways & Means | Wording B: urge that committee's Ranking Member, as in "please urge Ranking Member @FrankPallone to help get" |
| A Republican who is not on either committee | Wording B: urge the Speaker, as in "please urge @SpeakerJohnson to help get" |
| A Democrat who is not on either committee | Wording B: urge the Minority Leader, as in "please urge Minority Leader @RepJeffries to help get" |
| Not known yet (no ZIP code) | Wording B, with [House leadership] where the leader will go |

In `posts.json`, wording B holds `{{houseleader}}` where the leader goes. The
Speaker and the Minority Leader are set under `urge` in
`data/campaign.json`, each committee's Chair and Ranking Member are listed
with the committee, and the 6 leaders who are asked directly are listed under
`leaders`.

How the leader is written:

- **X and Instagram** tag the leader. The role is written before the tag
  unless the account name already says it, so it is "@SpeakerJohnson" and
  "Chair @RepGuthrie".
- **Facebook, LinkedIn and Bluesky** write the name with the role, "Speaker
  Mike Johnson", and the directions walk the advocate through tagging him,
  the same way they do for the advocate's own representative.
- **Room is made for the tag.** Naming a leader adds up to 20 characters.
  When that would push a post over the X or Bluesky limit, the role is dropped
  and the tag kept ("please urge @RepJeffries to"). If it still does not fit,
  a representative who is written out by name because no account is on file is
  shortened too ("Rep. Smith"). Only if that fails does the post fall back to
  "urge leadership". Today the role is dropped on X for 2 of the longer posts,
  names are shortened for 6 members with no X handle on file, and every post
  tags the leader on X and Instagram for every member. The fallback is used
  once, on Bluesky, for Puerto Rico's Resident Commissioner.

### Quote posts on X

Two posts quote another post on X. The advocate's words go on top, and the
quoted post shows underneath.

| Post | On X it quotes | Other platforms |
| --- | --- | --- |
| Science is moving forward | The AIM video with Joanne Pike, from @ALZIMPACT | Its own wording and graphic, no quote |
| Join a fellow advocate | A post from the advocate @dalma_riquelme | Not offered: it is written for X alone |

- **In `posts.json`** a quote post has `quote`, the address of the post on X.
  `"platforms": ["x"]` limits a post to X.
- **How it works.** The "Open X" link carries the address of the quoted post.
  X adds it to the end of the advocate's post and shows that post underneath.
  The advocate still clicks Post. Copying the post text on X copies the
  address too, so a pasted post is also a quote post.
- **No graphic on X.** The quoted post takes the place of the picture, so the
  directions leave out the picture steps.
- **The words are shorter.** The quoted post counts as 24 characters toward
  the 280, so the words can run to 256. Both posts were trimmed from the
  December 3 batch to fit: the first leaves off its last sentence, "People
  should have access to that progress," and the second says "calling on
  @member" where the batch had "calling on my member of Congress, @member,".
- **Not tried on a live account.** The link format is the one X documents for
  its post button, and the tests check the link. Nobody has posted with it
  from this tool yet, so post one from a real account to see the quote appear.

### Posts that tag the member alone

Eight posts added on December 5 name no leader: seven for every platform and
the quote post written for X alone. They tag the advocate's own
representative and say "leadership": "@RepExample, please ask leadership to
help get ASAP across the finish line." They come from the December 3
batch of posts from Public Policy Marketing & Communications, which asked for
options that tag one member only.

- **In `posts.json`** their wording B has no `{{houseleader}}`:
  `{{ask:please help get|please ask leadership to help get}}`.
- **The 6 leaders are still asked directly** (wording A), so nobody is asked
  to go to themselves.
- **For a Senate Finance senator** the same post tags the senator alone and
  says "ask leadership". The Chair and the Ranking Member are asked directly.
- **The wording differs by platform**, as the batch was written: Facebook and
  Instagram use `text`, and X, LinkedIn and Bluesky use `textByPlatform` where
  the batch gave one. Two of the seven were written for LinkedIn only; their X
  and Bluesky wording is the same sentences with "#ASAPAct" in place of the
  bill's full name, so they fit.
- **Their graphics are taller than square** (1080 x 1319), so each entry
  carries `imageWidth` and `imageHeight`.
- **A long name is shortened here too.** Where a representative is written out
  by name because no account is on file and the post would run over the X or
  Bluesky limit, the name is shortened ("Rep. Jackson").

Things to confirm:

- **The accounts.** The posts tag these, and they are written into `urge` in
  `data/campaign.json` so a rebuild of the member data cannot change them:

  | Leader | X | Instagram | Facebook Page |
  | --- | --- | --- | --- |
  | Speaker Johnson | `@SpeakerJohnson` | `@speakermjohnson` | `SpeakerJohnson` |
  | Minority Leader Jeffries | `@RepJeffries` | `@repjeffries` | `RepJeffries` |

  The Speaker's and the Minority Leader's were checked on December 2, 2026 by
  web search against their profile pages. Their official websites could not be
  opened from where this was built, so a click on each is still worth doing.
  Two things that check turned up: the Speaker's Instagram is
  `@speakermjohnson`, and `@speakerjohnson` there belongs to somebody else; and
  the Minority Leader's Facebook Page is `RepJeffries`, not the
  `RepHakeemJeffries` the member data had. The Chairs and Ranking Members are tagged with the
  accounts in the member data: `@RepGuthrie` and `@FrankPallone` for Energy &
  Commerce, `@RepJasonSmith` and `@RepRichardNeal` for Ways & Means. No
  Instagram account is on file for the Ways & Means Chair or Ranking Member,
  so on Instagram those two are written out by name and not tagged.
- **Committee members hear one name.** A committee member's constituents are
  asked to urge the same Chair or Ranking Member in the posts for everyone as
  in the committee posts. Nobody is asked to urge the Majority Leader, and his
  own constituents are asked to urge the Speaker like any other Republican's.
- **The Speaker's own constituents** in Louisiana's 4th District are a
  separate case. He is their representative, so their posts ask him directly
  and tag his office accounts as a member (`@RepMikeJohnson`), not his Speaker
  accounts.
- **Each member's party** comes from the public member list (the `caucus`
  field in `data/members.json`, added December 2, 2026). It agrees with the
  party given for all 93 committee members in `campaign.json`.
- **An independent follows the party they caucus with.** The one House
  independent on file, Rep. Kevin Kiley of California, caucuses with
  Republicans, so his constituents are asked to urge the Speaker.
- **A vacant House seat** has nobody to go by, so those posts tag the
  advocate's senators and say "urge leadership".

Who qualifies is listed in `data/campaign.json`. **Update it when a member signs
on as a cosponsor**, and change its `asOf` date. Until then that member's
constituents do not see the thank-you posts. The list was built on November 30,
2026 from the Congress.gov sponsor and cosponsor list for H.R. 6130, and the
committee lists come from the November 2026 social media post draft.

Limits worth knowing:

- The check uses the House member only. Senators are not part of it.
- In a ZIP code that covers more than one district, the advocate picks their
  representative first, and the posts follow that choice.
- An advocate whose House seat is vacant sees only the posts for everyone.
- A link straight to a limited post (`#post=...`) does not open for an advocate
  whose representative does not qualify. They see a short note and the library.

## A district that posts to its senator

Advocates in California's 34th District post to Sen. Adam B. Schiff in place
of their representative, Rep. Jimmy Gomez.

- **The representative is not on the page.** His name and accounts are not
  shown or tagged anywhere: not in the ZIP code result, not in the list of
  districts for a split ZIP code, not in any post or its directions.
- **Every post tags the senator alone** and asks him to urge leadership:
  "@SenAdamSchiff, please urge leadership to help get ASAP across the finish
  line." No leader is named or tagged.
- **Only the 20 posts for everyone are shown.** The posts written for House
  committee members and for cosponsors do not apply.
- **It is set in `redirects` in `data/campaign.json`.** Take the entry out and
  the district works like any other again. It also stops by itself if the seat
  changes hands.
- **What it does not change:** the member data file still lists him, because
  the page needs the district to exist and a data rebuild would put him back.
  The Quorum call and letter pages are separate systems. They look advocates
  up by address and will still route this district to its representative.
- **ZIP codes.** 3 ZIP codes lie wholly in the district. 31 more are split
  with a neighboring district, and those advocates choose their district from
  a short list, where the 34th is listed under the senator's name.

## Posts for priority senators

After an advocate shares a post that tags their representative, the thank-you
screen offers the same post for their senator, if that senator is on the
Senate Finance Committee. Nothing changes before the first post: the offer is
one optional button at the end.

| The advocate's senator is | The post asks them to |
| --- | --- |
| A Republican on Senate Finance | urge the Chair, who is tagged too: "@SteveDaines, please urge Chair @MikeCrapo to help get" |
| A Democrat on Senate Finance | urge the Ranking Member, who is tagged too: "@SenWarren, please urge Ranking Member @RonWyden to help get" |
| The Chair or the Ranking Member | help get it there, asked directly: "@MikeCrapo, please help get" |
| Not on Senate Finance | nothing. That senator is never offered |

- **It is on for everyone.** `senateOffer` in `js/config.js` is set to
  `'on'`. Set it to `'preview'` to show the offer only when the page address
  carries `?senate=preview`, which is how staff reviewed it before launch, or
  to `'off'` to remove it.
- **The roster** is `senateCommittee` in `data/campaign.json`: the Chair, the
  Ranking Member and 25 members, each with their party. It covers 26 states.
  It was read on December 4, 2026 from the public
  unitedstates/congress-legislators committee list, not from
  finance.senate.gov, which could not be opened from where this was built.
  **Update it if the committee's membership changes.**
- **One post per senator.** Vermont is the only state with two senators on
  the committee. Those advocates are offered one, then the other. A single post
  tagging both ran over X's limit on the longest post.
- **The wording** is each post's own. A committee member gets the "urge"
  wording with the Senate leader in place of the House one, and the Chair and
  Ranking Member get the direct wording. No post copy was written for this.
- **The graphic** is the same one.
- **House committee posts** hand over to the post for everyone on the same
  subject, set by `senate` on the post in `data/posts.json`. The two thank-you
  posts for House cosponsors have no Senate version.
- **Who never sees it:** advocates in the 24 states with no senator on the
  committee, advocates in D.C. and the territories, and anyone who has not
  entered a ZIP code.
- **Tags work as they do for the House.** X tags every one of the 27
  senators and the leader. Instagram tags them too, except Sens. Sanders,
  Cornyn and Warnock, who have no Instagram account on file and are written
  out by name. On Facebook, LinkedIn and Bluesky the names are written in and
  the advocate tags by hand.
- **It fits.** Every Senate post fits X and Bluesky for all 27 senators.
  On X the leader's title is dropped to make room on the 2 longest posts for
  some senators, and the tag stays. `npm test` checks all of this.
- **An independent follows the party they caucus with.** Sen. Sanders is
  listed with the Democrats.
- **The Majority Leader is a member.** Sen. Thune sits on the committee, so
  South Dakota advocates ask him to urge Chair Crapo like any other Republican
  member.
- **Accounts.** The senators' and the two leaders' accounts are the ones in
  the member data. They were not checked one by one.
- **Counting.** A post to a senator is remembered in the advocate's browser so
  the offer is not repeated. It is not added to the share counter, which
  counts posts to the House.

## Links you can use in emails

- `?zip=60614` fills in the ZIP code, so a mail-merge field can skip that step.
- `#post=spring-ask` opens one post directly.
- Both together: `https://your-site/?zip=60614#post=spring-ask`

## Member and ZIP code data

| File | What it holds | Source |
| --- | --- | --- |
| `data/members.json` | Current members and their X, Facebook and Instagram accounts | [unitedstates/congress-legislators](https://github.com/unitedstates/congress-legislators), a volunteer-maintained public domain dataset of official accounts |
| `data/zips/0.json` to `9.json` | ZIP code to congressional district | [us-zipcodes-congress](https://github.com/OpenSourceActivismTech/us-zipcodes-congress) `zccd.csv`, built from U.S. Census files for the 119th Congress |
| `data/handle-overrides.json` | Staff corrections and additions, including the results of a cross-check against Quorum | You |
| `data/campaign.json` | House cosponsors of the ASAP Act, the members of the two House committees, the House leaders, and who each kind of representative is asked to urge | Congress.gov and the November 2026 post draft, kept up to date by you |

Refresh the data:

```bash
npm run build:data
```

The script prints a report: how many handles are on file, which members have no
X handle, and anything that needs a second look.

Limits of this data, stated plainly:

- **Not every member has every account on file.** At the last build, 526 of 539
  members had an X handle, 513 had Facebook and 432 had Instagram. When a handle
  is missing, the member's name is used as plain text and the directions say so.
  Fix gaps in `data/handle-overrides.json`.
- **The handles have been cross-checked against Quorum, not against the
  platforms themselves.** On November 30, 2026 every member was compared with
  their Quorum profile. Where the public data had no handle and Quorum listed an
  office-style account that it does not mark inactive, the Quorum handle was
  added. A few handles that were plainly wrong or left over from a member's
  House service were replaced. Each change is recorded with a note in
  `data/handle-overrides.json`. Quorum often lists several accounts per member
  (office, campaign, personal, former office), so the office account was chosen
  by its name. Nobody has opened each account to confirm it is live.
- **The handle data is community maintained.** It tracks official accounts, but
  it can lag when a member changes handles. Spot-check the members who matter
  most to a campaign before launch.
- **About 1 in 5 ZIP codes (7,299 of 33,774) cover more than one district.**
  Those advocates are asked to choose their representative from a short list,
  with a link to house.gov if they are unsure. Senators are never ambiguous.
  An exact match would need a street address lookup, which this version does
  not do.
- **ZIP codes that are only used for PO boxes may not be found.** The Census
  data covers areas where people live. Those advocates can choose their state
  and representative instead.
- **A new Congress starts in January 2027.** Rebuild the data after members are
  sworn in. Several states have new district lines starting with that Congress,
  so the ZIP code file will also need an updated source once one is published.
  Until then, some advocates in those states could be matched to the wrong
  representative.

## The counter

The counter shows how many times each post has been shared. The page no longer
shows an overall total or progress bar. Wording and emoji are always celebratory:
a post with no shares yet says "Be the first to share this" with a seedling.
The rules live in `js/lib/celebrate.js`.

Where counts are stored is set by `counterUrl` in `js/config.js`:

| Option | Use when | Status |
| --- | --- | --- |
| `server/server.js` (default) | The tool is hosted somewhere that can run Node | Tested |
| Google Sheet via Apps Script (`backend/google-apps-script/`) | The tool is on a static host such as GitHub Pages | Written, not yet run against a live Sheet |

If the counter cannot be reached, the tool keeps working and counts are kept in
each visitor's own browser. The wording changes to match ("You shared this"
instead of "Shared 12 times"), so advocates are never shown a number that
claims to be a group total when it is not.

How much to trust the numbers:

- A share is counted when an advocate clicks "I posted it!". The tool cannot see
  whether a post was actually published.
- The button switches on only after the advocate starts the steps, and each
  browser counts once per post per platform. Someone determined could still
  inflate the count by clearing their browser data or calling the counter
  directly. The Node server limits each address to 30 shares per 10 minutes.
- Some advocates will post and never come back to click, so real shares can
  also be higher than the count.

Read the counter as an engagement signal, not an audited figure. For a staff
view with a breakdown by platform, open `/api/counter?detail` on the Node
server, or look at the Google Sheet.

## Branding

- Colors, type scale, buttons, cards and other components come from the AIM
  design system. `css/aim-tokens.css` and `css/aim-components.css` are copied
  from it and should not be edited by hand.
- The AIM logos and the purple pattern come from the design system's assets.
- **The brand typeface is not in this repository.** Houschka Alt Pro is a
  commercial font and this repository is public, so the font files are left out
  on purpose. Without them the page uses Arial, the brand's approved digital
  fallback. See `assets/fonts/README.md` to switch the typeface on.
- **Emoji are an intentional exception.** The design system says no emoji. They
  are used here only in the share counter and the thank-you celebration, as
  requested for this tool. Worth a quick confirmation with the brand team.

## Privacy

The ZIP code is matched to a district in the advocate's own browser using the
files in `data/zips/`. It is saved in that browser so they do not have to
re-enter it, and it is not sent to the counter or anywhere else. The counter
receives only a post id and a platform name.

## Tests

```bash
npm test
```

Checks the tagging rules, the directions for every platform and device, the
counter wording, and that every ZIP code in the data points at a real seat.

```bash
npm run test:e2e
```

Walks through the whole tool in a real browser. Needs
[Playwright](https://playwright.dev), which this project does not install.

## Where things are

```
index.html                      the page
css/app.css                     layout and tool styles
css/aim-*.css                   AIM design system (copied in)
js/config.js                    settings
js/app.js                       page behavior
js/counter.js                   talks to the counter
js/lib/members.js               ZIP code to members
js/lib/posttext.js              fills tags into posts
js/lib/audience.js              decides who sees the posts limited to some advocates
js/lib/platforms.js             share links and step-by-step directions
js/lib/celebrate.js             counter wording, emoji and milestones
data/                           posts, members, ZIP codes, overrides
assets/                         logos, pattern, post graphics
server/server.js                serves the tool and the counter
backend/google-apps-script/     counter in a Google Sheet (alternative)
scripts/build-data.mjs          rebuilds member and ZIP code data
tests/                          automated checks
```
