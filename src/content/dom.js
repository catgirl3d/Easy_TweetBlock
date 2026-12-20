(() => {
  if (typeof module !== 'undefined' && module.exports) {
    require('./shared.js');
  }

  const namespace = globalThis.EasyTweetBlockContent || (globalThis.EasyTweetBlockContent = {});
  const {
    BLOCK_BUTTON_ATTRIBUTE,
    BUTTON_ACTIONS,
    SELECTORS,
    extractScreenNameFromHref,
    queryOwnTweetElement
  } = namespace;
  const USER_CELL_ACTIONS_ATTRIBUTE = 'data-easy-tweetblock-user-cell-actions';
  const AD_HIDDEN_ATTRIBUTE = 'data-easy-tweetblock-ad-hidden';
  const AD_LABEL_TEXTS = new Set([
    'ad',
    'advertisement',
    'promoted',
    'sponsored',
    'anzeige',
    'gesponsert',
    'mainostettu',
    'promocionado',
    'promotert',
    'promoveret',
    'promovido',
    'promovat',
    'promowane',
    'publicité',
    'реклама',
    'sponsorisé',
    'sponsorizzato',
    'sponsorlu',
    'sponsrad',
    'sponzorováno',
    'uitgelicht',
    'ajánlott',
    'dipromosikan',
    'được quảng bá',
    'προωθημένο',
    'מקודם',
    'مُروَّج',
    'تبلیغی',
    'تشہیر شدہ',
    'বিজ্ঞাপিত',
    'प्रचारित',
    'ประชาสัมพันธ์',
    'プロモーション',
    '推广',
    '推廣',
    '推荐',
    '推薦',
    '프로모션 중'
  ]);

  function getElementChildren(node) {
    if (!node) {
      return [];
    }

    if (Array.isArray(node.children)) {
      return node.children.filter(Boolean);
    }

    if (node.children) {
      return Array.from(node.children);
    }

    return [];
  }

  function subtreeContainsButton(node) {
    if (!node) {
      return false;
    }

    if (node.tagName === 'button' || node.tagName === 'BUTTON') {
      return true;
    }

    if (typeof node.matches === 'function' && node.matches('button')) {
      return true;
    }

    if (typeof node.querySelector === 'function' && node.querySelector('button')) {
      return true;
    }

    return getElementChildren(node).some((child) => subtreeContainsButton(child));
  }

  function nodeMatchesOrContains(node, selector) {
    if (!node || (node.nodeType !== 1 && node.nodeType !== 9)) {
      return false;
    }

    if (typeof node.matches === 'function' && node.matches(selector)) {
      return true;
    }

    return typeof node.querySelector === 'function' && Boolean(node.querySelector(selector));
  }

  function findFirstManagedButton(rootNode, predicate) {
    if (!rootNode) {
      return null;
    }

    if (
      typeof rootNode.getAttribute === 'function'
      && rootNode.getAttribute(BLOCK_BUTTON_ATTRIBUTE) !== null
      && (!predicate || predicate(rootNode))
    ) {
      return rootNode;
    }

    for (const child of getElementChildren(rootNode)) {
      const match = findFirstManagedButton(child, predicate);

      if (match) {
        return match;
      }
    }

    return null;
  }

  function findManagedButton(rootNode) {
    return findFirstManagedButton(rootNode, null);
  }

  function readManagedButtonAction(button) {
    if (namespace.getButtonAction(button) === BUTTON_ACTIONS.saveToList) {
      return BUTTON_ACTIONS.saveToList;
    }

    return button?.getAttribute?.(BLOCK_BUTTON_ATTRIBUTE) !== null ? BUTTON_ACTIONS.block : null;
  }

  function findManagedButtonByAction(rootNode, action) {
    if (!action) {
      return null;
    }

    return findFirstManagedButton(rootNode, (node) => readManagedButtonAction(node) === action);
  }

  function findPrimaryActionWrapper(caretButton) {
    return caretButton?.parentElement || null;
  }

  function isTweetArticleOwner(tweet) {
    if (!tweet || typeof tweet.querySelector !== 'function') {
      return true;
    }

    return Boolean(
      queryOwnTweetElement(tweet, SELECTORS.caretButton)
      || queryOwnTweetElement(tweet, SELECTORS.replyAction)
    );
  }

  function findAncestorTweet(node) {
    let current = node?.nodeType === 1 ? node : node?.parentElement || null;

    while (current) {
      if (
        typeof current.matches === 'function'
        && current.matches(SELECTORS.tweet)
        && isTweetArticleOwner(current)
      ) {
        return current;
      }

      current = current.parentElement || null;
    }

    return null;
  }

  function findAncestorUserCell(node) {
    let current = node?.nodeType === 1 ? node : node?.parentElement || null;

    while (current) {
      if (typeof current.matches === 'function' && current.matches(SELECTORS.userCell)) {
        return current;
      }

      current = current.parentElement || null;
    }

    return null;
  }

  function findFirstDescendant(rootNode, predicate) {
    for (const child of getElementChildren(rootNode)) {
      if (predicate(child)) {
        return child;
      }

      const nestedMatch = findFirstDescendant(child, predicate);

      if (nestedMatch) {
        return nestedMatch;
      }
    }

    return null;
  }

  function isButtonElement(node) {
    if (!node) {
      return false;
    }

    if (node.tagName === 'button' || node.tagName === 'BUTTON') {
      return true;
    }

    return typeof node.matches === 'function' && node.matches('button');
  }

  function isInteractiveElement(node) {
    if (!node) {
      return false;
    }

    if (isButtonElement(node)) {
      return true;
    }

    if (typeof node.matches === 'function') {
      return node.matches('a, [role="button"], [role="link"], [role="menuitem"], [role="tab"], [role="checkbox"], [role="switch"]');
    }

    const tagName = node.tagName;
    const role = node.getAttribute?.('role');

    return tagName === 'A'
      || tagName === 'a'
      || role === 'button'
      || role === 'link'
      || role === 'menuitem';
  }

  function normalizeAdLabelText(value) {
    return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().toLowerCase() : '';
  }

  function containsNode(ancestorNode, descendantNode) {
    if (!ancestorNode || !descendantNode) {
      return false;
    }

    if (typeof ancestorNode.contains === 'function') {
      return ancestorNode.contains(descendantNode);
    }

    let current = descendantNode;

    while (current) {
      if (current === ancestorNode) {
        return true;
      }

      current = current.parentElement || null;
    }

    return false;
  }

  function isAdLabelElement(node) {
    if (!node || node.nodeType !== 1 || isInteractiveElement(node)) {
      return false;
    }

    const childElements = getElementChildren(node);

    if (childElements.some((child) => normalizeAdLabelText(child.textContent))) {
      return false;
    }

    return AD_LABEL_TEXTS.has(normalizeAdLabelText(node.textContent));
  }

  function findAdLabelInHeader(rootNode, skipSubtrees) {
    for (const child of getElementChildren(rootNode)) {
      if (skipSubtrees.includes(child) || isInteractiveElement(child)) {
        continue;
      }

      if (isAdLabelElement(child)) {
        return child;
      }

      const nestedMatch = findAdLabelInHeader(child, skipSubtrees);

      if (nestedMatch) {
        return nestedMatch;
      }
    }

    return null;
  }

  function findTweetAdLabel(tweet) {
    const caretButton = queryOwnTweetElement(tweet, SELECTORS.caretButton);
    const tweetText = queryOwnTweetElement(tweet, SELECTORS.tweetText);
    const authorBlock = queryOwnTweetElement(tweet, '[id$="-author"]');

    if (!caretButton) {
      return null;
    }

    const skipSubtrees = [caretButton, authorBlock].filter(Boolean);
    let current = caretButton.parentElement || null;

    while (current && current !== tweet) {
      // Search only the post header: stop before the container that owns the
      // post body or the engagement bar so body text such as "Ad" is ignored.
      if (containsNode(current, tweetText) || nodeMatchesOrContains(current, SELECTORS.actionBar)) {
        break;
      }

      const adLabel = findAdLabelInHeader(current, skipSubtrees);

      if (adLabel) {
        return adLabel;
      }

      current = current.parentElement || null;
    }

    return null;
  }

  function isAdTweet(tweet) {
    return Boolean(findTweetAdLabel(tweet));
  }

  function readTweetAuthorScreenName(tweet) {
    const profileLink = queryOwnTweetElement(tweet, SELECTORS.profileLink);
    const profileAuthor = extractScreenNameFromHref(
      profileLink?.getAttribute?.('href') || profileLink?.href || ''
    );

    if (!profileAuthor) {
      return null;
    }

    const permalink = queryOwnTweetElement(tweet, SELECTORS.permalink);
    const permalinkAuthor = extractScreenNameFromHref(
      permalink?.getAttribute?.('href') || permalink?.href || ''
    );

    if (permalinkAuthor && permalinkAuthor.toLowerCase() !== profileAuthor.toLowerCase()) {
      return null;
    }

    return profileAuthor;
  }

  function setAdTweetHidden(tweet, isHidden) {
    if (!tweet || typeof tweet.setAttribute !== 'function') {
      return;
    }

    if (isHidden) {
      tweet.setAttribute(AD_HIDDEN_ATTRIBUTE, 'true');
      return;
    }

    if (typeof tweet.getAttribute === 'function' && tweet.getAttribute(AD_HIDDEN_ATTRIBUTE) === null) {
      return;
    }

    if (typeof tweet.removeAttribute === 'function') {
      tweet.removeAttribute(AD_HIDDEN_ATTRIBUTE);
    }
  }

  function findDirectChildAncestor(ancestorNode, descendantNode) {
    let current = descendantNode || null;

    while (current?.parentElement && current.parentElement !== ancestorNode) {
      current = current.parentElement;
    }

    return current?.parentElement === ancestorNode ? current : null;
  }

  function findUserCellActionButton(userCell) {
    if (!userCell || typeof userCell.querySelector !== 'function') {
      return null;
    }

    return userCell.querySelector(SELECTORS.userCellActionButton) || null;
  }

  function findUserCellActionBar(actionButton, userCell) {
    let current = actionButton?.parentElement || null;

    while (current && current !== userCell) {
      if (findDirectChildAncestor(current, actionButton) && getElementChildren(current).length > 1) {
        return current;
      }

      current = current.parentElement || null;
    }

    return actionButton?.parentElement || null;
  }

  function readUserCellActionButtonText(actionButton) {
    if (!actionButton) {
      return '';
    }

    const rawText = [
      actionButton.textContent,
      actionButton.innerText,
      actionButton.getAttribute?.('aria-label'),
      actionButton.title
    ].find((value) => typeof value === 'string' && value.trim());

    return typeof rawText === 'string'
      ? rawText.trim().replace(/\s+/g, ' ').toLowerCase()
      : '';
  }

  function syncUserCellBlockButtonVisibility(button, actionButton) {
    if (!button || readManagedButtonAction(button) !== BUTTON_ACTIONS.block) {
      return;
    }

    const normalizedText = readUserCellActionButtonText(actionButton);
    const isBlocked = normalizedText.includes('blocked') || normalizedText.includes('unblock');
    button.hidden = isBlocked;

    if (typeof button.setAttribute === 'function') {
      button.setAttribute('aria-hidden', String(isBlocked));
    }
  }

  function attachButtonToTweet(tweet, documentRef = document) {
    if (!tweet) {
      return;
    }

    const existingButton = queryOwnTweetElement(tweet, `[${BLOCK_BUTTON_ATTRIBUTE}]`);
    const caretButton = queryOwnTweetElement(tweet, SELECTORS.caretButton);

    if (!caretButton?.parentElement) {
      return;
    }

    const nativeButton = existingButton || namespace.createNativeBlockButton?.(tweet, documentRef);

    if (!nativeButton) {
      return;
    }

    const actionWrapper = findPrimaryActionWrapper(caretButton);

    if (!actionWrapper || typeof actionWrapper.insertBefore !== 'function') {
      return;
    }

    const actionWrapperChildren = getElementChildren(actionWrapper);
    const firstActionWrapperChild = actionWrapper.firstElementChild
      || actionWrapperChildren[0]
      || null;
    const nativeButtonIndex = actionWrapperChildren.indexOf(nativeButton);
    const caretButtonIndex = actionWrapperChildren.indexOf(caretButton);
    const isPlacedNextToCaret = nativeButton.parentElement === actionWrapper
      && caretButtonIndex !== -1
      && nativeButtonIndex === caretButtonIndex - 1;
    const isPlacedAtStartWithoutCaret = caretButtonIndex === -1
      && nativeButton.parentElement === actionWrapper
      && firstActionWrapperChild === nativeButton;

    if (isPlacedNextToCaret || isPlacedAtStartWithoutCaret) {
      return;
    }

    const referenceNode = caretButtonIndex !== -1
      ? caretButton
      : (actionWrapperChildren.find((child) => child !== nativeButton) || null);

    actionWrapper.insertBefore(nativeButton, referenceNode);
  }

  function findProfileActionBar(profileActionsButton) {
    const actionBar = profileActionsButton?.parentElement || null;

    if (!actionBar || typeof actionBar.insertBefore !== 'function') {
      return null;
    }

    return actionBar;
  }

  function attachButtonToProfilePage(documentRef = document) {
    if (!documentRef || typeof documentRef.querySelector !== 'function') {
      return;
    }

    const profileActionsButton = documentRef.querySelector(SELECTORS.profileActionsButton);

    if (!profileActionsButton) {
      return;
    }

    const actionBar = findProfileActionBar(profileActionsButton);

    if (!actionBar) {
      return;
    }

    const existingButton = findManagedButton(actionBar);
    const nativeButton = existingButton || namespace.createProfileBlockButton?.(documentRef);

    if (!nativeButton) {
      return;
    }

    const actionBarChildren = getElementChildren(actionBar);
    const profileActionsButtonIndex = actionBarChildren.indexOf(profileActionsButton);

    if (
      nativeButton.parentElement === actionBar
      && profileActionsButtonIndex > 0
      && actionBarChildren[profileActionsButtonIndex - 1] === nativeButton
    ) {
      return;
    }

    actionBar.insertBefore(nativeButton, profileActionsButton);
  }

  function attachButtonToUserCell(userCell, documentRef = document) {
    if (!userCell) {
      return;
    }

    const actionButton = findUserCellActionButton(userCell);

    if (!actionButton) {
      return;
    }

    const actionBar = findUserCellActionBar(actionButton, userCell);

    if (!actionBar || typeof actionBar.insertBefore !== 'function') {
      return;
    }

    const existingBlockButton = findManagedButtonByAction(userCell, BUTTON_ACTIONS.block);
    const existingListButton = findManagedButtonByAction(userCell, BUTTON_ACTIONS.saveToList);
    const listButton = existingListButton || namespace.createUserCellListButton?.(userCell, {
      documentRef
    });
    const nativeButton = existingBlockButton || namespace.createUserCellBlockButton?.(userCell, {
      actionButton,
      documentRef
    });

    if (!nativeButton && !listButton) {
      return;
    }

    const directChild = findDirectChildAncestor(actionBar, actionButton);
    const actionWrapper = directChild === actionButton
      ? actionBar
      : (directChild || actionButton.parentElement || null);

    if (!actionWrapper || typeof actionWrapper.insertBefore !== 'function') {
      return;
    }

    if (typeof actionWrapper.setAttribute === 'function') {
      actionWrapper.setAttribute(USER_CELL_ACTIONS_ATTRIBUTE, 'true');
    }

    const actionButtonContainer = findDirectChildAncestor(actionWrapper, actionButton) || actionButton;
    const actionWrapperChildren = getElementChildren(actionWrapper);
    const listButtonIndex = actionWrapperChildren.indexOf(listButton);
    const nativeButtonIndex = actionWrapperChildren.indexOf(nativeButton);
    const actionButtonIndex = actionWrapperChildren.indexOf(actionButtonContainer);

    if (nativeButton) {
      syncUserCellBlockButtonVisibility(nativeButton, actionButton);
      namespace.syncUserCellNativeActionButtonVisibility?.(nativeButton, actionButton);
    }

    if (
      (!listButton || listButton.parentElement === actionWrapper)
      && (!nativeButton || nativeButton.parentElement === actionWrapper)
      && (!listButton || listButtonIndex !== -1)
      && (!nativeButton || nativeButtonIndex !== -1)
      && (!listButton || !nativeButton || nativeButtonIndex === listButtonIndex + 1)
      && actionButtonIndex === (nativeButton ? nativeButtonIndex + 1 : listButtonIndex + 1)
    ) {
      return;
    }

    if (nativeButton) {
      actionWrapper.insertBefore(nativeButton, actionButtonContainer);
    }

    if (listButton) {
      actionWrapper.insertBefore(listButton, nativeButton || actionButtonContainer);
    }
  }

  function isOwnedTweetCandidate(node) {
    if (!node) {
      return false;
    }

    if (typeof node.matches !== 'function') {
      return true;
    }

    return node.matches(SELECTORS.tweet) && isTweetArticleOwner(node);
  }

  function collectTweets(rootNode) {
    if (!rootNode || typeof rootNode.querySelectorAll !== 'function') {
      return [];
    }

    const tweets = [];

    if (
      typeof rootNode.matches === 'function'
      && rootNode.matches(SELECTORS.tweet)
      && isTweetArticleOwner(rootNode)
    ) {
      tweets.push(rootNode);
    }

    return tweets.concat(
      Array.from(rootNode.querySelectorAll(SELECTORS.tweet)).filter(isOwnedTweetCandidate)
    );
  }

  function collectUserCells(rootNode) {
    if (!rootNode || typeof rootNode.querySelectorAll !== 'function') {
      return [];
    }

    const userCells = [];

    if (typeof rootNode.matches === 'function' && rootNode.matches(SELECTORS.userCell)) {
      userCells.push(rootNode);
    }

    return userCells.concat(Array.from(rootNode.querySelectorAll(SELECTORS.userCell)));
  }

  function processNode(rootNode, documentRef = document) {
    const tweets = collectTweets(rootNode);
    const userCells = collectUserCells(rootNode);
    const isOwnButton = rootNode?.nodeType === 1
      && typeof rootNode.matches === 'function'
      && rootNode.matches(`[${BLOCK_BUTTON_ATTRIBUTE}]`);

    if (
      !isOwnButton
      && (
        nodeMatchesOrContains(rootNode, SELECTORS.grokButton)
        || nodeMatchesOrContains(rootNode, SELECTORS.caretButton)
        || nodeMatchesOrContains(rootNode, SELECTORS.replyAction)
      )
    ) {
      const ancestorTweet = findAncestorTweet(rootNode);

      if (ancestorTweet && !tweets.includes(ancestorTweet)) {
        tweets.push(ancestorTweet);
      }
    }

    if (!isOwnButton && subtreeContainsButton(rootNode)) {
      const ancestorUserCell = findAncestorUserCell(rootNode);

      if (ancestorUserCell && !userCells.includes(ancestorUserCell)) {
        userCells.push(ancestorUserCell);
      }
    }

    if (nodeMatchesOrContains(rootNode, SELECTORS.profileActionsButton)) {
      attachButtonToProfilePage(documentRef);
    }

    for (const tweet of tweets) {
      attachButtonToTweet(tweet, documentRef);
    }

    for (const userCell of userCells) {
      attachButtonToUserCell(userCell, documentRef);
    }

    const adTweets = tweets.slice();
    const adAncestorTweet = findAncestorTweet(rootNode);

    if (adAncestorTweet && !adTweets.includes(adAncestorTweet)) {
      adTweets.push(adAncestorTweet);
    }

    for (const tweet of adTweets) {
      namespace.applyAdFilterToTweet?.(tweet, { documentRef });
    }
  }

  const domExports = {
    AD_HIDDEN_ATTRIBUTE,
    attachButtonToProfilePage,
    attachButtonToTweet,
    attachButtonToUserCell,
    collectTweets,
    collectUserCells,
    findAncestorUserCell,
    findManagedButtonByAction,
    findProfileActionBar,
    findPrimaryActionWrapper,
    findUserCellActionBar,
    findUserCellActionButton,
    isAdTweet,
    readTweetAuthorScreenName,
    setAdTweetHidden,
    USER_CELL_ACTIONS_ATTRIBUTE,
    getElementChildren,
    processNode,
    subtreeContainsButton
  };

  Object.assign(namespace, domExports);

  if (typeof module !== 'undefined') {
    module.exports = domExports;
  }
})();
