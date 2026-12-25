const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { after, before, test } = require('node:test');
const { chromium } = require('playwright-core');

const PROJECT_ROOT = path.join(__dirname, '..');
const FIXTURES_DIR = path.join(__dirname, 'fixtures', 'redesigned-x');

const RUNTIME_SCRIPTS = [
  'src/shared/storage.js',
  'src/shared/settings.js',
  'src/shared/followers.js',
  'src/shared/usernames.js',
  'src/shared/x-platform.js',
  'src/content/shared.js',
  'src/content/dom.js'
];

const FULL_CONTENT_SCRIPTS = [
  'src/shared/storage.js',
  'src/shared/settings.js',
  'src/shared/followers.js',
  'src/shared/normalization.js',
  'src/shared/usernames.js',
  'src/shared/identity.js',
  'src/shared/ad-block-history.js',
  'src/shared/x-platform.js',
  'src/shared/follower-candidates.js',
  'src/shared/username-lists.js',
  'src/content/shared.js',
  'src/shared/blocklist.js',
  'src/shared/follower-scan-session.js',
  'src/shared/follower-scan-controller.js',
  'src/content/x-client-transaction.js',
  'src/content/features.js',
  'src/content/api.js',
  'src/content/dom.js',
  'src/content/main.js'
];

let browser;

function readFixture(name) {
  return fs.readFileSync(path.join(FIXTURES_DIR, name), 'utf8');
}

