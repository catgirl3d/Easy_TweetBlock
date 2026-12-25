const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const sharedBlocklist = require('../src/shared/blocklist.js');
const sharedContent = require('../src/content/shared.js');
const contentDom = require('../src/content/dom.js');
const {
  createFollowerBlockCandidates,
  normalizeFollowerBlockCandidate
} = require('../src/shared/follower-candidates.js');
const sharedFollowers = require('../src/shared/followers.js');
const sharedSettings = require('../src/shared/settings.js');

const EXPECTED_FOLLOW_TIMELINE_PROVIDED_VARIABLE_NAMES = Object.freeze([
  '__relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider',
  '__relay_internal__pv__xclientsfeaturestweetcomponentssupplementaryframeenabledrelayprovider',
  '__relay_internal__pv__replydownvoteenabledrelayprovider',
  '__relay_internal__pv__xclientsfeaturestweetcomponentspostctapostctafetchenabledrelayprovider',
  '__relay_internal__pv__xclientsfeaturestweetcomponentsgrokanalyzepostrelayprovider',
  '__relay_internal__pv__xclientsfeaturestranslationgroktranslatedpostenabledrelayprovider',
  '__relay_internal__pv__xclientsfeaturestranslationnoteautotranslationenabledrelayprovider',
  '__relay_internal__pv__brandpartnerlabelenabledrelayprovider',
  '__relay_internal__pv__brandpartnerreviewenabledrelayprovider',
  '__relay_internal__pv__xclientsfeaturestweetcomponentsmediavideochaptersfetchenabledrelayprovider',
  '__relay_internal__pv__composerv2enabledrelayprovider',
  '__relay_internal__pv__xclientsfeaturestweetliveeventpostcontextliveeventpostcontextenabledrelayprovider',
  '__relay_internal__pv__xclientsfeaturestweetsportspostcontextenabledrelayprovider',
  '__relay_internal__pv__timelineuserbioautotranslationrelayprovider'
]);
const EXPECTED_USER_BY_SCREEN_NAME_PROVIDED_VARIABLE_NAMES = Object.freeze([
  '__relay_internal__pv__xclientsfeaturesappviewercansendmoneyrelayprovider',
  '__relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider'
]);

const {
  AD_FILTER_MODE_STORAGE_KEY,
  AD_FILTER_MODES,
  AD_HIDDEN_ATTRIBUTE,
  BLOCK_BUTTON_ATTRIBUTE,
  BUTTON_ACTION_ATTRIBUTE,
  BUTTON_ACTIONS,
  BUTTON_KINDS,
  DEFAULT_AD_FILTER_MODE,
  DEFAULT_BATCH_BLOCK_DELAY_MS,
  DEFAULT_PAGE_BLOCK_BUTTON_STYLE,
  DEFAULT_PAGE_BLOCK_BUTTON_STYLES,
  DEFAULT_USER_CELL_ADD_BUTTON_STYLE,
  FOLLOWERS_PAGE_SIZE,
  FOLLOWERS_QUERY_IDS,
  FOLLOWING_QUERY_IDS,
  MAX_BATCH_BLOCK_DELAY_MS,
  MESSAGE_TYPES,
  MIN_BATCH_BLOCK_DELAY_MS,
  PAGE_BLOCK_BUTTON_STYLES_STORAGE_KEY,
  PAGE_BLOCK_BUTTON_STYLES,
  PAGE_BUTTON_STYLE_SURFACES,
  USER_CELL_ADD_BUTTON_STYLE_STORAGE_KEY,
  SELECTORS,
  USER_BY_SCREEN_NAME_QUERY_IDS,
  applyAdFilterToDocument,
  applyButtonTheme,
  applyCurrentNativeButtonStyleToDocument,
  applyPageThemeToDocument,
  attachButtonToProfilePage,
  attachButtonToTweet,
  attachButtonToUserCell,
  blockFollowerCandidatesViaApi,
  blockUserByRestIdViaApi,
  blockUserByScreenNameViaApi,
  unblockUserByRestIdViaApi,
  unblockUserByScreenNameViaApi,
  blockUsernamesViaApi,
  buildFollowersLookupUrls,
  buildUserLookupUrls,
  buildXApiHeaders,
  cancelFollowerRun,
  collectTweets,
  collectUserCells,
  createApiBlockButton,
  createNativeBlockButton,
  createProfileBlockButton,
  createUserCellBlockButton,
  createUserCellListButton,
  discoverGraphqlQueryIds,
  detectPageTheme,
  extractGraphqlQueryIdsFromScriptText,
  extractXClientTransactionIndicesFromScriptText,
  extractXClientTransactionKeyFromDocument,
  createUsernameSet,
  extractScreenNameFromHref,
  getStoredPageButtonStyles,
  getStoredUserCellAddButtonStyle,
  getClientLanguage,
  getButtonTitle,
  getCsrfToken,
  fetchFollowersPage,
  finishFollowerRun,
  FOLLOWER_RUN_PORT_PREFIX,
  init,
  isAdTweet,
  lookupUserRestId,
  normalizeBatchBlockDelayMs,
  normalizePageBlockButtonStyle,
  normalizePageBlockButtonStyles,
  normalizeUsername,
  observeStoredAdFilterMode,
  observeStoredPageButtonStyle,
  observeStoredUserCellAddButtonStyle,
  observeStoredUserCellAddButtonVisibility,
  parseFollowersPage,
  parseUserLookupRestId,
  readCookieValue,
  readScreenNameFromProfilePage,
  readScreenNameFromTweet,
  registerRuntimeConnectionListener,
  registerRuntimeMessageListener,
  resolveOnDemandFileUrlFromRuntime,
  processNode,
  runProfileNativeBlockFlow,
  runNativeBlockFlow,
  scanFollowersForBlocking,
  setCurrentAdFilterMode,
  setCurrentNativeButtonStyle,
  setCurrentNativeButtonStyles,
  setCurrentUserCellAddButtonStyle,
  setButtonState,
  sleep,
  startFollowerRun,
  syncUserCellListButtons,
  syncStoredPageButtonStyle,
  syncStoredUserCellAddButtonStyle,
  syncStoredUserCellAddButtonVisibility,
  tryGenerateXClientTransactionId,
  waitForElement
} = require('../src/content/main.js');

test.beforeEach(() => {
  if (!globalThis.EasyTweetBlockContent?.contentState) {
    return;
  }

  globalThis.EasyTweetBlockContent.contentState.graphqlQueryIdCache = new Map();
  globalThis.EasyTweetBlockContent.contentState.userRestIdCache = new Map();
});

function createTweetStub(selectorMap) {
  return {
    querySelector(selector) {
      return selectorMap[selector] || null;
    }
  };
}

function flushAsyncWork() {
  return new Promise((resolve) => setImmediate(resolve));
}

function useGlobalOverrides(t, overrides) {
  const originalValues = new Map();

  for (const [key, value] of Object.entries(overrides)) {
    originalValues.set(key, globalThis[key]);
    globalThis[key] = value;
  }

  t.after(() => {
    for (const [key, value] of originalValues.entries()) {
      if (value === undefined) {
        delete globalThis[key];
        continue;
      }

      globalThis[key] = value;
    }
  });
}

function dataAttributeNameToDatasetKey(name) {
  return String(name)
    .slice('data-'.length)
    .replace(/-([a-z])/g, (_match, letter) => letter.toUpperCase());
}

function createDomElement(overrides = {}) {
  const attributes = {};
  const listeners = new Map();
  const element = {
    attributes,
    dataset: {},
    disabled: false,
    hidden: false,
    innerHTML: '',
    style: {
      display: '',
      removeProperty(name) {
        if (name === 'display') {
          this.display = '';
        }
      },
      setProperty(name, value) {
        if (name === 'display') {
          this.display = value;
        }
      }
    },
    textContent: '',
    title: '',
    addEventListener(type, listener) {
      const typeListeners = listeners.get(type) || [];
      typeListeners.push(listener);
      listeners.set(type, typeListeners);
    },
    click() {
      const typeListeners = listeners.get('click') || [];

      for (const listener of typeListeners) {
        listener({
          currentTarget: element,
          preventDefault() {},
          stopPropagation() {},
          target: element,
          type: 'click'
        });
      }
    },
    dispatch(type) {
      const typeListeners = listeners.get(type) || [];

      for (const listener of typeListeners) {
        listener({
          currentTarget: element,
          preventDefault() {},
          stopPropagation() {},
          target: element,
          type
        });
      }
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null;
    },
    setAttribute(name, value) {
      attributes[name] = value;

      if (String(name).startsWith('data-')) {
        element.dataset[dataAttributeNameToDatasetKey(name)] = String(value);
      }
    },
    ...overrides
  };

  return element;
}

function findDescendant(node, predicate) {
  if (!node) {
    return null;
  }

  if (predicate(node)) {
    return node;
  }

  for (const child of Array.isArray(node.children) ? node.children : []) {
    const match = findDescendant(child, predicate);

    if (match) {
      return match;
    }
  }

  return null;
}

function detachFromParent(child) {
  const parent = child?.parentElement;

  if (!parent || !Array.isArray(parent.children)) {
    return;
  }

  const index = parent.children.indexOf(child);

  if (index !== -1) {
    parent.children.splice(index, 1);
  }
}

function insertChildBefore(parent, child, referenceNode) {
  detachFromParent(child);
  child.parentElement = parent;

  const index = parent.children.indexOf(referenceNode);

  if (index === -1) {
    parent.children.push(child);
    return;
  }

  parent.children.splice(index, 0, child);
}

function createDocumentStub() {
  const styles = new Map();
  const createdElements = [];
  let documentRef;

  function createElementForDocument(tagName, trackElement) {
    const element = createDomElement({
      nodeType: 1,
      ownerDocument: documentRef,
      tagName
    });

    element.children = [];
    Object.defineProperty(element, 'firstElementChild', {
      get() {
        return element.children[0] || null;
      }
    });
    element.appendChild = (child) => {
      insertChildBefore(element, child, null);
    };
    element.insertBefore = (child, referenceNode) => {
      insertChildBefore(element, child, referenceNode);
    };
    element.replaceChildren = (...children) => {
      for (const child of element.children) {
        child.parentElement = null;
      }

      element.children = [];
      element.textContent = '';

      for (const child of children) {
        insertChildBefore(element, child, null);
      }
    };

    if (trackElement) {
      createdElements.push(element);
    }

    return element;
  }

  documentRef = {
    body: {},
    nodeType: 9,
    createElement(tagName) {
      return createElementForDocument(tagName, true);
    },
    createElementNS(_namespace, tagName) {
      return createElementForDocument(tagName, false);
    },
    getElementById(id) {
      return styles.get(id) || null;
    },
    head: {
      appendedNodes: [],
      appendChild(node) {
        this.appendedNodes.push(node);

        if (node?.id) {
          styles.set(node.id, node);
        }
      }
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    }
  };

  return {
    createdElements,
    documentRef
  };
}

function createButtonElementStub({ attributes = {}, dataset = {} } = {}) {
  const { documentRef } = createDocumentStub();
  const button = documentRef.createElement('button');

  Object.assign(button.dataset, dataset);

  for (const [name, value] of Object.entries(attributes)) {
    button.setAttribute(name, value);
  }

  return button;
}

function getRenderedButtonIconPath(button) {
  return button.children?.[0]?.children?.[0]?.getAttribute?.('d') || null;
}

function createStorageExtensionApi(initialStore = {}) {
  const store = { ...initialStore };
  const listeners = [];

  return {
    runtime: {},
    storage: {
      local: {
        get(keys) {
          if (keys === null) {
            return Promise.resolve({ ...store });
          }

          const response = {};

          for (const key of keys) {
            response[key] = store[key];
          }

          return Promise.resolve(response);
        },
        set(payload) {
          const changes = {};

          for (const [key, value] of Object.entries(payload)) {
            changes[key] = {
              oldValue: store[key],
              newValue: value
            };
            store[key] = value;
          }

          for (const listener of listeners) {
            listener(changes, 'local');
          }

          return Promise.resolve();
        }
      },
      onChanged: {
        addListener(listener) {
          listeners.push(listener);
        },
        removeListener(listener) {
          const index = listeners.indexOf(listener);

          if (index !== -1) {
            listeners.splice(index, 1);
          }
        }
      }
    },
    store
  };
}

function createTweetNode(screenName = 'Felixmfdo', options = {}) {
  const replyButton = createDomElement({
    nodeType: 1,
    tagName: 'BUTTON',
    matches(selector) {
      return selector === 'button';
    }
  });
  const replyAction = {
    nodeType: 1,
    children: [replyButton],
    querySelector(selector) {
      return selector === 'button' ? replyButton : null;
    }
  };
  replyButton.parentElement = replyAction;

  const leadingActionButton = createDomElement({
    nodeType: 1,
    tagName: 'BUTTON',
    matches(selector) {
      return selector === 'button' || selector === SELECTORS.grokButton;
    }
  });
  const leadingAction = {
    nodeType: 1,
    get firstElementChild() {
      return leadingAction.children[0] || null;
    },
    children: [leadingActionButton],
    insertBefore(child, referenceNode) {
      insertChildBefore(leadingAction, child, referenceNode);
    },
    querySelector(selector) {
      if (selector === 'button' || selector === SELECTORS.grokButton) {
        return leadingActionButton;
      }

      return null;
    }
  };
  leadingActionButton.parentElement = leadingAction;

  const actionBar = {
    nodeType: 1,
    get firstElementChild() {
      return actionBar.children[0] || null;
    },
    children: options.includeLeadingAction === false ? [replyAction] : [replyAction, leadingAction],
    insertBefore(child, referenceNode) {
      insertChildBefore(actionBar, child, referenceNode);
    },
    querySelector(selector) {
      if (selector === SELECTORS.grokButton) {
        return leadingAction.parentElement === actionBar
          ? leadingAction.querySelector(selector)
          : null;
      }

      if (selector === 'button') {
        return replyButton;
      }

      return null;
    }
  };
  replyAction.parentElement = actionBar;

  if (options.includeLeadingAction !== false) {
    leadingAction.parentElement = actionBar;
  }

  const caretButton = createDomElement({
    nodeType: 1,
    tagName: 'BUTTON',
    matches(selector) {
      return selector === 'button' || selector === SELECTORS.caretButton;
    }
  });
  const adLabelNode = options.adLabel
    ? createDomElement({
      nodeType: 1,
      tagName: 'SPAN',
      textContent: options.adLabelText || 'Ad'
    })
    : null;
  const metadataColumn = {
    nodeType: 1,
    children: adLabelNode ? [adLabelNode] : [],
    querySelector() {
      return null;
    }
  };

  if (adLabelNode) {
    adLabelNode.parentElement = metadataColumn;
  }

  const localButtonGroup = {
    nodeType: 1,
    get firstElementChild() {
      return localButtonGroup.children[0] || null;
    },
    children: [caretButton],
    insertBefore(child, referenceNode) {
      insertChildBefore(localButtonGroup, child, referenceNode);
    },
    querySelector(selector) {
      return selector === 'button' ? caretButton : null;
    }
  };
  caretButton.parentElement = localButtonGroup;

  const headerRow = {
    nodeType: 1,
    children: [metadataColumn, localButtonGroup],
    querySelector() {
      return null;
    }
  };
  metadataColumn.parentElement = headerRow;
  localButtonGroup.parentElement = headerRow;

  const bodyTextNode = options.bodyText
    ? createDomElement({
      nodeType: 1,
      tagName: 'DIV',
      textContent: options.bodyText
    })
    : null;
  const contentColumn = {
    nodeType: 1,
    children: bodyTextNode ? [headerRow, bodyTextNode, actionBar] : [headerRow, actionBar],
    insertBefore(child, referenceNode) {
      insertChildBefore(contentColumn, child, referenceNode);
    },
    querySelector(selector) {
      if (selector === SELECTORS.actionBar) {
        return actionBar;
      }

      if (selector === SELECTORS.grokButton) {
        return actionBar.querySelector(selector);
      }

      if (selector === SELECTORS.tweetText) {
        return bodyTextNode;
      }

      return null;
    }
  };
  headerRow.parentElement = contentColumn;
  actionBar.parentElement = contentColumn;

  if (bodyTextNode) {
    bodyTextNode.parentElement = contentColumn;
  }

  const attributes = {};
  const tweetNode = {
    nodeType: 1,
    attributes,
    matches(selector) {
      return selector === SELECTORS.tweet;
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null;
    },
    setAttribute(name, value) {
      attributes[name] = String(value);
    },
    removeAttribute(name) {
      delete attributes[name];
    },
    querySelector(selector) {
      if (selector === `[${BLOCK_BUTTON_ATTRIBUTE}]`) {
        return options.existingButton || findDescendant(tweetNode, (node) => (
          Object.prototype.hasOwnProperty.call(node.attributes || {}, BLOCK_BUTTON_ATTRIBUTE)
        ));
      }

      if (selector === SELECTORS.caretButton) {
        return caretButton;
      }

      if (selector === SELECTORS.actionBar) {
        return actionBar;
      }

      if (selector === SELECTORS.grokButton) {
        return actionBar.querySelector(selector);
      }

      if (selector === SELECTORS.permalink) {
        if (options.includePermalink === false) {
          return null;
        }

        const permalinkScreenName = options.permalinkScreenName || screenName;

        return {
          getAttribute(name) {
            return name === 'href' ? `/${permalinkScreenName}/status/1` : null;
          }
        };
      }

      if (selector === SELECTORS.tweetText) {
        return bodyTextNode;
      }

      if (selector === SELECTORS.profileLink) {
        return options.profileLink || null;
      }

      if (selector === SELECTORS.avatarContainer) {
        return options.avatarContainer || null;
      }

      return null;
    },
    querySelectorAll() {
      return [];
    },
    children: [contentColumn]
  };

  contentColumn.parentElement = tweetNode;

  return {
    actionBar,
    caretButton,
    contentColumn,
    leadingAction,
    leadingActionButton,
    localButtonGroup,
    replyAction,
    replyButton,
    tweetNode
  };
}

function createAuthorLink(screenName) {
  return {
    getAttribute(name) {
      return name === 'href' ? `/${screenName}` : null;
    }
  };
}

function createProfilePageDocument(screenName = 'Felixmfdo') {
  const { createdElements, documentRef } = createDocumentStub();
  const moreButton = createDomElement({
    nodeType: 1,
    tagName: 'BUTTON',
    matches(selector) {
      return selector === 'button' || selector === SELECTORS.profileActionsButton;
    }
  });
  const actionBar = {
    nodeType: 1,
    get firstElementChild() {
      return actionBar.children[0] || null;
    },
    children: [moreButton],
    insertBefore(child, referenceNode) {
      insertChildBefore(actionBar, child, referenceNode);
    },
    querySelector(selector) {
      if (selector === SELECTORS.profileActionsButton) {
        return moreButton;
      }

      if (selector === `[${BLOCK_BUTTON_ATTRIBUTE}]`) {
        return findDescendant(actionBar, (node) => (
          typeof node?.getAttribute === 'function'
          && node.getAttribute(BLOCK_BUTTON_ATTRIBUTE) !== null
        ));
      }

      return null;
    }
  };

  moreButton.parentElement = actionBar;

  documentRef.location = {
    origin: 'https://x.com',
    pathname: `/${screenName}`
  };
  documentRef.querySelector = (selector) => {
    if (selector === SELECTORS.profileActionsButton) {
      return moreButton;
    }

    return null;
  };
  documentRef.querySelectorAll = (selector) => {
    if (selector === SELECTORS.tweet) {
      return [];
    }

    if (selector === `[${BLOCK_BUTTON_ATTRIBUTE}][data-kind="native"]`) {
      const managedButton = actionBar.querySelector(`[${BLOCK_BUTTON_ATTRIBUTE}]`);
      return managedButton ? [managedButton] : [];
    }

    return [];
  };

  return {
    actionBar,
    createdElements,
    documentRef,
    moreButton
  };
}

function createUserCellNode(screenName = 'Felixmfdo') {
  const followButton = createDomElement({
    nodeType: 1,
    tagName: 'BUTTON',
    matches(selector) {
      return selector === 'button' || selector === SELECTORS.userCellActionButton;
    }
  });
  const followButtonWrapper = createDomElement({
    nodeType: 1,
    children: [followButton],
    insertBefore(child, referenceNode) {
      insertChildBefore(followButtonWrapper, child, referenceNode);
    },
    querySelector(selector) {
      return selector === 'button' ? followButton : null;
    }
  });
  const detailsColumn = {
    nodeType: 1,
    children: [],
    querySelector() {
      return null;
    }
  };
  const assistiveText = {
    nodeType: 1,
    children: [],
    querySelector() {
      return null;
    }
  };
  const actionRow = {
    nodeType: 1,
    get firstElementChild() {
      return actionRow.children[0] || null;
    },
    children: [detailsColumn, followButtonWrapper, assistiveText],
    insertBefore(child, referenceNode) {
      insertChildBefore(actionRow, child, referenceNode);
    },
    querySelector(selector) {
      return selector === 'button' ? followButton : null;
    }
  };

  followButton.parentElement = followButtonWrapper;
  followButtonWrapper.parentElement = actionRow;
  detailsColumn.parentElement = actionRow;
  assistiveText.parentElement = actionRow;

  const userCell = {
    nodeType: 1,
    tagName: 'DIV',
    matches(selector) {
      return selector === SELECTORS.userCell;
    },
    getAttribute(name) {
      return name === 'data-href' ? `/${screenName}` : null;
    },
    querySelector(selector) {
      return selector === SELECTORS.userCellActionButton ? followButton : null;
    },
    querySelectorAll() {
      return [];
    },
    children: [actionRow]
  };

  actionRow.parentElement = userCell;

  return {
    actionRow,
    followButton,
    followButtonWrapper,
    userCell
  };
}

test('extractScreenNameFromHref reads a screen name from tweet permalinks', () => {
  assert.equal(extractScreenNameFromHref('/Felixmfdo/status/2072691291956068443'), 'Felixmfdo');
  assert.equal(extractScreenNameFromHref('https://x.com/Felixmfdo/status/2072691291956068443'), 'Felixmfdo');
});

test('extractScreenNameFromHref reads a screen name from profile links', () => {
  assert.equal(extractScreenNameFromHref('/Felixmfdo'), 'Felixmfdo');
  assert.equal(extractScreenNameFromHref('https://twitter.com/Felixmfdo'), 'Felixmfdo');
});

test('extractScreenNameFromHref rejects reserved internal paths', () => {
  assert.equal(extractScreenNameFromHref('/i/web/status/2072691291956068443'), null);
  assert.equal(extractScreenNameFromHref('/home'), null);
  assert.equal(extractScreenNameFromHref('/login'), null);
  assert.equal(extractScreenNameFromHref('/search?q=test'), null);
});

test('content shared re-exports the shared reserved path set without copying it', () => {
  assert.equal(sharedContent.RESERVED_PATH_SEGMENTS, sharedFollowers.RESERVED_PATH_SEGMENTS);
});

test('readScreenNameFromTweet prefers the tweet permalink', () => {
  const tweet = createTweetStub({
    [SELECTORS.permalink]: {
      getAttribute(name) {
        return name === 'href' ? '/Felixmfdo/status/2072691291956068443' : null;
      }
    },
    [SELECTORS.profileLink]: {
      getAttribute(name) {
        return name === 'href' ? '/SomeoneElse' : null;
      }
    }
  });

  assert.equal(readScreenNameFromTweet(tweet), 'Felixmfdo');
});

test('readScreenNameFromTweet reads the owner from a user cell data-href before any status link in its bio', () => {
  const userCell = {
    getAttribute(name) {
      return name === 'data-href' ? '/Felixmfdo' : null;
    },
    querySelector(selector) {
      if (selector === SELECTORS.permalink) {
        return {
          getAttribute(name) {
            return name === 'href' ? '/SomebodyElse/status/2072691291956068443' : null;
          }
        };
      }

      return null;
    }
  };

  assert.equal(readScreenNameFromTweet(userCell), 'Felixmfdo');
});

test('readScreenNameFromTweet falls back to the profile link', () => {
  const tweet = createTweetStub({
    [SELECTORS.profileLink]: {
      getAttribute(name) {
        return name === 'href' ? '/Felixmfdo' : null;
      }
    }
  });

  assert.equal(readScreenNameFromTweet(tweet), 'Felixmfdo');
});

test('readScreenNameFromTweet falls back to the avatar alt text', () => {
  const tweet = createTweetStub({
    [SELECTORS.avatarContainer]: {
      getAttribute(name) {
        return name === 'alt' ? '@Felixmfdo' : null;
      }
    }
  });

  assert.equal(readScreenNameFromTweet(tweet), 'Felixmfdo');
});

test('readScreenNameFromTweet falls back to the classic UserAvatar-Container test id', () => {
  const tweet = createTweetStub({
    '[data-testid^="UserAvatar-Container-"]': {
      getAttribute(name) {
        return name === 'data-testid' ? 'UserAvatar-Container-Felixmfdo' : null;
      }
    }
  });

  assert.equal(readScreenNameFromTweet(tweet), 'Felixmfdo');
});

test('readScreenNameFromTweet skips a quoted tweet permalink and uses the outer profile link', () => {
  const nestedArticle = { tagName: 'ARTICLE' };
  const nestedPermalink = {
    closest(selector) {
      return selector === 'article' ? nestedArticle : null;
    },
    getAttribute(name) {
      return name === 'href' ? '/QuotedAuthor/status/2' : null;
    }
  };
  const nestedProfileLink = {
    closest(selector) {
      return selector === 'article' ? nestedArticle : null;
    },
    getAttribute(name) {
      return name === 'href' ? '/QuotedAuthor' : null;
    }
  };
  const outerProfileLink = {
    closest(selector) {
      return selector === 'article' ? tweet : null;
    },
    getAttribute(name) {
      return name === 'href' ? '/OuterAuthor' : null;
    }
  };
  const tweet = {
    tagName: 'ARTICLE',
    querySelectorAll(selector) {
      if (selector === SELECTORS.permalink) {
        return [nestedPermalink];
      }

      if (selector === SELECTORS.profileLink) {
        return [nestedProfileLink, outerProfileLink];
      }

      return [];
    },
    querySelector(selector) {
      if (selector === SELECTORS.permalink) {
        return nestedPermalink;
      }

      if (selector === SELECTORS.profileLink) {
        return outerProfileLink;
      }

      return null;
    }
  };

  assert.equal(readScreenNameFromTweet(tweet), 'OuterAuthor');
});

test('readTweetAuthorScreenName does not let a quoted tweet permalink hide the outer author', () => {
  const nestedArticle = { tagName: 'ARTICLE' };
  const nestedPermalink = {
    closest(selector) {
      return selector === 'article' ? nestedArticle : null;
    },
    getAttribute(name) {
      return name === 'href' ? '/QuotedAuthor/status/2' : null;
    }
  };
  const outerProfileLink = {
    closest(selector) {
      return selector === 'article' ? tweet : null;
    },
    getAttribute(name) {
      return name === 'href' ? '/OuterAuthor' : null;
    }
  };
  const tweet = {
    tagName: 'ARTICLE',
    querySelectorAll(selector) {
      if (selector === SELECTORS.permalink) {
        return [nestedPermalink];
      }

      if (selector === SELECTORS.profileLink) {
        return [outerProfileLink];
      }

      return [];
    },
    querySelector(selector) {
      if (selector === SELECTORS.permalink) {
        return nestedPermalink;
      }

      if (selector === SELECTORS.profileLink) {
        return outerProfileLink;
      }

      return null;
    }
  };

  assert.equal(contentDom.readTweetAuthorScreenName(tweet), 'OuterAuthor');
});

test('readScreenNameFromProfilePage reads the username from the current profile path', () => {
  assert.equal(readScreenNameFromProfilePage({
    location: { pathname: '/Felixmfdo' }
  }), 'Felixmfdo');
  assert.equal(readScreenNameFromProfilePage({
    location: { pathname: '/Felixmfdo/with_replies' }
  }), 'Felixmfdo');
  assert.equal(readScreenNameFromProfilePage({
    location: { pathname: '/home' }
  }), null);
});

