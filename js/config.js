// Settings for the tool. Edit these values; no other code needs to change.

export const CONFIG = {
  // Where the shared post counter lives.
  //   'api/counter'  the small server in /server (npm start) or any host that runs it
  //   a full address a Google Apps Script web app address (see /backend/google-apps-script)
  // If this address cannot be reached, the tool still works: counts are then kept
  // in each visitor's own browser only and are NOT shared between advocates.
  counterUrl: 'api/counter',

  // How long to wait for the counter before carrying on without it (milliseconds).
  counterTimeout: 5000,

  // One post from this category always shows near the top of the library: in
  // the first featuredRows rows of cards, or right behind the committee posts
  // for advocates who see those. Set featuredCategory to '' to switch this off.
  featuredCategory: 'Share your story',
  featuredRows: 2,

  // Where advocates can double-check their representative when a ZIP code
  // covers more than one district.
  findYourRepUrl: 'https://www.house.gov/representatives/find-your-representative',

  // ------------------------------------------------- posts for senators
  // The offer, after an advocate posts, to send the same post to their
  // senator on the Senate Finance Committee.
  //   'on'       every advocate with a senator on the committee is offered it
  //   'preview'  it shows only when the page address carries ?senate=preview,
  //              so staff can try it on the live page while advocates see no change
  //   'off'      nobody is offered it
  senateOffer: 'preview',
};