function buildFixturePageHtml({ includeOverlays = true, includeTemplates = false } = {}) {
  const feed = [
    readFixture('fixture-tweet-normal.html'),
    readFixture('fixture-tweet-quote.html'),
    readFixture('fixture-tweet-repost.html')
  ].join('\n');
  const sidebar = [
    readFixture('fixture-trend-item.html'),
    readFixture('fixture-user-cell-follow.html'),
    readFixture('fixture-user-cell-following.html')
  ].join('\n');
  const profile = readFixture('fixture-profile-header.html');
  const overlays = includeOverlays
    ? `${readFixture('fixture-profile-menu.html')}\n${readFixture('fixture-block-dialog.html')}`
    : '';
  const templates = includeTemplates
    ? `<template id="block-dialog-template">${readFixture('fixture-block-dialog.html')}</template>`
    : '';

  return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Captured redesigned X DOM</title></head>
<body>
  <main id="feed">${feed}</main>
  <aside id="sidebar">${sidebar}</aside>
  <section id="profile">${profile}</section>
  <div id="overlays">${overlays}</div>
  ${templates}
</body>
</html>`;
}

async function loadScripts(page, files) {
  for (const file of files) {
    await page.addScriptTag({ path: path.join(PROJECT_ROOT, file) });
  }
}

async function newFixturePage() {
  const page = await browser.newPage();
  await page.route(/^https?:\/\//, (route) => route.abort());
  return page;
}

const CLASSIC_FIXTURE_HTML = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>Captured classic X DOM</title>
<style>
  #profile-actions-row {
    align-items: flex-end;
    display: flex;
    height: 48px;
  }
  #profile-actions-row > button:not([data-easy-tweetblock-button]) {
    background: transparent;
    border: 1px solid rgb(83, 100, 113);
    border-radius: 9999px;
    box-sizing: border-box;
    color: rgb(239, 243, 244);
    height: 36px;
    margin: 0 8px 12px 0;
    min-width: 36px;
    padding: 0;
    width: 36px;
  }
</style>
</head>
<body>
  <main id="feed">
    <article data-testid="tweet" role="article" tabindex="0">
      <div class="css-g5y9jx r-eqz5dr r-16y2uox r-1wbh5a2">
        <div class="css-g5y9jx r-18u37iz r-136ojw6">
          <div class="css-g5y9jx r-18kxxzh r-1wron08 r-onrtq4 r-1h0z5md">
            <div data-testid="UserAvatar-Container-binas1976">
              <img alt="" src="data:,">
            </div>
          </div>
          <div class="css-g5y9jx r-1iusvr4 r-16y2uox r-1777fci r-kzbkwu">
            <div class="css-g5y9jx r-zl2h9q">
              <div class="css-g5y9jx r-k4xj1c r-18u37iz r-1wtj0ep">
                <div class="css-g5y9jx r-1d09ksm r-18u37iz r-1wbh5a2">
                  <div class="css-g5y9jx r-1wbh5a2 r-dnmrzs r-1ny4l3l r-1awozwy r-18u37iz" id="id__1" data-testid="User-Name">
                    <div class="css-g5y9jx r-1awozwy r-18u37iz r-1wbh5a2 r-dnmrzs">
                      <div class="css-g5y9jx r-1wbh5a2 r-dnmrzs">
                        <a href="/binas1976" role="link" class="css-g5y9jx r-1wbh5a2 r-dnmrzs r-1ny4l3l r-1loqt21">
                          <div class="css-146c3p1 r-bcqeeo r-1ttztb7 r-qvutc0 r-37j5jr">
                            <span class="display-name css-1jxf684">Петро Бінас</span>
                          </div>
                        </a>
                      </div>
                      <div class="css-g5y9jx r-1wbh5a2 r-dnmrzs">
                        <a href="/binas1976" role="link" class="css-g5y9jx r-1wbh5a2 r-dnmrzs r-1ny4l3l r-1loqt21">
                          <div class="css-146c3p1 r-bcqeeo r-1ttztb7 r-qvutc0 r-37j5jr">
                            <span class="css-1jxf684">@binas1976</span>
                          </div>
                        </a>
                      </div>
                    </div>
                    <div class="css-g5y9jx r-1awozwy r-18u37iz r-1wbh5a2">
                      <div class="css-g5y9jx">
                        <a href="/binas1976/status/2134172346256630128" role="link" class="css-g5y9jx">
                          <time datetime="2026-12-24T18:00:00.000Z">20h</time>
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
                <div class="css-g5y9jx">
                  <div class="css-g5y9jx r-18u37iz r-1h0z5md">
                    <button data-testid="caret" aria-label="More" type="button" class="css-g5y9jx r-1777fci">
                      <div><svg viewBox="0 0 24 24" aria-hidden="true"></svg></div>
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <div class="css-g5y9jx r-18u37iz">
              <div class="css-g5y9jx r-1iusvr4 r-16y2uox r-1777fci r-kzbkwu">
                <div data-testid="tweetText" id="id__1-text" class="css-146c3p1 r-37j5jr">
                  <span class="css-1jxf684">Доброго ранку всім хто вдома</span>
                </div>
              </div>
            </div>
            <div class="css-g5y9jx r-9aw3ui r-1s2bzr4">
              <div role="group" aria-label="4 replies, 6 reposts, 126 likes, 1 bookmark" class="css-g5y9jx">
                <div class="css-g5y9jx r-18u37iz r-1h0z5md">
                  <button data-testid="reply" aria-label="4 Replies. Reply" type="button" class="css-g5y9jx"></button>
                </div>
                <div class="css-g5y9jx r-18u37iz r-1h0z5md">
                  <button data-testid="retweet" aria-label="6 reposts. Repost" type="button" class="css-g5y9jx"></button>
                </div>
                <div class="css-g5y9jx r-18u37iz r-1h0z5md">
                  <button data-testid="like" aria-label="126 Likes. Like" type="button" class="css-g5y9jx"></button>
                </div>
                <div class="css-g5y9jx r-1wron08">
                  <button aria-label="Grok actions" type="button" class="css-g5y9jx"></button>
                </div>
                <div class="css-g5y9jx r-18u37iz r-1h0z5md r-1wron08">
                  <button data-testid="bookmark" aria-label="Bookmark" type="button" class="css-g5y9jx"></button>
                </div>
                <div class="css-g5y9jx">
                  <button aria-label="Share post" type="button" class="css-g5y9jx"></button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  </main>
  <aside id="sidebar">
    <div id="trend" role="link" data-href="/search?q=space"></div>
  </aside>
  <section id="profile">
    <div class="css-g5y9jx r-1awozwy r-6koalj r-18u37iz r-1wtj0ep" id="profile-actions-row">
      <button data-testid="userActions" aria-label="More" type="button" class="css-g5y9jx">More</button>
      <button data-testid="sendDM" aria-label="Message" type="button" class="css-g5y9jx">Message</button>
      <button type="button" class="css-g5y9jx">Follow</button>
    </div>
  </section>
  <div id="overlays">
    <div id="classic-menu" role="menu" hidden>
      <div role="menuitem" data-testid="block" class="css-g5y9jx">Block @binas1976</div>
    </div>
  </div>
</body>
</html>`;

async function populateClassicUserCells(page) {
  await page.evaluate(() => {
    const sidebar = document.querySelector('#sidebar');

    function createCell(screenName, actionTestId, actionLabel, actionText) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.setAttribute('data-testid', 'UserCell');
      cell.className = 'css-g5y9jx r-1mmae3n r-3pj75a';

      const row = document.createElement('div');
      row.className = 'css-g5y9jx r-18u37iz r-136ojw6';

      const avatarColumn = document.createElement('div');
      avatarColumn.className = 'css-g5y9jx r-18kxxzh r-1wron08 r-onrtq4 r-1h0z5md';
      const avatarContainer = document.createElement('div');
      avatarContainer.setAttribute('data-testid', `UserAvatar-Container-${screenName}`);
      const avatarImage = document.createElement('img');
      avatarImage.alt = '';
      avatarImage.src = 'data:,';
      avatarContainer.appendChild(avatarImage);
      avatarColumn.appendChild(avatarContainer);

      const body = document.createElement('div');
      body.className = 'css-g5y9jx r-1iusvr4 r-16y2uox';
      const topRow = document.createElement('div');
      topRow.className = 'css-g5y9jx r-1awozwy r-18u37iz r-1wtj0ep';
      const names = document.createElement('div');
      names.className = 'css-g5y9jx r-1wbh5a2 r-dnmrzs';
      const profileLink = document.createElement('a');
      profileLink.href = `/${screenName}`;
      profileLink.textContent = `@${screenName}`;
      names.appendChild(profileLink);

      const followWrapper = document.createElement('div');
      followWrapper.className = 'css-g5y9jx r-1cwvpvk';
      followWrapper.style.minWidth = '0px';
      const followButton = document.createElement('button');
      followButton.type = 'button';
      followButton.setAttribute('data-testid', actionTestId);
      followButton.setAttribute('aria-label', actionLabel);
      followButton.textContent = actionText;
      followWrapper.appendChild(followButton);

      const meta = document.createElement('div');
      meta.textContent = '';
      topRow.append(names, followWrapper, meta);
      body.appendChild(topRow);
      row.append(avatarColumn, body);
      cell.appendChild(row);
      sidebar.appendChild(cell);
    }

    createCell('NASAHubble', '12345-follow', 'Follow @NASAHubble', 'Follow');
    createCell('NASA', '67890-follow', 'Follow @NASA', 'Follow');
  });
}

