// What each platform can do, the link that opens it, and the step-by-step
// instructions an advocate sees. Pure functions only (no page access).
//
// What is and is not possible, as of late 2026:
//   X          A link can open a new post with the text already written.
//   LinkedIn   A link can open a new post with the text already written.
//              (LinkedIn does not document this link, so a copy button is kept as a backup.)
//   Facebook   Does not allow any website to fill in post text. Copy and paste only.
//   Instagram  Posts can only be started inside Instagram. Copy and paste only.
//   Bluesky    A link can open a new post with the text already written.
//              We have no Bluesky accounts on file for members of Congress, so the
//              member's name is filled in and the advocate turns it into a tag.
//   Images     No platform lets a website attach an image to someone's post.
//              On a computer we copy the image so it can be pasted in; everywhere
//              a download button is offered.

import { fullTitle } from './members.js';

export const PLATFORM_ORDER = ['x', 'facebook', 'linkedin', 'instagram', 'bluesky'];

export const PLATFORMS = {
  x: {
    name: 'X',
    clickToPost: true,
    needsImage: false,
    summary: 'X lets us write the post for you. One click opens it with your members already tagged.',
  },
  facebook: {
    name: 'Facebook',
    clickToPost: false,
    needsImage: false,
    summary: 'Facebook does not let other websites fill in a post, so we copy it to your clipboard for you to paste.',
  },
  linkedin: {
    name: 'LinkedIn',
    clickToPost: true,
    needsImage: false,
    summary: 'LinkedIn lets us write the post for you. One click opens it, ready for you to tag and post.',
  },
  instagram: {
    name: 'Instagram',
    clickToPost: false,
    needsImage: false, // a post with no graphic uses the advocate's own photo
    summary: 'Instagram posts start inside Instagram, so we copy your caption to your clipboard and give you the image.',
  },
  bluesky: {
    name: 'Bluesky',
    clickToPost: true,
    needsImage: false,
    summary: 'Bluesky lets us write the post for you. One click opens it, ready for you to tag and post.',
  },
};

/**
 * The link behind the "Open ..." button.
 * quote (X only): the address of an X post. X adds it to the end of the post
 * and shows that post underneath as a quote.
 */
export function shareUrl(platform, text, quote) {
  // encodeURIComponent leaves a few characters alone that can still confuse a link.
  const encode = (value) => encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  const encoded = encode(text);
  if (platform === 'x') return `https://x.com/intent/post?text=${encoded}${quote ? `&url=${encode(quote)}` : ''}`;
  if (platform === 'linkedin') return `https://www.linkedin.com/feed/?shareActive=true&text=${encoded}`;
  if (platform === 'facebook') return 'https://www.facebook.com/';
  if (platform === 'instagram') return 'https://www.instagram.com/';
  if (platform === 'bluesky') return `https://bsky.app/intent/compose?text=${encoded}`;
  throw new Error(`Unknown platform: ${platform}`);
}