test('setButtonState updates the visible label and accessibility metadata', (t) => {
  const attributes = {};
  setCurrentNativeButtonStyles({
    ...DEFAULT_PAGE_BLOCK_BUTTON_STYLES,
    [PAGE_BUTTON_STYLE_SURFACES.tweet]: PAGE_BLOCK_BUTTON_STYLES.text
  });
  t.after(() => {
    setCurrentNativeButtonStyles(DEFAULT_PAGE_BLOCK_BUTTON_STYLES);
  });
  const button = {
    dataset: {
      kind: BUTTON_KINDS.native
    },
    disabled: false,
    textContent: '',
    title: '',
    setAttribute(name, value) {
      attributes[name] = value;
    }
  };

  setButtonState(button, 'running', 'Felixmfdo');
  assert.equal(button.dataset.state, 'running');
  assert.equal(button.disabled, true);
  assert.equal(button.textContent, 'Blocking...');
  assert.equal(button.title, 'Blocking @Felixmfdo using X menu flow');
  assert.equal(attributes['aria-label'], 'Blocking @Felixmfdo using X menu flow');

  setButtonState(button, 'success', 'Felixmfdo');
  assert.equal(button.dataset.state, 'success');
  assert.equal(button.textContent, 'Blocked');
  assert.equal(getButtonTitle(BUTTON_KINDS.native, 'Felixmfdo', 'success'), 'Blocked @Felixmfdo using X menu flow');
});

test('detectPageTheme follows the X data-theme attribute on the document root', () => {
  assert.equal(
    detectPageTheme({ documentElement: { getAttribute: (name) => (name === 'data-theme' ? 'dark' : null) } }),
    'dark'
  );
  assert.equal(
    detectPageTheme({ documentElement: { getAttribute: (name) => (name === 'data-theme' ? 'light' : null) } }),
    'light'
  );
});

function createFallbackThemeDocument({ backgroundColor, colorScheme = 'normal' }) {
  return {
    body: { getAttribute: () => null },
    documentElement: { getAttribute: () => null },
    defaultView: {
      getComputedStyle() {
        return { backgroundColor, colorScheme };
      }
    }
  };
}

test('detectPageTheme falls back to the computed canvas colors and color scheme', () => {
  assert.equal(
    detectPageTheme(createFallbackThemeDocument({ backgroundColor: 'rgb(21, 32, 43)' })),
    'dark'
  );
  assert.equal(
    detectPageTheme(createFallbackThemeDocument({ backgroundColor: 'rgb(255, 255, 255)' })),
    'light'
  );
  assert.equal(
    detectPageTheme(createFallbackThemeDocument({ backgroundColor: 'rgb(255, 255, 255)', colorScheme: 'dark' })),
    'dark'
  );
});

test('detectPageTheme memoizes the fallback theme per document', () => {
  let styleReads = 0;
  const documentRef = {
    body: { getAttribute: () => null },
    documentElement: { getAttribute: () => null },
    defaultView: {
      getComputedStyle() {
        styleReads += 1;
        return { backgroundColor: 'rgb(0, 0, 0)', colorScheme: 'normal' };
      }
    }
  };

  assert.equal(detectPageTheme(documentRef), 'dark');
  const readsAfterFirstCall = styleReads;

  assert.equal(detectPageTheme(documentRef), 'dark');
  assert.equal(styleReads, readsAfterFirstCall);
});

test('detectPageTheme falls back to the prefers-color-scheme media query', () => {
  const documentRef = {
    documentElement: { getAttribute: () => null },
    defaultView: {
      matchMedia: () => ({ matches: true })
    }
  };

  assert.equal(detectPageTheme(documentRef), 'dark');
});

test('applyButtonTheme records the detected page theme on managed buttons', () => {
  const { documentRef } = createDocumentStub();
  documentRef.documentElement = { getAttribute: (name) => (name === 'data-theme' ? 'dark' : null) };
  const button = documentRef.createElement('button');

  assert.equal(applyButtonTheme(button, documentRef), 'dark');
  assert.equal(button.dataset.theme, 'dark');
});

test('applyPageThemeToDocument refreshes the theme on every managed button', () => {
  const buttons = [{ dataset: {} }, { dataset: {} }];
  const documentRef = {
    documentElement: { getAttribute: () => 'dark' },
    querySelectorAll(selector) {
      assert.equal(selector, `[${BLOCK_BUTTON_ATTRIBUTE}]`);
      return buttons;
    }
  };

  applyPageThemeToDocument(documentRef);

  assert.equal(buttons[0].dataset.theme, 'dark');
  assert.equal(buttons[1].dataset.theme, 'dark');
});

test('new managed buttons pick up the X theme on creation', (t) => {
  const { documentRef } = createDocumentStub();
  const { tweetNode } = createTweetNode('TweetUser');

  documentRef.documentElement = { getAttribute: (name) => (name === 'data-theme' ? 'dark' : null) };
  useGlobalOverrides(t, { document: documentRef });

  const button = createNativeBlockButton(tweetNode, documentRef);

  assert.equal(button.dataset.theme, 'dark');
});

test('content styles define X dark theme colors for outline icon buttons', () => {
  const contentCss = fs.readFileSync(path.join(__dirname, '..', 'src', 'content', 'main.css'), 'utf8');

  assert.match(contentCss, /\[data-theme="dark"\][^{]*\[data-surface="profile"\][^{]*\[data-display-style="icon"\]/);
  assert.match(contentCss, /\[data-theme="dark"\][^{]*\[data-surface="user-cell"\][^{]*\[data-display-style="icon"\]/);
  assert.match(contentCss, /border-color:\s*rgb\(83, 100, 113\);/);
  assert.match(contentCss, /color:\s*rgb\(239, 243, 244\);/);
});

test('content styles enforce row flex layout on user cell actions with !important', () => {
  const contentCss = fs.readFileSync(path.join(__dirname, '..', 'src', 'content', 'main.css'), 'utf8');

  assert.match(contentCss, /\[data-easy-tweetblock-user-cell-actions\]\s*\{[^}]*align-items:\s*center\s*!important;/s);
  assert.match(contentCss, /\[data-easy-tweetblock-user-cell-actions\]\s*\{[^}]*display:\s*inline-flex\s*!important;/s);
  assert.match(contentCss, /\[data-easy-tweetblock-user-cell-actions\]\s*\{[^}]*flex-direction:\s*row\s*!important;/s);
  assert.match(contentCss, /\[data-easy-tweetblock-user-cell-actions\]\s*\{[^}]*flex-shrink:\s*0\s*!important;/s);
  assert.match(contentCss, /\[data-easy-tweetblock-user-cell-actions\]\s*\{[^}]*justify-content:\s*flex-end\s*!important;/s);
  assert.match(contentCss, /\[data-easy-tweetblock-user-cell-actions\]\s*>\s*\[aria-hidden="true"\]\s*\{[^}]*display:\s*none\s*!important;/s);
  assert.match(contentCss, /\[data-easy-tweetblock-user-cell-actions\]\s*>\s*button\[data-slot="xds-button"\]\s*\{[^}]*justify-content:\s*center\s*!important;[^}]*min-width:\s*100px\s*!important;/s);
});

test('setButtonState uses API-specific labels and titles for the experimental button', () => {
  const attributes = {};
  const button = {
    dataset: {
      kind: BUTTON_KINDS.api
    },
    disabled: false,
    textContent: '',
    title: '',
    setAttribute(name, value) {
      attributes[name] = value;
    }
  };

  setButtonState(button, 'idle', 'Felixmfdo');
  assert.equal(button.textContent, 'API');
  assert.equal(button.title, 'Try blocking @Felixmfdo via internal API');
  assert.equal(attributes['aria-label'], 'Try blocking @Felixmfdo via internal API');

  setButtonState(button, 'success', 'Felixmfdo');
  assert.equal(button.textContent, 'API ok');
  assert.equal(button.title, 'Blocked @Felixmfdo via internal API');
});

test('setButtonState uses list-specific titles for user cell buttons', (t) => {
  const attributes = {};
  setCurrentNativeButtonStyles({
    ...DEFAULT_PAGE_BLOCK_BUTTON_STYLES,
    [PAGE_BUTTON_STYLE_SURFACES.userCell]: PAGE_BLOCK_BUTTON_STYLES.text
  });
  t.after(() => {
    setCurrentNativeButtonStyles(DEFAULT_PAGE_BLOCK_BUTTON_STYLES);
  });
  const button = {
    dataset: {
      kind: BUTTON_KINDS.native,
      surface: 'user-cell',
      userCellBlockMode: 'block'
    },
    disabled: false,
    textContent: '',
    title: '',
    setAttribute(name, value) {
      attributes[name] = value;
    }
  };

  setButtonState(button, 'idle', 'Felixmfdo');
  assert.equal(button.title, 'Block @Felixmfdo from this list');

  setButtonState(button, 'success', 'Felixmfdo');
  assert.equal(button.title, 'Blocked @Felixmfdo from this list');
  assert.equal(attributes['aria-label'], 'Blocked @Felixmfdo from this list');

  button.dataset.userCellBlockMode = 'unblock';
  setButtonState(button, 'unblock', 'Felixmfdo');
  assert.equal(button.textContent, 'Unblock');
  assert.equal(button.title, 'Unblock @Felixmfdo from this list');
  assert.equal(button.disabled, false);

  setButtonState(button, 'running-unblock', 'Felixmfdo');
  assert.equal(button.textContent, 'Unblocking...');
  assert.equal(button.title, 'Unblocking @Felixmfdo from this list');

  setButtonState(button, 'error', 'Felixmfdo');
  assert.equal(button.textContent, 'Retry unblock');
  assert.equal(button.title, 'Retry unblock for @Felixmfdo from this list');
  assert.equal(attributes['aria-label'], 'Retry unblock for @Felixmfdo from this list');
});

test('setButtonState renders save-to-list labels and keeps listed buttons clickable for removal', (t) => {
  setCurrentUserCellAddButtonStyle(PAGE_BLOCK_BUTTON_STYLES.text);
  t.after(() => {
    setCurrentUserCellAddButtonStyle(DEFAULT_USER_CELL_ADD_BUTTON_STYLE);
  });
  const attributes = {
    'data-easy-tweetblock-action': BUTTON_ACTIONS.saveToList
  };
  const button = {
    dataset: {
      easyTweetblockAction: BUTTON_ACTIONS.saveToList,
      surface: 'user-cell'
    },
    disabled: false,
    getAttribute(name) {
      return attributes[name] || null;
    },
    innerHTML: '',
    textContent: '',
    title: '',
    setAttribute(name, value) {
      attributes[name] = value;
    }
  };

  setButtonState(button, 'idle', 'Felixmfdo');
  assert.equal(button.textContent, 'Add');
  assert.equal(button.title, 'Add @Felixmfdo to the active list');
  assert.equal(button.disabled, false);

  setButtonState(button, 'listed', 'Felixmfdo');
  assert.equal(button.textContent, 'Remove');
  assert.equal(button.title, 'Remove @Felixmfdo from the active list');
  assert.equal(button.disabled, false);

  setButtonState(button, 'running-remove', 'Felixmfdo');
  assert.equal(button.textContent, 'Removing...');
  assert.equal(button.title, 'Removing @Felixmfdo from the active list');
  assert.equal(button.disabled, true);

  setButtonState(button, 'error-remove', 'Felixmfdo');
  assert.equal(button.textContent, 'Retry remove');
  assert.equal(button.title, 'Retry removing @Felixmfdo from the active list');
  assert.equal(button.disabled, false);

});

test('setButtonState renders save-to-list icons (plus and checkmark) in icon mode', (t) => {
  setCurrentUserCellAddButtonStyle(PAGE_BLOCK_BUTTON_STYLES.icon);
  t.after(() => {
    setCurrentUserCellAddButtonStyle(DEFAULT_USER_CELL_ADD_BUTTON_STYLE);
  });
  const button = createButtonElementStub({
    attributes: {
      [BUTTON_ACTION_ATTRIBUTE]: BUTTON_ACTIONS.saveToList
    },
    dataset: {
      easyTweetblockAction: BUTTON_ACTIONS.saveToList,
      surface: 'user-cell'
    }
  });

  setButtonState(button, 'idle', 'Felixmfdo');
  assert.match(getRenderedButtonIconPath(button), /^M11\.25 4\.75/);

  setButtonState(button, 'listed', 'Felixmfdo');
  assert.match(getRenderedButtonIconPath(button), /^M9\.55 16\.94/);

  setButtonState(button, 'running-remove', 'Felixmfdo');
  assert.match(getRenderedButtonIconPath(button), /^M9\.55 16\.94/);

  setButtonState(button, 'error-remove', 'Felixmfdo');
  assert.match(getRenderedButtonIconPath(button), /^M9\.55 16\.94/);

  setButtonState(button, 'success', 'Felixmfdo');
  assert.match(getRenderedButtonIconPath(button), /^M9\.55 16\.94/);
});

test('setButtonState keeps the block icon for user-cell success states in icon mode', (t) => {
  setCurrentNativeButtonStyles({
    ...DEFAULT_PAGE_BLOCK_BUTTON_STYLES,
    [PAGE_BUTTON_STYLE_SURFACES.userCell]: PAGE_BLOCK_BUTTON_STYLES.icon
  });
  t.after(() => {
    setCurrentNativeButtonStyles(DEFAULT_PAGE_BLOCK_BUTTON_STYLES);
  });
  const button = createButtonElementStub({
    dataset: {
      kind: BUTTON_KINDS.native,
      surface: 'user-cell'
    }
  });

  setButtonState(button, 'idle', 'Felixmfdo');
  assert.match(getRenderedButtonIconPath(button), /^M12 3\.75/);

  setButtonState(button, 'success', 'Felixmfdo');
  assert.match(getRenderedButtonIconPath(button), /^M12 3\.75/);

  setButtonState(button, 'blocked', 'Felixmfdo');
  assert.match(getRenderedButtonIconPath(button), /^M12 3\.75/);
});

test('setButtonState keeps the block icon for non-list native buttons after success', (t) => {
  setCurrentNativeButtonStyles({
    ...DEFAULT_PAGE_BLOCK_BUTTON_STYLES,
    [PAGE_BUTTON_STYLE_SURFACES.tweet]: PAGE_BLOCK_BUTTON_STYLES.icon
  });
  t.after(() => {
    setCurrentNativeButtonStyles(DEFAULT_PAGE_BLOCK_BUTTON_STYLES);
  });
  const button = createButtonElementStub({
    dataset: {
      kind: BUTTON_KINDS.native,
      surface: 'tweet'
    }
  });

  setButtonState(button, 'success', 'Felixmfdo');
  assert.match(getRenderedButtonIconPath(button), /^M12 3\.75/);
});

test('setButtonState recalculates display style from current settings instead of cached dataset', (t) => {
  t.after(() => {
    setCurrentNativeButtonStyles(DEFAULT_PAGE_BLOCK_BUTTON_STYLES);
    setCurrentUserCellAddButtonStyle(DEFAULT_USER_CELL_ADD_BUTTON_STYLE);
  });

  setCurrentNativeButtonStyles({
    ...DEFAULT_PAGE_BLOCK_BUTTON_STYLES,
    [PAGE_BUTTON_STYLE_SURFACES.tweet]: PAGE_BLOCK_BUTTON_STYLES.text
  });

  const nativeButton = createButtonElementStub({
    dataset: {
      displayStyle: PAGE_BLOCK_BUTTON_STYLES.icon,
      kind: BUTTON_KINDS.native,
      surface: PAGE_BUTTON_STYLE_SURFACES.tweet
    }
  });

  setButtonState(nativeButton, 'idle', 'Felixmfdo');
  assert.equal(nativeButton.dataset.displayStyle, PAGE_BLOCK_BUTTON_STYLES.text);
  assert.equal(nativeButton.textContent, 'Block');

  setCurrentNativeButtonStyles({
    ...DEFAULT_PAGE_BLOCK_BUTTON_STYLES,
    [PAGE_BUTTON_STYLE_SURFACES.tweet]: PAGE_BLOCK_BUTTON_STYLES.icon
  });
  setButtonState(nativeButton, 'error', 'Felixmfdo');
  assert.equal(nativeButton.dataset.displayStyle, PAGE_BLOCK_BUTTON_STYLES.icon);
  assert.match(getRenderedButtonIconPath(nativeButton), /^M12 3\.75/);

  setCurrentUserCellAddButtonStyle(PAGE_BLOCK_BUTTON_STYLES.icon);

  const listButton = createButtonElementStub({
    attributes: {
      [BUTTON_ACTION_ATTRIBUTE]: BUTTON_ACTIONS.saveToList
    },
    dataset: {
      displayStyle: PAGE_BLOCK_BUTTON_STYLES.text,
      easyTweetblockAction: BUTTON_ACTIONS.saveToList,
      surface: PAGE_BUTTON_STYLE_SURFACES.userCell
    }
  });

  setButtonState(listButton, 'idle', 'Felixmfdo');
  assert.equal(listButton.dataset.displayStyle, PAGE_BLOCK_BUTTON_STYLES.icon);
  assert.match(getRenderedButtonIconPath(listButton), /^M11\.25 4\.75/);

  setCurrentUserCellAddButtonStyle(PAGE_BLOCK_BUTTON_STYLES.text);
  setButtonState(listButton, 'listed', 'Felixmfdo');
  assert.equal(listButton.dataset.displayStyle, PAGE_BLOCK_BUTTON_STYLES.text);
  assert.equal(listButton.textContent, 'Remove');
});

test('waitForElement resolves when an element appears and rejects on timeout', async (t) => {
  const originalSetTimeout = globalThis.setTimeout;
  let callCount = 0;
  const match = { id: 'ready' };

  t.after(() => {
    globalThis.setTimeout = originalSetTimeout;
  });

  globalThis.setTimeout = (callback) => {
    callback();
    return 0;
  };

  const resolved = await waitForElement('.match', {
    querySelector() {
      callCount += 1;
      return callCount === 2 ? match : null;
    }
  }, 100);

  assert.equal(resolved, match);
  await assert.rejects(waitForElement('.missing', {
    querySelector() {
      return null;
    }
  }, 0), /Timed out waiting for \.missing/);
});

test('runNativeBlockFlow clicks the caret, block action, and confirmation button', async () => {
  const clickOrder = [];
  const caretButton = {
    click() {
      clickOrder.push('caret');
    }
  };
  const blockMenuItem = {
    click() {
      clickOrder.push('menu');
    }
  };
  const confirmButton = {
    click() {
      clickOrder.push('confirm');
    }
  };

  await runNativeBlockFlow({
    querySelector(selector) {
      return selector === SELECTORS.caretButton ? caretButton : null;
    }
  }, {
    querySelector(selector) {
      if (selector === SELECTORS.blockMenuItem) {
        return blockMenuItem;
      }

      if (selector === SELECTORS.blockConfirmButton) {
        return confirmButton;
      }

      return null;
    }
  });

  assert.deepEqual(clickOrder, ['caret', 'menu', 'confirm']);
});

test('runNativeBlockFlow ignores destructive confirm buttons from unrelated dialogs', async () => {
  const clickOrder = [];
  const caretButton = {
    click() {
      clickOrder.push('caret');
    }
  };
  const blockMenuItem = {
    click() {
      clickOrder.push('menu');
    }
  };
  const otherConfirm = {
    closest() {
      return { textContent: 'Delete post? This cannot be undone.' };
    },
    click() {
      clickOrder.push('other');
    }
  };
  const blockConfirm = {
    closest() {
      return { textContent: 'Block @NASAKennedy? They will no longer be able to engage.' };
    },
    click() {
      clickOrder.push('confirm');
    }
  };

  await runNativeBlockFlow({
    querySelector(selector) {
      if (selector === SELECTORS.caretButton) {
        return caretButton;
      }

      if (selector === SELECTORS.profileLink) {
        return {
          getAttribute(name) {
            return name === 'href' ? '/NASAKennedy' : null;
          }
        };
      }

      if (selector === SELECTORS.permalink) {
        return {
          getAttribute(name) {
            return name === 'href' ? '/NASAKennedy/status/1' : null;
          }
        };
      }

      return null;
    }
  }, {
    querySelector(selector) {
      if (selector === SELECTORS.blockMenuItem) {
        return blockMenuItem;
      }

      if (selector === SELECTORS.blockConfirmButton) {
        return otherConfirm;
      }

      return null;
    },
    querySelectorAll(selector) {
      return selector === SELECTORS.blockConfirmButton
        ? [otherConfirm, blockConfirm]
        : [];
    }
  });

  assert.deepEqual(clickOrder, ['caret', 'menu', 'confirm']);
});

test('runNativeBlockFlow requires the tweet caret button', async () => {
  await assert.rejects(runNativeBlockFlow({
    querySelector() {
      return null;
    }
  }, {
    querySelector() {
      return null;
    }
  }), /Missing tweet caret button/);
});

test('readCookieValue and getCsrfToken parse cookie values safely', () => {
  const cookieSource = 'lang=en; ct0=abc123%3Dtoken; theme=dark';

  assert.equal(readCookieValue(cookieSource, 'ct0'), 'abc123=token');
  assert.equal(readCookieValue(cookieSource, 'missing'), null);
  assert.equal(getCsrfToken({ cookie: cookieSource }), 'abc123=token');
});

test('getClientLanguage returns the page language primary tag', () => {
  assert.equal(getClientLanguage({ documentElement: { lang: 'pl-PL' } }), 'pl');
  assert.equal(getClientLanguage({ documentElement: { lang: '' } }), 'en');
});

test('buildXApiHeaders includes the shared web bearer and csrf token', () => {
  const headers = buildXApiHeaders({
    cookie: 'ct0=token123',
    documentElement: { lang: 'en-US' }
  }, {
    'content-type': 'application/x-www-form-urlencoded'
  });

  assert.equal(headers.authorization.startsWith('Bearer '), true);
  assert.equal(headers['x-csrf-token'], 'token123');
  assert.equal(headers['x-twitter-client-language'], 'en');
  assert.equal(headers['content-type'], 'application/x-www-form-urlencoded');
});

test('buildUserLookupUrls targets the x-web UserByScreenName query with Relay variables', () => {
  const urls = buildUserLookupUrls('Felixmfdo', 'https://x.com');
  const lookupUrl = new URL(urls[0]);
  const variables = JSON.parse(lookupUrl.searchParams.get('variables'));
  const providerVariables = Object.fromEntries(
    Object.entries(variables).filter(([key]) => key.startsWith('__relay_internal__pv__'))
  );

  assert.equal(urls.length, 1);
  assert.equal(lookupUrl.origin, 'https://x.com');
  assert.equal(lookupUrl.pathname, '/i/api/graphql/GKel4CWaF_QgTXfO5guBEA/UserByScreenName');
  assert.equal(variables.screenName, 'Felixmfdo');
  assert.equal(variables.withIdentity, false);
  assert.equal('screen_name' in variables, false);
  assert.equal('withGrokTranslatedBio' in variables, false);
  assert.equal(lookupUrl.searchParams.has('features'), false);
  assert.equal(lookupUrl.searchParams.has('fieldToggles'), false);
  assert.deepEqual(
    Object.keys(providerVariables).sort(),
    [...EXPECTED_USER_BY_SCREEN_NAME_PROVIDED_VARIABLE_NAMES].sort()
  );
  assert.deepEqual(providerVariables, {
    __relay_internal__pv__xclientsfeaturesappviewercansendmoneyrelayprovider: false,
    __relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider: true
  });
});

test('buildFollowersLookupUrls targets the x-web followersQuery with Relay variables', () => {
  const urls = buildFollowersLookupUrls('Google', {
    baseOrigin: 'https://x.com',
    count: 20,
    cursor: 'bottom-cursor'
  });
  const lookupUrl = new URL(urls[0]);
  const variables = JSON.parse(lookupUrl.searchParams.get('variables'));
  const providerVariables = Object.fromEntries(
    Object.entries(variables).filter(([key]) => key.startsWith('__relay_internal__pv__'))
  );

  assert.equal(urls.length, 1);
  assert.equal(lookupUrl.pathname, '/i/api/graphql/XO1grMZIsFy1YSyn6VDfkA/followersQuery');
  assert.equal(variables.screenName, 'Google');
  assert.equal(variables.count, 20);
  assert.equal(variables.cursor, 'bottom-cursor');
  assert.equal('userId' in variables, false);
  assert.equal('includePromotedContent' in variables, false);
  assert.equal('withGrokTranslatedBio' in variables, false);
  assert.equal(lookupUrl.searchParams.has('features'), false);
  assert.deepEqual(
    Object.keys(providerVariables).sort(),
    [...EXPECTED_FOLLOW_TIMELINE_PROVIDED_VARIABLE_NAMES].sort()
  );
  assert.equal(providerVariables.__relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider, true);
  assert.equal(
    Object.entries(providerVariables)
      .filter(([key, value]) => key !== '__relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider' && value !== false)
      .length,
    0
  );
});

test('buildFollowersLookupUrls targets the x-web followingQuery for the following source', () => {
  const urls = buildFollowersLookupUrls('Google', {
    baseOrigin: 'https://x.com',
    source: 'following'
  });
  const lookupUrl = new URL(urls[0]);
  const variables = JSON.parse(lookupUrl.searchParams.get('variables'));
  const providerVariables = Object.fromEntries(
    Object.entries(variables).filter(([key]) => key.startsWith('__relay_internal__pv__'))
  );

  assert.equal(urls.length, 1);
  assert.equal(lookupUrl.pathname, '/i/api/graphql/CXZm7bhLdirFljJhiA2mKg/followingQuery');
  assert.equal(variables.screenName, 'Google');
  assert.equal(variables.count, 20);
  assert.equal('cursor' in variables, false);
  assert.deepEqual(
    Object.keys(providerVariables).sort(),
    [...EXPECTED_FOLLOW_TIMELINE_PROVIDED_VARIABLE_NAMES].sort()
  );
  assert.equal(providerVariables.__relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider, true);
  assert.equal(
    Object.entries(providerVariables)
      .filter(([key, value]) => key !== '__relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider' && value !== false)
      .length,
    0
  );
});

test('buildFollowersLookupUrls clamps count without treating zero as missing', () => {
  const urls = buildFollowersLookupUrls('Google', {
    baseOrigin: 'https://x.com',
    count: 0
  });

  assert.equal(JSON.parse(new URL(urls[0]).searchParams.get('variables')).count, 1);
});

test('buildFollowersLookupUrls defaults to twenty and clamps larger counts', () => {
  const defaultUrls = buildFollowersLookupUrls('Google', {
    baseOrigin: 'https://x.com'
  });
  const largerUrls = buildFollowersLookupUrls('Google', {
    baseOrigin: 'https://x.com',
    count: 50
  });

  assert.equal(FOLLOWERS_PAGE_SIZE, 20);
  assert.equal(JSON.parse(new URL(defaultUrls[0]).searchParams.get('variables')).count, 20);
  assert.equal(JSON.parse(new URL(largerUrls[0]).searchParams.get('variables')).count, 20);
});

test('buildFollowersLookupUrls returns no URLs without a usable screen name', () => {
  assert.deepEqual(buildFollowersLookupUrls('', { baseOrigin: 'https://x.com' }), []);
  assert.deepEqual(buildFollowersLookupUrls('@', { baseOrigin: 'https://x.com' }), []);
});

test('parseUserLookupRestId reads rest_id from common response shapes', () => {
  assert.equal(parseUserLookupRestId({
    data: {
      user: {
        result: {
          rest_id: '123'
        }
      }
    }
  }), '123');

  assert.equal(parseUserLookupRestId({
    data: {
      user_result_by_screen_name: {
        result: {
          rest_id: '456'
        }
      }
    }
  }), '456');

  assert.equal(parseUserLookupRestId({ data: {} }), null);
});

test('parseFollowersPage reads followersQuery timeline users, blocking state, and cursor_type', () => {
  const page = parseFollowersPage({
    data: {
      user_result_by_screen_name: {
        result: {
          __typename: 'User',
          followers_timeline: {
            timeline: {
              instructions: [{
                entries: [
                  {
                    content: {
                      itemContent: {
                        user_results: {
                          result: {
                            core: { screen_name: 'Alice' },
                            relationship_perspectives: { blocking: false },
                            rest_id: '101'
                          }
                        }
                      }
                    }
                  },
                  {
                    content: {
                      itemContent: {
                        user_results: {
                          result: {
                            legacy: { screen_name: 'Bob' },
                            relationship_perspectives: { blocking: true, blocked_by: true },
                            rest_id: '202'
                          }
                        }
                      }
                    }
                  },
                  {
                    content: {
                      cursor_type: 'Bottom',
                      value: 'cursor-bottom'
                    }
                  },
                  {
                    content: {
                      cursor_type: 'Top',
                      value: 'cursor-top'
                    }
                  }
                ]
              }]
            }
          }
        }
      }
    }
  }, 'followers');

  assert.deepEqual(page, {
    hasNext: true,
    nextCursor: 'cursor-bottom',
    users: [
      {
        blockedBy: false,
        blocking: false,
        restId: '101',
        username: 'alice'
      },
      {
        blockedBy: true,
        blocking: true,
        restId: '202',
        username: 'bob'
      }
    ]
  });
});

test('parseFollowersPage reads following_timeline for the following source and supports cursorType fallback', () => {
  const page = parseFollowersPage({
    data: {
      user_result_by_screen_name: {
        result: {
          __typename: 'User',
          following_timeline: {
            timeline: {
              instructions: [{
                entries: [
                  {
                    content: {
                      itemContent: {
                        user_results: {
                          result: {
                            core: { screen_name: 'Carol' },
                            relationship_perspectives: { blocking: false },
                            rest_id: '303'
                          }
                        }
                      }
                    }
                  },
                  {
                    content: {
                      cursorType: 'Bottom',
                      value: 'following-cursor'
                    }
                  }
                ]
              }]
            }
          }
        }
      }
    }
  }, 'following');

  assert.deepEqual(page, {
    hasNext: true,
    nextCursor: 'following-cursor',
    users: [
      {
        blockedBy: false,
        blocking: false,
        restId: '303',
        username: 'carol'
      }
    ]
  });
});

test('parseFollowersPage throws when the GraphQL response contains errors', () => {
  assert.throws(
    () => parseFollowersPage({
      errors: [{ message: 'PersistedQueryNotFound' }]
    }, 'followers'),
    /followersQuery.*PersistedQueryNotFound/
  );
});

test('parseFollowersPage throws when the expected timeline is missing instead of returning an empty page', () => {
  assert.throws(
    () => parseFollowersPage({
      data: {
        user_result_by_screen_name: {
          result: {
            __typename: 'User',
            following_timeline: {
              timeline: {
                instructions: []
              }
            }
          }
        }
      }
    }, 'followers'),
    /followers_timeline/
  );

  assert.throws(
    () => parseFollowersPage({
      data: {
        user: {
          result: {
            timeline: {
              timeline: {
                instructions: []
              }
            }
          }
        }
      }
    }, 'followers'),
    /followers_timeline/
  );
});

test('parseFollowersPage throws when a user entry has no blocking state', () => {
  assert.throws(
    () => parseFollowersPage({
      data: {
        user_result_by_screen_name: {
          result: {
            followers_timeline: {
              timeline: {
                instructions: [{
                  entries: [{
                    content: {
                      itemContent: {
                        user_results: {
                          result: {
                            core: { screen_name: 'Alice' },
                            rest_id: '101'
                          }
                        }
                      }
                    }
                  }]
                }]
              }
            }
          }
        }
      }
    }, 'followers'),
    /blocking/
  );
});

test('lookupUserRestId retries stale query ids until one returns rest_id', async () => {
  const requestedUrls = [];
  const cache = new Map();
  const responses = [
    {
      ok: false,
      status: 404
    },
    {
      ok: true,
      async json() {
        return {
          data: {
            user: {
              result: {
                rest_id: '2057563419742486528'
              }
            }
          }
        };
      }
    }
  ];

  async function fetchImpl(url) {
    requestedUrls.push(url);
    return responses.shift();
  }

  const restId = await lookupUserRestId('Felixmfdo', {
    cache,
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl,
    queryIds: ['staleQueryId', 'workingQueryId']
  });

  assert.equal(restId, '2057563419742486528');
  assert.equal(cache.get('felixmfdo'), '2057563419742486528');
  assert.equal(requestedUrls.length, 2);
  assert.equal(requestedUrls[0].includes('/staleQueryId/UserByScreenName'), true);
  assert.equal(requestedUrls[1].includes('/workingQueryId/UserByScreenName'), true);

  const lookupVariables = JSON.parse(new URL(requestedUrls[0]).searchParams.get('variables'));
  assert.equal(lookupVariables.screenName, 'Felixmfdo');
  assert.equal(lookupVariables.withIdentity, false);
});

test('lookupUserRestId discovers a new UserByScreenName query id after a 404', async (t) => {
  const originalCache = globalThis.EasyTweetBlockContent.contentState.graphqlQueryIdCache;
  globalThis.EasyTweetBlockContent.contentState.graphqlQueryIdCache = new Map();

  t.after(() => {
    globalThis.EasyTweetBlockContent.contentState.graphqlQueryIdCache = originalCache;
  });

  const requestedUrls = [];
  const documentRef = {
    baseURI: 'https://x.com/Felixmfdo',
    cookie: 'ct0=token123',
    documentElement: { lang: 'en-US' },
    location: { origin: 'https://x.com' },
    querySelectorAll() {
      return [{ src: 'https://abs.twimg.com/x-web/x-web/assets/startup.js' }];
    }
  };

  async function fetchImpl(url) {
    requestedUrls.push(url);

    if (url.includes('/staleLookupQueryId/UserByScreenName')) {
      return {
        ok: false,
        status: 404
      };
    }

    if (url === 'https://abs.twimg.com/x-web/x-web/assets/startup.js') {
      return {
        ok: true,
        async text() {
          return 'params:{id:`discoveredUserLookupId`,metadata:{},name:`UserByScreenName`,operationKind:`query`,text:null}';
        }
      };
    }

    return {
      ok: true,
      async json() {
        return {
          data: {
            user_result_by_screen_name: {
              result: {
                rest_id: '2057563419742486528'
              }
            }
          }
        };
      }
    };
  }

  const restId = await lookupUserRestId('Felixmfdo', {
    cache: new Map(),
    documentRef,
    fetchImpl,
    queryIds: ['staleLookupQueryId']
  });

  assert.equal(restId, '2057563419742486528');
  assert.equal(requestedUrls.length, 3);
  assert.equal(requestedUrls[0].includes('/staleLookupQueryId/UserByScreenName'), true);
  assert.equal(requestedUrls[1], 'https://abs.twimg.com/x-web/x-web/assets/startup.js');
  assert.equal(requestedUrls[2].includes('/discoveredUserLookupId/UserByScreenName'), true);
});

test('lookupUserRestId throws a concise error on non-404 failures without running discovery', async () => {
  let requestCount = 0;

  await assert.rejects(lookupUserRestId('Felixmfdo', {
    cache: new Map(),
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' },
      querySelectorAll() {
        throw new Error('discovery should not run for non-404 failures');
      }
    },
    fetchImpl: async () => {
      requestCount += 1;
      return {
        ok: false,
        status: 429,
        async text() {
          return '{"errors":[{"message":"Rate limit exceeded"}]}';
        }
      };
    },
    queryIds: ['firstWorkingQueryId', 'secondWorkingQueryId']
  }), (error) => /UserByScreenName request failed with HTTP 429: Rate limit exceeded/.test(error.message)
    && !error.message.includes('variables=')
    && !error.message.includes('firstWorkingQueryId'));
  assert.equal(requestCount, 1);
});

test('lookupUserRestId rejects GraphQL errors without caching a rest_id', async () => {
  const cache = new Map();

  await assert.rejects(lookupUserRestId('Felixmfdo', {
    cache,
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl: async () => ({
      ok: true,
      async json() {
        return {
          data: {
            user_result_by_screen_name: {
              result: {
                rest_id: '123'
              }
            }
          },
          errors: [{ message: 'User is unavailable' }]
        };
      }
    }),
    queryIds: ['workingQueryId']
  }), /UserByScreenName returned GraphQL errors: User is unavailable/);
  assert.equal(cache.size, 0);
});

test('lookupUserRestId rejects invalid rest_id values without caching them', async () => {
  const cache = new Map();

  await assert.rejects(lookupUserRestId('Felixmfdo', {
    cache,
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl: async () => ({
      ok: true,
      async json() {
        return {
          data: {
            user_result_by_screen_name: {
              result: {
                rest_id: { invalid: true }
              }
            }
          }
        };
      }
    }),
    queryIds: ['workingQueryId']
  }), /UserByScreenName response did not include a valid rest_id/);
  assert.equal(cache.size, 0);
});

test('lookupUserRestId throws a schema error after a 404 without running discovery', async () => {
  const requestedUrls = [];

  await assert.rejects(lookupUserRestId('Felixmfdo', {
    cache: new Map(),
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' },
      querySelectorAll() {
        throw new Error('discovery should not run after a successful HTTP response with invalid schema');
      }
    },
    fetchImpl: async (url) => {
      requestedUrls.push(url);

      if (url.includes('/firstLookupQueryId/UserByScreenName')) {
        return { ok: false, status: 404 };
      }

      return {
        ok: true,
        async json() {
          return {
            data: {
              user_result_by_screen_name: {
                result: {
                  __typename: 'User'
                }
              }
            }
          };
        }
      };
    },
    queryIds: ['firstLookupQueryId', 'secondLookupQueryId']
  }), /UserByScreenName response did not include a valid rest_id/);
  assert.equal(requestedUrls.length, 2);
  assert.equal(requestedUrls[1].includes('/secondLookupQueryId/UserByScreenName'), true);
});

test('lookupUserRestId stops on a request exception without trying another query id', async () => {
  let requestCount = 0;

  await assert.rejects(lookupUserRestId('Felixmfdo', {
    cache: new Map(),
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl: async () => {
      requestCount += 1;
      throw new Error('network down');
    },
    queryIds: ['firstLookupQueryId', 'secondLookupQueryId']
  }), /network down/);
  assert.equal(requestCount, 1);
});

test('fetchFollowersPage retries stale followers query ids until one returns a page', async () => {
  const requestedUrls = [];
  const responses = [
    {
      ok: false,
      status: 404
    },
    {
      ok: true,
      async json() {
        return {
          data: {
            user_result_by_screen_name: {
              result: {
                rest_id: '999',
                followers_timeline: {
                  timeline: {
                    instructions: [{
                      entries: [{
                        content: {
                          itemContent: {
                            user_results: {
                              result: {
                                core: { screen_name: 'Alice' },
                                relationship_perspectives: { blocking: false },
                                rest_id: '101'
                              }
                            }
                          }
                        }
                      }]
                    }]
                  }
                }
              }
            }
          }
        };
      }
    }
  ];

  async function fetchImpl(url) {
    requestedUrls.push(url);
    return responses.shift();
  }

  const page = await fetchFollowersPage('Google', {
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl,
    queryIds: ['staleFollowersQueryId', 'workingFollowersQueryId']
  });

  assert.equal(page.users.length, 1);
  assert.equal(page.users[0].username, 'alice');
  assert.equal(requestedUrls.length, 2);
  assert.equal(requestedUrls[0].includes('/staleFollowersQueryId/followersQuery'), true);
  assert.equal(requestedUrls[1].includes('/workingFollowersQueryId/followersQuery'), true);
  assert.equal(JSON.parse(new URL(requestedUrls[0]).searchParams.get('variables')).screenName, 'Google');
});

test('fetchFollowersPage sends cursor and count in followersQuery variables', async () => {
  const requestedUrls = [];

  await fetchFollowersPage('@Google', {
    count: 20,
    cursor: 'bottom-cursor',
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl: async (url) => {
      requestedUrls.push(url);
      return {
        ok: true,
        async json() {
          return {
            data: {
              user_result_by_screen_name: {
                result: {
                  followers_timeline: {
                    timeline: {
                      instructions: []
                    }
                  }
                }
              }
            }
          };
        }
      };
    },
    queryIds: ['workingFollowersQueryId']
  });

  const variables = JSON.parse(new URL(requestedUrls[0]).searchParams.get('variables'));
  assert.equal(variables.screenName, 'Google');
  assert.equal(variables.count, 20);
  assert.equal(variables.cursor, 'bottom-cursor');
  assert.equal(variables.__relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider, true);
});

test('fetchFollowersPage throws immediately on non-404 responses without running discovery', async () => {
  let requestCount = 0;

  await assert.rejects(fetchFollowersPage('Google', {
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' },
      querySelectorAll() {
        throw new Error('discovery should not run for non-404 failures');
      }
    },
    fetchImpl: async () => {
      requestCount += 1;
      return {
        ok: false,
        status: 422,
        async text() {
          return '{"errors":[{"code":"GRAPHQL_VALIDATION_FAILED","message":"must be defined"}]}';
        }
      };
    },
    queryIds: ['firstWorkingQueryId', 'secondWorkingQueryId']
  }), /followersQuery request failed with HTTP 422: GRAPHQL_VALIDATION_FAILED: must be defined/);
  assert.equal(requestCount, 1);
});