async function newClassicFixturePage(contentScripts) {
  const page = await browser.newPage();
  const pageUrl = 'https://x.com/NASAKennedy';

  await page.route(/^https?:\/\//, (route) => {
    if (route.request().url() === pageUrl && route.request().isNavigationRequest()) {
      return route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: CLASSIC_FIXTURE_HTML
      });
    }

    return route.abort();
  });
  await page.goto(pageUrl, { waitUntil: 'domcontentloaded' });
  await populateClassicUserCells(page);

  if (contentScripts) {
    await loadScripts(page, contentScripts);
  }

  return page;
}

async function insertMessageDecoy(page) {
  await page.evaluate(() => {
    const cell = document.querySelector('#sidebar div[role="link"][data-href="/NASAHubble"]');
    const followWrapper = cell.querySelector('span.inline-grid');
    const actionRow = followWrapper.parentElement;
    const decoy = document.createElement('div');
    decoy.id = 'decoy-message-wrapper';
    decoy.className = 'min-w-0 flex-1';
    const messageButton = document.createElement('button');
    messageButton.type = 'button';
    messageButton.setAttribute('data-slot', 'xds-button');
    messageButton.setAttribute('aria-label', 'Message @NASAHubble');
    messageButton.textContent = 'Message';
    decoy.appendChild(messageButton);
    actionRow.insertBefore(decoy, followWrapper);
  });
}

before(async () => {
  browser = await chromium.launch({ headless: true });
});

after(async () => {
  await browser?.close();
});

