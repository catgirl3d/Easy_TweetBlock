(() => {
  const namespace = globalThis.EasyTweetBlockContent || (globalThis.EasyTweetBlockContent = {});
  const storageApi = globalThis.EasyTweetBlockStorage
    || (typeof module !== 'undefined' && module.exports ? require('../shared/storage.js') : null);
  const followersApi = globalThis.EasyTweetBlockFollowers
    || (typeof module !== 'undefined' && module.exports ? require('../shared/followers.js') : null);
  const settingsApi = globalThis.EasyTweetBlockSettings
    || (typeof module !== 'undefined' && module.exports ? require('../shared/settings.js') : null);
  const usernamesApi = globalThis.EasyTweetBlockUsernames
    || (typeof module !== 'undefined' && module.exports ? require('../shared/usernames.js') : null);
  const xPlatformApi = globalThis.EasyTweetBlockXPlatform
    || (typeof module !== 'undefined' && module.exports ? require('../shared/x-platform.js') : null);

  if (!storageApi || !followersApi || !settingsApi || !usernamesApi || !xPlatformApi) {
    throw new Error('Missing Easy TweetBlock shared storage/followers/settings/usernames/x-platform API.');
  }

  const { getExtensionApi: getStorageExtensionApi } = storageApi;
  const { RESERVED_PATH_SEGMENTS } = followersApi;
  const { createUsernameSet: createSharedUsernameSet, normalizeUsername, USERNAME_PATTERN } = usernamesApi;
  const { DEFAULT_X_ORIGIN } = xPlatformApi;
  const {
    AD_FILTER_MODE_STORAGE_KEY,
    AD_FILTER_MODES,
    DEFAULT_AD_FILTER_MODE,
    DEFAULT_BATCH_BLOCK_DELAY_MS,
    DEFAULT_PAGE_BLOCK_BUTTON_STYLE,
    DEFAULT_PAGE_BLOCK_BUTTON_STYLES,
    DEFAULT_USER_CELL_ADD_BUTTON_STYLE,
    DEFAULT_USER_CELL_ADD_BUTTON_VISIBILITY,
    MAX_BATCH_BLOCK_DELAY_MS,
    MIN_BATCH_BLOCK_DELAY_MS,
    PAGE_BLOCK_BUTTON_STYLES,
    PAGE_BLOCK_BUTTON_STYLES_STORAGE_KEY,
    PAGE_BUTTON_STYLE_SURFACES,
    USER_CELL_ADD_BUTTON_STYLE_STORAGE_KEY,
    USER_CELL_ADD_BUTTON_VISIBILITY_STORAGE_KEY,
    normalizeAdFilterMode,
    normalizeBatchBlockDelayMs,
    normalizePageBlockButtonStyle,
    normalizePageBlockButtonStyles,
    normalizePageButtonStyleSurface,
    normalizeUserCellAddButtonVisibility
  } = settingsApi;

  // X first moved to the new x-web markup, then switched back to its previous responsive markup, so both layouts are served. Every selector below matches the new element and its responsive counterpart.
  const SELECTORS = Object.freeze({
    tweet: 'article[data-testid="tweet"], article[role="none"], article:has([data-engagement-action="reply"])',
    userCell: 'button[data-testid="UserCell"], div[role="link"][data-href]:not([data-href*="/status/"]):has(span.inline-grid > button[data-slot="xds-button"])',
    userCellActionButton: 'span.inline-grid > button[data-slot="xds-button"], button[data-testid$="-follow"], button[data-testid$="-unfollow"]',
    caretButton: 'button[data-testid="caret"], button[data-slot="xds-menu-trigger"]:not([data-engagement-action]):not([data-engagement-action] *)',
    grokButton: 'button[aria-label*="Grok"], button:has(svg[data-icon="icon-logo-grok"])',
    actionBar: '[role="group"]:has([data-testid="reply"]), [role="group"]:has([data-engagement-action="reply"])',
    replyAction: '[data-testid="reply"], [data-engagement-action="reply"]',
    profileActionsButton: 'button[data-testid="userActions"], [class*="profile-avatar-size"] button[data-slot="xds-menu-trigger"]',
    blockMenuItem: '[data-testid="block"], [role="menuitem"]:has(svg[data-icon="icon-block"])',
    blockConfirmButton: '[data-testid="confirmationSheetConfirm"], [role="dialog"] button[data-slot="xds-button"].bg-btn-destructive',
    permalink: 'a[href*="/status/"]',
    profileLink: '[data-testid="User-Name"] a[href^="/"]:not([href*="/status/"]), [id$="-author"] a[href^="/"]:not([href*="/status/"])',
    avatarContainer: 'img[alt^="@"]',
    tweetText: '[data-testid="tweetText"], [id$="-text"]'
  });
  const BUTTON_KINDS = Object.freeze({
    native: 'native',
    api: 'api'
  });
  const MESSAGE_TYPES = Object.freeze({
    blockFollowerCandidatesViaApi: 'easy-tweetblock:block-follower-candidates-via-api',
    cancelFollowerRun: 'easy-tweetblock:cancel-follower-run',
    followerBlockProgress: 'easy-tweetblock:follower-block-progress',
    blockUsernamesViaApi: 'easy-tweetblock:block-usernames-via-api',
    scanFollowersForBlock: 'easy-tweetblock:scan-followers-for-block'
  });
  const BLOCK_BUTTON_ATTRIBUTE = 'data-easy-tweetblock-button';
  const BUTTON_ACTION_ATTRIBUTE = 'data-easy-tweetblock-action';
  const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
  const BUTTON_ACTIONS = Object.freeze({
    block: 'block',
    saveToList: 'save-to-list'
  });
  const WAIT_INTERVAL_MS = 50;
  const WAIT_TIMEOUT_MS = 2500;
  const BLOCK_ICON_PATH = 'M12 3.75c-4.55 0-8.25 3.69-8.25 8.25 0 1.92.66 3.68 1.75 5.08L17.09 5.5C15.68 4.4 13.92 3.75 12 3.75zm6.5 3.17L6.92 18.5c1.4 1.1 3.16 1.75 5.08 1.75 4.56 0 8.25-3.69 8.25-8.25 0-1.92-.65-3.68-1.75-5.08zM1.75 12C1.75 6.34 6.34 1.75 12 1.75S22.25 6.34 22.25 12 17.66 22.25 12 22.25 1.75 17.66 1.75 12z';
  const ADD_ICON_PATH = 'M11.25 4.75h1.5v6.5h6.5v1.5h-6.5v6.5h-1.5v-6.5h-6.5v-1.5h6.5z';
  const CHECK_ICON_PATH = 'M9.55 16.94L5.3 12.7l1.41-1.41 2.84 2.83 7.84-7.84 1.41 1.41-9.25 9.25z';

  const contentState = namespace.contentState || {
    currentAdFilterMode: DEFAULT_AD_FILTER_MODE,
    currentNativeButtonStyles: { ...DEFAULT_PAGE_BLOCK_BUTTON_STYLES },
    currentUserCellAddButtonStyle: DEFAULT_USER_CELL_ADD_BUTTON_STYLE,
    userRestIdCache: new Map()
  };

  contentState.currentAdFilterMode = normalizeAdFilterMode(contentState.currentAdFilterMode);
  contentState.currentNativeButtonStyles = normalizePageBlockButtonStyles(
    contentState.currentNativeButtonStyles || DEFAULT_PAGE_BLOCK_BUTTON_STYLES
  );
  contentState.currentUserCellAddButtonStyle = normalizePageBlockButtonStyle(
    contentState.currentUserCellAddButtonStyle || DEFAULT_USER_CELL_ADD_BUTTON_STYLE
  );

  namespace.contentState = contentState;

  function makePrefixedLogger(prefix, methodName) {
    return function logWithPrefix(message, details) {
      const logger = console?.[methodName];

      if (typeof logger !== 'function') {
        return;
      }

      if (details === undefined) {
        logger(prefix, message);
        return;
      }

      logger(prefix, message, details);
    };
  }

  function isReservedPathSegment(value) {
    return followersApi.isReservedPathSegment(value);
  }

  function extractScreenNameFromHref(href, baseUrl = DEFAULT_X_ORIGIN) {
    if (typeof href !== 'string' || !href.trim()) {
      return null;
    }

    let url;

    try {
      url = new URL(href, baseUrl);
    } catch {
      return null;
    }

    const pathSegments = url.pathname.split('/').filter(Boolean);

    if (!pathSegments.length) {
      return null;
    }

    const [firstSegment, secondSegment] = pathSegments;

    if (!firstSegment || isReservedPathSegment(firstSegment)) {
      return null;
    }

    if (secondSegment && secondSegment !== 'status') {
      return null;
    }

    return firstSegment;
  }

  function isElementOwnedByTweet(tweet, element) {
    if (!tweet || !element) {
      return false;
    }

    if (typeof element.closest === 'function') {
      return element.closest('article') === tweet;
    }

    let current = element;

    while (current) {
      if (current === tweet) {
        return true;
      }

      const tagName = current.tagName;

      if (tagName === 'ARTICLE' || tagName === 'article') {
        return false;
      }

      current = current.parentElement || null;
    }

    return !element.parentElement;
  }

  function queryOwnTweetElement(tweet, selector) {
    if (!tweet || typeof tweet.querySelector !== 'function') {
      return null;
    }

    if (typeof tweet.querySelectorAll === 'function') {
      const candidates = Array.from(tweet.querySelectorAll(selector) || []);

      if (candidates.length > 0) {
        return candidates.find((candidate) => isElementOwnedByTweet(tweet, candidate)) || null;
      }
    }

    const fallback = tweet.querySelector(selector) || null;

    return fallback && isElementOwnedByTweet(tweet, fallback) ? fallback : null;
  }

  function readScreenNameFromTweet(tweet) {
    const dataHrefScreenName = extractScreenNameFromHref(
      tweet?.getAttribute?.('data-href') || ''
    );

    if (dataHrefScreenName) {
      return dataHrefScreenName;
    }

    const isUserCell = typeof tweet?.matches === 'function'
      ? tweet.matches(SELECTORS.userCell)
      : tweet?.getAttribute?.('data-testid') === 'UserCell';
    const queryRootElement = (selector) => (isUserCell
      ? tweet.querySelector(selector) || null
      : queryOwnTweetElement(tweet, selector));

    const permalink = queryRootElement(SELECTORS.permalink);
    const permalinkScreenName = extractScreenNameFromHref(
      permalink?.getAttribute?.('href') || permalink?.href || ''
    );

    if (permalinkScreenName) {
      return permalinkScreenName;
    }

    const profileLink = queryRootElement(SELECTORS.profileLink);
    const profileScreenName = extractScreenNameFromHref(
      profileLink?.getAttribute?.('href') || profileLink?.href || ''
    );

    if (profileScreenName) {
      return profileScreenName;
    }

    const avatarContainer = queryRootElement(SELECTORS.avatarContainer);
    const avatarAlt = avatarContainer?.getAttribute?.('alt') || '';
    const avatarMatch = /^@(.+)$/.exec(avatarAlt.trim());
    const avatarScreenName = avatarMatch ? avatarMatch[1] : '';

    if (USERNAME_PATTERN.test(avatarScreenName)) {
      return avatarScreenName;
    }

    const legacyAvatarContainer = queryRootElement('[data-testid^="UserAvatar-Container-"]');
    const legacyAvatarTestId = legacyAvatarContainer?.getAttribute?.('data-testid') || '';
    const legacyAvatarMatch = /^UserAvatar-Container-(.+)$/.exec(legacyAvatarTestId.trim());
    const legacyAvatarScreenName = legacyAvatarMatch ? legacyAvatarMatch[1] : '';

    return USERNAME_PATTERN.test(legacyAvatarScreenName) ? legacyAvatarScreenName : null;
  }

  function readScreenNameFromProfilePage(documentRef = document) {
    const pathname = documentRef?.location?.pathname;

    if (typeof pathname !== 'string' || !pathname.trim()) {
      return null;
    }

    const [firstPathSegment] = pathname.split('/').filter(Boolean);

    if (!firstPathSegment || isReservedPathSegment(firstPathSegment)) {
      return null;
    }

    return USERNAME_PATTERN.test(firstPathSegment) ? firstPathSegment : null;
  }

  function createUsernameSet(usernames) {
    return createSharedUsernameSet(usernames);
  }

  function getExtensionApi(globalRef = globalThis) {
    if (globalRef?.runtime || globalRef?.storage || globalRef?.tabs) {
      return getStorageExtensionApi(globalRef);
    }

    return getStorageExtensionApi(globalRef?.browser || globalRef?.chrome || undefined);
  }

  function getCurrentNativeButtonStyles() {
    return { ...contentState.currentNativeButtonStyles };
  }

  function getCurrentNativeButtonStyle(surface = PAGE_BUTTON_STYLE_SURFACES.tweet) {
    const normalizedSurface = normalizePageButtonStyleSurface(surface);
    return normalizePageBlockButtonStyle(contentState.currentNativeButtonStyles?.[normalizedSurface]);
  }

  function setCurrentNativeButtonStyles(styles) {
    contentState.currentNativeButtonStyles = normalizePageBlockButtonStyles(styles);
    return getCurrentNativeButtonStyles();
  }

  function setCurrentNativeButtonStyle(style, surface = null) {
    if (surface) {
      const normalizedSurface = normalizePageButtonStyleSurface(surface);
      contentState.currentNativeButtonStyles = normalizePageBlockButtonStyles({
        ...contentState.currentNativeButtonStyles,
        [normalizedSurface]: style
      });
      return getCurrentNativeButtonStyle(normalizedSurface);
    }

    contentState.currentNativeButtonStyles = normalizePageBlockButtonStyles(style);
    return getCurrentNativeButtonStyles();
  }

  function getCurrentUserCellAddButtonStyle() {
    return normalizePageBlockButtonStyle(contentState.currentUserCellAddButtonStyle);
  }

  function setCurrentUserCellAddButtonStyle(style) {
    contentState.currentUserCellAddButtonStyle = normalizePageBlockButtonStyle(style);
    return contentState.currentUserCellAddButtonStyle;
  }

  function getCurrentAdFilterMode() {
    return normalizeAdFilterMode(contentState.currentAdFilterMode);
  }

  function setCurrentAdFilterMode(mode) {
    contentState.currentAdFilterMode = normalizeAdFilterMode(mode);
    return contentState.currentAdFilterMode;
  }

  function getUserRestIdCache() {
    return contentState.userRestIdCache;
  }

  async function getStoredPageButtonStyles(globalRef = globalThis) {
    const extensionApi = getExtensionApi(globalRef);
    return settingsApi.getStoredPageBlockButtonStyles(extensionApi);
  }

  async function getStoredAdFilterMode(globalRef = globalThis) {
    const extensionApi = getExtensionApi(globalRef);
    return settingsApi.getStoredAdFilterMode(extensionApi);
  }

  async function getStoredUserCellAddButtonStyle(globalRef = globalThis) {
    const extensionApi = getExtensionApi(globalRef);
    return settingsApi.getStoredUserCellAddButtonStyle(extensionApi);
  }

  async function getStoredUserCellAddButtonVisibility(globalRef = globalThis) {
    const extensionApi = getExtensionApi(globalRef);
    return settingsApi.getStoredUserCellAddButtonVisibility(extensionApi);
  }

  function sleep(delayMs, setTimeoutImpl = globalThis.setTimeout) {
    const sharedSleep = (globalThis.EasyTweetBlockFollowers || followersApi).sleep;

    if (typeof sharedSleep !== 'function' || sharedSleep === sleep) {
      throw new Error('Missing Easy TweetBlock followers shared sleep helper.');
    }

    return sharedSleep(delayMs, setTimeoutImpl);
  }

  function createAbortError(reason) {
    if (reason instanceof Error) {
      reason.name = 'AbortError';
      return reason;
    }

    const error = new Error(typeof reason === 'string' && reason.trim()
      ? reason
      : 'Operation canceled.');
    error.name = 'AbortError';
    return error;
  }

  function isAbortError(error) {
    return error?.name === 'AbortError';
  }

  function readCookieValue(cookieSource, cookieName) {
    if (typeof cookieSource !== 'string' || !cookieSource || !cookieName) {
      return null;
    }

    for (const cookiePart of cookieSource.split(';')) {
      const normalizedPart = cookiePart.trim();

      if (!normalizedPart.startsWith(`${cookieName}=`)) {
        continue;
      }

      const rawValue = normalizedPart.slice(cookieName.length + 1);

      try {
        return decodeURIComponent(rawValue);
      } catch {
        return rawValue;
      }
    }

    return null;
  }

  function getClientLanguage(documentRef = document) {
    const lang = documentRef?.documentElement?.lang?.trim();

    if (!lang) {
      return 'en';
    }

    return lang.split('-')[0].toLowerCase() || 'en';
  }

  function getCsrfToken(documentRef = document) {
    return readCookieValue(documentRef?.cookie || '', 'ct0');
  }

  function getButtonAction(button) {
    const action = button?.getAttribute?.(BUTTON_ACTION_ATTRIBUTE)
      || button?.dataset?.easyTweetblockAction
      || button?.dataset?.action;

    return action === BUTTON_ACTIONS.saveToList ? BUTTON_ACTIONS.saveToList : BUTTON_ACTIONS.block;
  }

  function getButtonLabel(kind, state, action = BUTTON_ACTIONS.block, surface = null, mode = null) {
    if (action === BUTTON_ACTIONS.saveToList) {
      if (state === 'running') {
        return 'Adding...';
      }

      if (state === 'running-remove') {
        return 'Removing...';
      }

      if (state === 'error-remove') {
        return 'Retry remove';
      }

      if (state === 'listed') {
        return 'Remove';
      }

      if (state === 'success') {
        return 'Added';
      }

      if (state === 'error') {
        return 'Retry';
      }

      return 'Add';
    }

    if (surface === 'user-cell') {
      if (state === 'running-unblock') {
        return 'Unblocking...';
      }

      if (state === 'blocked') {
        return 'Blocked';
      }

      if (state === 'unblock') {
        return 'Unblock';
      }

      if (state === 'error' && mode === 'unblock') {
        return 'Retry unblock';
      }
    }

    if (state === 'running') {
      return kind === BUTTON_KINDS.api ? 'API...' : 'Blocking...';
    }

    if (state === 'success') {
      return kind === BUTTON_KINDS.api ? 'API ok' : 'Blocked';
    }

    if (state === 'error') {
      return 'Retry';
    }

    return kind === BUTTON_KINDS.api ? 'API' : 'Block';
  }

  function getButtonTitle(kind, screenName, state, surface = null, action = BUTTON_ACTIONS.block, mode = null) {
    if (action === BUTTON_ACTIONS.saveToList) {
      if (state === 'running') {
        return screenName ? `Adding @${screenName} to the active list` : 'Adding this account to the active list';
      }

      if (state === 'running-remove') {
        return screenName ? `Removing @${screenName} from the active list` : 'Removing this account from the active list';
      }

      if (state === 'error-remove') {
        return screenName ? `Retry removing @${screenName} from the active list` : 'Retry removing this account from the active list';
      }

      if (state === 'listed') {
        return screenName ? `Remove @${screenName} from the active list` : 'Remove this account from the active list';
      }

      if (state === 'success') {
        return screenName ? `Added @${screenName} to the active list` : 'Added this account to the active list';
      }

      if (state === 'error') {
        return screenName ? `Retry adding @${screenName} to the active list` : 'Retry adding this account to the active list';
      }

      return screenName ? `Add @${screenName} to the active list` : 'Add this account to the active list';
    }

    if (surface === 'user-cell') {
      if (state === 'running-unblock') {
        return screenName ? `Unblocking @${screenName} from this list` : 'Unblocking this account from this list';
      }

      if (state === 'unblock') {
        return screenName ? `Unblock @${screenName} from this list` : 'Unblock this account from this list';
      }

      if (state === 'running') {
        return screenName ? `Blocking @${screenName} from this list` : 'Blocking this account from this list';
      }

      if (state === 'success' || state === 'blocked') {
        return screenName ? `Blocked @${screenName} from this list` : 'Blocked this account from this list';
      }

      if (state === 'error') {
        if (mode === 'unblock') {
          return screenName ? `Retry unblock for @${screenName} from this list` : 'Retry unblocking this account from this list';
        }

        return screenName ? `Retry block for @${screenName} from this list` : 'Retry blocking this account from this list';
      }

      return screenName ? `Block @${screenName} from this list` : 'Block this account from this list';
    }

    if (state === 'running') {
      if (kind === BUTTON_KINDS.api) {
        return screenName ? `Trying API block for @${screenName}` : 'Trying API block for this account';
      }

      return screenName ? `Blocking @${screenName} using X menu flow` : 'Blocking this account using X menu flow';
    }

    if (state === 'success') {
      if (kind === BUTTON_KINDS.api) {
        return screenName ? `Blocked @${screenName} via internal API` : 'Blocked this account via internal API';
      }

      return screenName ? `Blocked @${screenName} using X menu flow` : 'Blocked this account using X menu flow';
    }

    if (state === 'error') {
      if (kind === BUTTON_KINDS.api) {
        return screenName ? `Retry API block for @${screenName}` : 'Retry API block for this account';
      }

      return screenName ? `Retry block for @${screenName} using X menu flow` : 'Retry blocking this account using X menu flow';
    }

    if (kind === BUTTON_KINDS.api) {
      return screenName ? `Try blocking @${screenName} via internal API` : 'Try blocking this account via internal API';
    }

    return screenName ? `Block @${screenName} using X menu flow` : 'Block this account using X menu flow';
  }

  function renderButtonIcon(button, pathData) {
    const documentRef = button?.ownerDocument || globalThis.document;

    if (typeof documentRef?.createElementNS !== 'function' || typeof button?.replaceChildren !== 'function') {
      throw new Error('Unable to render the Easy TweetBlock button icon.');
    }

    const svg = documentRef.createElementNS(SVG_NAMESPACE, 'svg');
    const pathElement = documentRef.createElementNS(SVG_NAMESPACE, 'path');

    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('viewBox', '0 0 24 24');
    pathElement.setAttribute('d', pathData);
    svg.appendChild(pathElement);
    button.replaceChildren(svg);
  }

  const PAGE_THEME_ATTRIBUTE = 'data-theme';
  const PAGE_THEME_FALLBACK_TTL_MS = 1000;
  const pageThemeFallbackCache = new WeakMap();

  function normalizePageThemeValue(value) {
    const normalized = String(value ?? '').trim().toLowerCase();

    return normalized === 'dark' || normalized === 'light' ? normalized : null;
  }

  function normalizeColorSchemeValue(value) {
    const tokens = String(value ?? '').toLowerCase().split(/\s+/).filter(Boolean);

    if (tokens.includes('dark') && !tokens.includes('light')) {
      return 'dark';
    }

    if (tokens.includes('light') && !tokens.includes('dark')) {
      return 'light';
    }

    return null;
  }

  function getBackgroundLuminance(colorValue) {
    const match = /^rgba?\(\s*([^)]*)\)$/i.exec(String(colorValue ?? '').trim());

    if (!match) {
      return null;
    }

    const components = match[1].replace(/\//g, ' ').split(/[\s,]+/).filter(Boolean);

    if (components.length < 3) {
      return null;
    }

    const [red, green, blue] = components.slice(0, 3).map((component) => Number.parseFloat(component));

    if ([red, green, blue].some((component) => !Number.isFinite(component))) {
      return null;
    }

    const alphaComponent = components[3];
    const alpha = alphaComponent === undefined
      ? 1
      : alphaComponent.endsWith('%')
        ? Number.parseFloat(alphaComponent) / 100
        : Number.parseFloat(alphaComponent);

    if (!(alpha > 0.5)) {
      return null;
    }

    return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
  }

  function resolvePageThemeFallback(documentRef) {
    const root = documentRef?.documentElement || null;
    const body = documentRef?.body || null;
    const view = documentRef?.defaultView || null;
    const getComputedStyleFn = typeof view?.getComputedStyle === 'function'
      ? view.getComputedStyle.bind(view)
      : null;

    if (getComputedStyleFn) {
      const schemeElement = root || body;

      if (schemeElement) {
        const computedScheme = normalizeColorSchemeValue(getComputedStyleFn(schemeElement)?.colorScheme);

        if (computedScheme) {
          return computedScheme;
        }
      }

      for (const element of [body, root]) {
        if (!element) {
          continue;
        }

        const luminance = getBackgroundLuminance(getComputedStyleFn(element)?.backgroundColor);

        if (luminance !== null) {
          return luminance < 0.5 ? 'dark' : 'light';
        }
      }
    }

    if (typeof view?.matchMedia === 'function') {
      try {
        if (view.matchMedia('(prefers-color-scheme: dark)').matches) {
          return 'dark';
        }
      } catch {
        // Fall through to the light default when the media query cannot be evaluated.
      }
    }

    return 'light';
  }

  function detectPageTheme(documentRef) {
    const root = documentRef?.documentElement || null;
    const body = documentRef?.body || null;
    const explicitTheme = normalizePageThemeValue(root?.getAttribute?.(PAGE_THEME_ATTRIBUTE))
      || normalizePageThemeValue(body?.getAttribute?.(PAGE_THEME_ATTRIBUTE));

    if (explicitTheme) {
      return explicitTheme;
    }

    const cacheableDocument = documentRef && typeof documentRef === 'object' ? documentRef : null;

    if (cacheableDocument) {
      const cachedTheme = pageThemeFallbackCache.get(cacheableDocument);

      if (cachedTheme && cachedTheme.expiresAt > Date.now()) {
        return cachedTheme.theme;
      }
    }

    const theme = resolvePageThemeFallback(documentRef);

    if (cacheableDocument) {
      pageThemeFallbackCache.set(cacheableDocument, {
        expiresAt: Date.now() + PAGE_THEME_FALLBACK_TTL_MS,
        theme
      });
    }

    return theme;
  }

  function applyButtonTheme(button, documentRef = button?.ownerDocument) {
    if (!button?.dataset) {
      return null;
    }

    button.dataset.theme = detectPageTheme(documentRef || globalThis.document);
    return button.dataset.theme;
  }

  function setButtonState(button, state, screenName, kind = button?.dataset?.kind || BUTTON_KINDS.native) {
    const action = getButtonAction(button);
    const surface = button?.dataset?.surface || null;
    const mode = button?.dataset?.userCellBlockMode || null;
    const label = getButtonLabel(kind, state, action, surface, mode);
    const title = getButtonTitle(kind, screenName, state, surface, action, mode);
    const displayStyle = action === BUTTON_ACTIONS.saveToList
      ? getCurrentUserCellAddButtonStyle()
      : kind === BUTTON_KINDS.native
      ? getCurrentNativeButtonStyle(surface)
      : PAGE_BLOCK_BUTTON_STYLES.text;
    button.dataset.state = state;
    button.dataset.displayStyle = displayStyle;
    button.dataset.screenName = screenName || '';
    button.disabled = action === BUTTON_ACTIONS.saveToList
      ? state === 'running' || state === 'running-remove' || state === 'success'
      : state === 'running' || state === 'running-unblock' || state === 'success' || state === 'listed';

    if (displayStyle === PAGE_BLOCK_BUTTON_STYLES.icon) {
      if (action === BUTTON_ACTIONS.saveToList) {
        renderButtonIcon(
          button,
          (state === 'listed' || state === 'running-remove' || state === 'error-remove' || state === 'success')
            ? CHECK_ICON_PATH
            : ADD_ICON_PATH
        );
      } else {
        renderButtonIcon(button, BLOCK_ICON_PATH);
      }
    } else {
      button.replaceChildren?.();
      button.textContent = label;
    }

    button.title = title;
    button.setAttribute('aria-label', title);
  }

  const sharedExports = {
    AD_FILTER_MODE_STORAGE_KEY,
    AD_FILTER_MODES,
    BLOCK_BUTTON_ATTRIBUTE,
    BUTTON_ACTION_ATTRIBUTE,
    BUTTON_ACTIONS,
    BUTTON_KINDS,
    DEFAULT_AD_FILTER_MODE,
    DEFAULT_BATCH_BLOCK_DELAY_MS,
    DEFAULT_PAGE_BLOCK_BUTTON_STYLE,
    DEFAULT_PAGE_BLOCK_BUTTON_STYLES,
    DEFAULT_USER_CELL_ADD_BUTTON_STYLE,
    DEFAULT_USER_CELL_ADD_BUTTON_VISIBILITY,
    MAX_BATCH_BLOCK_DELAY_MS,
    MESSAGE_TYPES,
    MIN_BATCH_BLOCK_DELAY_MS,
    PAGE_BLOCK_BUTTON_STYLES,
    PAGE_BLOCK_BUTTON_STYLES_STORAGE_KEY,
    PAGE_BUTTON_STYLE_SURFACES,
    PAGE_THEME_ATTRIBUTE,
    USER_CELL_ADD_BUTTON_STYLE_STORAGE_KEY,
    USER_CELL_ADD_BUTTON_VISIBILITY_STORAGE_KEY,
    RESERVED_PATH_SEGMENTS,
    SELECTORS,
    WAIT_INTERVAL_MS,
    WAIT_TIMEOUT_MS,
    applyButtonTheme,
    createUsernameSet,
    createAbortError,
    detectPageTheme,
    extractScreenNameFromHref,
    getButtonLabel,
    getButtonAction,
    getButtonTitle,
    getClientLanguage,
    getCsrfToken,
    getCurrentAdFilterMode,
    getCurrentNativeButtonStyle,
    getCurrentNativeButtonStyles,
    getCurrentUserCellAddButtonStyle,
    getExtensionApi,
    makePrefixedLogger,
    getStoredAdFilterMode,
    getStoredPageButtonStyles,
    getStoredUserCellAddButtonStyle,
    getStoredUserCellAddButtonVisibility,
    getUserRestIdCache,
    isAbortError,
    normalizeAdFilterMode,
    normalizeBatchBlockDelayMs,
    normalizePageBlockButtonStyle,
    normalizePageBlockButtonStyles,
    normalizePageButtonStyleSurface,
    normalizeUserCellAddButtonVisibility,
    normalizeUsername,
    queryOwnTweetElement,
    readCookieValue,
    readScreenNameFromProfilePage,
    readScreenNameFromTweet,
    setButtonState,
    setCurrentAdFilterMode,
    setCurrentNativeButtonStyle,
    setCurrentNativeButtonStyles,
    setCurrentUserCellAddButtonStyle,
    sleep
  };

  Object.assign(namespace, sharedExports);

  if (typeof module !== 'undefined') {
    module.exports = sharedExports;
  }
})();