test('fetchFollowersPage stops on a request exception without trying another query id', async () => {
  let requestCount = 0;

  await assert.rejects(fetchFollowersPage('Google', {
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl: async () => {
      requestCount += 1;
      throw new Error('network down');
    },
    queryIds: ['firstWorkingQueryId', 'secondWorkingQueryId']
  }), /network down/);
  assert.equal(requestCount, 1);
});

test('fetchFollowersPage propagates schema errors without running discovery', async () => {
  let requestCount = 0;

  await assert.rejects(fetchFollowersPage('Google', {
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' },
      querySelectorAll() {
        throw new Error('discovery should not run when the payload schema is incompatible');
      }
    },
    fetchImpl: async () => {
      requestCount += 1;
      return {
        ok: true,
        async json() {
          return {
            data: {
              user_result_by_screen_name: {
                result: {
                  __typename: 'User'
                }
              }
            }
          };
        }
      };
    },
    queryIds: ['firstWorkingQueryId', 'secondWorkingQueryId']
  }), /followers_timeline/);
  assert.equal(requestCount, 1);
});

test('fetchFollowersPage surfaces invalid HTML bodies with a clear JSON parse error', async () => {
  await assert.rejects(fetchFollowersPage('Google', {
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' },
      querySelectorAll() {
        return [];
      }
    },
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      headers: {
        get(name) {
          return name === 'content-type' ? 'text/html' : null;
        }
      },
      async text() {
        return '<!DOCTYPE html><html><body>Challenge</body></html>';
      }
    }),
    queryIds: ['workingFollowersQueryId']
  }), /returned invalid JSON \(status 200, content-type text\/html\): <!DOCTYPE html><html><body>Challenge<\/body><\/html>/);
});

test('fetchFollowersPage propagates abort while reading a non-ok response body', async () => {
  const controller = new AbortController();
  const abortError = new Error('Scan canceled.');
  abortError.name = 'AbortError';

  await assert.rejects(fetchFollowersPage('Google', {
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl: async () => ({
      ok: false,
      status: 429,
      async text() {
        controller.abort(abortError);
        throw abortError;
      }
    }),
    queryIds: ['workingFollowersQueryId'],
    signal: controller.signal
  }), (error) => error === abortError);
});

test('fetchFollowersPage propagates abort while reading a successful JSON response body', async () => {
  const controller = new AbortController();
  const abortError = new Error('Scan canceled.');
  abortError.name = 'AbortError';

  await assert.rejects(fetchFollowersPage('Google', {
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl: async () => ({
      ok: true,
      async json() {
        controller.abort(abortError);
        throw abortError;
      }
    }),
    queryIds: ['workingFollowersQueryId'],
    signal: controller.signal
  }), (error) => error === abortError);
});

test('lookupUserRestId reuses the current tab cache without another network lookup', async () => {
  const requestedUrls = [];
  const cache = new Map([
    ['felixmfdo', '2057563419742486528']
  ]);

  async function fetchImpl(url) {
    requestedUrls.push(url);
    throw new Error('fetch should not run when rest_id is cached');
  }

  const restId = await lookupUserRestId('Felixmfdo', {
    cache,
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl,
    queryIds: ['workingQueryId']
  });

  assert.equal(restId, '2057563419742486528');
  assert.deepEqual(requestedUrls, []);
});

test('lookupUserRestId includes generated x-client-transaction-id when available', async (t) => {
  const requestedHeaders = [];
  const originalGenerator = globalThis.EasyTweetBlockContent.tryGenerateXClientTransactionId;

  t.after(() => {
    globalThis.EasyTweetBlockContent.tryGenerateXClientTransactionId = originalGenerator;
  });

  globalThis.EasyTweetBlockContent.tryGenerateXClientTransactionId = async (method, path) => {
    assert.equal(method, 'GET');
    assert.equal(path, '/i/api/graphql/workingQueryId/UserByScreenName');
    return 'generated-transaction-id';
  };

  async function fetchImpl(_url, options = {}) {
    requestedHeaders.push(options.headers || {});

    return {
      ok: true,
      async json() {
        return {
          data: {
            user: {
              result: {
                rest_id: '2057563419742486528'
              }
            }
          }
        };
      }
    };
  }

  await lookupUserRestId('Felixmfdo', {
    cache: new Map(),
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl,
    queryIds: ['workingQueryId']
  });

  assert.equal(requestedHeaders[0]['x-client-transaction-id'], 'generated-transaction-id');
});

test('normalizeFollowerBlockCandidate and createFollowerBlockCandidates keep usable unique candidates only', () => {
  assert.deepEqual(normalizeFollowerBlockCandidate({ restId: '101', username: '@Alice' }), {
    restId: '101',
    username: 'alice'
  });
  assert.equal(normalizeFollowerBlockCandidate({ username: 'bad-name' }), null);

  assert.deepEqual(createFollowerBlockCandidates([
    { restId: '101', username: 'Alice' },
    { restId: '101', username: 'AliceAgain' },
    { username: 'Bob' },
    { username: 'bad-name' }
  ]), [
    { restId: '101', username: 'alice' },
    { restId: null, username: 'bob' }
  ]);
});

test('createFollowerBlockCandidates deduplicates a user appearing in both restId and username forms', () => {
  assert.deepEqual(createFollowerBlockCandidates([
    { restId: '101', username: 'Alice' },
    { username: 'Alice' }
  ]), [
    { restId: '101', username: 'alice' }
  ]);

  assert.deepEqual(createFollowerBlockCandidates([
    { username: 'Alice' },
    { restId: '101', username: 'Alice' }
  ]), [
    { restId: null, username: 'alice' }
  ]);

  assert.deepEqual(createFollowerBlockCandidates([
    { restId: '101', username: 'Alice' },
    { restId: '101', username: 'OtherName' }
  ]), [
    { restId: '101', username: 'alice' }
  ]);
});

function createFollowersLookupResponse(restId = '999') {
  return {
    ok: true,
    async json() {
      return {
        data: {
          user_result_by_screen_name: {
            result: {
              rest_id: restId
            }
          }
        }
      };
    }
  };
}

function createFollowersUserEntry(screenName, restId, blocking = false) {
  return {
    content: {
      itemContent: {
        user_results: {
          result: {
            __typename: 'User',
            core: { screen_name: screenName },
            relationship_perspectives: { blocked_by: false, blocking },
            rest_id: restId
          }
        }
      }
    }
  };
}

function createFollowersBottomCursorEntry(cursor) {
  return {
    content: {
      cursor_type: 'Bottom',
      value: cursor
    }
  };
}

function createFollowersTimelineResponse(entries, source = 'followers', ownerRestId = '999') {
  const timelineField = source === 'following' ? 'following_timeline' : 'followers_timeline';
  const result = {
    __typename: 'User',
    id: Buffer.from(`User:${ownerRestId}`, 'utf8').toString('base64'),
    [timelineField]: {
      timeline: {
        instructions: [{ entries }]
      }
    }
  };

  if (source !== 'following') {
    result.rest_id = ownerRestId;
  }

  return {
    ok: true,
    async json() {
      return {
        data: {
          user_result_by_screen_name: {
            result
          }
        }
      };
    }
  };
}

function createFollowersScanDocument(pathname = '/targetuser/followers') {
  return {
    cookie: 'ct0=token123',
    documentElement: { lang: 'en-US' },
    location: {
      origin: 'https://x.com',
      pathname
    }
  };
}

test('scanFollowersForBlocking skips already blocked followers and fills the candidate limit independently of the block limit', async () => {
  const requestedFollowersUrls = [];

  async function fetchImpl(url) {
    if (url.includes('/UserByScreenName')) {
      return createFollowersLookupResponse();
    }

    requestedFollowersUrls.push(url);

    return createFollowersTimelineResponse([
      createFollowersUserEntry('AlreadyBlocked', '301', true),
      createFollowersUserEntry('AlreadyBlockedAgain', '301', true),
      createFollowersUserEntry('Alice', '101'),
      createFollowersUserEntry('Bob', '202'),
      createFollowersBottomCursorEntry('cursor-bottom')
    ]);
  }

  const preview = await scanFollowersForBlocking({
    blockLimit: 1,
    scanLimit: 2
  }, {
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: {
        origin: 'https://x.com',
        pathname: '/targetuser/followers'
      }
    },
    fetchImpl,
    queryIds: ['followersWorkingQueryId'],
    userLookupQueryIds: ['workingUserLookup']
  });

  assert.equal(preview.targetScreenName, 'targetuser');
  assert.equal(preview.targetRestId, '999');
  assert.equal(preview.scannedCount, 4);
  assert.equal(preview.alreadyBlockedCount, 1);
  assert.equal(preview.readyCount, 2);
  assert.equal(preview.stoppedByScanLimit, true);
  assert.equal(preview.stoppedBySafetyLimit, false);
  assert.equal(requestedFollowersUrls.length, 1);

  assert.equal(requestedFollowersUrls[0].includes('/followersWorkingQueryId/followersQuery'), true);

  const requestedFollowersVariables = JSON.parse(new URL(requestedFollowersUrls[0]).searchParams.get('variables'));

  assert.equal(requestedFollowersVariables.screenName, 'targetuser');
  assert.equal(requestedFollowersVariables.count, FOLLOWERS_PAGE_SIZE);
  assert.equal('userId' in requestedFollowersVariables, false);
  assert.equal(requestedFollowersVariables.__relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider, true);
  assert.deepEqual(preview.candidates, [
    { restId: '101', username: 'alice' },
    { restId: '202', username: 'bob' }
  ]);
});

test('scanFollowersForBlocking returns resume state with pending users when the candidate limit is reached in the middle of a page', async () => {
  let timelineRequestCount = 0;

  async function fetchImpl(url) {
    if (url.includes('/UserByScreenName')) {
      return createFollowersLookupResponse();
    }

    timelineRequestCount += 1;

    return createFollowersTimelineResponse([
      createFollowersUserEntry('Alice', '101'),
      createFollowersUserEntry('Bob', '202'),
      createFollowersUserEntry('Charlie', '303'),
      createFollowersBottomCursorEntry('cursor-bottom')
    ]);
  }

  const preview = await scanFollowersForBlocking({
    blockLimit: 1,
    scanLimit: 2
  }, {
    documentRef: createFollowersScanDocument(),
    fetchImpl,
    queryIds: ['followersWorkingQueryId'],
    userLookupQueryIds: ['workingUserLookup']
  });

  assert.equal(timelineRequestCount, 1);
  assert.equal(preview.scannedCount, 2);
  assert.equal(preview.stoppedByScanLimit, true);
  assert.equal(preview.hasMorePages, true);
  assert.deepEqual(preview.candidates, [
    { restId: '101', username: 'alice' },
    { restId: '202', username: 'bob' }
  ]);
  assert.deepEqual(preview.resumeState, {
    nextCursor: 'cursor-bottom',
    pendingUsers: [{ restId: '303', username: 'charlie', blocking: false }],
    alreadyBlockedKeys: [],
    hasMorePages: true
  });
});

test('scanFollowersForBlocking returns resume state with pending users when scanLimit stops in the middle of a page', async () => {
  async function fetchImpl(url) {
    if (url.includes('/UserByScreenName')) {
      return createFollowersLookupResponse();
    }

    return createFollowersTimelineResponse([
      createFollowersUserEntry('Alice', '101'),
      createFollowersUserEntry('Bob', '202'),
      createFollowersUserEntry('Charlie', '303'),
      createFollowersBottomCursorEntry('cursor-bottom')
    ]);
  }

  const preview = await scanFollowersForBlocking({
    blockLimit: 10,
    scanLimit: 2
  }, {
    documentRef: createFollowersScanDocument(),
    fetchImpl,
    queryIds: ['followersWorkingQueryId'],
    userLookupQueryIds: ['workingUserLookup']
  });

  assert.equal(preview.scannedCount, 2);
  assert.equal(preview.readyCount, 2);
  assert.equal(preview.stoppedByScanLimit, true);
  assert.equal(preview.hasMorePages, true);
  assert.deepEqual(preview.resumeState, {
    nextCursor: 'cursor-bottom',
    pendingUsers: [{ restId: '303', username: 'charlie', blocking: false }],
    alreadyBlockedKeys: [],
    hasMorePages: true
  });
});

test('scanFollowersForBlocking returns zero counters and echoes resumeState when the existing ready queue already fills the candidate limit', async () => {
  let timelineRequestCount = 0;
  const resumeState = {
    alreadyBlockedKeys: ['id:301'],
    existingReadyCount: 2,
    existingReadyKeys: ['id:101', 'username:alice'],
    hasMorePages: true,
    nextCursor: 'cursor-resume',
    pendingUsers: [{ restId: '202', username: 'bob', blocking: false }]
  };

  async function fetchImpl(url) {
    if (url.includes('/UserByScreenName')) {
      return createFollowersLookupResponse();
    }

    timelineRequestCount += 1;
    throw new Error('timeline fetch should not run when the ready queue is already full');
  }

  const preview = await scanFollowersForBlocking({
    blockLimit: 1,
    resumeState,
    scanLimit: 2
  }, {
    documentRef: createFollowersScanDocument(),
    fetchImpl,
    queryIds: ['followersWorkingQueryId'],
    userLookupQueryIds: ['workingUserLookup']
  });

  assert.equal(timelineRequestCount, 0);
  assert.equal(preview.scannedCount, 0);
  assert.equal(preview.readyCount, 0);
  assert.equal(preview.alreadyBlockedCount, 0);
  assert.deepEqual(preview.resumeState, resumeState);
});

test('scanFollowersForBlocking consumes pending users before fetching resumeState.nextCursor', async () => {
  const requestedCursors = [];

  async function fetchImpl(url) {
    if (url.includes('/UserByScreenName')) {
      return createFollowersLookupResponse();
    }

    requestedCursors.push(JSON.parse(new URL(url).searchParams.get('variables')).cursor);
    return createFollowersTimelineResponse([
      createFollowersUserEntry('Dave', '404')
    ]);
  }

  const preview = await scanFollowersForBlocking({
    blockLimit: 10,
    resumeState: {
      hasMorePages: true,
      nextCursor: 'cursor-resume',
      pendingUsers: [{ restId: '303', username: 'charlie', blocking: false }]
    },
    scanLimit: 10
  }, {
    documentRef: createFollowersScanDocument(),
    fetchImpl,
    queryIds: ['followersWorkingQueryId'],
    userLookupQueryIds: ['workingUserLookup']
  });

  assert.deepEqual(requestedCursors, ['cursor-resume']);
  assert.equal(preview.scannedCount, 2);
  assert.deepEqual(preview.candidates, [
    { restId: '303', username: 'charlie' },
    { restId: '404', username: 'dave' }
  ]);
  assert.deepEqual(preview.resumeState, {
    nextCursor: null,
    pendingUsers: [],
    alreadyBlockedKeys: [],
    hasMorePages: false
  });
});