test('browser: production selectors and DOM helpers work on captured redesigned X markup', { timeout: 30000 }, async () => {
  const page = await newFixturePage();

  try {
    await page.setContent(buildFixturePageHtml());
    await loadScripts(page, RUNTIME_SCRIPTS);
    await insertMessageDecoy(page);

    const result = await page.evaluate(() => {
      const ns = globalThis.EasyTweetBlockContent;
      const {
        SELECTORS,
        collectTweets,
        collectUserCells,
        findUserCellActionButton,
        isAdTweet,
        queryOwnTweetElement,
        readScreenNameFromTweet
      } = ns;

      const feed = document.querySelector('#feed');
      const tweets = collectTweets(feed);
      const tweetInfo = tweets.map((tweet) => ({
        screenName: readScreenNameFromTweet(tweet),
        caretCount: tweet.querySelectorAll(SELECTORS.caretButton).length,
        ownCaretLabel: queryOwnTweetElement(tweet, SELECTORS.caretButton)?.getAttribute('aria-label') || null,
        actionBarCount: tweet.querySelectorAll(SELECTORS.actionBar).length,
        grokCount: tweet.querySelectorAll(SELECTORS.grokButton).length,
        replyCount: tweet.querySelectorAll(SELECTORS.replyAction).length,
        hasTweetText: Boolean(queryOwnTweetElement(tweet, SELECTORS.tweetText)),
        profileHref: queryOwnTweetElement(tweet, SELECTORS.profileLink)?.getAttribute('href') || null,
        permalinkHref: queryOwnTweetElement(tweet, SELECTORS.permalink)?.getAttribute('href') || null,
        avatarAlt: queryOwnTweetElement(tweet, SELECTORS.avatarContainer)?.getAttribute('alt') || null,
        nestedArticles: tweet.querySelectorAll('article').length
      }));

      const quoteOuter = tweets.find((tweet) => (readScreenNameFromTweet(tweet) || '').toLowerCase() === 'spicey_lemonade');
      const quoteNested = quoteOuter?.querySelector('article') || null;
      const repostWrapper = [...feed.querySelectorAll('article')].find((article) => (
        article.querySelector('article') && /reposted/i.test((article.textContent || '').slice(0, 80))
      ));

      const sidebar = document.querySelector('#sidebar');
      const userCells = collectUserCells(sidebar);
      const userCellInfo = userCells.map((cell) => {
        const actionButton = findUserCellActionButton(cell);
        return {
          dataHref: cell.getAttribute('data-href'),
          screenName: readScreenNameFromTweet(cell),
          matchesUserCell: cell.matches(SELECTORS.userCell),
          actionCount: cell.querySelectorAll(SELECTORS.userCellActionButton).length,
          actionAria: actionButton?.getAttribute('aria-label') || null,
          actionIsFollowButton: actionButton === cell.querySelector('span.inline-grid > button[data-slot="xds-button"]')
        };
      });

      const followCell = document.querySelector('#sidebar div[role="link"][data-href="/NASAHubble"]');
      const decoy = document.querySelector('#decoy-message-wrapper');
      const decoyAction = findUserCellActionButton(followCell);

      const profileMoreButtons = [...document.querySelectorAll(SELECTORS.profileActionsButton)];

      const blockMenuItems = [...document.querySelectorAll(SELECTORS.blockMenuItem)];
      const blockConfirmButtons = [...document.querySelectorAll(SELECTORS.blockConfirmButton)];

      const normalTweetHtml = document.querySelector('#feed article[role="none"]').outerHTML;
      const makeTweetClone = () => {
        const holder = document.createElement('div');
        holder.innerHTML = normalTweetHtml;
        const clone = holder.firstElementChild;
        document.body.appendChild(clone);
        return clone;
      };

      const baselineAd = isAdTweet(makeTweetClone());

      const authorAdTweet = makeTweetClone();
      authorAdTweet.querySelector('[id$="-author"]').textContent = 'Ad';
      const authorAd = isAdTweet(authorAdTweet);

      const bodyAdTweet = makeTweetClone();
      queryOwnTweetElement(bodyAdTweet, SELECTORS.tweetText).textContent = 'Ad';
      const bodyAd = isAdTweet(bodyAdTweet);

      const buttonAdTweet = makeTweetClone();
      const buttonAdCaret = queryOwnTweetElement(buttonAdTweet, SELECTORS.caretButton);
      const adButton = document.createElement('button');
      adButton.innerHTML = '<span>Ad</span>';
      buttonAdCaret.parentElement.insertBefore(adButton, buttonAdCaret);
      const buttonAd = isAdTweet(buttonAdTweet);

      const caretAdTweet = makeTweetClone();
      const caretAdCaret = queryOwnTweetElement(caretAdTweet, SELECTORS.caretButton);
      const innerAdSpan = document.createElement('span');
      innerAdSpan.textContent = 'Ad';
      caretAdCaret.appendChild(innerAdSpan);
      const caretAd = isAdTweet(caretAdTweet);

      const labelAdTweet = makeTweetClone();
      const labelAdCaret = queryOwnTweetElement(labelAdTweet, SELECTORS.caretButton);
      const promotedLabel = document.createElement('span');
      promotedLabel.textContent = 'Promoted';
      labelAdCaret.parentElement.insertBefore(promotedLabel, labelAdCaret);
      const labelAd = isAdTweet(labelAdTweet);

      return {
        tweetScreens: tweetInfo.map((info) => (info.screenName || '').toLowerCase()),
        tweetInfo,
        quoteNestedExists: Boolean(quoteNested),
        repostWrapperExists: Boolean(repostWrapper),
        repostWrapperOwnCaret: repostWrapper ? queryOwnTweetElement(repostWrapper, SELECTORS.caretButton) : 'missing',
        repostWrapperScreenName: repostWrapper ? readScreenNameFromTweet(repostWrapper) : 'missing',
        userCellCount: userCells.length,
        userCellInfo,
        trendMatchesUserCell: document.querySelector('#sidebar div[role="link"][data-href*="/search?"]').matches(SELECTORS.userCell),
        decoyMessageCount: decoy.querySelectorAll('button').length,
        decoyActionAria: decoyAction?.getAttribute('aria-label') || null,
        profileMoreCount: profileMoreButtons.length,
        profileMoreLabel: profileMoreButtons[0]?.getAttribute('aria-label') || null,
        profileMoreInsideHeader: Boolean(profileMoreButtons[0]?.closest('[class*="profile-avatar-size"]')),
        blockMenuItemCount: blockMenuItems.length,
        blockMenuItemText: (blockMenuItems[0]?.textContent || '').trim(),
        blockConfirmCount: blockConfirmButtons.length,
        blockConfirmText: (blockConfirmButtons[0]?.textContent || '').trim(),
        adResults: {
          baseline: baselineAd,
          authorAd,
          bodyAd,
          buttonAd,
          caretAd,
          labelAd
        }
      };
    });

    assert.deepEqual(result.tweetScreens, ['binas1976', 'spicey_lemonade', 'thesupermannx']);
    assert.equal(result.tweetInfo.length, 3);

    for (const info of result.tweetInfo) {
      assert.equal(info.caretCount, 1);
      assert.equal(info.ownCaretLabel, 'More');
      assert.equal(info.actionBarCount, 1);
      assert.equal(info.grokCount, 1);
      assert.equal(info.replyCount, 1);
      assert.equal(info.hasTweetText, true);
      assert.equal(info.profileHref.toLowerCase(), `/${info.screenName}`.toLowerCase());
      assert.match(info.permalinkHref.toLowerCase(), new RegExp(`^/${info.screenName}/status/`));
      assert.equal(info.avatarAlt.toLowerCase(), `@${info.screenName}`.toLowerCase());
    }

    const quoteInfo = result.tweetInfo.find((info) => info.screenName === 'spicey_lemonade');
    const normalInfo = result.tweetInfo.find((info) => info.screenName === 'binas1976');
    assert.equal(normalInfo.nestedArticles, 0);
    assert.equal(quoteInfo.nestedArticles, 1);
    assert.equal(result.quoteNestedExists, true);
    assert.equal(result.repostWrapperExists, true);
    assert.equal(result.repostWrapperOwnCaret, null);
    assert.equal(result.repostWrapperScreenName, null);

    assert.equal(result.userCellCount, 2);
    assert.equal(result.trendMatchesUserCell, false);
    assert.deepEqual(
      result.userCellInfo.map((info) => ({ href: info.dataHref, screenName: info.screenName, actionAria: info.actionAria, actionCount: info.actionCount, matches: info.matchesUserCell, isFollow: info.actionIsFollowButton })),
      [
        { href: '/NASAHubble', screenName: 'NASAHubble', actionAria: 'Follow @NASAHubble', actionCount: 1, matches: true, isFollow: true },
        { href: '/NASA', screenName: 'NASA', actionAria: 'Unfollow @NASA', actionCount: 1, matches: true, isFollow: true }
      ]
    );
    assert.equal(result.decoyMessageCount, 1);
    assert.equal(result.decoyActionAria, 'Follow @NASAHubble');

    assert.equal(result.profileMoreCount, 1);
    assert.equal(result.profileMoreLabel, 'More');
    assert.equal(result.profileMoreInsideHeader, true);
    assert.equal(result.blockMenuItemCount, 1);
    assert.equal(result.blockMenuItemText, 'Block @NASAKennedy');
    assert.equal(result.blockConfirmCount, 1);
    assert.equal(result.blockConfirmText, 'Block');

    assert.deepEqual(result.adResults, {
      baseline: false,
      authorAd: false,
      bodyAd: false,
      buttonAd: false,
      caretAd: false,
      labelAd: true
    });
  } finally {
    await page.close();
  }
});