export function esc(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function keys(pasteKeys) {
  return pasteKeys.map((k) => `<kbd>${esc(k)}</kbd>`).join(' + ');
}

function nameList(members) {
  const names = members.map((m) => esc(fullTitle(m)));
  if (names.length <= 1) return names.join('');
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function link(href, label) {
  return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
}

/** The per-member helper list shown in the Facebook, LinkedIn and Bluesky tagging step. */
function tagHelper(members, platform) {
  const items = members.map((m) => {
    const who = `<strong>${esc(fullTitle(m))}</strong>`;
    if (platform === 'facebook') {
      return m.fb
        ? `<li>${who}: pick the Page at ${link(`https://www.facebook.com/${m.fb}`, `facebook.com/${m.fb}`)}</li>`
        : `<li>${who}: we do not have an official Facebook Page on file. Leave the name as plain text.</li>`;
    }
    if (platform === 'bluesky') {
      return m.bsky
        ? `<li>${who}: pick the account ${link(`https://bsky.app/profile/${m.bsky}`, `@${m.bsky}`)}</li>`
        : `<li>${who}: pick the account that shows their current office.</li>`;
    }
    return m.li
      ? `<li>${who}: pick the profile at ${link(m.li, m.li.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, ''))}</li>`
      : `<li>${who}: pick the profile that shows their current office.</li>`;
  });
  return `<ul class="tag-helper">${items.join('')}</ul>`;
}

/** A sentence about members whose handle we do not have for this platform. */
function missingHandleNote(members, field, platformName) {
  const missing = members.filter((m) => !m[field]);
  if (!missing.length) return '';
  return ` We do not have ${esc(platformName)} ${missing.length === 1 ? 'a handle' : 'handles'} on file for ${nameList(missing)}, so ${missing.length === 1 ? 'that name appears' : 'those names appear'} as plain text.`;
}

const ACTIONS = {
  copyImage: { action: 'copy-image', label: 'Copy image' },
  downloadImage: { action: 'download-image', label: 'Download image' },
  copyText: { action: 'copy-text', label: 'Copy post text' },
  copyCaption: { action: 'copy-text', label: 'Copy caption' },
  confirm: { action: 'confirm', label: 'I posted it!' },
};

function openAction(platform) {
  const labels = {
    x: 'Open X with my post',
    linkedin: 'Open LinkedIn with my post',
    facebook: 'Open Facebook',
    instagram: 'Open Instagram',
    bluesky: 'Open Bluesky with my post',
  };
  return { action: 'open', label: labels[platform] };
}

function imageStep({ phone, canCopyImage, tap }) {
  if (phone) {
    return {
      title: 'Save the image to your phone',
      html: `Touch and hold the image shown with your post, then tap <strong>Save to Photos</strong> (iPhone) or <strong>Download image</strong> (Android). You can also ${tap.toLowerCase()} the button below.`,
      actions: [ACTIONS.downloadImage],
    };
  }
  if (canCopyImage) {
    return {
      title: 'Copy the image',
      html: 'Click the button below. The image is copied to your clipboard, ready to paste into your post. Prefer a file? Use the download button and the image saves to your Downloads folder.',
      actions: [ACTIONS.copyImage, { ...ACTIONS.downloadImage, secondary: true }],
    };
  }
  return {
    title: 'Download the image',
    html: 'Click the button below. The image saves to your Downloads folder.',
    actions: [ACTIONS.downloadImage],
  };
}

/**
 * For posts that come with no graphic: invite the advocate to add a photo of
 * their own. `where` says where the picture button is on that platform.
 */
function ownPhotoStep({ phone, tap }, where) {
  return {
    title: 'Add a photo of your own',
    html: `This post has no graphic, so make it yours. ${tap} ${where}, then choose a photo of you or your family${phone ? ' from your phone' : ' from your computer'}. No photo handy? You can post without one.`,
  };
}

function confirmStep({ phone, tap }) {
  return {
    title: 'Come back and celebrate',
    html: `Once your post is live, return to this ${phone ? 'page' : 'tab'} and ${tap.toLowerCase()} the button below. Your post gets added to the count for everyone to see.`,
    actions: [ACTIONS.confirm],
    final: true,
  };
}

/**
 * The numbered steps for one platform.
 *
 * ctx:
 *   platform      "x" | "facebook" | "linkedin" | "instagram" | "bluesky"
 *   device        "computer" | "phone"
 *   hasImage      the post comes with an image
 *   canCopyImage  this browser can copy an image to the clipboard
 *   members       the members being tagged
 *   pasteKeys     ["Ctrl", "V"] or ["Command (⌘)", "V"]
 *   quote         (X only) "@account" when the post quotes a post from that
 *                 account. The quoted post takes the place of a picture.
 *
 * Returns { available, reason?, steps: [{ title, html, actions?, final? }] }
 */
export function buildSteps(ctx) {
  const { platform, device, hasImage, members } = ctx;
  const phone = device === 'phone';
  const canCopyImage = !phone && ctx.canCopyImage;
  const tap = phone ? 'Tap' : 'Click';
  const paste = keys(ctx.pasteKeys || ['Ctrl', 'V']);
  const shared = { phone, canCopyImage, tap };
  const steps = [];

  if (platform === 'x' && ctx.quote) {
    const who = esc(ctx.quote);
    steps.push({
      title: 'Open X with your post already written',
      html: `${tap} the button below. X opens ${phone ? '' : 'in a new tab '}with your post filled in, including the tags for ${nameList(members)}, and the post from ${who} that you are quoting. If X asks you to log in, log in and your post will be waiting.`,
      actions: [openAction('x')],
    });
    steps.push({
      title: 'Check the quoted post',
      html: `The post from ${who} shows under your words. On some phones you see a link at the end of your post instead. Leave the link where it is: X turns it into the quoted post when you post. A quote post needs no picture.`,
    });
    steps.push({
      title: 'Check the tags and post',
      html: `Each tag starts with @ and shows in blue.${missingHandleNote(members, 'x', 'X')} When it looks right, ${tap.toLowerCase()} <strong>Post</strong>.`,
    });
  }

  if (platform === 'x' && !ctx.quote) {
    if (hasImage) steps.push(imageStep(shared));
    steps.push({
      title: 'Open X with your post already written',
      html: `${tap} the button below. X opens ${phone ? '' : 'in a new tab '}with your post filled in, including the tags for ${nameList(members)}. If X asks you to log in, log in and your post will be waiting.`,
      actions: [openAction('x')],
    });
    if (hasImage) {
      steps.push({
        title: 'Add the image',
        html: phone
          ? 'Tap the <strong>picture icon</strong> at the bottom of the post screen, then choose the image you just saved.'
          : canCopyImage
            ? `In the X tab, click once inside your post text, then press ${paste} on your keyboard. The image appears under your text. If you downloaded the image instead, click the <strong>picture icon</strong> under the text and choose it from your Downloads folder.`
            : 'In the X tab, click the <strong>picture icon</strong> under your post text, then choose the image from your Downloads folder.',
      });
    }
    if (!hasImage) steps.push(ownPhotoStep(shared, phone ? 'the <strong>picture icon</strong> at the bottom of the post screen' : 'the <strong>picture icon</strong> under your post text'));
    steps.push({
      title: 'Check the tags and post',
      html: `Each tag starts with @ and shows in blue.${missingHandleNote(members, 'x', 'X')} When it looks right, ${tap.toLowerCase()} <strong>Post</strong>.`,
    });
  }

  if (platform === 'facebook') {
    steps.push({
      title: 'Copy your post',
      html: `${tap} the button below. Your full post is copied to your clipboard, ready to paste into Facebook.`,
      actions: [ACTIONS.copyText],
    });
    if (hasImage) steps.push(imageStep({ ...shared, canCopyImage: false }));
    steps.push({
      title: 'Open Facebook',
      html: phone
        ? 'Open the Facebook app on your phone, or tap the button below. Log in if you are asked.'
        : 'Click the button below. Facebook opens in a new tab. Log in if you are asked.',
      actions: [openAction('facebook')],
    });
    steps.push({
      title: 'Paste your post',
      html: phone
        ? 'Tap <strong>What\'s on your mind?</strong> at the top of your feed. Touch and hold inside the empty post, then tap <strong>Paste</strong>.'
        : `Click the box near the top of your feed that says <strong>What's on your mind?</strong> A post window opens. Click inside it and press ${paste} on your keyboard. Your post appears.`,
    });
    steps.push({
      title: 'Tag your members of Congress',
      html: `Facebook only creates a tag when you choose the Page from its own list. For each name below: delete the name from your post, type <strong>@</strong> and start typing the name, then ${tap.toLowerCase()} the matching Page when it appears.${tagHelper(members, 'facebook')}`,
    });
    if (hasImage) {
      steps.push({
        title: 'Add the image',
        html: phone
          ? 'Tap <strong>Photo/video</strong>, then choose the image you just saved.'
          : 'In the post window, click <strong>Photo/video</strong> (the green picture icon), then choose the image from your Downloads folder.',
      });
    }
    if (!hasImage) steps.push(ownPhotoStep(shared, phone ? '<strong>Photo/video</strong>' : '<strong>Photo/video</strong> (the green picture icon) in the post window'));
    steps.push({
      title: 'Make it public and post',
      html: `${phone ? 'Under' : 'Next to'} your name at the top of the post, ${tap.toLowerCase()} the audience button and choose <strong>Public</strong>, so your members' offices can see it. Then ${tap.toLowerCase()} <strong>Post</strong>.`,
    });
  }

  if (platform === 'linkedin') {
    if (hasImage) steps.push(imageStep(shared));
    steps.push({
      title: 'Open LinkedIn with your post already written',
      html: `${tap} the button below. LinkedIn opens ${phone ? '' : 'in a new tab '}with a new post filled in. If LinkedIn asks you to log in, log in first. If the post box opens empty, use <strong>Copy post text</strong> under "Need a hand?" below and paste it in.`,
      actions: [openAction('linkedin')],
    });
    if (hasImage) {
      steps.push({
        title: 'Add the image',
        html: phone
          ? 'Tap the <strong>picture icon</strong> on the post screen, then choose the image you just saved.'
          : canCopyImage
            ? `Click once inside your post text, then press ${paste} on your keyboard. The image attaches to your post. If you downloaded the image instead, click the <strong>picture icon</strong> at the bottom of the post window and choose it from your Downloads folder.`
            : 'Click the <strong>picture icon</strong> at the bottom of the post window, then choose the image from your Downloads folder.',
      });
    }
    steps.push({
      title: 'Tag your members of Congress',
      html: `LinkedIn only creates a tag when you choose the person from its own list. For each name below: delete the name from your post, type <strong>@</strong> and start typing the name, then ${tap.toLowerCase()} the right profile when it appears.${tagHelper(members, 'linkedin')}Not every member of Congress is on LinkedIn. If someone does not appear in the list, type their name back in as plain text.`,
    });
    if (!hasImage) steps.push(ownPhotoStep(shared, phone ? 'the <strong>picture icon</strong> on the post screen' : 'the <strong>picture icon</strong> at the bottom of the post window'));
    steps.push({
      title: 'Post',
      html: `${tap} the <strong>Post</strong> button.`,
    });
  }

  if (platform === 'instagram') {
    if (hasImage) steps.push(imageStep({ ...shared, canCopyImage: false }));
    steps.push({
      title: 'Copy your caption',
      html: `${tap} the button below. Your caption is copied to your clipboard, with the Instagram tags for your members already in it.${missingHandleNote(members, 'ig', 'Instagram')}`,
      actions: [ACTIONS.copyCaption],
    });
    steps.push({
      title: 'Open Instagram and start a new post',
      html: phone
        ? 'Open the Instagram app, or tap the button below. Tap the <strong>plus sign (+)</strong>, then choose <strong>Post</strong>.'
        : 'Click the button below. Instagram opens in a new tab. Log in if you are asked. In the menu on the left, click <strong>Create</strong> (the plus sign), then <strong>Post</strong>.',
      actions: [openAction('instagram')],
    });
    steps.push(hasImage
      ? {
        title: 'Choose the image',
        html: phone
          ? 'Tap the image you just saved. It is the newest picture in your photos. Tap <strong>Next</strong> until you reach the screen with the caption box.'
          : 'Click <strong>Select from computer</strong> and choose the image from your Downloads folder. Click <strong>Next</strong> in the top right corner until you see the box that says <strong>Write a caption</strong>.',
      }
      : {
        title: 'Choose a photo of your own',
        html: phone
          ? 'This post has no graphic, and every Instagram post needs a picture, so make it yours. Tap a photo of you or your family, then tap <strong>Next</strong> until you reach the screen with the caption box.'
          : 'This post has no graphic, and every Instagram post needs a picture, so make it yours. Click <strong>Select from computer</strong> and choose a photo of you or your family. Click <strong>Next</strong> in the top right corner until you see the box that says <strong>Write a caption</strong>.',
      });
    steps.push({
      title: 'Paste your caption',
      html: phone
        ? 'Touch and hold inside the caption box, then tap <strong>Paste</strong>.'
        : `Click inside <strong>Write a caption</strong> and press ${paste} on your keyboard.`,
    });
    steps.push({
      title: 'Share',
      html: `${tap} <strong>Share</strong>${phone ? '' : ' in the top right corner'}.`,
    });
  }

  if (platform === 'bluesky') {
    if (hasImage) steps.push(imageStep(shared));
    steps.push({
      title: 'Open Bluesky with your post already written',
      html: `${tap} the button below. Bluesky opens ${phone ? '' : 'in a new tab '}with a new post filled in. If Bluesky asks you to sign in, sign in first. If the post box opens empty, use <strong>Copy post text</strong> under "Need a hand?" below and paste it in.`,
      actions: [openAction('bluesky')],
    });
    if (hasImage) {
      steps.push({
        title: 'Add the image',
        html: phone
          ? 'Tap the <strong>picture icon</strong> at the bottom of the post screen, then choose the image you just saved.'
          : canCopyImage
            ? `In the Bluesky tab, click once inside your post text, then press ${paste} on your keyboard. The image appears under your text. If you downloaded the image instead, click the <strong>picture icon</strong> under the text and choose it from your Downloads folder.`
            : 'In the Bluesky tab, click the <strong>picture icon</strong> under your post text, then choose the image from your Downloads folder.',
      });
    }
    steps.push({
      title: 'Tag your members of Congress',
      html: `Bluesky only creates a tag when you choose the account from its own list. For each name below: delete the name from your post, type <strong>@</strong> and start typing the name, then ${tap.toLowerCase()} the right account when it appears.${tagHelper(members, 'bluesky')}Not every member of Congress is on Bluesky. If someone does not appear in the list, type their name back in as plain text.`,
    });
    if (!hasImage) steps.push(ownPhotoStep(shared, phone ? 'the <strong>picture icon</strong> at the bottom of the post screen' : 'the <strong>picture icon</strong> under your post text'));
    steps.push({
      title: 'Post',
      html: `${tap} the <strong>Post</strong> button.`,
    });
  }

  steps.push(confirmStep(shared));
  return { available: true, steps };
}