test('scanFollowersForBlocking seeds duplicate protection and fills the remaining candidate capacity', async () => {
  async function fetchImpl(url) {
    if (url.includes('/UserByScreenName')) {
      return createFollowersLookupResponse();
    }

    return createFollowersTimelineResponse([
      createFollowersUserEntry('Alice', '101'),
      createFollowersUserEntry('Bob', '202'),
      createFollowersBottomCursorEntry('cursor-bottom')
    ]);
  }

  const preview = await scanFollowersForBlocking({
    blockLimit: 1,
    resumeState: {
      existingReadyCount: 1,
      existingReadyKeys: ['id:101', 'username:alice'],
      hasMorePages: true
    },
    scanLimit: 2
  }, {
    documentRef: createFollowersScanDocument(),
    fetchImpl,
    queryIds: ['followersWorkingQueryId'],
    userLookupQueryIds: ['workingUserLookup']
  });

  assert.equal(preview.scannedCount, 2);
  assert.equal(preview.readyCount, 1);
  assert.equal(preview.stoppedByScanLimit, true);
  assert.deepEqual(preview.candidates, [
    { restId: '202', username: 'bob' }
  ]);
  assert.deepEqual(preview.resumeState.pendingUsers, []);
});

test('scanFollowersForBlocking preserves continuation when the inspected-user safety limit is reached', async () => {
  async function fetchImpl(url) {
    if (url.includes('/UserByScreenName')) {
      return createFollowersLookupResponse();
    }

    return createFollowersTimelineResponse([
      createFollowersUserEntry('BlockedOne', '301', true),
      createFollowersUserEntry('BlockedTwo', '302', true),
      createFollowersUserEntry('Alice', '101'),
      createFollowersBottomCursorEntry('cursor-bottom')
    ]);
  }

  const preview = await scanFollowersForBlocking({
    blockLimit: 1,
    scanLimit: 2
  }, {
    documentRef: createFollowersScanDocument(),
    fetchImpl,
    maxInspectedUsers: 2,
    queryIds: ['followersWorkingQueryId'],
    userLookupQueryIds: ['workingUserLookup']
  });

  assert.equal(preview.scannedCount, 2);
  assert.equal(preview.alreadyBlockedCount, 2);
  assert.equal(preview.readyCount, 0);
  assert.equal(preview.stoppedByScanLimit, false);
  assert.equal(preview.stoppedBySafetyLimit, true);
  assert.equal(preview.hasMorePages, true);
  assert.deepEqual(preview.resumeState.pendingUsers, [
    { restId: '101', username: 'alice', blocking: false }
  ]);
});

test('scanFollowersForBlocking counts resumed blocking users without turning them into candidates and does not double count already blocked identities', async () => {
  let timelineRequestCount = 0;

  async function fetchImpl(url) {
    if (url.includes('/UserByScreenName')) {
      return createFollowersLookupResponse();
    }

    timelineRequestCount += 1;
    throw new Error('timeline fetch should not run after fully consuming pending users with hasMorePages=false');
  }

  const preview = await scanFollowersForBlocking({
    blockLimit: 10,
    resumeState: {
      alreadyBlockedKeys: ['id:301', 'username:alreadyblocked'],
      hasMorePages: false,
      pendingUsers: [
        { restId: '301', username: 'alreadyblocked', blocking: true },
        { restId: '202', username: 'bob', blocking: false }
      ]
    },
    scanLimit: 10
  }, {
    documentRef: createFollowersScanDocument(),
    fetchImpl,
    queryIds: ['followersWorkingQueryId'],
    userLookupQueryIds: ['workingUserLookup']
  });

  assert.equal(timelineRequestCount, 0);
  assert.equal(preview.scannedCount, 2);
  assert.equal(preview.alreadyBlockedCount, 0);
  assert.deepEqual(preview.candidates, [
    { restId: '202', username: 'bob' }
  ]);
  assert.deepEqual(preview.resumeState, {
    nextCursor: null,
    pendingUsers: [],
    alreadyBlockedKeys: ['id:301', 'username:alreadyblocked'],
    hasMorePages: false
  });
});

test('scanFollowersForBlocking does not fetch timeline pages when explicit resume state is fully drained', async () => {
  let timelineRequestCount = 0;

  async function fetchImpl(url) {
    if (url.includes('/UserByScreenName')) {
      return createFollowersLookupResponse();
    }

    timelineRequestCount += 1;
    throw new Error('timeline fetch should not run when the explicit resume state has no continuation left');
  }

  const preview = await scanFollowersForBlocking({
    blockLimit: 10,
    resumeState: {
      alreadyBlockedKeys: ['id:301'],
      hasMorePages: false,
      nextCursor: '   ',
      pendingUsers: []
    },
    scanLimit: 10
  }, {
    documentRef: createFollowersScanDocument(),
    fetchImpl,
    queryIds: ['followersWorkingQueryId'],
    userLookupQueryIds: ['workingUserLookup']
  });

  assert.equal(timelineRequestCount, 0);
  assert.equal(preview.scannedCount, 0);
  assert.equal(preview.readyCount, 0);
  assert.equal(preview.hasMorePages, false);
  assert.equal(preview.stoppedByScanLimit, false);
  assert.equal(preview.stoppedBySafetyLimit, false);
  assert.deepEqual(preview.candidates, []);
  assert.deepEqual(preview.resumeState, {
    nextCursor: null,
    pendingUsers: [],
    alreadyBlockedKeys: ['id:301'],
    hasMorePages: false
  });
});

test('scanFollowersForBlocking resumes from resumeState.nextCursor', async () => {
  const requestedCursors = [];

  async function fetchImpl(url) {
    if (url.includes('/UserByScreenName')) {
      return createFollowersLookupResponse();
    }

    requestedCursors.push(JSON.parse(new URL(url).searchParams.get('variables')).cursor);
    return createFollowersTimelineResponse([
      createFollowersUserEntry('Alice', '101')
    ]);
  }

  await scanFollowersForBlocking({
    blockLimit: 10,
    resumeState: {
      hasMorePages: true,
      nextCursor: 'resume-cursor'
    },
    scanLimit: 10
  }, {
    documentRef: createFollowersScanDocument(),
    fetchImpl,
    queryIds: ['followersWorkingQueryId'],
    userLookupQueryIds: ['workingUserLookup']
  });

  assert.deepEqual(requestedCursors, ['resume-cursor']);
});

test('scanFollowersForBlocking uses Following operation for the following source', async () => {
  const requestedTimelineUrls = [];
  let userLookupRequestCount = 0;

  async function fetchImpl(url) {
    if (url.includes('/UserByScreenName')) {
      userLookupRequestCount += 1;
      return createFollowersLookupResponse('1958695191897841664');
    }

    requestedTimelineUrls.push(url);

    return createFollowersTimelineResponse([
      createFollowersUserEntry('FollowingUser', '2022820425018011648')
    ], 'following', '1958695191897841664');
  }

  const preview = await scanFollowersForBlocking({
    blockLimit: 10,
    scanLimit: 5,
    source: 'following'
  }, {
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: {
        origin: 'https://x.com',
        pathname: '/targetuser/following'
      }
    },
    fetchImpl,
    queryIds: ['followingWorkingQueryId'],
    userLookupQueryIds: ['workingUserLookup']
  });

  assert.equal(preview.source, 'following');
  assert.equal(preview.targetRestId, '1958695191897841664');
  assert.equal(userLookupRequestCount, 1);
  assert.equal(preview.readyCount, 1);
  assert.equal(requestedTimelineUrls.length, 1);
  assert.equal(requestedTimelineUrls[0].includes('/followingWorkingQueryId/followingQuery'), true);
  assert.equal(JSON.parse(new URL(requestedTimelineUrls[0]).searchParams.get('variables')).screenName, 'targetuser');
  assert.deepEqual(preview.candidates, [
    { restId: '2022820425018011648', username: 'followinguser' }
  ]);
});

test('fetchFollowersPage rejects a timeline owned by a different rest_id', async () => {
  await assert.rejects(fetchFollowersPage('Google', {
    documentRef: createFollowersScanDocument('/Google/followers'),
    expectedRestId: '999',
    fetchImpl: async () => createFollowersTimelineResponse([
      createFollowersUserEntry('Alice', '101')
    ], 'followers', '888'),
    queryIds: ['followersWorkingQueryId']
  }), /rest_id|different account/i);
});

test('scanFollowersForBlocking rejects a timeline page owned by a different rest_id before collecting candidates', async () => {
  const requestedTimelineUrls = [];

  async function fetchImpl(url) {
    if (url.includes('/UserByScreenName')) {
      return createFollowersLookupResponse('999');
    }

    requestedTimelineUrls.push(url);
    return createFollowersTimelineResponse([
      createFollowersUserEntry('Alice', '101')
    ], 'followers', '888');
  }

  await assert.rejects(scanFollowersForBlocking({
    blockLimit: 10,
    scanLimit: 5
  }, {
    documentRef: createFollowersScanDocument(),
    fetchImpl,
    queryIds: ['followersWorkingQueryId'],
    userLookupQueryIds: ['workingUserLookup']
  }), /rest_id|different account/i);
  assert.equal(requestedTimelineUrls.length, 1);
});

test('scanFollowersForBlocking rejects a later timeline page owned by a different rest_id', async () => {
  let timelineRequestCount = 0;

  async function fetchImpl(url) {
    if (url.includes('/UserByScreenName')) {
      return createFollowersLookupResponse('999');
    }

    timelineRequestCount += 1;

    if (timelineRequestCount === 1) {
      return createFollowersTimelineResponse([
        createFollowersUserEntry('Alice', '101'),
        createFollowersBottomCursorEntry('cursor-bottom')
      ], 'followers', '999');
    }

    return createFollowersTimelineResponse([
      createFollowersUserEntry('Bob', '202')
    ], 'followers', '888');
  }

  await assert.rejects(scanFollowersForBlocking({
    blockLimit: 10,
    scanLimit: 5
  }, {
    documentRef: createFollowersScanDocument(),
    fetchImpl,
    queryIds: ['followersWorkingQueryId'],
    userLookupQueryIds: ['workingUserLookup']
  }), /rest_id|different account/i);
  assert.equal(timelineRequestCount, 2);
});

test('scanFollowersForBlocking continues after an empty cursor page when another page is available', async () => {
  const requestedTimelineUrls = [];
  let timelineRequestCount = 0;

  async function fetchImpl(url) {
    if (url.includes('/UserByScreenName')) {
      return createFollowersLookupResponse();
    }

    requestedTimelineUrls.push(url);
    timelineRequestCount += 1;

    if (timelineRequestCount === 1) {
      return createFollowersTimelineResponse([
        createFollowersBottomCursorEntry('cursor-bottom')
      ]);
    }

    return createFollowersTimelineResponse([
      createFollowersUserEntry('Alice', '101')
    ]);
  }

  const preview = await scanFollowersForBlocking({
    blockLimit: 10,
    scanLimit: 5
  }, {
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: {
        origin: 'https://x.com',
        pathname: '/targetuser/followers'
      }
    },
    fetchImpl,
    queryIds: ['followersWorkingQueryId'],
    userLookupQueryIds: ['workingUserLookup']
  });

  assert.equal(preview.readyCount, 1);
  assert.equal(preview.scannedCount, 1);
  assert.equal(preview.hasMorePages, false);
  assert.equal(requestedTimelineUrls.length, 2);
  assert.equal(JSON.parse(new URL(requestedTimelineUrls[1]).searchParams.get('variables')).cursor, 'cursor-bottom');
  assert.deepEqual(preview.candidates, [
    { restId: '101', username: 'alice' }
  ]);
});

test('scanFollowersForBlocking resets the empty-page streak after a non-empty page', async () => {
  const requestedTimelineUrls = [];
  let timelineRequestCount = 0;

  async function fetchImpl(url) {
    if (url.includes('/UserByScreenName')) {
      return createFollowersLookupResponse();
    }

    requestedTimelineUrls.push(url);
    timelineRequestCount += 1;

    if (timelineRequestCount === 2) {
      return createFollowersTimelineResponse([
        createFollowersUserEntry('Alice', '101'),
        createFollowersBottomCursorEntry('cursor-bottom-2')
      ]);
    }

    return createFollowersTimelineResponse([
      createFollowersBottomCursorEntry(`cursor-bottom-${timelineRequestCount}`)
    ]);
  }

  const preview = await scanFollowersForBlocking({
    blockLimit: 10,
    scanLimit: 5
  }, {
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: {
        origin: 'https://x.com',
        pathname: '/targetuser/followers'
      }
    },
    fetchImpl,
    queryIds: ['followersWorkingQueryId'],
    userLookupQueryIds: ['workingUserLookup']
  });

  assert.equal(preview.readyCount, 1);
  assert.equal(preview.scannedCount, 1);
  assert.equal(preview.hasMorePages, true);
  assert.equal(requestedTimelineUrls.length, 4);
  assert.deepEqual(preview.candidates, [
    { restId: '101', username: 'alice' }
  ]);
});

test('blockUserByScreenNameViaApi resolves rest_id and posts block request', async () => {
  const requestedUrls = [];

  async function fetchImpl(url, options = {}) {
    requestedUrls.push({ options, url });

    if (options.method === 'POST') {
      return {
        ok: true,
        async json() {
          return { ok: true };
        }
      };
    }

    return {
      ok: true,
      async json() {
        return {
          data: {
            user: {
              result: {
                rest_id: '2057563419742486528'
              }
            }
          }
        };
      }
    };
  }

  const result = await blockUserByScreenNameViaApi('Felixmfdo', {
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl,
    queryIds: ['workingQueryId']
  });

  assert.equal(result.restId, '2057563419742486528');
  assert.equal(result.screenName, 'felixmfdo');
  assert.equal(requestedUrls.length, 2);
  assert.equal(requestedUrls[0].url.includes('/workingQueryId/UserByScreenName'), true);
  assert.equal(requestedUrls[1].url.endsWith('/i/api/1.1/blocks/create.json'), true);
  assert.equal(requestedUrls[1].options.method, 'POST');
  assert.equal(requestedUrls[1].options.body, 'user_id=2057563419742486528');
});

test('unblockUserByScreenNameViaApi resolves rest_id and posts unblock request', async () => {
  const requestedUrls = [];

  async function fetchImpl(url, options = {}) {
    requestedUrls.push({ options, url });

    if (options.method === 'POST') {
      return {
        ok: true,
        async json() {
          return { ok: true };
        }
      };
    }

    return {
      ok: true,
      async json() {
        return {
          data: {
            user: {
              result: {
                rest_id: '2057563419742486528'
              }
            }
          }
        };
      }
    };
  }

  const result = await unblockUserByScreenNameViaApi('Felixmfdo', {
    cache: new Map(),
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl,
    queryIds: ['workingQueryId']
  });

  assert.equal(result.restId, '2057563419742486528');
  assert.equal(result.screenName, 'felixmfdo');
  assert.equal(requestedUrls.length, 2);
  assert.equal(requestedUrls[0].url.includes('/workingQueryId/UserByScreenName'), true);
  assert.equal(requestedUrls[1].url.endsWith('/i/api/1.1/blocks/destroy.json'), true);
  assert.equal(requestedUrls[1].options.method, 'POST');
  assert.equal(requestedUrls[1].options.body, 'user_id=2057563419742486528');
});

test('blockUserByRestIdViaApi posts the block request directly without a lookup', async () => {
  const requestedUrls = [];

  async function fetchImpl(url, options = {}) {
    requestedUrls.push({ options, url });
    return {
      ok: true,
      async json() {
        return { ok: true };
      }
    };
  }

  const result = await blockUserByRestIdViaApi('2057563419742486528', {
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl,
    screenName: 'Felixmfdo'
  });

  assert.equal(result.restId, '2057563419742486528');
  assert.equal(result.screenName, 'felixmfdo');
  assert.equal(requestedUrls.length, 1);
  assert.equal(requestedUrls[0].url.endsWith('/i/api/1.1/blocks/create.json'), true);
  assert.equal(requestedUrls[0].options.body, 'user_id=2057563419742486528');
});

test('unblockUserByRestIdViaApi posts the unblock request directly without a lookup', async () => {
  const requestedUrls = [];

  async function fetchImpl(url, options = {}) {
    requestedUrls.push({ options, url });
    return {
      ok: true,
      async json() {
        return { ok: true };
      }
    };
  }

  const result = await unblockUserByRestIdViaApi('2057563419742486528', {
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl,
    screenName: 'Felixmfdo'
  });

  assert.equal(result.restId, '2057563419742486528');
  assert.equal(result.screenName, 'felixmfdo');
  assert.equal(requestedUrls.length, 1);
  assert.equal(requestedUrls[0].url.endsWith('/i/api/1.1/blocks/destroy.json'), true);
  assert.equal(requestedUrls[0].options.body, 'user_id=2057563419742486528');
});

test('blockUserByRestIdViaApi includes generated x-client-transaction-id when available', async (t) => {
  const requestedHeaders = [];
  const originalGenerator = globalThis.EasyTweetBlockContent.tryGenerateXClientTransactionId;

  t.after(() => {
    globalThis.EasyTweetBlockContent.tryGenerateXClientTransactionId = originalGenerator;
  });

  globalThis.EasyTweetBlockContent.tryGenerateXClientTransactionId = async (method, path) => {
    assert.equal(method, 'POST');
    assert.equal(path, '/i/api/1.1/blocks/create.json');
    return 'generated-transaction-id';
  };

  async function fetchImpl(_url, options = {}) {
    requestedHeaders.push(options.headers || {});
    return {
      ok: true,
      async json() {
        return { ok: true };
      }
    };
  }

  await blockUserByRestIdViaApi('2057563419742486528', {
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl,
    screenName: 'Felixmfdo'
  });

  assert.equal(requestedHeaders[0]['x-client-transaction-id'], 'generated-transaction-id');
});

test('unblockUserByRestIdViaApi includes generated x-client-transaction-id when available', async (t) => {
  const requestedHeaders = [];
  const originalGenerator = globalThis.EasyTweetBlockContent.tryGenerateXClientTransactionId;

  t.after(() => {
    globalThis.EasyTweetBlockContent.tryGenerateXClientTransactionId = originalGenerator;
  });

  globalThis.EasyTweetBlockContent.tryGenerateXClientTransactionId = async (method, path) => {
    assert.equal(method, 'POST');
    assert.equal(path, '/i/api/1.1/blocks/destroy.json');
    return 'generated-unblock-transaction-id';
  };

  async function fetchImpl(_url, options = {}) {
    requestedHeaders.push(options.headers || {});
    return {
      ok: true,
      async json() {
        return { ok: true };
      }
    };
  }

  await unblockUserByRestIdViaApi('2057563419742486528', {
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl,
    screenName: 'Felixmfdo'
  });

  assert.equal(requestedHeaders[0]['x-client-transaction-id'], 'generated-unblock-transaction-id');
});

test('blockUserByScreenNameViaApi tolerates block responses without JSON bodies', async () => {
  async function fetchImpl(url, options = {}) {
    if (options.method === 'POST') {
      return {
        ok: true,
        async json() {
          throw new Error('no JSON body');
        }
      };
    }

    return {
      ok: true,
      async json() {
        return {
          data: {
            user: {
              result: {
                rest_id: '2057563419742486528'
              }
            }
          }
        };
      }
    };
  }

  const result = await blockUserByScreenNameViaApi('Felixmfdo', {
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl,
    queryIds: ['workingQueryId']
  });

  assert.equal(result.payload, null);
  assert.equal(result.restId, '2057563419742486528');
});

test('blockUsernamesViaApi blocks usernames sequentially and returns per-user results', async () => {
  const sleepCalls = [];

  async function fetchImpl(url, options = {}) {
    if (options.method === 'POST') {
      if (options.body === 'user_id=111') {
        return {
          ok: true,
          async json() {
            return { ok: true };
          }
        };
      }

      return {
        ok: false,
        status: 403,
        async text() {
          return 'forbidden';
        }
      };
    }

    if (url.includes('firstuser')) {
      return {
        ok: true,
        async json() {
          return {
            data: {
              user: {
                result: {
                  rest_id: '111'
                }
              }
            }
          };
        }
      };
    }

    return {
      ok: true,
      async json() {
        return {
          data: {
            user: {
              result: {
                rest_id: '222'
              }
            }
          }
        };
      }
    };
  }

  const results = await blockUsernamesViaApi(['@FirstUser', 'SecondUser', '@FirstUser'], {
    delayMs: 1200,
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl,
    queryIds: ['workingQueryId'],
    sleepImpl: async (delayMs) => {
      sleepCalls.push(delayMs);
    }
  });

  assert.deepEqual(results.map((entry) => entry.username), ['firstuser', 'seconduser']);
  assert.equal(results[0].ok, true);
  assert.equal(results[1].ok, false);
  assert.equal(results[1].error.includes('Block API failed with 403'), true);
  assert.deepEqual(sleepCalls, [1200]);
});

test('blockUsernamesViaApi aborts the batch when canceled during the inter-user delay', async () => {
  const controller = new AbortController();
  const abortError = new Error('Immediate block canceled.');
  abortError.name = 'AbortError';
  const requestedUrls = [];
  const sleepCalls = [];

  async function fetchImpl(url, options = {}) {
    requestedUrls.push({ options, url });

    if (options.method === 'POST') {
      return {
        ok: true,
        async json() {
          return { ok: true };
        }
      };
    }

    return {
      ok: true,
      async json() {
        return {
          data: {
            user: {
              result: {
                rest_id: '111'
              }
            }
          }
        };
      }
    };
  }

  await assert.rejects(async () => blockUsernamesViaApi(['FirstUser', 'SecondUser'], {
    delayMs: 1000,
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl,
    queryIds: ['workingQueryId'],
    signal: controller.signal,
    sleepImpl: async (delayMs) => {
      sleepCalls.push(delayMs);
      controller.abort(abortError);
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }), (error) => error?.name === 'AbortError' && error.message === 'Immediate block canceled.');

  assert.equal(requestedUrls.filter((entry) => entry.options.method === 'POST').length, 1);
  assert.deepEqual(sleepCalls, [1000]);
});

test('blockFollowerCandidatesViaApi deduplicates candidates and uses rest_id when available', async () => {
  const progressEvents = [];
  const sleepCalls = [];
  const requestedUrls = [];

  async function fetchImpl(url, options = {}) {
    requestedUrls.push({ options, url });

    if (options.method === 'POST') {
      return {
        ok: true,
        async json() {
          return { ok: true };
        }
      };
    }

    return {
      ok: true,
      async json() {
        return {
          data: {
            user: {
              result: {
                rest_id: '222'
              }
            }
          }
        };
      }
    };
  }

  const results = await blockFollowerCandidatesViaApi([
    { restId: '111', username: 'Alice' },
    { restId: '111', username: 'AliceAgain' },
    { username: 'Bob' }
  ], {
    delayMs: 1300,
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl,
    onProgress(progress) {
      progressEvents.push(progress);
    },
    queryIds: ['workingQueryId'],
    sleepImpl: async (delayMs) => {
      sleepCalls.push(delayMs);
    }
  });

  assert.deepEqual(results, [
    { ok: true, restId: '111', username: 'alice' },
    { ok: true, restId: '222', username: 'bob' }
  ]);
  assert.equal(requestedUrls.filter((entry) => entry.options.method === 'POST').length, 2);
  assert.equal(requestedUrls.some((entry) => entry.url.includes('/UserByScreenName')), true);
  assert.deepEqual(sleepCalls, [1300]);
  assert.deepEqual(progressEvents.map((event) => event.phase), [
    'started',
    'blocking',
    'blocked',
    'waiting',
    'blocking',
    'blocked',
    'finished'
  ]);
  assert.equal(progressEvents[0].delayMs, 1300);
  assert.equal(progressEvents.at(-1).successCount, 2);
  assert.equal(progressEvents.at(-1).failureCount, 0);
});

test('blockFollowerCandidatesViaApi aborts remaining candidates when canceled during delay', async () => {
  const controller = new AbortController();
  const abortError = new Error('Follower run canceled.');
  abortError.name = 'AbortError';
  const requestedUrls = [];
  const sleepCalls = [];

  async function fetchImpl(url, options = {}) {
    requestedUrls.push({ options, url });

    return {
      ok: true,
      async json() {
        return { ok: true };
      }
    };
  }

  await assert.rejects(async () => blockFollowerCandidatesViaApi([
    { restId: '111', username: 'Alice' },
    { restId: '222', username: 'Bob' }
  ], {
    delayMs: 1000,
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl,
    signal: controller.signal,
    sleepImpl: async (delayMs) => {
      sleepCalls.push(delayMs);
      controller.abort(abortError);
      return new Promise(() => {});
    }
  }), (error) => error?.name === 'AbortError' && error.message === 'Follower run canceled.');

  assert.equal(requestedUrls.filter((entry) => entry.options.method === 'POST').length, 1);
  assert.deepEqual(sleepCalls, [1000]);
});

test('scanFollowersForBlocking rejects before network work when already canceled', async () => {
  const controller = new AbortController();
  const abortError = new Error('Follower run canceled.');
  abortError.name = 'AbortError';
  let fetchCount = 0;
  controller.abort(abortError);

  await assert.rejects(async () => scanFollowersForBlocking({
    blockLimit: 2,
    scanLimit: 10
  }, {
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: {
        origin: 'https://x.com',
        pathname: '/targetuser/followers'
      }
    },
    fetchImpl: async () => {
      fetchCount += 1;
      return { ok: false };
    },
    signal: controller.signal
  }), (error) => error?.name === 'AbortError' && error.message === 'Follower run canceled.');

  assert.equal(fetchCount, 0);
});

test('normalizeBatchBlockDelayMs clamps values into the supported range', () => {
  assert.equal(normalizeBatchBlockDelayMs(undefined), DEFAULT_BATCH_BLOCK_DELAY_MS);
  assert.equal(normalizeBatchBlockDelayMs(250), MIN_BATCH_BLOCK_DELAY_MS);
  assert.equal(normalizeBatchBlockDelayMs(1250), 1250);
  assert.equal(normalizeBatchBlockDelayMs(10500), MAX_BATCH_BLOCK_DELAY_MS);
});

test('content sleep delegates to the shared followers sleep helper', async (t) => {
  const originalFollowersApi = globalThis.EasyTweetBlockFollowers;
  const calls = [];
  const setTimeoutImpl = () => 0;

  globalThis.EasyTweetBlockFollowers = {
    ...(originalFollowersApi || {}),
    sleep(delayMs, providedSetTimeoutImpl) {
      calls.push({ delayMs, setTimeoutImpl: providedSetTimeoutImpl });
      return Promise.resolve('delegated-sleep');
    }
  };

  t.after(() => {
    globalThis.EasyTweetBlockFollowers = originalFollowersApi;
  });

  const result = await sleep(25, setTimeoutImpl);

  assert.equal(result, 'delegated-sleep');
  assert.deepEqual(calls, [{ delayMs: 25, setTimeoutImpl }]);
});

test('normalizePageBlockButtonStyle defaults to icon and accepts the text variant', () => {
  assert.equal(normalizePageBlockButtonStyle(undefined), DEFAULT_PAGE_BLOCK_BUTTON_STYLE);
  assert.equal(normalizePageBlockButtonStyle('text'), PAGE_BLOCK_BUTTON_STYLES.text);
  assert.equal(normalizePageBlockButtonStyle('something-else'), PAGE_BLOCK_BUTTON_STYLES.icon);
});