test('browser: content scripts inject buttons into captured X markup and keep them next to the right controls', { timeout: 30000 }, async () => {
  const page = await newFixturePage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));

  try {
    await page.setContent(buildFixturePageHtml({ includeOverlays: false }));
    await insertMessageDecoy(page);
    await loadScripts(page, FULL_CONTENT_SCRIPTS);
    await page.addStyleTag({ path: path.join(PROJECT_ROOT, 'src/content/main.css') });

    await page.waitForFunction(() => (
      document.querySelectorAll('[data-easy-tweetblock-button]').length >= 8
    ), null, { timeout: 5000 });

    const result = await page.evaluate(() => {
      const ns = globalThis.EasyTweetBlockContent;
      const {
        SELECTORS,
        findUserCellActionButton,
        queryOwnTweetElement,
        readScreenNameFromTweet
      } = ns;

      const tweetButtons = [...document.querySelectorAll('[data-easy-tweetblock-button][data-surface="tweet"]')];
      const tweetButtonsInfo = tweetButtons.map((button) => {
        const article = button.closest('article');
        const nextSibling = button.nextElementSibling;
        return {
          screenName: readScreenNameFromTweet(article),
          nextIsCaret: Boolean(nextSibling?.matches(SELECTORS.caretButton)),
          sameParentAsCaret: nextSibling?.parentElement === button.parentElement,
          insideActionBar: Boolean(button.closest('[role="group"]'))
        };
      });

      const quoteOuter = tweetButtons
        .map((button) => button.closest('article'))
        .find((article) => (readScreenNameFromTweet(article) || '').toLowerCase() === 'spicey_lemonade');
      const quoteNested = quoteOuter?.querySelector('article') || null;

      const repostWrapper = [...document.querySelectorAll('#feed article')].find((article) => (
        article.querySelector('article') && /reposted/i.test((article.textContent || '').slice(0, 80))
      ));
      const repostButton = repostWrapper?.querySelector('[data-easy-tweetblock-button][data-surface="tweet"]') || null;

      const profileButtons = [...document.querySelectorAll('[data-easy-tweetblock-button][data-surface="profile"]')];
      const profileButton = profileButtons[0] || null;
      const profileNext = profileButton?.nextElementSibling || null;

      const userCells = [...document.querySelectorAll('#sidebar div[role="link"][data-href]:not([data-href*="/status/"])')]
        .filter((cell) => cell.querySelector('span.inline-grid > button[data-slot="xds-button"]'));
      const userCellInfo = userCells.map((cell) => {
        const wrapper = cell.querySelector('[data-easy-tweetblock-user-cell-actions]');
        const nativeButton = findUserCellActionButton(cell);
        const nativeRect = nativeButton?.getBoundingClientRect();
        const extensionButtons = [...cell.querySelectorAll('[data-easy-tweetblock-button]')];
        const extensionRects = extensionButtons.map((button) => button.getBoundingClientRect());
        const visibleChildren = [...(wrapper?.children || [])].filter((child) => getComputedStyle(child).display !== 'none');
        return {
          dataHref: cell.getAttribute('data-href'),
          wrapperDisplay: wrapper ? getComputedStyle(wrapper).display : null,
          extensionCount: extensionButtons.length,
          extensionParentIsWrapper: extensionButtons.every((button) => button.parentElement === wrapper),
          nativeParentIsWrapper: nativeButton?.parentElement === wrapper,
          visibleOrder: visibleChildren.map((child) => (
            child.hasAttribute('data-easy-tweetblock-button')
              ? child.dataset.easyTweetblockAction
              : (child.getAttribute('aria-label') || '')
          )),
          nativeLabel: nativeButton?.getAttribute('aria-label') || null,
          nativeWidth: nativeRect ? Math.round(nativeRect.width) : null,
          iconWidths: extensionRects.map((rect) => Math.round(rect.width))
        };
      });

      const decoyWrapper = document.querySelector('#decoy-message-wrapper');
      const followCell = document.querySelector('#sidebar div[role="link"][data-href="/NASAHubble"]');
      const followAction = findUserCellActionButton(followCell);

      return {
        tweetButtonsCount: tweetButtons.length,
        tweetButtonsInfo,
        quoteNestedButtonCount: quoteNested ? quoteNested.querySelectorAll('[data-easy-tweetblock-button]').length : -1,
        repostButtonClosestArticleIsOriginal: Boolean(repostButton && repostButton.closest('article') !== repostWrapper),
        profileButtonCount: profileButtons.length,
        profileButtonNextIsMore: Boolean(profileNext?.matches(SELECTORS.profileActionsButton)),
        profileButtonSameParentAsMore: Boolean(profileNext && profileNext.parentElement === profileButton.parentElement),
        userCellInfo,
        decoyExtensionCount: decoyWrapper.querySelectorAll('[data-easy-tweetblock-button]').length,
        decoyButtonCount: decoyWrapper.querySelectorAll('button').length,
        followActionLabel: followAction?.getAttribute('aria-label') || null
      };
    });

    assert.equal(result.tweetButtonsCount, 3);
    assert.deepEqual(
      result.tweetButtonsInfo.map((info) => ({ screenName: info.screenName, nextIsCaret: info.nextIsCaret, sameParent: info.sameParentAsCaret, inActionBar: info.insideActionBar })),
      [
        { screenName: 'binas1976', nextIsCaret: true, sameParent: true, inActionBar: false },
        { screenName: 'spicey_lemonade', nextIsCaret: true, sameParent: true, inActionBar: false },
        { screenName: 'thesupermannx', nextIsCaret: true, sameParent: true, inActionBar: false }
      ]
    );
    assert.equal(result.quoteNestedButtonCount, 0);
    assert.equal(result.repostButtonClosestArticleIsOriginal, true);

    assert.equal(result.profileButtonCount, 1);
    assert.equal(result.profileButtonNextIsMore, true);
    assert.equal(result.profileButtonSameParentAsMore, true);

    assert.equal(result.userCellInfo.length, 2);
    for (const info of result.userCellInfo) {
      assert.equal(info.wrapperDisplay, 'inline-flex');
      assert.equal(info.extensionCount, 2);
      assert.equal(info.extensionParentIsWrapper, true);
      assert.equal(info.nativeParentIsWrapper, true);
      assert.deepEqual(info.visibleOrder, ['save-to-list', 'block', info.nativeLabel]);
      assert.deepEqual(info.iconWidths, [32, 32]);
    }
    const [followInfo, followingInfo] = result.userCellInfo;
    assert.equal(followInfo.dataHref, '/NASAHubble');
    assert.equal(followInfo.nativeLabel, 'Follow @NASAHubble');
    assert.equal(followingInfo.dataHref, '/NASA');
    assert.equal(followingInfo.nativeLabel, 'Unfollow @NASA');
    assert.equal(followInfo.nativeWidth, followingInfo.nativeWidth);

    assert.equal(result.decoyExtensionCount, 0);
    assert.equal(result.decoyButtonCount, 1);
    assert.equal(result.followActionLabel, 'Follow @NASAHubble');
    assert.deepEqual(pageErrors, []);
  } finally {
    await page.close();
  }
});

