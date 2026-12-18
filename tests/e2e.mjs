// Browser walk-through of the whole tool. Needs Playwright (not installed by this
// project): run `npm run test:e2e` on a machine that has it.
//
// Starts its own copy of the server with a throwaway counter file, then checks
// ZIP lookup, tagging on each platform, the copy buttons, the counter and the
// fallback when no shared counter is available.

import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8000 + Math.floor(Math.random() * 1000);
const BASE = `http://localhost:${PORT}`;

const tmp = await mkdtemp(path.join(tmpdir(), 'aim-social-'));
const server = spawn(process.execPath, [path.join(ROOT, 'server', 'server.js')], {
  env: { ...process.env, PORT: String(PORT), COUNTS_FILE: path.join(tmp, 'counts.json') },
  stdio: 'ignore',
});
await new Promise((r) => setTimeout(r, 800));

const browser = await chromium.launch();
let failed = false;
const step = async (name, fn) => {
  try {
    await fn();
    console.log(`ok    ${name}`);
  } catch (err) {
    failed = true;
    console.log(`FAIL  ${name}\n      ${err.message.split('\n')[0]}`);
  }
};

try {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const previewText = () => page.textContent('.preview__text');

  await page.goto(BASE);
  await page.waitForSelector('.post-card');

  await step('posts show a placeholder until a ZIP code is entered', async () => {
    assert.match(await page.textContent('.post-card__text'), /\[your members of Congress\]/);
  });

  await step('a single-district ZIP code fills in members as soon as it is typed', async () => {
    await page.locator('#hero-zip').pressSequentially('62701');
    await page.waitForSelector('.members');
    // The library tags the House member only, so only the representative is listed.
    assert.equal(await page.locator('.member').count(), 1);
    assert.match(await page.textContent('.post-card__text'), /@\w+/);
  });

  await step('a multi-district ZIP code asks which representative', async () => {
    await page.click('[data-zip-reset]');
    await page.locator('#hero-zip').pressSequentially('60614');
    await page.waitForSelector('.zip__option');
    assert.ok((await page.locator('.zip__option').count()) > 1);
    await page.click('.zip__option >> nth=0');
    await page.waitForSelector('.members');
  });

  await step('an unknown ZIP code offers the state list', async () => {
    await page.click('[data-zip-reset]');
    await page.locator('#hero-zip').pressSequentially('00000');
    await page.waitForSelector('[data-zip-manual]');
    await page.click('[data-zip-manual]');
    await page.selectOption('[data-zip-state]', 'AK');
    await page.waitForSelector('.members');
    assert.match(await page.textContent('.members'), /Alaska/);
  });

  await step('the ZIP code is remembered on the next visit', async () => {
    await page.reload();
    await page.waitForSelector('.members');
  });

  await page.click('[data-open-btn="asap-poll"]');
  await page.waitForSelector('.steps');

  await step('X: handles in the text and a click-to-post link', async () => {
    // Posts tag the House member only, so there is one handle and no senators.
    assert.match(await previewText(), /@\w+/);
    assert.doesNotMatch(await previewText(), /@\w+ @\w+/);
    const href = await page.getAttribute('.steps [data-action="open"]', 'href');
    assert.ok(href.startsWith('https://x.com/intent/post?text='));
    assert.match(decodeURIComponent(href), /@\w+/);
  });

  await step('X: the image is copied to the clipboard', async () => {
    await page.click('.steps [data-action="copy-image"]');
    await page.waitForSelector('.step.is-done');
    const types = await page.evaluate(async () => (await navigator.clipboard.read()).flatMap((i) => i.types));
    assert.deepEqual(types, ['image/png']);
  });

  await step('Facebook: names in the text, copied to the clipboard, download offered', async () => {
    await page.click('[data-platform="facebook"]');
    assert.match(await previewText(), /Rep\. /);
    assert.doesNotMatch(await previewText(), /Sen\. /);
    await page.click('.steps [data-action="copy-text"]');
    await page.waitForSelector('.step.is-done');
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await previewText());
    assert.ok(await page.getAttribute('.steps [data-action="download-image"]', 'download'));
    assert.ok((await page.locator('.tag-helper li').count()) >= 1);
  });

  await step('LinkedIn: click-to-post link carries the text', async () => {
    await page.click('[data-platform="linkedin"]');
    const href = await page.getAttribute('.steps [data-action="open"]', 'href');
    assert.ok(href.startsWith('https://www.linkedin.com/feed/?shareActive=true&text='));
  });

  await step('Bluesky: last tab, click-to-post link, name in the text', async () => {
    const tabs = await page.locator('#platforms [data-platform]').evaluateAll((els) => els.map((el) => el.dataset.platform));
    assert.deepEqual(tabs, ['x', 'facebook', 'linkedin', 'instagram', 'bluesky']);
    await page.click('[data-platform="bluesky"]');
    assert.match(await previewText(), /Rep\. /);
    assert.match(await page.textContent('.preview__meta'), /of 300 characters/);
    const href = await page.getAttribute('.steps [data-action="open"]', 'href');
    assert.ok(href.startsWith('https://bsky.app/intent/compose?text='));
    assert.match(decodeURIComponent(href), /#ASAPAct/);
    assert.ok((await page.locator('.tag-helper li').count()) >= 1);
  });

  await step('Instagram: caption copy and image download', async () => {
    await page.click('[data-platform="instagram"]');
    assert.equal(await page.locator('.steps [data-action="copy-text"]').count(), 1);
    assert.equal(await page.locator('.steps [data-action="download-image"]').count(), 1);
  });

  await step('phone directions differ from computer directions', async () => {
    const before = await page.textContent('.steps');
    await page.click('[data-device="phone"]');
    assert.notEqual(await page.textContent('.steps'), before);
    assert.match(await page.textContent('.steps'), /Touch and hold/);
    await page.click('[data-device="computer"]');
  });

  await step('confirming adds one to the shared counter, once', async () => {
    await page.click('[data-platform="x"]');
    await page.evaluate(() => document.querySelector('.steps [data-action="copy-image"]').click());
    await page.waitForSelector('[data-action="confirm"]:not([disabled])');
    await page.click('[data-action="confirm"]');
    await page.waitForSelector('.cheer');
    const counter = await (await fetch(`${BASE}/api/counter?detail`)).json();
    assert.equal(counter.counts['asap-poll'], 1);
    assert.equal(counter.byPlatform['asap-poll'].x, 1);
    await page.click('.cheer [data-platform="facebook"]');
    await page.click('[data-platform="x"]');
    assert.equal(await page.locator('[data-action="confirm"]').count(), 0, 'cannot count X twice');
  });

  await step('the library card shows the celebration', async () => {
    await page.click('#modal-close');
    assert.match(await page.textContent('[data-chip="asap-poll"]'), /Shared 1 time/);
  });

  // Every post in the library has an image right now, so this only runs if a text-only post is added.
  const textOnly = await page.evaluate(async () => {
    const { posts } = await (await fetch('data/posts.json')).json();
    const post = posts.find((p) => !p.image && !p.audience);
    return post ? post.id : null;
  });
  if (textOnly) {
    await step('posts with no graphic invite the advocate to add their own photo', async () => {
      await page.click(`[data-open-btn="${textOnly}"]`);
      // A post with no graphic asks for the advocate's own photo, on Instagram too.
      assert.match(await page.textContent('#modal-post'), /Add a photo of your own/);
      assert.match(await page.textContent('#modal-how'), /Add a photo of your own/);
      await page.click('[data-platform="instagram"]');
      assert.match(await page.textContent('#modal-how'), /Choose a photo of your own/);
      await page.click('#modal-close');
    });
  }

  await step('cosponsor and committee posts only show for districts that qualify', async () => {
    const shown = async (zip) => {
      const p = await (await browser.newContext()).newPage();
      await p.goto(`${BASE}/?zip=${zip}`);
      await p.waitForSelector('.members');
      const ids = await p.locator('[data-open-btn]').evaluateAll((els) => els.map((el) => el.dataset.openBtn));
      const text = await p.textContent('#grid');
      await p.context().close();
      return { ids, text };
    };
    // Before a ZIP code: no limited posts.
    const none = await page.context().browser().newContext().then((c) => c.newPage());
    await none.goto(BASE);
    await none.waitForSelector('.post-card');
    const before = await none.locator('[data-open-btn]').evaluateAll((els) => els.map((el) => el.dataset.openBtn));
    assert.ok(!before.some((id) => id.includes('committee') || id.includes('thank')));
    await none.context().close();

    // NJ-7: on Energy & Commerce and a cosponsor. Sees everything, with the committee named.
    const both = await shown('07023');
    assert.ok(both.ids.includes('asap-committee-poll') && both.ids.includes('asap-committee-thank-cosponsor') && both.ids.includes('asap-thank-cosponsor'));
    assert.match(both.text, /member of the Energy & Commerce Committee/);
    // TX-19: on Ways & Means, not a cosponsor. Committee posts, no thank-you posts.
    const committeeOnly = await shown('76388');
    assert.ok(committeeOnly.ids.includes('asap-committee-poll'));
    assert.ok(!committeeOnly.ids.some((id) => id.includes('thank')));
    assert.match(committeeOnly.text, /member of the Ways & Means Committee/);
    // IL-13: a cosponsor, not on either committee. Thank-you post, no committee posts.
    const cosponsorOnly = await shown('62701');
    assert.ok(cosponsorOnly.ids.includes('asap-thank-cosponsor'));
    assert.ok(!cosponsorOnly.ids.some((id) => id.includes('committee')));
    // NJ-6: neither. Only the posts for everyone.
    const neither = await shown('07001');
    assert.ok(!neither.ids.some((id) => id.includes('committee') || id.includes('thank')));
    assert.equal(neither.ids.length, 20);
  });

  await step('committee posts tag the Chair for Republicans and the Ranking Member for Democrats', async () => {
    const preview = async (zip, platform) => {
      const p = await (await browser.newContext()).newPage();
      await p.goto(`${BASE}/?zip=${zip}#post=asap-committee-gap`);
      await p.waitForSelector('.steps');
      if (platform !== 'x') await p.click(`[data-platform="${platform}"]`);
      const text = (await p.textContent('.preview__text')).replace(/\s+/g, ' ').trim();
      const tagged = await p.textContent('.tagging');
      const how = await p.textContent('#modal-how');
      await p.context().close();
      return { text, tagged, how };
    };
    // NJ-7 is a Republican on Energy & Commerce: the Chair is tagged.
    const red = await preview('07023', 'x');
    assert.match(red.text, /@CongressmanKean, please urge Chair @RepGuthrie to help get ASAP across the finish line/);
    assert.match(red.tagged, /Chair Brett Guthrie/);
    // NJ-8 is a Democrat on Energy & Commerce: the Ranking Member is tagged.
    const blue = await preview('07029', 'x');
    assert.match(blue.text, /please urge Ranking Member @FrankPallone to help get ASAP across the finish line/);
    // Where the advocate tags by hand, the leader is named and listed in the tagging step.
    const facebook = await preview('07023', 'facebook');
    assert.match(facebook.text, /please urge Chair Brett Guthrie to help get/);
    assert.match(facebook.how, /Chair Brett Guthrie/);
  });

  await step('the ask names the House leader to urge, and goes straight to House leaders', async () => {
    const card = async (zip) => {
      const p = await (await browser.newContext()).newPage();
      await p.goto(zip ? `${BASE}/?zip=${zip}` : BASE);
      await p.waitForSelector(zip ? '.members' : '.post-card');
      const text = (await p.textContent('[data-open="asap-gap"] .post-card__text')).replace(/\s+/g, ' ').trim();
      await p.context().close();
      return text;
    };
    // MT-1 is a Republican who is not on either committee: urge the Speaker.
    assert.match(await card('59901'), /@RepRyanZinke, please urge @SpeakerJohnson to help get ASAP across the finish line/);
    // NJ-7 is a Republican on Energy & Commerce: urge that committee's Chair.
    assert.match(await card('07023'), /@CongressmanKean, please urge Chair @RepGuthrie to help get ASAP across the finish line/);
    // MA-3 is a Democrat on Energy & Commerce: urge that committee's Ranking Member.
    assert.match(await card('01430'), /@RepLoriTrahan, please urge Ranking Member @FrankPallone to help get ASAP across the finish line/);
    // VA-8 is a Democrat on Ways & Means, which has its own Ranking Member.
    assert.match(await card('22041'), /@RepDonBeyer, please urge Ranking Member @RepRichardNeal to help get ASAP across the finish line/);
    // LA-1 is the Majority Leader, a Republican on neither committee: urge the Speaker.
    assert.match(await card('70005'), /@SteveScalise, please urge @SpeakerJohnson to help get ASAP across the finish line/);
    // IL-13 is a Democrat on neither committee: urge the Minority Leader.
    assert.match(await card('62701'), /@RepNikkiB, please urge Minority Leader @RepJeffries to help get ASAP across the finish line/);
    // Before a ZIP code is entered there is nobody to name yet.
    assert.match(await card(null), /please urge \[House leadership\] to help get ASAP across the finish line/);
    // NJ-6 is the Ranking Member of Energy & Commerce, so the ask goes straight to him.
    const leader = await card('07001');
    assert.match(leader, /please help get ASAP across the finish line\. #ASAPAct/);
    assert.doesNotMatch(leader, /urge/);
  });

  await step('the House leader is listed among the people to tag, platform by platform', async () => {
    const preview = async (zip, platform) => {
      const p = await (await browser.newContext()).newPage();
      await p.goto(`${BASE}/?zip=${zip}#post=asap-gap`);
      await p.waitForSelector('.steps');
      if (platform !== 'x') await p.click(`[data-platform="${platform}"]`);
      const text = (await p.textContent('.preview__text')).replace(/\s+/g, ' ').trim();
      const tagged = (await p.textContent('.tagging')).replace(/\s+/g, ' ').trim();
      const how = await p.textContent('#modal-how');
      await p.context().close();
      return { text, tagged, how };
    };
    const x = await preview('59901', 'x');
    assert.match(x.tagged, /Rep\. Ryan K\. Zinke.*@RepRyanZinke.*Speaker Mike Johnson.*@SpeakerJohnson/);
    assert.match(x.how, /tags for Rep\. Ryan K\. Zinke and Speaker Mike Johnson/);
    // Facebook cannot be tagged ahead of time, so the name is written out with the role
    // and the directions walk the advocate through tagging him.
    const facebook = await preview('59901', 'facebook');
    assert.match(facebook.text, /Rep\. Ryan K\. Zinke, please urge Speaker Mike Johnson to help get/);
    assert.match(facebook.how, /Speaker Mike Johnson: pick the Page at facebook\.com\/SpeakerJohnson/);
    // Instagram tags his Speaker account there, which is spelled differently.
    const instagram = await preview('59901', 'instagram');
    assert.match(instagram.text, /@RepRyanZinke, please urge @speakermjohnson to help get/);
    assert.match(instagram.tagged, /Speaker Mike Johnson.*@speakermjohnson/);
    const democrat = await preview('62701', 'x');
    assert.match(democrat.tagged, /Minority Leader Hakeem S\. Jeffries.*@RepJeffries/);
    assert.match((await preview('62701', 'instagram')).text, /please urge Minority Leader @repjeffries to help get/);
    assert.match((await preview('62701', 'facebook')).how, /Minority Leader Hakeem S\. Jeffries: pick the Page at facebook\.com\/RepJeffries/);
  });

  await step('after posting, an advocate is offered the same post for their Senate Finance senator', async () => {
    // While the offer is in preview, it shows only on a link that carries ?senate=preview.
    const flag = (await import('../js/config.js')).CONFIG.senateOffer === 'preview' ? '&senate=preview' : '';
    const visit = async (zip, post = 'asap-gap', withFlag = true) => {
      const p = await (await browser.newContext()).newPage();
      await p.goto(`${BASE}/?zip=${zip}${withFlag ? flag : ''}#post=${post}`);
      await p.waitForSelector('.steps');
      return p;
    };
    const share = async (p) => {
      await p.evaluate(() => document.querySelector('[data-action="open"]').addEventListener('click', (e) => e.preventDefault(), { once: true }));
      await p.click('[data-action="open"]');
      await p.click('[data-action="confirm"]');
      await p.waitForSelector('#cheer');
    };
    const clean = async (p, selector) => (await p.textContent(selector)).replace(/\s+/g, ' ').trim();

    // Montana: Sen. Daines is a Republican on Finance, Sen. Sheehy is not on it.
    const p = await visit('59001');
    assert.equal(await p.locator('[data-senators]').count(), 0, 'nothing about senators until the post to the House is shared');
    await share(p);
    assert.match(await clean(p, '.cheer__senate'), /Now your senator Sen\. Steve Daines sits on the Senate Finance Committee, a key committee for the ASAP Act\. Send them this same post\. Post to Sen\. Steve Daines/);
    assert.doesNotMatch(await clean(p, '.cheer__senate'), /Sheehy/);
    await p.click('[data-senators]');
    await p.waitForSelector('#senate-note');
    assert.equal(await clean(p, '#modal-category'), 'For your senator');
    assert.match(await clean(p, '.preview__text'), /Only Congress can fix that\. @SteveDaines, please urge Chair @MikeCrapo to help get ASAP across the finish line\. #ASAPAct$/);
    assert.doesNotMatch(await clean(p, '.preview__text'), /Speaker|Sheehy|leadership/);
    assert.match(await clean(p, '.tagging'), /Sen\. Steve Daines.*@SteveDaines.*Chair Mike Crapo.*@MikeCrapo/);
    assert.match(await clean(p, '#senate-note'), /This version of the post tags Sen\. Steve Daines and Chair Mike Crapo\./);
    assert.ok(await p.locator('[data-action="confirm"]').isDisabled(), 'it has not been posted yet');
    await share(p);
    assert.match(await clean(p, '#cheer'), /Your post to Sen\. Steve Daines is on its way/);
    assert.equal(await p.locator('[data-senators]').count(), 0, 'the offer is not made twice');
    assert.equal(await p.locator('#cheer .count-chip').count(), 0);
    await p.context().close();

    // Massachusetts: a Democrat on Finance is asked to urge the Ranking Member, and a House
    // committee post hands over to the post for everyone on the same subject.
    const ma = await visit('01430', 'asap-committee-gap');
    await share(ma);
    await ma.click('[data-senators]');
    assert.equal(await clean(ma, '#modal-title'), 'Lead with the gap');
    assert.match(await clean(ma, '.preview__text'), /@SenWarren, please urge Ranking Member @RonWyden to help get ASAP across the finish line/);
    await ma.context().close();

    // Idaho and Oregon: the Chair and the Ranking Member are asked directly.
    for (const [zip, handle] of [['83201', '@MikeCrapo'], ['97001', '@RonWyden']]) {
      const leader = await visit(zip);
      await share(leader);
      await leader.click('[data-senators]');
      assert.match(await clean(leader, '.preview__text'), new RegExp(`${handle}, please help get ASAP across the finish line\\. #ASAPAct$`), zip);
      assert.doesNotMatch(await clean(leader, '.preview__text'), /urge/);
      await leader.context().close();
    }

    // Vermont has two senators on Finance: each gets a post of their own, one after the other.
    const vt = await visit('05001');
    await share(vt);
    await vt.click('[data-senators]');
    assert.match(await clean(vt, '.preview__text'), /@SenSanders, please urge Ranking Member @RonWyden to help get/);
    await share(vt);
    assert.match(await clean(vt, '.cheer__senate'), /Now your other senator Sen\. Peter Welch.*Post to Sen\. Peter Welch/);
    await vt.click('[data-senators]');
    assert.match(await clean(vt, '.preview__text'), /@PeterWelch, please urge Ranking Member @RonWyden to help get/);
    await share(vt);
    assert.equal(await vt.locator('[data-senators]').count(), 0);
    await vt.context().close();

    // Without the flag an advocate in the same place is offered nothing.
    if (flag) {
      const plain = await visit('59001', 'asap-gap', false);
      await share(plain);
      assert.equal(await plain.locator('[data-senators]').count(), 0, 'no offer on the ordinary link');
      assert.doesNotMatch(await clean(plain, '#cheer'), /senator|Finance/i);
      await plain.context().close();
    }

    // No senator on Finance (Illinois), a thank-you post (Massachusetts), and D.C.: no offer.
    for (const [zip, post] of [['62701', 'asap-gap'], ['01003', 'asap-thank-cosponsor'], ['20001', 'asap-gap']]) {
      const none = await visit(zip, post);
      await share(none);
      assert.equal(await none.locator('[data-senators]').count(), 0, `${zip} ${post}`);
      await none.context().close();
    }
  });

  await step('California\'s 34th District posts to Sen. Schiff, and its representative is nowhere on the page', async () => {
    const clean = async (p, selector) => (await p.textContent(selector)).replace(/\s+/g, ' ').trim();
    const nowhere = async (p, where) => assert.doesNotMatch(await p.evaluate(() => document.body.innerText), /Gomez/i, where);

    // 90033 lies wholly in the district.
    const p = await (await browser.newContext()).newPage();
    await p.goto(`${BASE}/?zip=90033`);
    await p.waitForSelector('.members');
    assert.match(await clean(p, '#zip-hero'), /Your senator.*Sen\. Adam B\. Schiff.*U\.S\. Senate, California.*Tagged in every post/);
    assert.equal(await p.locator('#zip-hero .member').count(), 1);
    assert.doesNotMatch(await clean(p, '#zip-hero'), /vacant|Padilla/);
    // Only the posts for everyone, each asking the senator to urge leadership.
    assert.equal(await p.locator('.post-card').count(), 20);
    assert.match(await clean(p, '[data-open="asap-gap"] .post-card__text'), /@SenAdamSchiff, please urge leadership to help get ASAP across the finish line/);
    assert.match(await clean(p, '[data-open="asap-gap"] .post-card__badges'), /Tags your senator$/);
    await nowhere(p, 'the library');
    await p.click('[data-open-btn="asap-gap"]');
    await p.waitForSelector('.steps');
    assert.match(await clean(p, '.tagging'), /^Tagging in this post ?Sen\. Adam B\. Schiff ?@SenAdamSchiff$/);
    for (const platform of ['facebook', 'linkedin', 'instagram', 'bluesky']) {
      await p.click(`[data-platform="${platform}"]`);
      assert.match(await clean(p, '.preview__text'), /(Sen\. Adam B\. Schiff|@SenAdamSchiff), please urge leadership to help get/, platform);
      await nowhere(p, platform);
    }
    await p.context().close();

    // 90004 is split between the 30th and the 34th, so the advocate is asked which.
    const split = await (await browser.newContext()).newPage();
    await split.goto(BASE);
    await split.waitForSelector('.post-card');
    await split.locator('#hero-zip').pressSequentially('90004');
    await split.waitForSelector('.zip__option');
    assert.match(await clean(split, '#zip-hero'), /Sen\. Adam B\. Schiff California, District 34/);
    await nowhere(split, 'the list of districts');
    await split.locator('.zip__option', { hasText: 'District 34' }).click();
    await split.waitForSelector('.members');
    assert.match(await clean(split, '#zip-hero'), /Your senator.*Sen\. Adam B\. Schiff/);
    await split.context().close();
  });

  await step('committee posts lead the library and the rest are shuffled on each visit', async () => {
    const order = async (zip) => {
      const p = await (await browser.newContext()).newPage();
      await p.goto(zip ? `${BASE}/?zip=${zip}` : BASE);
      await p.waitForSelector(zip ? '.members' : '.post-card');
      const ids = await p.locator('[data-open-btn]').evaluateAll((els) => els.map((el) => el.dataset.openBtn));
      // Filtering and reloading the grid keeps the same order within a visit.
      await p.click('[data-filter="Take action"]');
      await p.click('[data-filter="All"]');
      const again = await p.locator('[data-open-btn]').evaluateAll((els) => els.map((el) => el.dataset.openBtn));
      await p.context().close();
      assert.deepEqual(again, ids, 'the order holds still during a visit');
      return ids;
    };
    const committee = await order('07023');
    const firstOther = committee.findIndex((id) => !id.includes('committee'));
    assert.equal(firstOther, 6, 'all 6 committee posts come first');
    assert.ok(!committee.slice(firstOther).some((id) => id.includes('committee')));
    const STORY = ['asap-personal-story', 'asap-caregiver-voice'];
    assert.ok(STORY.includes(committee[6]), 'a story post sits right behind the committee posts');

    const visits = [await order(null), await order(null), await order(null), await order(null)];
    // The page is 3 cards across here, so the first 2 rows are the first 6 cards.
    for (const visit of visits) assert.ok(visit.slice(0, 6).some((id) => STORY.includes(id)), 'a story post is in the first 2 rows');
    // On a phone the cards are 1 across, so a story post is one of the first 2.
    const phone = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
    await phone.goto(BASE);
    await phone.waitForSelector('.post-card');
    const phoneIds = await phone.locator('[data-open-btn]').evaluateAll((els) => els.map((el) => el.dataset.openBtn));
    assert.ok(phoneIds.slice(0, 2).some((id) => STORY.includes(id)), 'a story post is in the first 2 cards on a phone');
    await phone.context().close();
    assert.ok(new Set(visits.map((v) => v.join())).size > 1, 'different visits get different orders');
    assert.ok(new Set(visits.map((v) => v[0])).size > 1 || new Set(visits.map((v) => v[1])).size > 1, 'the top spots change');
  });

  await step('a link to a limited post does not open for a district that does not qualify', async () => {
    const p = await (await browser.newContext()).newPage();
    await p.goto(`${BASE}/?zip=07001#post=asap-committee-poll`);
    await p.waitForSelector('.members');
    await p.waitForTimeout(300);
    assert.equal(await p.locator('.steps').count(), 0);
    await p.context().close();
  });

  await step('a link with ?zip= and #post= opens ready to go', async () => {
    const fresh = await (await browser.newContext()).newPage();
    await fresh.goto(`${BASE}/?zip=99501#post=asap-thank-cosponsor`);
    await fresh.waitForSelector('.steps');
    assert.match(await fresh.textContent('.preview__text'), /@\w+/);
    await fresh.context().close();
  });

  await step('a quote post opens X with the quoted post, and a post made for X alone offers only X', async () => {
    // Alaska: Rep. Begich. The post that quotes the AIM video is a quote post on X.
    const q = await (await browser.newContext()).newPage();
    await q.goto(`${BASE}/?zip=99501#post=asap-science-forward`);
    await q.waitForSelector('.steps');
    assert.equal(await q.locator('#platforms [data-platform]').count(), 5, 'every platform is offered');
    assert.match(await q.textContent('.preview__text'), /^I join @joannepikedrph .* calling on @repnickbegich to ask leadership to help get ASAP/);
    assert.match(await q.textContent('#preview-quote'), /Quotes a post from @ALZIMPACT/);
    assert.equal(await q.locator('.preview__image').count(), 0, 'the quoted post takes the place of the graphic');
    const meta = (await q.textContent('.preview__meta')).trim();
    assert.match(meta, /^\d+ of 280 characters, counting the quoted post$/);
    assert.ok(Number(meta.split(' ')[0]) <= 280);
    const link = new URL(await q.getAttribute('[data-action="open"]', 'href'));
    assert.equal(link.searchParams.get('url'), 'https://x.com/ALZIMPACT/status/2128506612633489701');
    assert.match(link.searchParams.get('text'), /@repnickbegich/);
    assert.ok(!link.searchParams.get('text').includes('x.com'), 'the address is sent on its own');
    assert.match(await q.textContent('#modal-how'), /Check the quoted post/);
    assert.equal(await q.locator('#modal-how [data-action="copy-image"], #modal-how [data-action="download-image"]').count(), 0, 'no picture steps on X');
    // Everywhere else it is an ordinary post with its graphic and no quoted post.
    await q.click('#tab-facebook');
    assert.equal(await q.locator('#preview-quote').count(), 0);
    assert.equal(await q.locator('.preview__image').count(), 1);
    assert.match(await q.textContent('.preview__text'), /^I.m a proud #ENDALZ advocate/);
    assert.ok(await q.locator('#modal-how [data-action="download-image"]').count() > 0);
    await q.click('#tab-bluesky');
    assert.ok(!(await q.getAttribute('[data-action="open"]', 'href')).includes('ALZIMPACT'), 'Bluesky does not quote');
    assert.doesNotMatch(await q.textContent('.preview__text'), /joannepikedrph/);
    await q.context().close();

    // The post that quotes a fellow advocate is written for X alone.
    const only = await (await browser.newContext()).newPage();
    await only.goto(`${BASE}/?zip=99501#post=asap-join-dalma`);
    await only.waitForSelector('.steps');
    assert.deepEqual(await only.locator('#platforms [data-platform]').evaluateAll((els) => els.map((el) => el.dataset.platform)), ['x']);
    assert.match(await only.textContent('.preview__text'), /@dalma_riquelme in calling on @repnickbegich to ask leadership to help get ASAP across the finish line/);
    assert.match(await only.textContent('#preview-quote'), /Quotes a post from @dalma_riquelme/);
    assert.equal(new URL(await only.getAttribute('[data-action="open"]', 'href')).searchParams.get('url'), 'https://x.com/dalma_riquelme/status/2127865938481414463');
    // The library card says what it is before the advocate opens it.
    const card = only.locator('.post-card[data-open="asap-join-dalma"]');
    assert.match(await card.textContent(), /X only/);
    assert.match(await card.locator('.post-card__media').textContent(), /Quote post on X/);
    // Once shared, no other platform is offered for it.
    await only.evaluate(() => document.querySelector('[data-action="open"]').addEventListener('click', (e) => e.preventDefault()));
    await only.click('[data-action="open"]');
    await only.click('[data-action="confirm"]');
    await only.waitForSelector('.cheer');
    assert.equal(await only.locator('.cheer [data-platform]').count(), 0);
    await only.context().close();
  });

  await step('without a shared counter the tool still works, with honest wording', async () => {
    const solo = await (await browser.newContext()).newPage();
    await solo.route('**/api/counter', (route) => route.fulfill({ status: 404, body: 'Not found' }));
    await solo.goto(`${BASE}/?zip=99501#post=asap-thank-cosponsor`);
    await solo.waitForSelector('.steps');
    await solo.click('[data-platform="facebook"]');
    await solo.click('.steps [data-action="copy-text"]');
    await solo.click('[data-action="confirm"]');
    await solo.waitForSelector('.cheer');
    await solo.click('#modal-close');
    assert.match(await solo.textContent('[data-chip="asap-thank-cosponsor"]'), /You shared this/);
    await solo.context().close();
  });

  await step('no errors in the browser console', async () => {
    assert.deepEqual(errors, []);
  });
} finally {
  await browser.close();
  server.kill();
  await rm(tmp, { recursive: true, force: true });
}

process.exit(failed ? 1 : 0);