test('syncStoredPageButtonStyle and observeStoredPageButtonStyle apply saved native button styles per surface', async () => {
  const listeners = [];
  const tweetButton = createButtonElementStub({
    dataset: {
      kind: BUTTON_KINDS.native,
      surface: PAGE_BUTTON_STYLE_SURFACES.tweet,
      screenName: 'Felixmfdo',
      state: 'idle'
    }
  });
  const profileButton = createButtonElementStub({
    dataset: {
      kind: BUTTON_KINDS.native,
      surface: PAGE_BUTTON_STYLE_SURFACES.profile,
      screenName: 'Felixmfdo',
      state: 'idle'
    }
  });
  const userCellButton = createButtonElementStub({
    dataset: {
      kind: BUTTON_KINDS.native,
      surface: PAGE_BUTTON_STYLE_SURFACES.userCell,
      screenName: 'Felixmfdo',
      state: 'idle'
    }
  });
  const globalRef = {
    chrome: {
      runtime: {
        lastError: null
      },
      storage: {
        local: {
          get(_keys, callback) {
            callback({
              [PAGE_BLOCK_BUTTON_STYLES_STORAGE_KEY]: {
                [PAGE_BUTTON_STYLE_SURFACES.tweet]: PAGE_BLOCK_BUTTON_STYLES.text,
                [PAGE_BUTTON_STYLE_SURFACES.profile]: PAGE_BLOCK_BUTTON_STYLES.icon,
                [PAGE_BUTTON_STYLE_SURFACES.userCell]: PAGE_BLOCK_BUTTON_STYLES.text
              }
            });
          }
        },
        onChanged: {
          addListener(listener) {
            listeners.push(listener);
          },
          removeListener() {}
        }
      }
    },
    document: {
      querySelectorAll(selector) {
        return selector === `[${BLOCK_BUTTON_ATTRIBUTE}][data-kind="native"]`
          ? [tweetButton, profileButton, userCellButton]
          : [];
      }
    }
  };

  await syncStoredPageButtonStyle(globalRef);
  assert.equal(tweetButton.dataset.displayStyle, PAGE_BLOCK_BUTTON_STYLES.text);
  assert.equal(tweetButton.textContent, 'Block');
  assert.equal(profileButton.dataset.displayStyle, PAGE_BLOCK_BUTTON_STYLES.icon);
  assert.match(getRenderedButtonIconPath(profileButton), /^M12 3\.75/);
  assert.equal(userCellButton.dataset.displayStyle, PAGE_BLOCK_BUTTON_STYLES.text);
  assert.equal(userCellButton.textContent, 'Block');

  observeStoredPageButtonStyle(globalRef);
  listeners[0]({
    [PAGE_BLOCK_BUTTON_STYLES_STORAGE_KEY]: {
      newValue: {
        [PAGE_BUTTON_STYLE_SURFACES.tweet]: PAGE_BLOCK_BUTTON_STYLES.icon,
        [PAGE_BUTTON_STYLE_SURFACES.profile]: PAGE_BLOCK_BUTTON_STYLES.text,
        [PAGE_BUTTON_STYLE_SURFACES.userCell]: PAGE_BLOCK_BUTTON_STYLES.icon
      }
    }
  }, 'local');

  assert.equal(tweetButton.dataset.displayStyle, PAGE_BLOCK_BUTTON_STYLES.icon);
  assert.match(getRenderedButtonIconPath(tweetButton), /^M12 3\.75/);
  assert.equal(profileButton.dataset.displayStyle, PAGE_BLOCK_BUTTON_STYLES.text);
  assert.equal(profileButton.textContent, 'Block');
  assert.equal(userCellButton.dataset.displayStyle, PAGE_BLOCK_BUTTON_STYLES.icon);
  assert.match(getRenderedButtonIconPath(userCellButton), /^M12 3\.75/);
});

test('syncStoredUserCellAddButtonVisibility and observeStoredUserCellAddButtonVisibility hide and show Add buttons', async () => {
  const listeners = [];
  const button = createButtonElementStub({
    dataset: {
      action: BUTTON_ACTIONS.saveToList,
      easyTweetblockAction: BUTTON_ACTIONS.saveToList,
      surface: 'user-cell'
    }
  });
  button.setAttribute(BUTTON_ACTION_ATTRIBUTE, BUTTON_ACTIONS.saveToList);
  const globalRef = {
    chrome: {
      runtime: {
        lastError: null
      },
      storage: {
        local: {
          get(_keys, callback) {
            callback({
              [sharedSettings.USER_CELL_ADD_BUTTON_VISIBILITY_STORAGE_KEY]: false
            });
          }
        },
        onChanged: {
          addListener(listener) {
            listeners.push(listener);
          },
          removeListener() {}
        }
      }
    },
    document: {
      querySelectorAll(selector) {
        return selector === `[${BLOCK_BUTTON_ATTRIBUTE}][${BUTTON_ACTION_ATTRIBUTE}="${BUTTON_ACTIONS.saveToList}"]` ? [button] : [];
      }
    }
  };

  await syncStoredUserCellAddButtonVisibility(globalRef);
  assert.equal(button.hidden, true);

  observeStoredUserCellAddButtonVisibility(globalRef);
  listeners[0]({
    [sharedSettings.USER_CELL_ADD_BUTTON_VISIBILITY_STORAGE_KEY]: {
      newValue: true
    }
  }, 'local');

  assert.equal(button.hidden, false);
});

test('syncStoredUserCellAddButtonStyle and observeStoredUserCellAddButtonStyle update Add buttons', async () => {
  const listeners = [];
  const button = createButtonElementStub({
    dataset: {
      action: BUTTON_ACTIONS.saveToList,
      easyTweetblockAction: BUTTON_ACTIONS.saveToList,
      screenName: 'Felixmfdo',
      surface: 'user-cell'
    }
  });
  button.setAttribute(BUTTON_ACTION_ATTRIBUTE, BUTTON_ACTIONS.saveToList);
  const globalRef = {
    chrome: {
      runtime: {
        lastError: null
      },
      storage: {
        local: {
          get(_keys, callback) {
            callback({
              [USER_CELL_ADD_BUTTON_STYLE_STORAGE_KEY]: PAGE_BLOCK_BUTTON_STYLES.text
            });
          }
        },
        onChanged: {
          addListener(listener) {
            listeners.push(listener);
          },
          removeListener() {}
        }
      }
    },
    document: {
      querySelectorAll(selector) {
        return selector === `[${BLOCK_BUTTON_ATTRIBUTE}][${BUTTON_ACTION_ATTRIBUTE}="${BUTTON_ACTIONS.saveToList}"]` ? [button] : [];
      }
    }
  };

  await syncStoredUserCellAddButtonStyle(globalRef);
  assert.equal(button.dataset.displayStyle, PAGE_BLOCK_BUTTON_STYLES.text);
  assert.equal(button.textContent, 'Add');

  observeStoredUserCellAddButtonStyle(globalRef);
  listeners[0]({
    [USER_CELL_ADD_BUTTON_STYLE_STORAGE_KEY]: {
      newValue: PAGE_BLOCK_BUTTON_STYLES.icon
    }
  }, 'local');

  assert.equal(button.dataset.displayStyle, PAGE_BLOCK_BUTTON_STYLES.icon);
  assert.match(getRenderedButtonIconPath(button), /^M11\.25 4\.75/);
});

test('stored setting observers ignore unrelated changes and unsubscribe listeners', () => {
  const listeners = new Set();
  const removedListeners = [];
  const queryCalls = [];
  const globalRef = {
    chrome: {
      storage: {
        onChanged: {
          addListener(listener) {
            listeners.add(listener);
          },
          removeListener(listener) {
            removedListeners.push(listener);
            listeners.delete(listener);
          }
        }
      }
    },
    document: {
      querySelectorAll(selector) {
        queryCalls.push(selector);
        return [];
      }
    }
  };

  const stopPageButtonStyle = observeStoredPageButtonStyle(globalRef);
  const stopAddButtonStyle = observeStoredUserCellAddButtonStyle(globalRef);
  const stopAddButtonVisibility = observeStoredUserCellAddButtonVisibility(globalRef);

  assert.equal(listeners.size, 3);

  for (const listener of listeners) {
    listener({ unrelated: { newValue: true } }, 'local');
    listener({
      [PAGE_BLOCK_BUTTON_STYLES_STORAGE_KEY]: { newValue: DEFAULT_PAGE_BLOCK_BUTTON_STYLES },
      [USER_CELL_ADD_BUTTON_STYLE_STORAGE_KEY]: { newValue: DEFAULT_USER_CELL_ADD_BUTTON_STYLE },
      [sharedSettings.USER_CELL_ADD_BUTTON_VISIBILITY_STORAGE_KEY]: { newValue: true }
    }, 'sync');
  }

  assert.deepEqual(queryCalls, []);

  for (const listener of listeners) {
    listener({
      [PAGE_BLOCK_BUTTON_STYLES_STORAGE_KEY]: { newValue: DEFAULT_PAGE_BLOCK_BUTTON_STYLES },
      [USER_CELL_ADD_BUTTON_STYLE_STORAGE_KEY]: { newValue: DEFAULT_USER_CELL_ADD_BUTTON_STYLE },
      [sharedSettings.USER_CELL_ADD_BUTTON_VISIBILITY_STORAGE_KEY]: { newValue: true }
    }, 'local');
  }

  assert.equal(queryCalls.length, 3);

  stopPageButtonStyle();
  stopAddButtonStyle();
  stopAddButtonVisibility();

  assert.equal(removedListeners.length, 3);
  assert.equal(listeners.size, 0);
});

test('normalizeUsername lowercases usernames for blocklist checks', () => {
  assert.equal(normalizeUsername('@Felixmfdo'), 'felixmfdo');
  assert.equal(normalizeUsername('/Felixmfdo'), 'felixmfdo');
  assert.equal(normalizeUsername('bad-name'), null);
  assert.equal(normalizeUsername(''), null);
});

test('createUsernameSet deduplicates and normalizes usernames', () => {
  const blocklistSet = createUsernameSet(['@Felixmfdo', 'spam_account', 'Felixmfdo', 'bad-name']);

  assert.equal(blocklistSet.has('felixmfdo'), true);
  assert.equal(blocklistSet.has('spam_account'), true);
  assert.equal(blocklistSet.has('bad-name'), false);
  assert.equal(blocklistSet.size, 2);
});

test('attachButtonToTweet inserts the native button next to the caret in the post header and uses icon style by default', (t) => {
  const { createdElements, documentRef } = createDocumentStub();
  const { actionBar, caretButton, leadingAction, leadingActionButton, localButtonGroup, replyAction, tweetNode } = createTweetNode();

  useGlobalOverrides(t, { document: documentRef });
  setCurrentNativeButtonStyle(PAGE_BLOCK_BUTTON_STYLES.icon);

  attachButtonToTweet(tweetNode);

  assert.equal(createdElements.length, 1);
  assert.equal(actionBar.children[0], replyAction);
  assert.equal(actionBar.children[1], leadingAction);
  assert.equal(leadingAction.children[0], leadingActionButton);
  assert.equal(localButtonGroup.children[0].dataset.kind, BUTTON_KINDS.native);
  assert.equal(localButtonGroup.children[0].dataset.displayStyle, PAGE_BLOCK_BUTTON_STYLES.icon);
  assert.match(getRenderedButtonIconPath(localButtonGroup.children[0]), /^M12 3\.75/);
  assert.equal(localButtonGroup.children[1], caretButton);

  attachButtonToTweet({
    querySelector(selector) {
      if (selector === `[${BLOCK_BUTTON_ATTRIBUTE}]`) {
        return {};
      }

      return selector === SELECTORS.caretButton ? caretButton : null;
    }
  });

  assert.equal(createdElements.length, 1);
});

test('attachButtonToTweet ignores a caret that belongs to a quoted tweet inside the article', (t) => {
  const { createdElements, documentRef } = createDocumentStub();
  const nestedArticle = { tagName: 'ARTICLE' };
  const nestedCaret = {
    closest(selector) {
      return selector === 'article' ? nestedArticle : null;
    }
  };
  const nestedWrapper = {
    nodeType: 1,
    children: [nestedCaret],
    insertBefore(child) {
      nestedWrapper.children.unshift(child);
      child.parentElement = nestedWrapper;
    }
  };
  nestedCaret.parentElement = nestedWrapper;
  const tweet = {
    tagName: 'ARTICLE',
    querySelectorAll(selector) {
      return selector === SELECTORS.caretButton ? [nestedCaret] : [];
    },
    querySelector(selector) {
      return selector === SELECTORS.caretButton ? nestedCaret : null;
    }
  };

  useGlobalOverrides(t, { document: documentRef });
  setCurrentNativeButtonStyle(PAGE_BLOCK_BUTTON_STYLES.icon);

  attachButtonToTweet(tweet);

  assert.equal(createdElements.length, 0);
  assert.deepEqual(nestedWrapper.children, [nestedCaret]);
});

test('attachButtonToTweet moves an existing native button from the engagement bar next to the caret in the post header', (t) => {
  const { createdElements, documentRef } = createDocumentStub();
  const { caretButton, leadingAction, leadingActionButton, localButtonGroup, tweetNode } = createTweetNode();
  const misplacedButton = createDomElement({
    nodeType: 1,
    tagName: 'BUTTON',
    matches(selector) {
      return selector === 'button' || selector === `[${BLOCK_BUTTON_ATTRIBUTE}]`;
    }
  });

  useGlobalOverrides(t, { document: documentRef });
  misplacedButton.setAttribute(BLOCK_BUTTON_ATTRIBUTE, 'true');
  leadingAction.insertBefore(misplacedButton, leadingActionButton);

  attachButtonToTweet(tweetNode);

  assert.equal(createdElements.length, 0);
  assert.equal(localButtonGroup.children[0], misplacedButton);
  assert.equal(localButtonGroup.children[1], caretButton);
  assert.equal(leadingAction.children[0], leadingActionButton);
});

test('attachButtonToTweet places the native button immediately before the caret when the post header already has other actions', (t) => {
  const { createdElements, documentRef } = createDocumentStub();
  const { caretButton, localButtonGroup, tweetNode } = createTweetNode();
  const followAction = createDomElement({
    nodeType: 1,
    tagName: 'SPAN',
    textContent: 'Follow'
  });
  const explainAction = createDomElement({
    nodeType: 1,
    tagName: 'SPAN'
  });
  localButtonGroup.children = [followAction, explainAction, caretButton];
  followAction.parentElement = localButtonGroup;
  explainAction.parentElement = localButtonGroup;
  caretButton.parentElement = localButtonGroup;

  useGlobalOverrides(t, { document: documentRef });
  setCurrentNativeButtonStyle(PAGE_BLOCK_BUTTON_STYLES.icon);

  attachButtonToTweet(tweetNode);

  assert.equal(createdElements.length, 1);
  assert.equal(localButtonGroup.children[0], followAction);
  assert.equal(localButtonGroup.children[1], explainAction);
  assert.equal(localButtonGroup.children[2], createdElements[0]);
  assert.equal(localButtonGroup.children[3], caretButton);

  const insertCalls = [];
  const originalInsertBefore = localButtonGroup.insertBefore;
  localButtonGroup.insertBefore = (child, referenceNode) => {
    insertCalls.push({ child, referenceNode });
    originalInsertBefore(child, referenceNode);
  };

  attachButtonToTweet(tweetNode);

  assert.equal(insertCalls.length, 0);
});

test('attachButtonToTweet moves the native button back next to the caret when other header actions appear before it', (t) => {
  const { createdElements, documentRef } = createDocumentStub();
  const { caretButton, localButtonGroup, tweetNode } = createTweetNode();

  useGlobalOverrides(t, { document: documentRef });
  setCurrentNativeButtonStyle(PAGE_BLOCK_BUTTON_STYLES.icon);

  attachButtonToTweet(tweetNode);

  const nativeButton = createdElements[0];
  const followAction = createDomElement({
    nodeType: 1,
    tagName: 'SPAN',
    textContent: 'Follow'
  });
  const explainAction = createDomElement({
    nodeType: 1,
    tagName: 'SPAN'
  });
  localButtonGroup.insertBefore(followAction, caretButton);
  localButtonGroup.insertBefore(explainAction, caretButton);

  assert.deepEqual(localButtonGroup.children, [nativeButton, followAction, explainAction, caretButton]);

  attachButtonToTweet(tweetNode);

  assert.equal(createdElements.length, 1);
  assert.deepEqual(localButtonGroup.children, [followAction, explainAction, nativeButton, caretButton]);
});

test('attachButtonToTweet keeps the native button in the post header when the post body contains buttons and Grok is absent', (t) => {
  const { createdElements, documentRef } = createDocumentStub();
  const { actionBar, caretButton, localButtonGroup, replyAction, tweetNode } = createTweetNode('Felixmfdo', {
    includeLeadingAction: false,
    bodyText: 'Long tweet text'
  });

  const showMoreButton = createDomElement({
    nodeType: 1,
    tagName: 'BUTTON',
    matches(selector) {
      return selector === 'button';
    }
  });
  const bodyTextNode = tweetNode.querySelector(SELECTORS.tweetText);
  bodyTextNode.children = [showMoreButton];
  showMoreButton.parentElement = bodyTextNode;

  useGlobalOverrides(t, { document: documentRef });
  setCurrentNativeButtonStyle(PAGE_BLOCK_BUTTON_STYLES.icon);

  attachButtonToTweet(tweetNode);

  assert.equal(createdElements.length, 1);
  assert.equal(localButtonGroup.children[0], createdElements[0]);
  assert.equal(localButtonGroup.children[1], caretButton);
  assert.equal(actionBar.children[0], replyAction);
  assert.equal(bodyTextNode.children[0], showMoreButton);
});

test('attachButtonToTweet inserts the native button next to the caret when the post contains a Subscribe button and tooltip description', (t) => {
  const { createdElements, documentRef } = createDocumentStub();
  const { caretButton, contentColumn, leadingAction, leadingActionButton, localButtonGroup, tweetNode } = createTweetNode();

  const subscribeButton = createDomElement({
    nodeType: 1,
    tagName: 'BUTTON',
    matches(selector) {
      return selector === 'button';
    }
  });
  const subscribeAction = {
    nodeType: 1,
    children: [subscribeButton],
    matches() {
      return false;
    },
    querySelector(selector) {
      return selector === 'button' ? subscribeButton : null;
    }
  };
  subscribeButton.parentElement = subscribeAction;

  const subscribeDescription = createDomElement({
    nodeType: 1,
    tagName: 'DIV',
    textContent: 'Click to Subscribe to IntCyberDigest'
  });

  contentColumn.children.unshift(subscribeAction, subscribeDescription);
  subscribeAction.parentElement = contentColumn;
  subscribeDescription.parentElement = contentColumn;

  useGlobalOverrides(t, { document: documentRef });
  setCurrentNativeButtonStyle(PAGE_BLOCK_BUTTON_STYLES.icon);

  attachButtonToTweet(tweetNode);

  assert.equal(createdElements.length, 1);
  assert.equal(localButtonGroup.children[0], createdElements[0]);
  assert.equal(localButtonGroup.children[1], caretButton);
  assert.equal(leadingAction.children[0], leadingActionButton);
});

test('attachButtonToTweet keeps the native button next to the caret when Grok is absent and the post contains a Subscribe button', (t) => {
  const { createdElements, documentRef } = createDocumentStub();
  const { actionBar, caretButton, contentColumn, localButtonGroup, replyAction, tweetNode } = createTweetNode('Felixmfdo', {
    includeLeadingAction: false
  });

  const subscribeButton = createDomElement({
    nodeType: 1,
    tagName: 'BUTTON',
    matches(selector) {
      return selector === 'button';
    }
  });
  const subscribeAction = {
    nodeType: 1,
    children: [subscribeButton],
    matches() {
      return false;
    },
    querySelector(selector) {
      return selector === 'button' ? subscribeButton : null;
    }
  };
  subscribeButton.parentElement = subscribeAction;

  const subscribeDescription = createDomElement({
    nodeType: 1,
    tagName: 'DIV',
    textContent: 'Click to Subscribe to IntCyberDigest'
  });

  contentColumn.children.unshift(subscribeAction, subscribeDescription);
  subscribeAction.parentElement = contentColumn;
  subscribeDescription.parentElement = contentColumn;

  useGlobalOverrides(t, { document: documentRef });
  setCurrentNativeButtonStyle(PAGE_BLOCK_BUTTON_STYLES.icon);

  attachButtonToTweet(tweetNode);

  assert.equal(createdElements.length, 1);
  assert.equal(localButtonGroup.children[0], createdElements[0]);
  assert.equal(localButtonGroup.children[1], caretButton);
  assert.equal(actionBar.children[0], replyAction);
  assert.equal(subscribeAction.children.length, 1);
  assert.equal(subscribeAction.children[0], subscribeButton);
});

test('attachButtonToProfilePage inserts the native button before the profile actions trigger', (t) => {
  const { actionBar, createdElements, documentRef, moreButton } = createProfilePageDocument('281v6s1b5z51');

  useGlobalOverrides(t, { document: documentRef });
  setCurrentNativeButtonStyle(PAGE_BLOCK_BUTTON_STYLES.icon);

  attachButtonToProfilePage(documentRef);

  assert.equal(createdElements.length, 1);
  assert.equal(actionBar.children[0].dataset.kind, BUTTON_KINDS.native);
  assert.equal(actionBar.children[0].dataset.screenName, '281v6s1b5z51');
  assert.equal(actionBar.children[1], moreButton);

  attachButtonToProfilePage(documentRef);

  assert.equal(createdElements.length, 1);
});

test('attachButtonToUserCell inserts list and block buttons into the follow action wrapper', (t) => {
  const { createdElements, documentRef } = createDocumentStub();
  const { actionRow, followButton, followButtonWrapper, userCell } = createUserCellNode('Milana62234788');

  useGlobalOverrides(t, { document: documentRef });
  setCurrentNativeButtonStyle(PAGE_BLOCK_BUTTON_STYLES.icon);

  attachButtonToUserCell(userCell, documentRef);

  assert.equal(createdElements.length, 2);
  assert.equal(actionRow.children[1], followButtonWrapper);
  assert.equal(followButtonWrapper.getAttribute('data-easy-tweetblock-user-cell-actions'), 'true');
  assert.equal(followButtonWrapper.children[0].dataset.easyTweetblockAction, BUTTON_ACTIONS.saveToList);
  assert.equal(followButtonWrapper.children[0].dataset.surface, 'user-cell');
  assert.equal(followButtonWrapper.children[0].dataset.screenName, 'Milana62234788');
  assert.equal(followButtonWrapper.children[1].dataset.easyTweetblockAction, BUTTON_ACTIONS.block);
  assert.equal(followButtonWrapper.children[1].dataset.kind, BUTTON_KINDS.native);
  assert.equal(followButtonWrapper.children[2], followButton);

  attachButtonToUserCell(userCell, documentRef);

  assert.equal(createdElements.length, 2);
  assert.equal(actionRow.children[1], followButtonWrapper);
  assert.equal(followButtonWrapper.children[0].dataset.easyTweetblockAction, BUTTON_ACTIONS.saveToList);
  assert.equal(followButtonWrapper.children[1].dataset.easyTweetblockAction, BUTTON_ACTIONS.block);
});

test('attachButtonToUserCell inserts actions into a wrapper that already holds a sizing element next to the button', (t) => {
  const { createdElements, documentRef } = createDocumentStub();
  const { actionRow, followButton, followButtonWrapper, userCell } = createUserCellNode('NASA');
  const sizingSpan = createDomElement({
    nodeType: 1,
    tagName: 'SPAN',
    textContent: 'Unfollow'
  });
  followButtonWrapper.children = [sizingSpan, followButton];
  sizingSpan.parentElement = followButtonWrapper;

  useGlobalOverrides(t, { document: documentRef });
  setCurrentNativeButtonStyle(PAGE_BLOCK_BUTTON_STYLES.icon);

  attachButtonToUserCell(userCell, documentRef);

  assert.equal(createdElements.length, 2);
  assert.equal(actionRow.children[1], followButtonWrapper);
  assert.equal(followButtonWrapper.getAttribute('data-easy-tweetblock-user-cell-actions'), 'true');
  assert.equal(followButtonWrapper.children[0], sizingSpan);
  assert.equal(followButtonWrapper.children[1].dataset.easyTweetblockAction, BUTTON_ACTIONS.saveToList);
  assert.equal(followButtonWrapper.children[2].dataset.easyTweetblockAction, BUTTON_ACTIONS.block);
  assert.equal(followButtonWrapper.children[3], followButton);
});

test('attachButtonToUserCell inserts actions before an inner wrapper when the follow button is nested deeper', (t) => {
  const { createdElements, documentRef } = createDocumentStub();
  const { actionRow, followButton, followButtonWrapper, userCell } = createUserCellNode('NASA');
  const innerWrapper = createDomElement({
    nodeType: 1,
    tagName: 'SPAN'
  });
  innerWrapper.children = [followButton];
  followButton.parentElement = innerWrapper;
  followButtonWrapper.children = [innerWrapper];
  innerWrapper.parentElement = followButtonWrapper;

  useGlobalOverrides(t, { document: documentRef });
  setCurrentNativeButtonStyle(PAGE_BLOCK_BUTTON_STYLES.icon);

  attachButtonToUserCell(userCell, documentRef);

  assert.equal(createdElements.length, 2);
  assert.equal(actionRow.children[1], followButtonWrapper);
  assert.equal(followButtonWrapper.getAttribute('data-easy-tweetblock-user-cell-actions'), 'true');
  assert.deepEqual(followButtonWrapper.children, [createdElements[0], createdElements[1], innerWrapper]);
  assert.deepEqual(innerWrapper.children, [followButton]);
});

test('attachButtonToUserCell targets the follow button even when another X button appears first in the row', (t) => {
  const { createdElements, documentRef } = createDocumentStub();
  const { actionRow, followButton, followButtonWrapper, userCell } = createUserCellNode('NASA');
  const messageButton = createDomElement({
    nodeType: 1,
    tagName: 'BUTTON',
    matches(selector) {
      return selector === 'button';
    }
  });
  const messageWrapper = {
    nodeType: 1,
    children: [messageButton],
    querySelector(selector) {
      return selector === 'button' ? messageButton : null;
    }
  };
  messageButton.parentElement = messageWrapper;
  actionRow.children.unshift(messageWrapper);
  messageWrapper.parentElement = actionRow;

  useGlobalOverrides(t, { document: documentRef });
  setCurrentNativeButtonStyle(PAGE_BLOCK_BUTTON_STYLES.icon);

  attachButtonToUserCell(userCell, documentRef);

  assert.equal(createdElements.length, 2);
  assert.equal(followButtonWrapper.children[0].dataset.easyTweetblockAction, BUTTON_ACTIONS.saveToList);
  assert.equal(followButtonWrapper.children[1].dataset.easyTweetblockAction, BUTTON_ACTIONS.block);
  assert.equal(followButtonWrapper.children[2], followButton);
  assert.equal(messageWrapper.children.length, 1);
  assert.equal(messageWrapper.children[0], messageButton);
});

test('attachButtonToUserCell hides the custom block button when the native action is already blocked', (t) => {
  const { createdElements, documentRef } = createDocumentStub();
  const { followButton, followButtonWrapper, userCell } = createUserCellNode('Milana62234788');

  useGlobalOverrides(t, { document: documentRef });
  followButton.textContent = 'Blocked';

  attachButtonToUserCell(userCell, documentRef);
  const blockButton = followButtonWrapper.children[1];

  assert.equal(createdElements.length, 2);
  assert.equal(followButtonWrapper.children[0].dataset.easyTweetblockAction, BUTTON_ACTIONS.saveToList);
  assert.equal(followButtonWrapper.children[0].hidden, false);
  assert.equal(blockButton.dataset.easyTweetblockAction, BUTTON_ACTIONS.block);
  assert.equal(blockButton.hidden, true);

  attachButtonToUserCell(userCell, documentRef);

  assert.equal(createdElements.length, 2);
  assert.equal(blockButton.hidden, true);
});