test('browser: native block flow clicks the matching block dialog and ignores an unrelated destructive dialog', { timeout: 30000 }, async () => {
  const page = await newFixturePage();

  try {
    const blockDialogHtml = readFixture('fixture-block-dialog.html').replaceAll('@NASAKennedy', '@binas1976');
    const decoyDialogHtml = blockDialogHtml
      .replace('Block @binas1976?', 'Delete post?')
      .replaceAll('@binas1976', 'this user')
      .replace('>Block<', '>Delete<');
    const menuHtml = readFixture('fixture-profile-menu.html');
    const tweetHtml = readFixture('fixture-tweet-normal.html');

    await page.setContent(`<!doctype html>
<html>
<head><meta charset="utf-8"><title>Block flow</title></head>
<body>
  <main id="feed">${tweetHtml}</main>
  <div id="overlays">${menuHtml}</div>
  <template id="block-dialog-template">${blockDialogHtml}</template>
  <template id="decoy-dialog-template">${decoyDialogHtml}</template>
</body>
</html>`);
    await loadScripts(page, FULL_CONTENT_SCRIPTS);

    const result = await page.evaluate(async () => {
      const ns = globalThis.EasyTweetBlockContent;
      const { SELECTORS } = ns;
      const tweet = document.querySelector('#feed article');
      const blockMenuItem = document.querySelector(SELECTORS.blockMenuItem);
      let blockedClicks = 0;
      let decoyClicks = 0;

      blockMenuItem.addEventListener('click', () => {
        const decoyDialog = document.querySelector('#decoy-dialog-template').content.firstElementChild.cloneNode(true);
        const blockDialog = document.querySelector('#block-dialog-template').content.firstElementChild.cloneNode(true);
        document.body.appendChild(decoyDialog);
        document.body.appendChild(blockDialog);
        decoyDialog.querySelector(SELECTORS.blockConfirmButton).addEventListener('click', () => {
          decoyClicks += 1;
        });
        blockDialog.querySelector(SELECTORS.blockConfirmButton).addEventListener('click', () => {
          blockedClicks += 1;
        });
      });

      await ns.runNativeBlockFlow(tweet, document);

      return { blockedClicks, decoyClicks };
    });

    assert.deepEqual(result, { blockedClicks: 1, decoyClicks: 0 });
  } finally {
    await page.close();
  }
});

