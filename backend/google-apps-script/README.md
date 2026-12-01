# Share counter in a Google Sheet

Use this option when the tool is hosted on a static host such as GitHub Pages,
which cannot run the small server in `/server`. Counts land in a Google Sheet,
one row per post with a column per platform, so staff can watch them directly.

**Status: not yet run against a live Sheet.** The code follows the same contract
as the tested Node server, but please test it end to end before launch.

Check with IT before you publish a web app from an Association Google account.
The web app must accept requests from anyone, because advocates are not signed in.

## Setup

1. Create a new Google Sheet. Name it something like "Social Post Library counts".
2. In the Sheet, open **Extensions > Apps Script**.
3. Delete the sample code, paste in everything from `Code.gs`, and save.
4. Click **Deploy > New deployment**. Choose the type **Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
5. Click **Deploy**, approve the permissions, and copy the **Web app URL**
   (it ends in `/exec`).
6. In this repository, open `js/config.js` and paste that address in as
   `counterUrl`.
7. Open the tool, share a test post, and confirm a row appears in the Sheet.

## Things to know

- Each request takes a second or two. The tool waits up to 5 seconds, then
  carries on without the shared counter for that visit.
- Anyone who finds the address can add counts. The script only accepts the four
  platform names and well-formed post ids, and caps the sheet at 500 posts, but
  it cannot limit how often one person submits. Treat the numbers as an
  engagement signal, not an audited total.
- To reset a count, edit the numbers in the Sheet.
- After changing `Code.gs`, deploy again with **Deploy > Manage deployments >
  Edit > New version**, or the old code keeps running.