test('new native block buttons use the configured style for each surface on creation', (t) => {
  const { documentRef } = createDocumentStub();
  const { tweetNode } = createTweetNode('TweetUser');
  const profilePage = createProfilePageDocument('ProfileUser');
  const { followButton, userCell } = createUserCellNode('CellUser');

  useGlobalOverrides(t, { document: documentRef });
  setCurrentNativeButtonStyles({
    [PAGE_BUTTON_STYLE_SURFACES.tweet]: PAGE_BLOCK_BUTTON_STYLES.text,
    [PAGE_BUTTON_STYLE_SURFACES.profile]: PAGE_BLOCK_BUTTON_STYLES.icon,
    [PAGE_BUTTON_STYLE_SURFACES.userCell]: PAGE_BLOCK_BUTTON_STYLES.text
  });
  t.after(() => {
    setCurrentNativeButtonStyles(DEFAULT_PAGE_BLOCK_BUTTON_STYLES);
  });

  const tweetButton = createNativeBlockButton(tweetNode, documentRef);
  const profileButton = createProfileBlockButton(profilePage.documentRef);
  const userCellButton = createUserCellBlockButton(userCell, {
    actionButton: followButton
  });

  assert.equal(tweetButton.dataset.displayStyle, PAGE_BLOCK_BUTTON_STYLES.text);
  assert.equal(tweetButton.textContent, 'Block');
  assert.equal(profileButton.dataset.displayStyle, PAGE_BLOCK_BUTTON_STYLES.icon);
  assert.match(getRenderedButtonIconPath(profileButton), /^M12 3\.75/);
  assert.equal(userCellButton.dataset.displayStyle, PAGE_BLOCK_BUTTON_STYLES.text);
  assert.equal(userCellButton.textContent, 'Block');
});

test('createUserCellListButton toggles the username in the active list on repeated clicks', async (t) => {
  const { documentRef } = createDocumentStub();
  const { userCell } = createUserCellNode('Milana62234788');
  const extensionApi = createStorageExtensionApi({
    [sharedBlocklist.ACTIVE_USERNAME_LIST_ID_STORAGE_KEY]: 'blocklist',
    [sharedBlocklist.USERNAME_LISTS_STORAGE_KEY]: [{
      id: 'blocklist',
      name: 'Blocklist',
      usernames: []
    }]
  });

  useGlobalOverrides(t, { document: documentRef });
  setCurrentUserCellAddButtonStyle(PAGE_BLOCK_BUTTON_STYLES.text);
  t.after(() => {
    setCurrentUserCellAddButtonStyle(DEFAULT_USER_CELL_ADD_BUTTON_STYLE);
  });

  const button = createUserCellListButton(userCell, {
    documentRef,
    extensionApi
  });

  assert.equal(button.dataset.easyTweetblockAction, BUTTON_ACTIONS.saveToList);
  assert.equal(button.textContent, 'Add');

  button.click();
  await flushAsyncWork();
  await flushAsyncWork();

  assert.deepEqual(extensionApi.store[sharedBlocklist.USERNAME_LISTS_STORAGE_KEY][0].usernames, ['milana62234788']);
  assert.equal(button.dataset.state, 'listed');
  assert.equal(button.textContent, 'Remove');

  button.click();
  await flushAsyncWork();
  await flushAsyncWork();

  assert.deepEqual(extensionApi.store[sharedBlocklist.USERNAME_LISTS_STORAGE_KEY][0].usernames, []);
  assert.equal(button.dataset.state, 'idle');
  assert.equal(button.textContent, 'Add');
});

test('createUserCellListButton uses the configured Add button icon on creation and after saving', async (t) => {
  const { documentRef } = createDocumentStub();
  const { userCell } = createUserCellNode('Milana62234788');
  const extensionApi = createStorageExtensionApi({
    [sharedBlocklist.ACTIVE_USERNAME_LIST_ID_STORAGE_KEY]: 'blocklist',
    [sharedBlocklist.USERNAME_LISTS_STORAGE_KEY]: [{
      id: 'blocklist',
      name: 'Blocklist',
      usernames: []
    }]
  });

  useGlobalOverrides(t, { document: documentRef });
  setCurrentUserCellAddButtonStyle(PAGE_BLOCK_BUTTON_STYLES.icon);
  t.after(() => {
    setCurrentUserCellAddButtonStyle(DEFAULT_USER_CELL_ADD_BUTTON_STYLE);
  });

  const button = createUserCellListButton(userCell, {
    documentRef,
    extensionApi
  });

  assert.equal(button.dataset.displayStyle, PAGE_BLOCK_BUTTON_STYLES.icon);
  assert.equal(button.textContent, '');
  assert.match(getRenderedButtonIconPath(button), /^M11\.25 4\.75/);

  button.click();
  await flushAsyncWork();
  await flushAsyncWork();

  assert.deepEqual(extensionApi.store[sharedBlocklist.USERNAME_LISTS_STORAGE_KEY][0].usernames, ['milana62234788']);
  assert.equal(button.dataset.state, 'listed');
  assert.match(getRenderedButtonIconPath(button), /^M9\.55 16\.94/);
});

test('createUserCellListButton keeps an unlisted button idle while hydrating the active list', async (t) => {
  const { documentRef } = createDocumentStub();
  const { userCell } = createUserCellNode('Aungko1531435');
  const extensionApi = createStorageExtensionApi({
    [sharedBlocklist.ACTIVE_USERNAME_LIST_ID_STORAGE_KEY]: 'blocklist',
    [sharedBlocklist.USERNAME_LISTS_STORAGE_KEY]: [{
      id: 'blocklist',
      name: 'Blocklist',
      usernames: []
    }]
  });

  useGlobalOverrides(t, { document: documentRef });
  setCurrentUserCellAddButtonStyle(PAGE_BLOCK_BUTTON_STYLES.icon);
  t.after(() => {
    setCurrentUserCellAddButtonStyle(DEFAULT_USER_CELL_ADD_BUTTON_STYLE);
  });

  const button = createUserCellListButton(userCell, {
    documentRef,
    extensionApi
  });

  await flushAsyncWork();
  await flushAsyncWork();

  assert.equal(button.dataset.state, 'idle');
  assert.equal(button.title, 'Add @Aungko1531435 to the active list');
  assert.match(getRenderedButtonIconPath(button), /^M11\.25 4\.75/);
});

test('createUserCellListButton keeps remove retry semantics when removal fails', async (t) => {
  const { documentRef } = createDocumentStub();
  const { userCell } = createUserCellNode('Milana62234788');
  const extensionApi = createStorageExtensionApi({
    [sharedBlocklist.ACTIVE_USERNAME_LIST_ID_STORAGE_KEY]: 'blocklist',
    [sharedBlocklist.USERNAME_LISTS_STORAGE_KEY]: [{
      id: 'blocklist',
      name: 'Blocklist',
      usernames: ['milana62234788']
    }]
  });

  useGlobalOverrides(t, { document: documentRef });
  setCurrentUserCellAddButtonStyle(PAGE_BLOCK_BUTTON_STYLES.text);
  t.after(() => {
    setCurrentUserCellAddButtonStyle(DEFAULT_USER_CELL_ADD_BUTTON_STYLE);
  });

  const button = createUserCellListButton(userCell, {
    documentRef,
    extensionApi
  });
  await flushAsyncWork();

  assert.equal(button.dataset.state, 'listed');

  extensionApi.storage.local.set = () => Promise.reject(new Error('storage set failed'));

  button.click();
  await flushAsyncWork();
  await flushAsyncWork();

  assert.deepEqual(extensionApi.store[sharedBlocklist.USERNAME_LISTS_STORAGE_KEY][0].usernames, ['milana62234788']);
  assert.equal(button.dataset.state, 'error-remove');
  assert.equal(button.textContent, 'Retry remove');
  assert.equal(button.title, 'Retry removing @Milana62234788 from the active list');
  assert.equal(button.disabled, false);
});

test('createUserCellListButton shares the initial active-list storage read', async (t) => {
  const { documentRef } = createDocumentStub();
  const firstUserCell = createUserCellNode('Alice').userCell;
  const secondUserCell = createUserCellNode('Bob').userCell;
  const extensionApi = createStorageExtensionApi({
    [sharedBlocklist.ACTIVE_USERNAME_LIST_ID_STORAGE_KEY]: 'blocklist',
    [sharedBlocklist.USERNAME_LISTS_STORAGE_KEY]: [{
      id: 'blocklist',
      name: 'Blocklist',
      usernames: ['bob']
    }]
  });
  const getFromStorage = extensionApi.storage.local.get.bind(extensionApi.storage.local);
  let storageGetCount = 0;
  extensionApi.storage.local.get = (keys) => {
    storageGetCount += 1;
    return getFromStorage(keys);
  };

  useGlobalOverrides(t, { document: documentRef });
  setCurrentUserCellAddButtonStyle(PAGE_BLOCK_BUTTON_STYLES.text);
  t.after(() => {
    setCurrentUserCellAddButtonStyle(DEFAULT_USER_CELL_ADD_BUTTON_STYLE);
  });

  const firstButton = createUserCellListButton(firstUserCell, {
    documentRef,
    extensionApi
  });
  const secondButton = createUserCellListButton(secondUserCell, {
    documentRef,
    extensionApi
  });
  await flushAsyncWork();
  await flushAsyncWork();

  assert.equal(storageGetCount, 1);
  assert.equal(firstButton.dataset.state, 'idle');
  assert.equal(secondButton.dataset.state, 'listed');
});

test('collectTweets returns the root tweet and nested tweet descendants', () => {
  const nestedTweet = { id: 'nested' };
  const rootNode = {
    matches(selector) {
      return selector === SELECTORS.tweet;
    },
    querySelectorAll(selector) {
      return selector === SELECTORS.tweet ? [nestedTweet] : [];
    }
  };

  assert.deepEqual(collectTweets(rootNode), [rootNode, nestedTweet]);
  assert.deepEqual(collectTweets({}), []);
});

test('collectTweets excludes a quoted article nested inside another tweet article', () => {
  const outerCaret = {
    closest(selector) {
      return selector === 'article' ? outerTweet : null;
    }
  };
  const outerTweet = {
    tagName: 'ARTICLE',
    matches(selector) {
      return selector === SELECTORS.tweet;
    },
    querySelectorAll(selector) {
      if (selector === SELECTORS.tweet) {
        return [nestedArticle];
      }

      if (selector === SELECTORS.caretButton) {
        return [outerCaret];
      }

      return [];
    },
    querySelector(selector) {
      return selector === SELECTORS.caretButton ? outerCaret : null;
    }
  };
  const quoteWrapper = {
    tagName: 'DIV',
    parentElement: outerTweet
  };
  const nestedArticle = {
    tagName: 'ARTICLE',
    parentElement: quoteWrapper,
    matches(selector) {
      return selector === SELECTORS.tweet;
    },
    querySelectorAll() {
      return [];
    },
    querySelector() {
      return null;
    }
  };
  outerTweet.parentElement = null;

  assert.deepEqual(collectTweets(outerTweet), [outerTweet]);
});

test('collectTweets keeps the original tweet nested in a repost wrapper and excludes the wrapper without its own caret', () => {
  const originalCaret = {
    closest(selector) {
      return selector === 'article' ? originalTweet : null;
    }
  };
  const repostWrapper = {
    tagName: 'ARTICLE',
    matches(selector) {
      return selector === SELECTORS.tweet;
    },
    querySelectorAll(selector) {
      if (selector === SELECTORS.tweet) {
        return [originalTweet];
      }

      if (selector === SELECTORS.caretButton) {
        return [originalCaret];
      }

      return [];
    },
    querySelector(selector) {
      return selector === SELECTORS.caretButton ? originalCaret : null;
    }
  };
  const originalTweet = {
    tagName: 'ARTICLE',
    parentElement: repostWrapper,
    matches(selector) {
      return selector === SELECTORS.tweet;
    },
    querySelectorAll(selector) {
      return selector === SELECTORS.caretButton ? [originalCaret] : [];
    },
    querySelector(selector) {
      return selector === SELECTORS.caretButton ? originalCaret : null;
    }
  };
  repostWrapper.parentElement = null;

  assert.deepEqual(collectTweets(repostWrapper), [originalTweet]);
});

test('collectUserCells returns the root user cell and nested user cell descendants', () => {
  const nestedUserCell = { id: 'nested-user-cell' };
  const rootNode = {
    matches(selector) {
      return selector === SELECTORS.userCell;
    },
    querySelectorAll(selector) {
      return selector === SELECTORS.userCell ? [nestedUserCell] : [];
    }
  };

  assert.deepEqual(collectUserCells(rootNode), [rootNode, nestedUserCell]);
  assert.deepEqual(collectUserCells({}), []);
});

test('collectTweets does not promote arbitrary descendant mutations to tweets', () => {
  const tweetNode = {
    matches(selector) {
      return selector === SELECTORS.tweet;
    },
    querySelectorAll() {
      return [];
    }
  };
  const descendant = {
    nodeType: 1,
    parentElement: tweetNode,
    querySelectorAll() {
      return [];
    }
  };

  assert.deepEqual(collectTweets(descendant), []);
});

test('processNode promotes nested follow-button mutations back to the parent user cell', (t) => {
  const { createdElements, documentRef } = createDocumentStub();
  const { actionRow, followButton, followButtonWrapper, userCell } = createUserCellNode('Milana62234788');

  useGlobalOverrides(t, { document: documentRef });
  setCurrentNativeButtonStyle(PAGE_BLOCK_BUTTON_STYLES.icon);

  processNode(followButton, documentRef);

  assert.equal(createdElements.length, 2);
  assert.equal(actionRow.children[1], followButtonWrapper);
  assert.equal(followButtonWrapper.getAttribute('data-easy-tweetblock-user-cell-actions'), 'true');
  assert.equal(followButtonWrapper.children[0].dataset.easyTweetblockAction, BUTTON_ACTIONS.saveToList);
  assert.equal(followButtonWrapper.children[1].dataset.easyTweetblockAction, BUTTON_ACTIONS.block);
  assert.equal(followButton.parentElement, followButtonWrapper);
  assert.equal(userCell.children[0], actionRow);
});

test('processNode attaches the block button when a reply action is added to an article without role none later', (t) => {
  const { createdElements, documentRef } = createDocumentStub();
  const { caretButton, localButtonGroup, replyAction, tweetNode } = createTweetNode('LateReplyAuthor');
  replyAction.matches = (selector) => selector === SELECTORS.replyAction;
  replyAction.querySelectorAll = () => [];

  useGlobalOverrides(t, { document: documentRef });
  setCurrentNativeButtonStyle(PAGE_BLOCK_BUTTON_STYLES.icon);

  processNode(replyAction, documentRef);

  assert.equal(createdElements.length, 1);
  assert.equal(localButtonGroup.children[0], createdElements[0]);
  assert.equal(localButtonGroup.children[1], caretButton);
});

test('createApiBlockButton marks success after a completed API block', async (t) => {
  const { documentRef } = createDocumentStub();
  const { tweetNode } = createTweetNode('Felixmfdo');

  useGlobalOverrides(t, { document: documentRef });

  const button = createApiBlockButton(tweetNode, {
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    async fetchImpl(url, options = {}) {
      if (options.method === 'POST') {
        return {
          ok: true,
          async json() {
            return { ok: true };
          }
        };
      }

      return {
        ok: true,
        async json() {
          return {
            data: {
              user: {
                result: {
                  rest_id: '111'
                }
              }
            }
          };
        }
      };
    },
    queryIds: ['workingQueryId']
  });

  button.click();
  await flushAsyncWork();

  assert.equal(button.dataset.state, 'success');
  assert.equal(button.textContent, 'API ok');
});

test('createApiBlockButton marks errors as retryable when the API flow fails', async (t) => {
  const { documentRef } = createDocumentStub();
  const { tweetNode } = createTweetNode('Felixmfdo', {
    includePermalink: false
  });
  const originalWarn = console.warn;

  useGlobalOverrides(t, { document: documentRef });
  console.warn = () => {};

  t.after(() => {
    console.warn = originalWarn;
  });

  const button = createApiBlockButton(tweetNode, {
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    }
  });

  button.click();
  await flushAsyncWork();

  assert.equal(button.dataset.state, 'error');
  assert.equal(button.textContent, 'Retry');
});

test('createUserCellBlockButton supports unblock and restores the native follow action', async (t) => {
  const { documentRef } = createDocumentStub();
  const { followButton, userCell } = createUserCellNode('Felixmfdo');
  const requestedUrls = [];

  useGlobalOverrides(t, { document: documentRef });
  setCurrentNativeButtonStyle(PAGE_BLOCK_BUTTON_STYLES.text);
  t.after(() => {
    setCurrentNativeButtonStyle(PAGE_BLOCK_BUTTON_STYLES.icon);
  });

  const button = createUserCellBlockButton(userCell, {
    actionButton: followButton,
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    async fetchImpl(url, options = {}) {
      requestedUrls.push({ options, url });

      if (options.method === 'POST') {
        return {
          ok: true,
          async json() {
            return { ok: true };
          }
        };
      }

      return {
        ok: true,
        async json() {
          return {
            data: {
              user: {
                result: {
                  rest_id: '111'
                }
              }
            }
          };
        }
      };
    },
    cache: new Map(),
    queryIds: ['workingQueryId']
  });

  button.click();
  await flushAsyncWork();

  assert.equal(button.dataset.state, 'blocked');
  assert.equal(button.dataset.userCellBlockMode, 'unblock');
  assert.equal(button.dataset.userRestId, '111');
  assert.equal(followButton.hidden, true);
  assert.equal(followButton.style.display, 'none');

  button.dispatch('mouseenter');
  assert.equal(button.dataset.state, 'unblock');
  assert.equal(button.textContent, 'Unblock');

  button.click();
  await flushAsyncWork();

  assert.equal(button.dataset.state, 'idle');
  assert.equal(button.dataset.userCellBlockMode, 'block');
  assert.equal(button.dataset.userRestId, undefined);
  assert.equal(button.textContent, 'Block');
  assert.equal(followButton.hidden, false);
  assert.equal(followButton.style.display, '');
  assert.equal(requestedUrls.length, 3);
  assert.equal(requestedUrls[1].url.endsWith('/i/api/1.1/blocks/create.json'), true);
  assert.equal(requestedUrls[2].url.endsWith('/i/api/1.1/blocks/destroy.json'), true);
});

test('createUserCellBlockButton refuses to unblock when the user cell now shows a different user', async (t) => {
  const { documentRef } = createDocumentStub();
  const { followButton, userCell } = createUserCellNode('alice');
  const requestedUrls = [];

  useGlobalOverrides(t, { document: documentRef });
  setCurrentNativeButtonStyle(PAGE_BLOCK_BUTTON_STYLES.text);
  t.after(() => {
    setCurrentNativeButtonStyle(PAGE_BLOCK_BUTTON_STYLES.icon);
  });

  const button = createUserCellBlockButton(userCell, {
    actionButton: followButton,
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    async fetchImpl(url, options = {}) {
      requestedUrls.push({ options, url });

      if (options.method === 'POST') {
        return {
          ok: true,
          async json() {
            return { ok: true };
          }
        };
      }

      return {
        ok: true,
        async json() {
          return {
            data: {
              user: {
                result: {
                  rest_id: '111'
                }
              }
            }
          };
        }
      };
    },
    cache: new Map(),
    queryIds: ['workingQueryId']
  });

  button.click();
  await flushAsyncWork();
  assert.equal(button.dataset.state, 'blocked');
  assert.equal(button.dataset.userRestId, '111');

  // Simulate X recycling the cell for a different account while our button
  // (and its cached restId) survives on the reused DOM node.
  userCell.getAttribute = (name) => (name === 'data-href' ? '/bob' : null);

  button.click();
  await flushAsyncWork();

  const destroyRequests = requestedUrls.filter((entry) => entry.url.endsWith('/i/api/1.1/blocks/destroy.json'));
  assert.equal(destroyRequests.length, 0, 'no destroy request should fire for the stale restId');
  assert.equal(button.dataset.state, 'idle');
  assert.equal(button.dataset.userCellBlockMode, 'block');
  assert.equal(button.dataset.userRestId, undefined);
  assert.equal(followButton.hidden, false);
});

test('createUserCellBlockButton retries a failed unblock without restoring follow state early', async (t) => {
  const { documentRef } = createDocumentStub();
  const { followButton, userCell } = createUserCellNode('Felixmfdo');
  const requestedUrls = [];
  const originalError = console.error;
  let unblockAttempts = 0;

  useGlobalOverrides(t, { document: documentRef });
  setCurrentNativeButtonStyle(PAGE_BLOCK_BUTTON_STYLES.text);
  console.error = () => {};
  t.after(() => {
    setCurrentNativeButtonStyle(PAGE_BLOCK_BUTTON_STYLES.icon);
    console.error = originalError;
  });

  const button = createUserCellBlockButton(userCell, {
    actionButton: followButton,
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    async fetchImpl(url, options = {}) {
      requestedUrls.push({ options, url });

      if (url.endsWith('/i/api/1.1/blocks/destroy.json')) {
        unblockAttempts += 1;

        if (unblockAttempts === 1) {
          return {
            ok: false,
            status: 500,
            async text() {
              return 'temporary unblock failure';
            }
          };
        }

        return {
          ok: true,
          async json() {
            return { ok: true };
          }
        };
      }

      if (options.method === 'POST') {
        return {
          ok: true,
          async json() {
            return { ok: true };
          }
        };
      }

      return {
        ok: true,
        async json() {
          return {
            data: {
              user: {
                result: {
                  rest_id: '111'
                }
              }
            }
          };
        }
      };
    },
    cache: new Map(),
    queryIds: ['workingQueryId']
  });

  button.click();
  await flushAsyncWork();

  assert.equal(button.dataset.state, 'blocked');
  assert.equal(button.dataset.userCellBlockMode, 'unblock');
  assert.equal(button.dataset.userRestId, '111');
  assert.equal(followButton.hidden, true);
  assert.equal(followButton.style.display, 'none');

  button.dispatch('mouseenter');
  assert.equal(button.dataset.state, 'unblock');

  button.click();
  await flushAsyncWork();

  assert.equal(button.dataset.state, 'error');
  assert.equal(button.dataset.userCellBlockMode, 'unblock');
  assert.equal(button.dataset.userRestId, '111');
  assert.equal(button.textContent, 'Retry unblock');
  assert.equal(button.title, 'Retry unblock for @Felixmfdo from this list');
  assert.equal(followButton.hidden, true);
  assert.equal(followButton.style.display, 'none');

  button.click();
  await flushAsyncWork();

  assert.equal(button.dataset.state, 'idle');
  assert.equal(button.dataset.userCellBlockMode, 'block');
  assert.equal(button.dataset.userRestId, undefined);
  assert.equal(button.textContent, 'Block');
  assert.equal(followButton.hidden, false);
  assert.equal(followButton.style.display, '');
  assert.equal(unblockAttempts, 2);
  assert.equal(requestedUrls.length, 4);
  assert.equal(requestedUrls[2].url.endsWith('/i/api/1.1/blocks/destroy.json'), true);
  assert.equal(requestedUrls[3].url.endsWith('/i/api/1.1/blocks/destroy.json'), true);
});

test('createNativeBlockButton runs the native flow and updates state on success', async (t) => {
  const { documentRef } = createDocumentStub();
  const clickOrder = [];
  const blockMenuItem = {
    click() {
      clickOrder.push('menu');
    }
  };
  const confirmButton = {
    click() {
      clickOrder.push('confirm');
    }
  };

  useGlobalOverrides(t, { document: documentRef });

  const button = createNativeBlockButton({
    querySelector(selector) {
      if (selector === SELECTORS.caretButton) {
        return {
          click() {
            clickOrder.push('caret');
          }
        };
      }

      if (selector === SELECTORS.permalink) {
        return {
          getAttribute(name) {
            return name === 'href' ? '/Felixmfdo/status/1' : null;
          }
        };
      }

      return null;
    }
  }, {
    querySelector(selector) {
      if (selector === SELECTORS.blockMenuItem) {
        return blockMenuItem;
      }

      if (selector === SELECTORS.blockConfirmButton) {
        return confirmButton;
      }

      return null;
    }
  });

  button.click();
  await flushAsyncWork();

  assert.deepEqual(clickOrder, ['caret', 'menu', 'confirm']);
  assert.equal(button.dataset.state, 'success');
});

test('createProfileBlockButton runs the profile native flow and updates state on success', async (t) => {
  const { documentRef } = createProfilePageDocument('281v6s1b5z51');
  const clickOrder = [];
  const blockMenuItem = {
    click() {
      clickOrder.push('menu');
    }
  };
  const confirmButton = {
    click() {
      clickOrder.push('confirm');
    }
  };

  documentRef.querySelector = (selector) => {
    if (selector === SELECTORS.profileActionsButton) {
      return {
        click() {
          clickOrder.push('profile-actions');
        }
      };
    }

    if (selector === SELECTORS.blockMenuItem) {
      return blockMenuItem;
    }

    if (selector === SELECTORS.blockConfirmButton) {
      return confirmButton;
    }

    return null;
  };

  useGlobalOverrides(t, { document: documentRef });

  const button = createProfileBlockButton(documentRef);

  button.click();
  await flushAsyncWork();

  assert.deepEqual(clickOrder, ['profile-actions', 'menu', 'confirm']);
  assert.equal(button.dataset.state, 'success');
  assert.equal(button.hidden, true);
  assert.equal(button.style.display, 'none');
});

test('runProfileNativeBlockFlow requires the profile actions button', async () => {
  await assert.rejects(async () => runProfileNativeBlockFlow({
    querySelector() {
      return null;
    }
  }), /Missing profile actions button/);
});

test('registerRuntimeMessageListener attaches only once and answers block requests', async () => {
  const listeners = [];
  const responses = [];
  const globalRef = {
    chrome: {
      runtime: {
        onMessage: {
          addListener(listener) {
            listeners.push(listener);
          }
        }
      }
    },
    document: {}
  };

  registerRuntimeMessageListener(globalRef);
  registerRuntimeMessageListener(globalRef);

  assert.equal(listeners.length, 1);
  assert.equal(globalRef.__easyTweetBlockRuntimeListenerAttached__, true);
  assert.equal(listeners[0]({ type: 'other' }, null, () => {}), false);
  assert.equal(listeners[0]({
    delayMs: 1200,
    type: MESSAGE_TYPES.blockUsernamesViaApi,
    usernames: ['bad-name']
  }, null, (response) => {
    responses.push(response);
  }), true);

  await flushAsyncWork();

  assert.deepEqual(responses, [{ ok: true, results: [] }]);
});