test('browser: production selectors and DOM helpers work on classic responsive X markup', { timeout: 30000 }, async () => {
  const page = await newClassicFixturePage(RUNTIME_SCRIPTS);

  try {
    const result = await page.evaluate(() => {
      const ns = globalThis.EasyTweetBlockContent;
      const {
        SELECTORS,
        collectTweets,
        collectUserCells,
        findUserCellActionButton,
        isAdTweet,
        queryOwnTweetElement,
        readScreenNameFromTweet
      } = ns;

      const feed = document.querySelector('#feed');
      const tweets = collectTweets(feed);
      const tweet = tweets[0];
      const caretButton = queryOwnTweetElement(tweet, SELECTORS.caretButton);
      const sidebar = document.querySelector('#sidebar');
      const userCells = collectUserCells(sidebar);
      const userCellInfo = userCells.map((cell) => {
        const actionButton = findUserCellActionButton(cell);
        return {
          screenName: readScreenNameFromTweet(cell),
          matchesUserCell: cell.matches(SELECTORS.userCell),
          actionCount: cell.querySelectorAll(SELECTORS.userCellActionButton).length,
          actionAria: actionButton?.getAttribute('aria-label') || null
        };
      });

      const profileMoreButtons = [...document.querySelectorAll(SELECTORS.profileActionsButton)];
      const blockMenuItems = [...document.querySelectorAll(SELECTORS.blockMenuItem)];
      const trend = document.querySelector('#trend');

      const makeTweetClone = () => {
        const holder = document.createElement('div');
        holder.innerHTML = tweet.outerHTML;
        const clone = holder.firstElementChild;
        document.body.appendChild(clone);
        return clone;
      };

      const baselineAd = isAdTweet(makeTweetClone());

      const labelAdTweet = makeTweetClone();
      const headerRow = labelAdTweet.querySelector('[data-testid="User-Name"]').parentElement.parentElement;
      const adLabel = document.createElement('span');
      adLabel.textContent = 'Promoted';
      headerRow.insertBefore(adLabel, headerRow.lastElementChild);
      const labelAd = isAdTweet(labelAdTweet);

      const authorAdTweet = makeTweetClone();
      authorAdTweet.querySelector('.display-name').textContent = 'Ad';
      const authorAd = isAdTweet(authorAdTweet);

      const bodyAdTweet = makeTweetClone();
      bodyAdTweet.querySelector('[data-testid="tweetText"]').textContent = 'Ad';
      const bodyAd = isAdTweet(bodyAdTweet);

      return {
        tweetInfo: {
          screens: tweets.map((item) => readScreenNameFromTweet(item)),
          caretCount: tweet.querySelectorAll(SELECTORS.caretButton).length,
          ownCaretLabel: caretButton?.getAttribute('aria-label') || null,
          actionBarCount: tweet.querySelectorAll(SELECTORS.actionBar).length,
          grokCount: tweet.querySelectorAll(SELECTORS.grokButton).length,
          replyCount: tweet.querySelectorAll(SELECTORS.replyAction).length,
          hasTweetText: Boolean(queryOwnTweetElement(tweet, SELECTORS.tweetText)),
          profileHref: queryOwnTweetElement(tweet, SELECTORS.profileLink)?.getAttribute('href') || null,
          permalinkHref: queryOwnTweetElement(tweet, SELECTORS.permalink)?.getAttribute('href') || null
        },
        userCellInfo,
        trendMatchesUserCell: trend.matches(SELECTORS.userCell),
        profileMoreCount: profileMoreButtons.length,
        profileMoreLabel: profileMoreButtons[0]?.getAttribute('aria-label') || null,
        blockMenuItemCount: blockMenuItems.length,
        blockMenuItemText: (blockMenuItems[0]?.textContent || '').trim(),
        adResults: {
          baseline: baselineAd,
          labelAd,
          authorAd,
          bodyAd
        }
      };
    });

    assert.deepEqual(result.tweetInfo.screens, ['binas1976']);
    assert.equal(result.tweetInfo.caretCount, 1);
    assert.equal(result.tweetInfo.ownCaretLabel, 'More');
    assert.equal(result.tweetInfo.actionBarCount, 1);
    assert.equal(result.tweetInfo.grokCount, 1);
    assert.equal(result.tweetInfo.replyCount, 1);
    assert.equal(result.tweetInfo.hasTweetText, true);
    assert.equal(result.tweetInfo.profileHref, '/binas1976');
    assert.equal(result.tweetInfo.permalinkHref, '/binas1976/status/2134172346256630128');
    assert.deepEqual(result.userCellInfo, [
      { screenName: 'NASAHubble', matchesUserCell: true, actionCount: 1, actionAria: 'Follow @NASAHubble' },
      { screenName: 'NASA', matchesUserCell: true, actionCount: 1, actionAria: 'Follow @NASA' }
    ]);
    assert.equal(result.trendMatchesUserCell, false);
    assert.equal(result.profileMoreCount, 1);
    assert.equal(result.profileMoreLabel, 'More');
    assert.equal(result.blockMenuItemCount, 1);
    assert.equal(result.blockMenuItemText, 'Block @binas1976');
    assert.deepEqual(result.adResults, {
      baseline: false,
      labelAd: true,
      authorAd: false,
      bodyAd: false
    });
  } finally {
    await page.close();
  }
});