test('registerRuntimeMessageListener answers followers preview and follower block requests', async (t) => {
  const listeners = [];
  const progressMessages = [];
  const responses = [];
  const globalRef = {
    chrome: {
      runtime: {
        onMessage: {
          addListener(listener) {
            listeners.push(listener);
          }
        },
        sendMessage(message) {
          progressMessages.push(message);
        }
      }
    },
    document: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: {
        origin: 'https://x.com',
        pathname: '/targetuser/followers'
      }
    }
  };

  registerRuntimeMessageListener(globalRef);

  const originalScanFollowersForBlocking = globalThis.EasyTweetBlockContent.scanFollowersForBlocking;
  const originalBlockFollowerCandidatesViaApi = globalThis.EasyTweetBlockContent.blockFollowerCandidatesViaApi;

  globalThis.EasyTweetBlockContent.scanFollowersForBlocking = async (_options, runtimeOptions) => {
    assert.equal(Boolean(runtimeOptions.signal), true);

    return {
      alreadyBlockedCount: 1,
      candidates: [{ restId: '101', username: 'alice' }],
      hasMorePages: false,
      readyCount: 1,
      scannedCount: 3,
      targetRestId: '999',
      targetScreenName: 'targetuser'
    };
  };
  globalThis.EasyTweetBlockContent.blockFollowerCandidatesViaApi = async (_candidates, options) => {
    assert.equal(Boolean(options.signal), true);
    options.onProgress({
      completed: 1,
      delayMs: options.delayMs,
      failureCount: 0,
      phase: 'finished',
      successCount: 1,
      total: 1
    });

    return [{ ok: true, restId: '101', username: 'alice' }];
  };

  t.after(() => {
    globalThis.EasyTweetBlockContent.scanFollowersForBlocking = originalScanFollowersForBlocking;
    globalThis.EasyTweetBlockContent.blockFollowerCandidatesViaApi = originalBlockFollowerCandidatesViaApi;
  });

  assert.equal(listeners[0]({
    options: { blockLimit: 1, scanLimit: 3 },
    runId: 'scan-run-1',
    type: MESSAGE_TYPES.scanFollowersForBlock
  }, null, (response) => {
    responses.push(response);
  }), true);

  assert.equal(listeners[0]({
    candidates: [{ restId: '101', username: 'alice' }],
    delayMs: 1200,
    runId: 'run-1',
    type: MESSAGE_TYPES.blockFollowerCandidatesViaApi
  }, null, (response) => {
    responses.push(response);
  }), true);

  await flushAsyncWork();

  assert.deepEqual(responses, [
    {
      ok: true,
      preview: {
        alreadyBlockedCount: 1,
        candidates: [{ restId: '101', username: 'alice' }],
        hasMorePages: false,
        readyCount: 1,
        scannedCount: 3,
        targetRestId: '999',
        targetScreenName: 'targetuser'
      }
    },
    {
      ok: true,
      results: [{ ok: true, restId: '101', username: 'alice' }]
    }
  ]);
  assert.deepEqual(progressMessages, [{
    progress: {
      completed: 1,
      delayMs: 1200,
      failureCount: 0,
      phase: 'finished',
      successCount: 1,
      total: 1
    },
    runId: 'run-1',
    type: MESSAGE_TYPES.followerBlockProgress
  }]);
});

test('registerRuntimeConnectionListener cancels an active follower run when the popup port disconnects', () => {
  const connectListeners = [];
  const disconnectListeners = [];
  const globalRef = {
    chrome: {
      runtime: {
        onConnect: {
          addListener(listener) {
            connectListeners.push(listener);
          }
        }
      }
    }
  };

  registerRuntimeConnectionListener(globalRef);
  registerRuntimeConnectionListener(globalRef);

  assert.equal(connectListeners.length, 1);

  const followerRun = startFollowerRun('port-run-1');

  connectListeners[0]({
    name: `${FOLLOWER_RUN_PORT_PREFIX}port-run-1`,
    onDisconnect: {
      addListener(listener) {
        disconnectListeners.push(listener);
      }
    }
  });

  assert.equal(disconnectListeners.length, 1);
  assert.equal(followerRun.signal.aborted, false);
  disconnectListeners[0]();
  assert.equal(followerRun.signal.aborted, true);
  finishFollowerRun('port-run-1', followerRun.controller);
});

test('cancelFollowerRun does not poison an already finished run id', () => {
  const firstRun = startFollowerRun('finished-run-1');

  finishFollowerRun('finished-run-1', firstRun.controller);
  assert.equal(cancelFollowerRun('finished-run-1'), false);

  const secondRun = startFollowerRun('finished-run-1');

  assert.equal(secondRun.signal.aborted, false);
  finishFollowerRun('finished-run-1', secondRun.controller);
});

test('registerRuntimeMessageListener falls back to free chrome/browser globals when globalRef hides them', async (t) => {
  const listeners = [];
  const responses = [];
  const fakeChrome = {
    runtime: {
      onMessage: {
        addListener(listener) {
          listeners.push(listener);
        }
      }
    }
  };

  useGlobalOverrides(t, { chrome: fakeChrome });

  const globalRef = {
    document: {}
  };

  registerRuntimeMessageListener(globalRef);

  assert.equal(listeners.length, 1);
  assert.equal(globalRef.__easyTweetBlockRuntimeListenerAttached__, true);
  assert.equal(listeners[0]({
    delayMs: 500,
    type: MESSAGE_TYPES.blockUsernamesViaApi,
    usernames: ['bad-name']
  }, null, (response) => {
    responses.push(response);
  }), true);

  await flushAsyncWork();

  assert.deepEqual(responses, [{ ok: true, results: [] }]);
});

test('init installs styles, registers runtime messaging, and observes added tweets once', (t) => {
  const { documentRef } = createDocumentStub();
  const { actionBar, caretButton, leadingAction, localButtonGroup, replyAction, tweetNode } = createTweetNode();
  let observedConfig = null;
  let observerCallback = null;
  const runtimeListeners = [];
  const storageListeners = [];

  useGlobalOverrides(t, { document: documentRef });

  class FakeMutationObserver {
    constructor(callback) {
      observerCallback = callback;
    }

    observe(target, options) {
      observedConfig = { options, target };
    }
  }

  const globalRef = {
    MutationObserver: FakeMutationObserver,
    chrome: {
      runtime: {
        onMessage: {
          addListener(listener) {
            runtimeListeners.push(listener);
          }
        }
      },
      storage: {
        local: {
          get(_keys, callback) {
            callback({
              [PAGE_BLOCK_BUTTON_STYLES_STORAGE_KEY]: {
                [PAGE_BUTTON_STYLE_SURFACES.tweet]: PAGE_BLOCK_BUTTON_STYLES.text,
                [PAGE_BUTTON_STYLE_SURFACES.profile]: PAGE_BLOCK_BUTTON_STYLES.text,
                [PAGE_BUTTON_STYLE_SURFACES.userCell]: PAGE_BLOCK_BUTTON_STYLES.text
              }
            });
          }
        },
        onChanged: {
          addListener(listener) {
            storageListeners.push(listener);
          },
          removeListener() {}
        }
      }
    },
    document: documentRef
  };

  init(globalRef);
  return flushAsyncWork().then(() => {
    assert.equal(globalRef.__easyTweetBlockInjected__, true);
    assert.equal(documentRef.head.appendedNodes.length, 0);
    assert.deepEqual(observedConfig, {
      options: {
        childList: true,
        subtree: true
      },
      target: documentRef.body
    });
    assert.equal(runtimeListeners.length, 1);
    assert.equal(storageListeners.length, 5);

    observerCallback([{ addedNodes: [tweetNode] }]);

    assert.equal(actionBar.children[0], replyAction);
    assert.equal(actionBar.children[1], leadingAction);
    assert.equal(localButtonGroup.children[0].dataset.kind, BUTTON_KINDS.native);
    assert.equal(localButtonGroup.children[0].dataset.displayStyle, PAGE_BLOCK_BUTTON_STYLES.text);
    assert.equal(localButtonGroup.children[0].textContent, 'Block');
    assert.equal(localButtonGroup.children[1], caretButton);

    init(globalRef);

    assert.equal(documentRef.head.appendedNodes.length, 0);
    assert.equal(runtimeListeners.length, 1);
  });
});

test('init keeps the native button next to the caret when the Grok action appears later', (t) => {
  const { documentRef } = createDocumentStub();
  const { actionBar, caretButton, leadingAction, leadingActionButton, localButtonGroup, replyAction, tweetNode } = createTweetNode('Felixmfdo', {
    includeLeadingAction: false
  });
  let observerCallback = null;

  useGlobalOverrides(t, { document: documentRef });

  class FakeMutationObserver {
    constructor(callback) {
      observerCallback = callback;
    }

    observe() {}
  }

  const globalRef = {
    MutationObserver: FakeMutationObserver,
    chrome: {
      runtime: {
        onMessage: {
          addListener() {}
        }
      },
      storage: {
        local: {
          get(_keys, callback) {
            callback({});
          }
        },
        onChanged: {
          addListener() {},
          removeListener() {}
        }
      }
    },
    document: documentRef
  };

  init(globalRef);
  observerCallback([{ addedNodes: [tweetNode] }]);

  const nativeButton = localButtonGroup.children[0];

  assert.equal(nativeButton.dataset.kind, BUTTON_KINDS.native);
  assert.equal(localButtonGroup.children[1], caretButton);
  assert.equal(actionBar.children[0], replyAction);

  actionBar.insertBefore(leadingAction, replyAction);
  observerCallback([{ addedNodes: [leadingAction] }]);

  assert.equal(localButtonGroup.children[0], nativeButton);
  assert.equal(localButtonGroup.children[1], caretButton);
  assert.equal(leadingAction.children[0], leadingActionButton);
  assert.equal(actionBar.children[0], leadingAction);
  assert.equal(actionBar.children[1], replyAction);
});

test('init adds the native block button to the profile action bar on initial page scan', (t) => {
  const { actionBar, documentRef, moreButton } = createProfilePageDocument('281v6s1b5z51');
  let observerCallback = null;

  useGlobalOverrides(t, { document: documentRef });

  class FakeMutationObserver {
    constructor(callback) {
      observerCallback = callback;
    }

    observe() {}
  }

  const globalRef = {
    MutationObserver: FakeMutationObserver,
    chrome: {
      runtime: {
        onMessage: {
          addListener() {}
        }
      },
      storage: {
        local: {
          get(_keys, callback) {
            callback({});
          }
        },
        onChanged: {
          addListener() {},
          removeListener() {}
        }
      }
    },
    document: documentRef
  };

  init(globalRef);
  return flushAsyncWork().then(() => {
    assert.equal(actionBar.children[0].dataset.kind, BUTTON_KINDS.native);
    assert.equal(actionBar.children[1], moreButton);
    assert.equal(typeof observerCallback, 'function');
  });
});

test('extractGraphqlQueryIdsFromScriptText reads query ids near an operation name', () => {
  const scriptText = 'const op={queryId:"dynamicFollowersQueryId",operationName:"Followers"};'
    + 'const other={queryId:"dynamicUserQueryId",operationName:"UserByScreenName"};';

  assert.deepEqual(extractGraphqlQueryIdsFromScriptText(scriptText, 'Followers'), ['dynamicFollowersQueryId']);
});

test('extractGraphqlQueryIdsFromScriptText reads Relay params ids without crossing neighboring operations', () => {
  const scriptText = 'params:{id:`XO1grMZIsFy1YSyn6VDfkA`,metadata:{},name:`followersQuery`,operationKind:`query`,text:null}'
    + ',params:{id:`CXZm7bhLdirFljJhiA2mKg`,metadata:{},name:`followingQuery`,operationKind:`query`,text:null}';

  assert.deepEqual(extractGraphqlQueryIdsFromScriptText(scriptText, 'followersQuery'), ['XO1grMZIsFy1YSyn6VDfkA']);
  assert.deepEqual(extractGraphqlQueryIdsFromScriptText(scriptText, 'followingQuery'), ['CXZm7bhLdirFljJhiA2mKg']);
  assert.deepEqual(extractGraphqlQueryIdsFromScriptText(scriptText, 'UserByScreenName'), []);
});

test('extractGraphqlQueryIdsFromScriptText keeps Relay ids within their own params object', () => {
  const neighboringFragment = 'a={params:{id:"otherQueryId01",metadata:{},name:"otherQuery"}},'
    + 'b={fragment:{name:"followersQuery"},params:{id:"rightQueryId02",metadata:{},name:"followersQuery"}};';
  const nestedMetadataName = 'params:{id:"wrongNestedId01",metadata:{name:"followersQuery"},name:"otherQuery"}';
  const spacedRelay = 'params: { id: "spacedQueryId01", metadata: {}, name: "followersQuery" }';

  assert.deepEqual(extractGraphqlQueryIdsFromScriptText(neighboringFragment, 'followersQuery'), ['rightQueryId02']);
  assert.deepEqual(extractGraphqlQueryIdsFromScriptText(nestedMetadataName, 'followersQuery'), []);
  assert.deepEqual(extractGraphqlQueryIdsFromScriptText(spacedRelay, 'followersQuery'), ['spacedQueryId01']);
});

test('discoverGraphqlQueryIds prioritizes x-web assets over the first forty DOM scripts', async () => {
  const requestedUrls = [];
  const oldScripts = Array.from({ length: 40 }, (_, index) => ({
    src: `https://abs.twimg.com/responsive-web/client-web/old-${index}.js`
  }));
  const documentRef = {
    baseURI: 'https://x.com/Alice',
    location: { origin: 'https://x.com' },
    querySelectorAll() {
      return [
        ...oldScripts,
        { src: 'https://abs.twimg.com/x-web/x-web/assets/route-chunk.js' }
      ];
    }
  };

  async function fetchImpl(url) {
    requestedUrls.push(url);

    return {
      ok: true,
      async text() {
        return url.includes('/x-web/')
          ? 'params:{id:`relayFollowersQueryId`,metadata:{},name:`RelayRouteTest`,operationKind:`query`}'
          : 'const op={queryId:"legacyFollowersQueryId",operationName:"RelayRouteTest"};';
      }
    };
  }

  const queryIds = await discoverGraphqlQueryIds('RelayRouteTest', {
    documentRef,
    fetchImpl
  });

  assert.deepEqual(queryIds, ['relayFollowersQueryId']);
  assert.equal(requestedUrls[0], 'https://abs.twimg.com/x-web/x-web/assets/route-chunk.js');
});

test('discoverGraphqlQueryIds reads modulepreload resources from performance entries', async () => {
  const requestedUrls = [];
  const documentRef = {
    baseURI: 'https://x.com/Alice',
    location: { origin: 'https://x.com' },
    defaultView: {
      performance: {
        getEntriesByType(type) {
          return type === 'resource'
            ? [{
              initiatorType: 'link',
              name: 'https://abs.twimg.com/x-web/x-web/assets/route-chunk.js'
            }]
            : [];
        }
      }
    },
    querySelectorAll() {
      return [];
    }
  };

  async function fetchImpl(url) {
    requestedUrls.push(url);

    return {
      ok: true,
      async text() {
        return 'params:{id:`performanceFollowersQueryId`,metadata:{},name:`PerformanceRouteTest`,operationKind:`query`}';
      }
    };
  }

  const queryIds = await discoverGraphqlQueryIds('PerformanceRouteTest', {
    documentRef,
    fetchImpl
  });

  assert.deepEqual(queryIds, ['performanceFollowersQueryId']);
  assert.deepEqual(requestedUrls, ['https://abs.twimg.com/x-web/x-web/assets/route-chunk.js']);
});

test('discoverGraphqlQueryIds skips excluded query ids and keeps scanning later assets', async () => {
  const requestedUrls = [];
  const documentRef = {
    baseURI: 'https://x.com/Alice',
    location: { origin: 'https://x.com' },
    querySelectorAll() {
      return [
        { src: 'https://abs.twimg.com/x-web/x-web/assets/old.js' },
        { src: 'https://abs.twimg.com/x-web/x-web/assets/new.js' }
      ];
    }
  };

  async function fetchImpl(url) {
    requestedUrls.push(url);

    return {
      ok: true,
      async text() {
        return url.endsWith('/old.js')
          ? 'params:{id:`oldExcludedQueryId`,metadata:{},name:`ExcludeAssetTest`,operationKind:`query`}'
          : 'params:{id:`newWorkingQueryId`,metadata:{},name:`ExcludeAssetTest`,operationKind:`query`}';
      }
    };
  }

  const queryIds = await discoverGraphqlQueryIds('ExcludeAssetTest', {
    documentRef,
    excludeQueryIds: ['oldExcludedQueryId'],
    fetchImpl
  });

  assert.deepEqual(queryIds, ['newWorkingQueryId']);
  assert.equal(requestedUrls.length, 2);
});

test('discoverGraphqlQueryIds filters cached ids by excludeQueryIds and rescans when the cache is fully excluded', async () => {
  const contentState = globalThis.EasyTweetBlockContent.contentState;
  let fetchCount = 0;

  contentState.graphqlQueryIdCache.set('CachedPartialExcludeTest', {
    createdAt: Date.now(),
    queryIds: ['cachedExcludedId', 'cachedUsableId']
  });
  contentState.graphqlQueryIdCache.set('CachedFullExcludeTest', {
    createdAt: Date.now(),
    queryIds: ['cachedStaleId']
  });

  const partialQueryIds = await discoverGraphqlQueryIds('CachedPartialExcludeTest', {
    documentRef: {
      baseURI: 'https://x.com/Alice',
      location: { origin: 'https://x.com' },
      querySelectorAll() {
        return [];
      }
    },
    excludeQueryIds: ['cachedExcludedId'],
    fetchImpl: async () => {
      fetchCount += 1;
      throw new Error('cache hit should not fetch scripts');
    }
  });

  const fullQueryIds = await discoverGraphqlQueryIds('CachedFullExcludeTest', {
    documentRef: {
      baseURI: 'https://x.com/Alice',
      location: { origin: 'https://x.com' },
      querySelectorAll() {
        return [{ src: 'https://abs.twimg.com/x-web/x-web/assets/rescan.js' }];
      }
    },
    excludeQueryIds: ['cachedStaleId'],
    fetchImpl: async () => {
      fetchCount += 1;
      return {
        ok: true,
        async text() {
          return 'params:{id:`rescannedQueryId`,metadata:{},name:`CachedFullExcludeTest`,operationKind:`query`}';
        }
      };
    }
  });

  assert.deepEqual(partialQueryIds, ['cachedUsableId']);
  assert.deepEqual(fullQueryIds, ['rescannedQueryId']);
  assert.equal(fetchCount, 1);
});

test('fetchFollowersPage tries known followers query ids before dynamic discovery', async () => {
  const requestedUrls = [];
  const documentRef = {
    baseURI: 'https://x.com/Alice',
    cookie: 'ct0=token123',
    documentElement: { lang: 'en-US' },
    location: { origin: 'https://x.com' },
    querySelectorAll() {
      throw new Error('discovery should not run when a known followers query id works');
    }
  };

  async function fetchImpl(url, options) {
    requestedUrls.push(url);
    assert.equal(options.headers['content-type'], 'application/json');

    return {
      ok: true,
      async json() {
        return {
          data: {
            user_result_by_screen_name: {
              result: {
                followers_timeline: {
                  timeline: {
                    instructions: []
                  }
                }
              }
            }
          }
        };
      }
    };
  }

  await fetchFollowersPage('Google', {
    documentRef,
    fetchImpl,
    queryIds: ['staticFollowersQueryId']
  });

  assert.equal(requestedUrls.length, 1);
  assert.equal(requestedUrls[0].includes('/staticFollowersQueryId/followersQuery'), true);
});

test('fetchFollowersPage discovers followers query ids after known ids fail', async () => {
  const requestedUrls = [];
  const documentRef = {
    baseURI: 'https://x.com/Alice',
    cookie: 'ct0=token123',
    documentElement: { lang: 'en-US' },
    location: { origin: 'https://x.com' },
    querySelectorAll(selector) {
      assert.equal(selector, 'script[src], link[href]');
      return [{ src: 'https://abs.twimg.com/x-web/x-web/assets/route.js' }];
    }
  };

  async function fetchImpl(url) {
    requestedUrls.push(url);

    if (url.includes('/staticFollowersQueryId/followersQuery')) {
      return {
        ok: false,
        status: 404
      };
    }

    if (url === 'https://abs.twimg.com/x-web/x-web/assets/route.js') {
      return {
        ok: true,
        async text() {
          return 'params:{id:`dynamicFollowersQueryId`,metadata:{},name:`followersQuery`,operationKind:`query`,text:null}';
        }
      };
    }

    return {
      ok: true,
      async json() {
        return {
          data: {
            user_result_by_screen_name: {
              result: {
                followers_timeline: {
                  timeline: {
                    instructions: []
                  }
                }
              }
            }
          }
        };
      }
    };
  }

  await fetchFollowersPage('Google', {
    documentRef,
    fetchImpl,
    queryIds: ['staticFollowersQueryId']
  });

  assert.equal(requestedUrls[0].includes('/staticFollowersQueryId/followersQuery'), true);
  assert.equal(requestedUrls[1], 'https://abs.twimg.com/x-web/x-web/assets/route.js');
  assert.equal(requestedUrls[2].includes('/dynamicFollowersQueryId/followersQuery'), true);
});

test('fetchFollowersPage continues discovery when a discovered query id returns 404', async () => {
  const requestedUrls = [];
  const oldScriptUrl = 'https://abs.twimg.com/x-web/x-web/assets/old-query.js';
  const newScriptUrl = 'https://abs.twimg.com/x-web/x-web/assets/new-query.js';
  const documentRef = {
    baseURI: 'https://x.com/Google',
    cookie: 'ct0=token123',
    documentElement: { lang: 'en-US' },
    location: { origin: 'https://x.com' },
    querySelectorAll() {
      return [{ src: oldScriptUrl }, { src: newScriptUrl }];
    }
  };

  async function fetchImpl(url) {
    requestedUrls.push(url);

    if (url.includes('/staticFollowersQueryId/followersQuery')) {
      return { ok: false, status: 404 };
    }

    if (url === oldScriptUrl) {
      return {
        ok: true,
        async text() {
          return 'params:{id:`staleDiscoveredQueryId`,metadata:{},name:`followersQuery`,operationKind:`query`}';
        }
      };
    }

    if (url === newScriptUrl) {
      return {
        ok: true,
        async text() {
          return 'params:{id:`workingDiscoveredQueryId`,metadata:{},name:`followersQuery`,operationKind:`query`}';
        }
      };
    }

    if (url.includes('/staleDiscoveredQueryId/followersQuery')) {
      return { ok: false, status: 404 };
    }

    if (url.includes('/workingDiscoveredQueryId/followersQuery')) {
      return createFollowersTimelineResponse([
        createFollowersUserEntry('Alice', '101')
      ]);
    }

    throw new Error(`Unexpected request: ${url}`);
  }

  const page = await fetchFollowersPage('Google', {
    documentRef,
    fetchImpl,
    queryIds: ['staticFollowersQueryId']
  });

  assert.deepEqual(page.users.map((user) => user.username), ['alice']);
  assert.equal(requestedUrls.some((url) => url.includes('/staleDiscoveredQueryId/followersQuery')), true);
  assert.equal(requestedUrls.some((url) => url.includes('/workingDiscoveredQueryId/followersQuery')), true);
  assert.equal(
    requestedUrls.findIndex((url) => url.includes('/workingDiscoveredQueryId/followersQuery'))
      > requestedUrls.findIndex((url) => url.includes('/staleDiscoveredQueryId/followersQuery')),
    true
  );
});

test('lookupUserRestId replaces a cached stale discovered query id after a 404', async () => {
  const requestedUrls = [];
  const scriptUrl = 'https://abs.twimg.com/x-web/x-web/assets/lookup-query.js';
  const contentState = globalThis.EasyTweetBlockContent.contentState;
  const documentRef = {
    baseURI: 'https://x.com/Felixmfdo',
    cookie: 'ct0=token123',
    documentElement: { lang: 'en-US' },
    location: { origin: 'https://x.com' },
    querySelectorAll() {
      return [{ src: scriptUrl }];
    }
  };

  contentState.graphqlQueryIdCache.set('UserByScreenName', {
    createdAt: Date.now(),
    queryIds: ['staleCachedLookupId']
  });

  async function fetchImpl(url) {
    requestedUrls.push(url);

    if (url.includes('/staticLookupQueryId/UserByScreenName')) {
      return { ok: false, status: 404 };
    }

    if (url.includes('/staleCachedLookupId/UserByScreenName')) {
      return { ok: false, status: 404 };
    }

    if (url === scriptUrl) {
      return {
        ok: true,
        async text() {
          return 'params:{id:`freshUserLookupId`,metadata:{},name:`UserByScreenName`,operationKind:`query`}';
        }
      };
    }

    if (url.includes('/freshUserLookupId/UserByScreenName')) {
      return createFollowersLookupResponse('2057563419742486528');
    }

    throw new Error(`Unexpected request: ${url}`);
  }

  const restId = await lookupUserRestId('Felixmfdo', {
    cache: new Map(),
    documentRef,
    fetchImpl,
    queryIds: ['staticLookupQueryId']
  });

  assert.equal(restId, '2057563419742486528');
  assert.equal(requestedUrls.some((url) => url.includes('/staleCachedLookupId/UserByScreenName')), true);
  assert.equal(requestedUrls.some((url) => url.includes('/freshUserLookupId/UserByScreenName')), true);
  assert.deepEqual(
    contentState.graphqlQueryIdCache.get('UserByScreenName')?.queryIds.includes('staleCachedLookupId'),
    false
  );
});

test('discoverGraphqlQueryIds returns matching ids from X script assets', async () => {
  const documentRef = {
    baseURI: 'https://x.com/Alice',
    location: { origin: 'https://x.com' },
    querySelectorAll() {
      return [{ src: 'https://abs.twimg.com/responsive-web/client-web/profile.js' }];
    }
  };

  async function fetchImpl() {
    return {
      ok: true,
      async text() {
        return 'const op={operationName:"FollowersAssetTest",queryId:"assetFollowersQueryId"};';
      }
    };
  }

  const queryIds = await discoverGraphqlQueryIds('FollowersAssetTest', {
    documentRef,
    fetchImpl
  });

  assert.deepEqual(queryIds, ['assetFollowersQueryId']);
});

test('x client transaction helpers extract runtime material', () => {
  const runtimeSource = '123:"ondemand.s";abc})[e]||e)+"."+({123:"hash_ABC-"})';
  const indicesSource = 'alpha(w[7], 16);beta(w[2],16);gamma(w[11], 16);';
  const documentRef = {
    querySelector(selector) {
      assert.equal(selector, "[name='twitter-site-verification']");
      return {
        getAttribute(name) {
          assert.equal(name, 'content');
          return 'site-key';
        }
      };
    }
  };

  assert.equal(
    resolveOnDemandFileUrlFromRuntime(runtimeSource),
    'https://abs.twimg.com/responsive-web/client-web/ondemand.s.hash_ABC-a.js'
  );
  assert.deepEqual(extractXClientTransactionIndicesFromScriptText(indicesSource), {
    keyByteIndices: [2, 11],
    rowIndex: 7
  });
  assert.equal(extractXClientTransactionKeyFromDocument(documentRef), 'site-key');
});

test('fetchFollowersPage includes generated x-client-transaction-id when available', async (t) => {
  const requestedHeaders = [];
  const originalGenerator = globalThis.EasyTweetBlockContent.tryGenerateXClientTransactionId;

  t.after(() => {
    globalThis.EasyTweetBlockContent.tryGenerateXClientTransactionId = originalGenerator;
  });

  globalThis.EasyTweetBlockContent.tryGenerateXClientTransactionId = async (method, path) => {
    assert.equal(method, 'GET');
    assert.equal(path, '/i/api/graphql/workingFollowersQueryId/followersQuery');
    return 'generated-transaction-id';
  };

  async function fetchImpl(_url, options = {}) {
    requestedHeaders.push(options.headers || {});

    return {
      ok: true,
      async json() {
        return {
          data: {
            user_result_by_screen_name: {
              result: {
                followers_timeline: {
                  timeline: {
                    instructions: []
                  }
                }
              }
            }
          }
        };
      }
    };
  }

  await fetchFollowersPage('Google', {
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: { origin: 'https://x.com' }
    },
    fetchImpl,
    queryIds: ['workingFollowersQueryId']
  });

  assert.equal(requestedHeaders[0]['x-client-transaction-id'], 'generated-transaction-id');
});