test('browser: content scripts inject buttons and run the block flow on classic responsive X markup', { timeout: 30000 }, async () => {
  const page = await newClassicFixturePage(FULL_CONTENT_SCRIPTS);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));

  try {
    await page.addStyleTag({ path: path.join(PROJECT_ROOT, 'src/content/main.css') });
    await page.waitForFunction(() => (
      document.querySelectorAll('[data-easy-tweetblock-button]').length >= 6
    ), null, { timeout: 5000 });

    const result = await page.evaluate(async () => {
      const ns = globalThis.EasyTweetBlockContent;
      const {
        SELECTORS,
        findUserCellActionButton,
        readScreenNameFromTweet
      } = ns;

      const tweetButton = document.querySelector('[data-easy-tweetblock-button][data-surface="tweet"]');
      const tweetArticle = tweetButton?.closest('article') || null;
      const tweetNext = tweetButton?.nextElementSibling || null;

      const profileButton = document.querySelector('[data-easy-tweetblock-button][data-surface="profile"]');
      const profileNext = profileButton?.nextElementSibling || null;
      const profileButtonTop = profileButton ? Math.round(profileButton.getBoundingClientRect().top) : null;
      const profileNextTop = profileNext ? Math.round(profileNext.getBoundingClientRect().top) : null;

      const userCells = [...document.querySelectorAll('#sidebar button[data-testid="UserCell"]')];
      const userCellInfo = userCells.map((cell) => {
        const wrapper = cell.querySelector('[data-easy-tweetblock-user-cell-actions]');
        const nativeButton = findUserCellActionButton(cell);
        const extensionButtons = [...cell.querySelectorAll('[data-easy-tweetblock-button]')];
        const visibleChildren = [...(wrapper?.children || [])].filter((child) => getComputedStyle(child).display !== 'none');
        return {
          screenName: readScreenNameFromTweet(cell),
          wrapperDisplay: wrapper ? getComputedStyle(wrapper).display : null,
          extensionCount: extensionButtons.length,
          extensionParentIsWrapper: extensionButtons.every((button) => button.parentElement === wrapper),
          nativeParentIsWrapper: nativeButton?.parentElement === wrapper,
          visibleOrder: visibleChildren.map((child) => (
            child.hasAttribute('data-easy-tweetblock-button')
              ? child.dataset.easyTweetblockAction
              : (child.getAttribute('aria-label') || '')
          )),
          nativeLabel: nativeButton?.getAttribute('aria-label') || null
        };
      });

      let blockedClicks = 0;
      let decoyClicks = 0;
      const tweet = document.querySelector('#feed article[data-testid="tweet"]');
      const blockMenuItem = document.querySelector(SELECTORS.blockMenuItem);

      blockMenuItem.addEventListener('click', () => {
        const createDialog = (title, buttonText, onClick) => {
          const dialog = document.createElement('div');
          dialog.setAttribute('role', 'dialog');
          const text = document.createElement('div');
          text.textContent = title;
          const confirmButton = document.createElement('button');
          confirmButton.type = 'button';
          confirmButton.setAttribute('data-testid', 'confirmationSheetConfirm');
          confirmButton.textContent = buttonText;
          confirmButton.addEventListener('click', onClick);
          dialog.append(text, confirmButton);
          document.body.appendChild(dialog);
          return dialog;
        };

        createDialog('Delete post?', 'Delete', () => {
          decoyClicks += 1;
        });
        createDialog('Block @binas1976?', 'Block', () => {
          blockedClicks += 1;
        });
      });

      await ns.runNativeBlockFlow(tweet, document);

      return {
        tweetButtonCount: document.querySelectorAll('[data-easy-tweetblock-button][data-surface="tweet"]').length,
        tweetScreenName: tweetArticle ? readScreenNameFromTweet(tweetArticle) : null,
        tweetNextIsCaret: Boolean(tweetNext?.matches(SELECTORS.caretButton)),
        tweetSameParentAsCaret: Boolean(tweetNext && tweetNext.parentElement === tweetButton?.parentElement),
        tweetInsideActionBar: Boolean(tweetButton?.closest('[role="group"]')),
        profileButtonCount: document.querySelectorAll('[data-easy-tweetblock-button][data-surface="profile"]').length,
        profileNextIsMore: Boolean(profileNext?.matches(SELECTORS.profileActionsButton)),
        profileSameParentAsMore: Boolean(profileNext && profileNext.parentElement === profileButton?.parentElement),
        profileButtonTop,
        profileNextTop,
        userCellInfo,
        blockedClicks,
        decoyClicks
      };
    });

    assert.equal(result.tweetButtonCount, 1);
    assert.equal(result.tweetScreenName, 'binas1976');
    assert.equal(result.tweetNextIsCaret, true);
    assert.equal(result.tweetSameParentAsCaret, true);
    assert.equal(result.tweetInsideActionBar, false);
    assert.equal(result.profileButtonCount, 1);
    assert.equal(result.profileNextIsMore, true);
    assert.equal(result.profileSameParentAsMore, true);
    assert.equal(result.profileButtonTop, result.profileNextTop);
    assert.deepEqual(result.userCellInfo, [
      {
        screenName: 'NASAHubble',
        wrapperDisplay: 'inline-flex',
        extensionCount: 2,
        extensionParentIsWrapper: true,
        nativeParentIsWrapper: true,
        visibleOrder: ['save-to-list', 'block', 'Follow @NASAHubble'],
        nativeLabel: 'Follow @NASAHubble'
      },
      {
        screenName: 'NASA',
        wrapperDisplay: 'inline-flex',
        extensionCount: 2,
        extensionParentIsWrapper: true,
        nativeParentIsWrapper: true,
        visibleOrder: ['save-to-list', 'block', 'Follow @NASA'],
        nativeLabel: 'Follow @NASA'
      }
    ]);
    assert.equal(result.blockedClicks, 1);
    assert.equal(result.decoyClicks, 0);
    assert.deepEqual(pageErrors, []);
  } finally {
    await page.close();
  }
});