test('tryGenerateXClientTransactionId caches transaction state from completion time', async (t) => {
  const originalDateNow = Date.now;
  const originalCache = globalThis.EasyTweetBlockContent.contentState.xClientTransactionCache;
  let currentTime = 0;
  let fetchCount = 0;

  Date.now = () => currentTime;
  globalThis.EasyTweetBlockContent.contentState.xClientTransactionCache = new Map();

  t.after(() => {
    Date.now = originalDateNow;
    globalThis.EasyTweetBlockContent.contentState.xClientTransactionCache = originalCache;
  });

  const documentRef = {
    documentElement: {
      outerHTML: '123:"ondemand.s";abc})[e]||e)+"."+({123:"hash_ABC-"})'
    },
    querySelector(selector) {
      assert.equal(selector, "[name='twitter-site-verification']");
      return {
        getAttribute(name) {
          assert.equal(name, 'content');
          return 'AAAAAAAA';
        }
      };
    },
    querySelectorAll(selector) {
      if (selector === 'script') {
        return [];
      }

      if (selector === "[id^='loading-x-anim']") {
        return [{
          children: [{
            children: [null, {
              getAttribute(name) {
                assert.equal(name, 'd');
                return '0000000001 2 3 4 5 6 7 8 9 10 11 12 13';
              }
            }]
          }]
        }];
      }

      return [];
    }
  };

  async function fetchImpl(url) {
    fetchCount += 1;
    assert.equal(url, 'https://abs.twimg.com/responsive-web/client-web/ondemand.s.hash_ABC-a.js');
    currentTime = 300000;

    return {
      ok: true,
      async text() {
        return 'alpha(w[0], 16);beta(w[1],16);gamma(w[2], 16);';
      }
    };
  }

  const firstId = await tryGenerateXClientTransactionId('GET', '/i/api/graphql/test/Followers', {
    baseOrigin: 'https://x.com',
    documentRef,
    fetchImpl,
    randomByte: 0,
    timeNow: 1
  });

  currentTime = 600001;

  const secondId = await tryGenerateXClientTransactionId('GET', '/i/api/graphql/test/Followers', {
    baseOrigin: 'https://x.com',
    documentRef,
    fetchImpl,
    randomByte: 0,
    timeNow: 1
  });

  assert.equal(typeof firstId, 'string');
  assert.equal(firstId.length > 0, true);
  assert.equal(secondId, firstId);
  assert.equal(fetchCount, 1);
});

test('scanFollowersForBlocking stops scanning and limits request count when it hits consecutive empty pages limit', async () => {
  const requestedTimelineUrls = [];
  let timelineRequestCount = 0;

  async function fetchImpl(url) {
    if (url.includes('/UserByScreenName')) {
      return createFollowersLookupResponse();
    }

    requestedTimelineUrls.push(url);
    timelineRequestCount += 1;

    // Return empty pages with cursor indefinitely
    return createFollowersTimelineResponse([
      createFollowersBottomCursorEntry(`cursor-bottom-${timelineRequestCount}`)
    ]);
  }

  const preview = await scanFollowersForBlocking({
    blockLimit: 10,
    scanLimit: 5
  }, {
    documentRef: {
      cookie: 'ct0=token123',
      documentElement: { lang: 'en-US' },
      location: {
        origin: 'https://x.com',
        pathname: '/targetuser/followers'
      }
    },
    fetchImpl,
    queryIds: ['followersWorkingQueryId'],
    userLookupQueryIds: ['workingUserLookup']
  });

  // Should stop after 2 empty pages, despite scanLimit being 5 and hasMorePages being true
  assert.equal(preview.readyCount, 0);
  assert.equal(preview.scannedCount, 0);
  assert.equal(preview.hasMorePages, true);
  assert.equal(requestedTimelineUrls.length, 2);
});

function installAdBlockRecorder(t) {
  const blockCalls = [];
  const originalBlockUserByScreenNameViaApi = globalThis.EasyTweetBlockContent.blockUserByScreenNameViaApi;
  useGlobalOverrides(t, { browser: undefined, chrome: createStorageExtensionApi() });

  globalThis.EasyTweetBlockContent.blockUserByScreenNameViaApi = async (screenName) => {
    blockCalls.push(screenName);
    return { restId: '101', screenName };
  };

  t.after(() => {
    globalThis.EasyTweetBlockContent.blockUserByScreenNameViaApi = originalBlockUserByScreenNameViaApi;
    setCurrentAdFilterMode(DEFAULT_AD_FILTER_MODE);
  });

  return blockCalls;
}

test('isAdTweet detects the Ad label rendered next to the tweet caret', () => {
  const { tweetNode: adTweet } = createTweetNode('AdAuthor', { adLabel: true });
  const { tweetNode: regularTweet } = createTweetNode('RegularAuthor');

  assert.equal(isAdTweet(adTweet), true);
  assert.equal(isAdTweet(regularTweet), false);
});

test('isAdTweet detects localized ad labels used by X in other interface languages', () => {
  const labels = [
    'Ad',
    'Anzeige',
    'Реклама',
    'Gesponsert',
    'Publicité',
    'Promocionado',
    'Promoted',
    'プロモーション',
    '推广'
  ];

  for (const label of labels) {
    const { tweetNode } = createTweetNode('LocalizedAdAuthor', { adLabel: true, adLabelText: label });

    assert.equal(isAdTweet(tweetNode), true, `expected "${label}" to be detected as an ad label`);
  }
});

test('isAdTweet ignores an author display name that is literally Ad', () => {
  const caretButton = createDomElement({
    nodeType: 1,
    tagName: 'BUTTON',
    matches(selector) {
      return selector === 'button' || selector === SELECTORS.caretButton;
    }
  });
  const nameNode = createDomElement({ nodeType: 1, tagName: 'DIV', textContent: 'Ad' });
  const authorBlock = createDomElement({ nodeType: 1, tagName: 'DIV', textContent: 'Ad' });
  authorBlock.children = [nameNode];
  nameNode.parentElement = authorBlock;
  const caretWrapper = {
    nodeType: 1,
    children: [caretButton],
    querySelector() {
      return null;
    }
  };
  caretButton.parentElement = caretWrapper;
  const headerRow = {
    nodeType: 1,
    children: [authorBlock, caretWrapper],
    querySelector() {
      return null;
    }
  };
  authorBlock.parentElement = headerRow;
  caretWrapper.parentElement = headerRow;
  const tweet = {
    nodeType: 1,
    querySelector(selector) {
      if (selector === SELECTORS.caretButton) {
        return caretButton;
      }

      if (selector === '[id$="-author"]') {
        return authorBlock;
      }

      return null;
    }
  };
  headerRow.parentElement = tweet;

  assert.equal(isAdTweet(tweet), false);
});

function createHeaderTweetStub(headerChildren, caretButton, options = {}) {
  const headerRow = {
    nodeType: 1,
    children: headerChildren,
    querySelector() {
      return null;
    }
  };

  for (const child of headerChildren) {
    child.parentElement = headerRow;
  }

  const tweet = {
    nodeType: 1,
    querySelector(selector) {
      if (selector === SELECTORS.caretButton) {
        return caretButton;
      }

      if (selector === '[id$="-author"]') {
        return options.authorBlock || null;
      }

      if (selector === SELECTORS.tweetText) {
        return options.tweetText || null;
      }

      return null;
    }
  };
  headerRow.parentElement = tweet;

  return { headerRow, tweet };
}

test('isAdTweet ignores Ad text inside a header button', () => {
  const caretButton = createDomElement({
    nodeType: 1,
    tagName: 'BUTTON',
    matches(selector) {
      return selector === 'button' || selector === SELECTORS.caretButton;
    }
  });
  const adButton = createDomElement({
    nodeType: 1,
    tagName: 'BUTTON',
    textContent: 'Ad',
    matches(selector) {
      return selector === 'button';
    }
  });
  const adSpan = createDomElement({
    nodeType: 1,
    tagName: 'SPAN',
    textContent: 'Ad'
  });
  adButton.children = [adSpan];
  adSpan.parentElement = adButton;

  const { tweet } = createHeaderTweetStub([adButton, caretButton], caretButton);

  assert.equal(isAdTweet(tweet), false);
});

test('isAdTweet ignores a header wrapper whose text only comes from an Ad button', () => {
  const caretButton = createDomElement({
    nodeType: 1,
    tagName: 'BUTTON',
    matches(selector) {
      return selector === 'button' || selector === SELECTORS.caretButton;
    }
  });
  const adButton = createDomElement({
    nodeType: 1,
    tagName: 'BUTTON',
    textContent: 'Ad',
    matches(selector) {
      return selector === 'button';
    }
  });
  const wrapper = createDomElement({
    nodeType: 1,
    tagName: 'DIV',
    textContent: 'Ad'
  });
  wrapper.children = [adButton];
  adButton.parentElement = wrapper;

  const { tweet } = createHeaderTweetStub([wrapper, caretButton], caretButton);

  assert.equal(isAdTweet(tweet), false);
});

test('isAdTweet ignores Ad text inside the caret button subtree', () => {
  const caretButton = createDomElement({
    nodeType: 1,
    tagName: 'BUTTON',
    matches(selector) {
      return selector === 'button' || selector === SELECTORS.caretButton;
    }
  });
  const caretLabel = createDomElement({
    nodeType: 1,
    tagName: 'SPAN',
    textContent: 'Ad'
  });
  caretButton.children = [caretLabel];
  caretLabel.parentElement = caretButton;

  const { tweet } = createHeaderTweetStub([caretButton], caretButton);

  assert.equal(isAdTweet(tweet), false);
});

test('isAdTweet detects an ad label placed next to the caret in the header', () => {
  const caretButton = createDomElement({
    nodeType: 1,
    tagName: 'BUTTON',
    matches(selector) {
      return selector === 'button' || selector === SELECTORS.caretButton;
    }
  });
  const adLabel = createDomElement({
    nodeType: 1,
    tagName: 'SPAN',
    textContent: 'Promoted'
  });

  const { tweet } = createHeaderTweetStub([adLabel, caretButton], caretButton);

  assert.equal(isAdTweet(tweet), true);
});

test('isAdTweet ignores the exact word Ad rendered in the post body', async (t) => {
  const { documentRef } = createDocumentStub();
  const { tweetNode } = createTweetNode('AdBodyAuthor', { bodyText: 'Ad' });

  useGlobalOverrides(t, { document: documentRef });
  const blockCalls = installAdBlockRecorder(t);
  setCurrentAdFilterMode(AD_FILTER_MODES.hideAndBlock);

  assert.equal(isAdTweet(tweetNode), false);

  processNode(tweetNode, documentRef);
  await flushAsyncWork();

  assert.equal(tweetNode.getAttribute(AD_HIDDEN_ATTRIBUTE), null);
  assert.deepEqual(blockCalls, []);
});

test('the packaged content stylesheet hides tweets marked as ads', () => {
  const contentCss = fs.readFileSync(path.join(__dirname, '..', 'src', 'content', 'main.css'), 'utf8');

  assert.match(contentCss, /\[data-easy-tweetblock-ad-hidden="true"\]\s*\{[\s\S]*?display: none !important;/);
});

test('processNode hides an ad tweet and leaves regular tweets untouched in hide mode', (t) => {
  const { documentRef } = createDocumentStub();
  const { tweetNode: adTweet } = createTweetNode('AdHideAuthor', { adLabel: true });
  const { tweetNode: regularTweet } = createTweetNode('RegularHideAuthor');

  useGlobalOverrides(t, { document: documentRef });
  const blockCalls = installAdBlockRecorder(t);
  setCurrentAdFilterMode(AD_FILTER_MODES.hide);

  processNode(adTweet, documentRef);
  processNode(regularTweet, documentRef);

  assert.equal(adTweet.getAttribute(AD_HIDDEN_ATTRIBUTE), 'true');
  assert.equal(regularTweet.getAttribute(AD_HIDDEN_ATTRIBUTE), null);
  assert.deepEqual(blockCalls, []);
});

test('processNode removes the ad hidden marker when ad filtering is off', (t) => {
  const { documentRef } = createDocumentStub();
  const { tweetNode } = createTweetNode('AdOffAuthor', { adLabel: true });

  useGlobalOverrides(t, { document: documentRef });
  t.after(() => {
    setCurrentAdFilterMode(DEFAULT_AD_FILTER_MODE);
  });
  setCurrentAdFilterMode(AD_FILTER_MODES.off);
  tweetNode.setAttribute(AD_HIDDEN_ATTRIBUTE, 'true');

  processNode(tweetNode, documentRef);

  assert.equal(tweetNode.getAttribute(AD_HIDDEN_ATTRIBUTE), null);
});

test('init leaves ad tweets untouched until the stored ad filter mode loads', async (t) => {
  const { documentRef } = createDocumentStub();
  const { tweetNode } = createTweetNode('AdPendingMode', { adLabel: true });
  let observerCallback = null;
  let resolveAdFilterMode;

  documentRef.querySelectorAll = (selector) => (selector === SELECTORS.tweet ? [tweetNode] : []);
  useGlobalOverrides(t, { document: documentRef });

  class FakeMutationObserver {
    constructor(callback) {
      observerCallback = callback;
    }

    observe() {}
  }

  const globalRef = {
    MutationObserver: FakeMutationObserver,
    chrome: {
      runtime: {
        onMessage: {
          addListener() {}
        }
      },
      storage: {
        local: {
          get(keys, callback) {
            if (Array.isArray(keys) && keys.includes(AD_FILTER_MODE_STORAGE_KEY)) {
              return new Promise((resolve) => {
                resolveAdFilterMode = resolve;
              });
            }

            callback({});
          }
        },
        onChanged: {
          addListener() {},
          removeListener() {}
        }
      }
    },
    document: documentRef
  };

  init(globalRef);
  observerCallback([{ addedNodes: [tweetNode] }]);

  assert.equal(tweetNode.getAttribute(AD_HIDDEN_ATTRIBUTE), null);

  resolveAdFilterMode({ [AD_FILTER_MODE_STORAGE_KEY]: AD_FILTER_MODES.hide });
  await flushAsyncWork();
  await flushAsyncWork();

  assert.equal(tweetNode.getAttribute(AD_HIDDEN_ATTRIBUTE), 'true');
});

test('a stored ad filter change that arrives during init is not overwritten by the initial read', async (t) => {
  const { documentRef } = createDocumentStub();
  const { tweetNode } = createTweetNode('AdInitRace', { adLabel: true });
  let resolveInitialRead;
  const storageListeners = [];

  documentRef.querySelectorAll = (selector) => (selector === SELECTORS.tweet ? [tweetNode] : []);
  useGlobalOverrides(t, { document: documentRef });

  class FakeMutationObserver {
    observe() {}
  }

  const globalRef = {
    MutationObserver: FakeMutationObserver,
    chrome: {
      runtime: {
        onMessage: {
          addListener() {}
        }
      },
      storage: {
        local: {
          get(keys, callback) {
            if (Array.isArray(keys) && keys.includes(AD_FILTER_MODE_STORAGE_KEY)) {
              return new Promise((resolve) => {
                resolveInitialRead = resolve;
              });
            }

            callback({});
          }
        },
        onChanged: {
          addListener(listener) {
            storageListeners.push(listener);
          },
          removeListener(listener) {
            const index = storageListeners.indexOf(listener);

            if (index !== -1) {
              storageListeners.splice(index, 1);
            }
          }
        }
      }
    },
    document: documentRef
  };

  init(globalRef);

  for (const listener of storageListeners) {
    listener({ [AD_FILTER_MODE_STORAGE_KEY]: { newValue: AD_FILTER_MODES.hideAndBlock } }, 'local');
  }

  await flushAsyncWork();
  assert.equal(tweetNode.getAttribute(AD_HIDDEN_ATTRIBUTE), 'true');

  resolveInitialRead({ [AD_FILTER_MODE_STORAGE_KEY]: AD_FILTER_MODES.off });
  await flushAsyncWork();
  await flushAsyncWork();

  assert.equal(tweetNode.getAttribute(AD_HIDDEN_ATTRIBUTE), 'true');
});

test('a failed initial ad filter read does not reset a stored change applied by the observer', async (t) => {
  const { documentRef } = createDocumentStub();
  const { tweetNode } = createTweetNode('AdFallbackKeep', { adLabel: true });
  const storageListeners = [];

  documentRef.querySelectorAll = (selector) => (selector === SELECTORS.tweet ? [tweetNode] : []);
  useGlobalOverrides(t, { document: documentRef });

  class FakeMutationObserver {
    observe() {}
  }

  const globalRef = {
    MutationObserver: FakeMutationObserver,
    chrome: {
      runtime: {
        onMessage: {
          addListener() {}
        }
      },
      storage: {
        local: {
          get(keys, callback) {
            if (Array.isArray(keys) && keys.includes(AD_FILTER_MODE_STORAGE_KEY)) {
              return Promise.reject(new Error('storage unavailable'));
            }

            callback({});
          }
        },
        onChanged: {
          addListener(listener) {
            storageListeners.push(listener);
          },
          removeListener(listener) {
            const index = storageListeners.indexOf(listener);

            if (index !== -1) {
              storageListeners.splice(index, 1);
            }
          }
        }
      }
    },
    document: documentRef
  };

  init(globalRef);

  for (const listener of storageListeners) {
    listener({ [AD_FILTER_MODE_STORAGE_KEY]: { newValue: AD_FILTER_MODES.hideAndBlock } }, 'local');
  }

  await flushAsyncWork();
  await flushAsyncWork();

  assert.equal(globalThis.EasyTweetBlockContent.getCurrentAdFilterMode(), AD_FILTER_MODES.hideAndBlock);
});

test('processNode blocks an ad author only once across repeated processing in hide-and-block mode', async (t) => {
  const { documentRef } = createDocumentStub();
  const { tweetNode } = createTweetNode('AdBlockOnce', {
    adLabel: true,
    profileLink: createAuthorLink('AdBlockOnce')
  });

  useGlobalOverrides(t, { document: documentRef });
  const blockCalls = installAdBlockRecorder(t);
  setCurrentAdFilterMode(AD_FILTER_MODES.hideAndBlock);

  processNode(tweetNode, documentRef);
  processNode(tweetNode, documentRef);
  await flushAsyncWork();

  assert.deepEqual(blockCalls, ['adblockonce']);
  assert.equal(tweetNode.getAttribute(AD_HIDDEN_ATTRIBUTE), 'true');
});

test('ad block history is persisted only after the real block API succeeds and excludes manual blocks', async (t) => {
  const { documentRef } = createDocumentStub();
  documentRef.cookie = 'ct0=token123';
  documentRef.location = { origin: 'https://x.com' };
  const { tweetNode } = createTweetNode('AdHistoryOnly', {
    adLabel: true,
    profileLink: createAuthorLink('AdHistoryOnly')
  });
  const initialStore = { unrelated: 'keep' };
  const extensionApi = createStorageExtensionApi(initialStore);
  let resolveBlock;
  const blockResponse = new Promise((resolve) => { resolveBlock = resolve; });
  const posts = [];

  useGlobalOverrides(t, {
    browser: undefined,
    chrome: extensionApi,
    document: documentRef,
    async fetch(url, options = {}) {
      if (options.method === 'POST') {
        assert.equal(new URL(url).pathname, '/i/api/1.1/blocks/create.json');
        posts.push(options.body);
        return posts.length === 1 ? blockResponse : new Response('{}');
      }

      assert.equal(new URL(url).pathname.endsWith('/UserByScreenName'), true);
      return new Response(JSON.stringify({ data: { user: { result: { rest_id: '2057563419742486528' } } } }));
    }
  });
  t.mock.method(Date, 'now', () => 1767312000000);
  t.mock.method(globalThis.EasyTweetBlockContent, 'tryGenerateXClientTransactionId', async () => null);
  t.after(() => setCurrentAdFilterMode(DEFAULT_AD_FILTER_MODE));
  setCurrentAdFilterMode(AD_FILTER_MODES.hideAndBlock);

  processNode(tweetNode, documentRef);
  await flushAsyncWork();
  assert.equal(posts.length, 1);
  assert.equal(tweetNode.getAttribute(AD_HIDDEN_ATTRIBUTE), 'true');
  assert.deepEqual(extensionApi.store, initialStore);

  resolveBlock(new Response('{}'));
  await flushAsyncWork();
  const expectedStore = {
    unrelated: 'keep',
    'easyTweetBlockAdBlockHistory:2057563419742486528': {
      restId: '2057563419742486528',
      username: 'adhistoryonly',
      blockedAt: 1767312000000
    }
  };
  assert.deepEqual(extensionApi.store, expectedStore);

  processNode(tweetNode, documentRef);
  await blockUserByRestIdViaApi('202', { documentRef });
  assert.equal(posts.length, 2);
  assert.deepEqual(extensionApi.store, expectedStore);
});

test('a failed history write does not report a block failure or retry the hidden ad author', async (t) => {
  const { documentRef } = createDocumentStub();
  const { tweetNode } = createTweetNode('AdHistoryFail', {
    adLabel: true,
    profileLink: createAuthorLink('AdHistoryFail')
  });
  const blockCalls = installAdBlockRecorder(t);
  const errors = [];
  useGlobalOverrides(t, {
    document: documentRef,
    console: { ...console, error(...args) { errors.push(args); } }
  });
  globalThis.chrome.storage.local.set = async () => { throw new Error('storage quota exceeded'); };
  setCurrentAdFilterMode(AD_FILTER_MODES.hideAndBlock);

  processNode(tweetNode, documentRef);
  await flushAsyncWork();
  processNode(tweetNode, documentRef);
  await flushAsyncWork();

  assert.deepEqual(blockCalls, ['adhistoryfail']);
  assert.equal(tweetNode.getAttribute(AD_HIDDEN_ATTRIBUTE), 'true');
  assert.equal(errors.length, 1);
  assert.equal(errors[0][1], 'Failed to save ad block history.');
  assert.match(errors[0][2].message, /storage quota exceeded/);
});

test('a failed ad author block keeps the tweet hidden and never retries', async (t) => {
  const { documentRef } = createDocumentStub();
  const { tweetNode } = createTweetNode('AdBlockFail', {
    adLabel: true,
    profileLink: createAuthorLink('AdBlockFail')
  });
  const blockCalls = [];
  const extensionApi = createStorageExtensionApi({ unrelated: 'keep' });

  useGlobalOverrides(t, {
    browser: undefined,
    chrome: extensionApi,
    document: documentRef,
    console: {
      ...console,
      error() {}
    }
  });
  const originalBlockUserByScreenNameViaApi = globalThis.EasyTweetBlockContent.blockUserByScreenNameViaApi;

  globalThis.EasyTweetBlockContent.blockUserByScreenNameViaApi = async (screenName) => {
    blockCalls.push(screenName);
    throw new Error('ad block failed');
  };

  t.after(() => {
    globalThis.EasyTweetBlockContent.blockUserByScreenNameViaApi = originalBlockUserByScreenNameViaApi;
    setCurrentAdFilterMode(DEFAULT_AD_FILTER_MODE);
  });
  setCurrentAdFilterMode(AD_FILTER_MODES.hideAndBlock);

  processNode(tweetNode, documentRef);
  processNode(tweetNode, documentRef);
  await flushAsyncWork();

  assert.deepEqual(blockCalls, ['adblockfail']);
  assert.equal(tweetNode.getAttribute(AD_HIDDEN_ATTRIBUTE), 'true');
  assert.deepEqual(extensionApi.store, { unrelated: 'keep' });
});

test('processNode hides an ad tweet without blocking when no author can be resolved', async (t) => {
  const { documentRef } = createDocumentStub();
  const { tweetNode } = createTweetNode('AdNoAuthor', {
    adLabel: true,
    includePermalink: false,
    profileLink: null
  });

  useGlobalOverrides(t, { document: documentRef });
  const blockCalls = installAdBlockRecorder(t);
  setCurrentAdFilterMode(AD_FILTER_MODES.hideAndBlock);

  processNode(tweetNode, documentRef);
  await flushAsyncWork();

  assert.equal(tweetNode.getAttribute(AD_HIDDEN_ATTRIBUTE), 'true');
  assert.deepEqual(blockCalls, []);
});

test('processNode hides a Grok ad without auto-blocking @grok in hide-and-block mode', async (t) => {
  const { documentRef } = createDocumentStub();
  const { tweetNode } = createTweetNode('Grok', {
    adLabel: true,
    profileLink: createAuthorLink('Grok')
  });

  useGlobalOverrides(t, { document: documentRef });
  const blockCalls = installAdBlockRecorder(t);
  setCurrentAdFilterMode(AD_FILTER_MODES.hideAndBlock);

  processNode(tweetNode, documentRef);
  await flushAsyncWork();

  assert.equal(tweetNode.getAttribute(AD_HIDDEN_ATTRIBUTE), 'true');
  assert.deepEqual(blockCalls, []);
});

test('processNode never blocks a quoted author when the tweet permalink points elsewhere', async (t) => {
  const { documentRef } = createDocumentStub();
  const { tweetNode } = createTweetNode('AdOwner', {
    adLabel: true,
    permalinkScreenName: 'QuotedUser',
    profileLink: createAuthorLink('AdOwner')
  });

  useGlobalOverrides(t, { document: documentRef });
  const blockCalls = installAdBlockRecorder(t);
  setCurrentAdFilterMode(AD_FILTER_MODES.hideAndBlock);

  processNode(tweetNode, documentRef);
  await flushAsyncWork();

  assert.equal(tweetNode.getAttribute(AD_HIDDEN_ATTRIBUTE), 'true');
  assert.deepEqual(blockCalls, []);
});

test('applyAdFilterToDocument applies hide-and-block to tweets already loaded in the feed', async (t) => {
  const { tweetNode: adTweet } = createTweetNode('AdAlreadyLoaded', {
    adLabel: true,
    profileLink: createAuthorLink('AdAlreadyLoaded')
  });
  const { tweetNode: regularTweet } = createTweetNode('RegularAlreadyLoaded');
  const documentRef = {
    querySelectorAll(selector) {
      return selector === SELECTORS.tweet ? [adTweet, regularTweet] : [];
    }
  };

  const blockCalls = installAdBlockRecorder(t);
  setCurrentAdFilterMode(AD_FILTER_MODES.hideAndBlock);

  applyAdFilterToDocument(documentRef);
  await flushAsyncWork();

  assert.equal(adTweet.getAttribute(AD_HIDDEN_ATTRIBUTE), 'true');
  assert.equal(regularTweet.getAttribute(AD_HIDDEN_ATTRIBUTE), null);
  assert.deepEqual(blockCalls, ['adalreadyloaded']);
});

test('processNode removes a stale ad marker when a tweet is no longer recognized as an ad', (t) => {
  const { documentRef } = createDocumentStub();
  const { tweetNode } = createTweetNode('AdReusedAuthor');

  useGlobalOverrides(t, { document: documentRef });
  t.after(() => {
    setCurrentAdFilterMode(DEFAULT_AD_FILTER_MODE);
  });
  setCurrentAdFilterMode(AD_FILTER_MODES.hide);
  tweetNode.setAttribute(AD_HIDDEN_ATTRIBUTE, 'true');

  processNode(tweetNode, documentRef);

  assert.equal(tweetNode.getAttribute(AD_HIDDEN_ATTRIBUTE), null);
});

test('a stored ad filter change applies the new mode to tweets already in the feed', async (t) => {
  const { tweetNode } = createTweetNode('AdStoredChange', {
    adLabel: true,
    profileLink: createAuthorLink('AdStoredChange')
  });
  const documentRef = {
    querySelectorAll(selector) {
      return selector === SELECTORS.tweet ? [tweetNode] : [];
    }
  };
  const storageListeners = [];
  const globalRef = {
    chrome: {
      storage: {
        local: {},
        onChanged: {
          addListener(listener) {
            storageListeners.push(listener);
          },
          removeListener() {}
        }
      }
    },
    document: documentRef
  };
  const blockCalls = installAdBlockRecorder(t);

  const stopObservation = observeStoredAdFilterMode(globalRef);
  assert.equal(storageListeners.length, 1);

  storageListeners[0]({
    [AD_FILTER_MODE_STORAGE_KEY]: {
      newValue: AD_FILTER_MODES.hideAndBlock
    }
  }, 'local');
  await flushAsyncWork();

  assert.equal(tweetNode.getAttribute(AD_HIDDEN_ATTRIBUTE), 'true');
  assert.deepEqual(blockCalls, ['adstoredchange']);

  stopObservation();

  storageListeners[0]({
    [AD_FILTER_MODE_STORAGE_KEY]: {
      newValue: AD_FILTER_MODES.off
    }
  }, 'local');

  assert.equal(tweetNode.getAttribute(AD_HIDDEN_ATTRIBUTE), null);
});
