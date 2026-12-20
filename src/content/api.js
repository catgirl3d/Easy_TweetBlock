(() => {
  const CONTENT_API_LOG_PREFIX = '[Easy TweetBlock][content-api]';

  if (typeof module !== 'undefined' && module.exports) {
    require('./shared.js');
    require('./features.js');
    require('../shared/identity.js');
    require('../shared/x-platform.js');
    require('../shared/follower-candidates.js');
    require('../shared/follower-scan-session.js');
    require('../shared/follower-scan-controller.js');
  }

  const followersApi = globalThis.EasyTweetBlockFollowers
    || (typeof module !== 'undefined' && module.exports ? require('../shared/followers.js') : null);
  const followerCandidatesApi = globalThis.EasyTweetBlockFollowerCandidates
    || (typeof module !== 'undefined' && module.exports ? require('../shared/follower-candidates.js') : null);
  const followerScanControllerApi = globalThis.EasyTweetBlockFollowerScanController
    || (typeof module !== 'undefined' && module.exports ? require('../shared/follower-scan-controller.js') : null);
  const identityApi = globalThis.EasyTweetBlockIdentity
    || (typeof module !== 'undefined' && module.exports ? require('../shared/identity.js') : null);
  const contentFeaturesApi = globalThis.EasyTweetBlockContentFeatures
    || (typeof module !== 'undefined' && module.exports ? require('./features.js') : null);
  const xPlatformApi = globalThis.EasyTweetBlockXPlatform
    || (typeof module !== 'undefined' && module.exports ? require('../shared/x-platform.js') : null);

  if (!followersApi) {
    throw new Error('Missing Easy TweetBlock followers shared API.');
  }

  if (!contentFeaturesApi) {
    throw new Error('Missing Easy TweetBlock content features API.');
  }

  if (!followerCandidatesApi) {
    throw new Error('Missing Easy TweetBlock follower candidate API.');
  }

  if (!followerScanControllerApi) {
    throw new Error('Missing Easy TweetBlock follower scan controller API.');
  }

  if (!identityApi) {
    throw new Error('Missing Easy TweetBlock identity API.');
  }

  if (!xPlatformApi) {
    throw new Error('Missing Easy TweetBlock x-platform API.');
  }

  const namespace = globalThis.EasyTweetBlockContent || (globalThis.EasyTweetBlockContent = {});
  const logContentApiInfo = namespace.makePrefixedLogger(CONTENT_API_LOG_PREFIX, 'info');
  const logContentApiError = namespace.makePrefixedLogger(CONTENT_API_LOG_PREFIX, 'error');
  const {
    clampRoundedNumber,
    DEFAULT_FOLLOWERS_SOURCE,
    FOLLOWERS_SOURCES,
    DEFAULT_FOLLOWERS_BLOCK_LIMIT,
    DEFAULT_FOLLOWERS_SCAN_LIMIT,
    MAX_FOLLOWERS_SCAN_LIMIT,
    normalizeFollowersBlockLimit,
    normalizeFollowersScanLimit,
    normalizeFollowersSource
  } = followersApi;
  const {
    USER_BY_SCREEN_NAME_FEATURES
  } = contentFeaturesApi;
  const {
    createFollowerBlockCandidates,
    getFollowerCandidateIdentityKeys,
    normalizeFollowerBlockCandidate,
    normalizeFollowerPendingUsers
  } = followerCandidatesApi;
  const {
    createFollowerScanResumeStateOutput,
    normalizeFollowerScanResumeState
  } = followerScanControllerApi;
  const { normalizeRestId } = identityApi;
  const { DEFAULT_X_ORIGIN } = xPlatformApi;

  const X_WEB_BEARER_TOKEN = 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';
  const USER_BY_SCREEN_NAME_QUERY_IDS = Object.freeze([
    'GKel4CWaF_QgTXfO5guBEA'
  ]);
  const USER_BY_SCREEN_NAME_FIELD_TOGGLES = Object.freeze({
    withAuxiliaryUserLabels: true
  });
  const USER_BY_SCREEN_NAME_PROVIDED_VARIABLES = Object.freeze({
    __relay_internal__pv__xclientsfeaturesappviewercansendmoneyrelayprovider: false,
    __relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider: true
  });
  const FOLLOWERS_QUERY_IDS = Object.freeze([
    'XO1grMZIsFy1YSyn6VDfkA'
  ]);
  const FOLLOWING_QUERY_IDS = Object.freeze([
    'CXZm7bhLdirFljJhiA2mKg'
  ]);
  const FOLLOW_TIMELINE_PROVIDED_VARIABLES = Object.freeze({
    __relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider: true,
    __relay_internal__pv__xclientsfeaturestweetcomponentssupplementaryframeenabledrelayprovider: false,
    __relay_internal__pv__replydownvoteenabledrelayprovider: false,
    __relay_internal__pv__xclientsfeaturestweetcomponentspostctapostctafetchenabledrelayprovider: false,
    __relay_internal__pv__xclientsfeaturestweetcomponentsgrokanalyzepostrelayprovider: false,
    __relay_internal__pv__xclientsfeaturestranslationgroktranslatedpostenabledrelayprovider: false,
    __relay_internal__pv__xclientsfeaturestranslationnoteautotranslationenabledrelayprovider: false,
    __relay_internal__pv__brandpartnerlabelenabledrelayprovider: false,
    __relay_internal__pv__brandpartnerreviewenabledrelayprovider: false,
    __relay_internal__pv__xclientsfeaturestweetcomponentsmediavideochaptersfetchenabledrelayprovider: false,
    __relay_internal__pv__composerv2enabledrelayprovider: false,
    __relay_internal__pv__xclientsfeaturestweetliveeventpostcontextliveeventpostcontextenabledrelayprovider: false,
    __relay_internal__pv__xclientsfeaturestweetsportspostcontextenabledrelayprovider: false,
    __relay_internal__pv__timelineuserbioautotranslationrelayprovider: false
  });
  const FOLLOW_TIMELINE_SOURCE_CONFIGS = Object.freeze({
    [FOLLOWERS_SOURCES.followers]: Object.freeze({
      operationName: 'followersQuery',
      queryIds: FOLLOWERS_QUERY_IDS,
      timelineField: 'followers_timeline'
    }),
    [FOLLOWERS_SOURCES.following]: Object.freeze({
      operationName: 'followingQuery',
      queryIds: FOLLOWING_QUERY_IDS,
      timelineField: 'following_timeline'
    })
  });
  const FOLLOWERS_PAGE_SIZE = 20;
  const MAX_FOLLOWER_SCAN_INSPECTED_USERS = MAX_FOLLOWERS_SCAN_LIMIT * 2;
  const GRAPHQL_DISCOVERY_CACHE_TTL_MS = 5 * 60 * 1000;
  const GRAPHQL_DISCOVERY_OPERATION_WINDOW_SIZE = 700;
  const GRAPHQL_DISCOVERY_SCRIPT_LIMIT = 40;
  const GRAPHQL_QUERY_ID_PATTERN = /^[A-Za-z0-9_-]{10,}$/;
  const X_SCRIPT_HOSTS = new Set([
    'abs.twimg.com',
    'twitter.com',
    'x.com'
  ]);

  function waitForDelay(delayMs, sleepImpl, signal) {
    signal?.throwIfAborted?.();

    if (!signal || typeof signal.addEventListener !== 'function') {
      return sleepImpl(delayMs);
    }

    return new Promise((resolve, reject) => {
      let settled = false;

      function cleanup() {
        signal.removeEventListener('abort', handleAbort);
      }

      function settle(callback, value) {
        if (settled) {
          return;
        }

        settled = true;
        cleanup();
        callback(value);
      }

      function handleAbort() {
        settle(reject, namespace.createAbortError(signal.reason));
      }

      signal.addEventListener('abort', handleAbort, { once: true });

      Promise.resolve()
        .then(() => sleepImpl(delayMs))
        .then(
          () => settle(resolve),
          (error) => settle(reject, error)
        );

      if (signal.aborted) {
        handleAbort();
      }
    });
  }

  function normalizeGraphqlQueryId(value) {
    if (typeof value !== 'string') {
      return null;
    }

    const normalizedValue = value.trim();
    return GRAPHQL_QUERY_ID_PATTERN.test(normalizedValue) ? normalizedValue : null;
  }

  function normalizeGraphqlQueryIds(queryIds) {
    const normalizedQueryIds = [];
    const seenQueryIds = new Set();

    if (!Array.isArray(queryIds)) {
      return normalizedQueryIds;
    }

    for (const queryId of queryIds) {
      const normalizedQueryId = normalizeGraphqlQueryId(queryId);

      if (!normalizedQueryId || seenQueryIds.has(normalizedQueryId)) {
        continue;
      }

      seenQueryIds.add(normalizedQueryId);
      normalizedQueryIds.push(normalizedQueryId);
    }

    return normalizedQueryIds;
  }

  function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function isDiscoverableXScriptUrl(url) {
    if (!url || url.protocol !== 'https:') {
      return false;
    }

    const hostname = url.hostname.toLowerCase();

    if (!X_SCRIPT_HOSTS.has(hostname) && !hostname.endsWith('.twimg.com')) {
      return false;
    }

    return url.pathname.endsWith('.js')
      || url.pathname.includes('/client-web/')
      || url.pathname.includes('/responsive-web/');
  }

  function addDiscoverableScriptUrl(urls, rawUrl, baseUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
      return;
    }

    let url;

    try {
      url = new URL(rawUrl, baseUrl);
    } catch {
      return;
    }

    if (isDiscoverableXScriptUrl(url)) {
      urls.add(url.toString());
    }
  }

  function collectGraphqlDiscoveryScriptUrls(documentRef = document, baseOrigin = DEFAULT_X_ORIGIN) {
    const scriptUrls = new Set();
    const baseUrl = documentRef?.baseURI || documentRef?.location?.href || baseOrigin;
    const performanceRef = documentRef?.defaultView?.performance || globalThis.performance;

    let performanceEntries = [];

    try {
      const resourceEntries = typeof performanceRef?.getEntriesByType === 'function'
        ? performanceRef.getEntriesByType('resource')
        : [];
      performanceEntries = Array.isArray(resourceEntries) ? resourceEntries : [];
    } catch {
      performanceEntries = [];
    }

    for (let index = performanceEntries.length - 1; index >= 0; index -= 1) {
      const entry = performanceEntries[index];

      addDiscoverableScriptUrl(scriptUrls, entry?.name || '', baseUrl);
    }

    const scriptElements = typeof documentRef?.querySelectorAll === 'function'
      ? Array.from(documentRef.querySelectorAll('script[src], link[href]'))
      : Array.from(documentRef?.scripts || []);

    for (const scriptElement of scriptElements) {
      addDiscoverableScriptUrl(
        scriptUrls,
        scriptElement?.src
          || scriptElement?.href
          || scriptElement?.getAttribute?.('src')
          || scriptElement?.getAttribute?.('href')
          || '',
        baseUrl
      );
    }

    return [...scriptUrls]
      .sort((leftUrl, rightUrl) => Number(rightUrl.includes('/x-web/')) - Number(leftUrl.includes('/x-web/')))
      .slice(0, GRAPHQL_DISCOVERY_SCRIPT_LIMIT);
  }

  function addUniqueQueryIds(targetQueryIds, queryIds) {
    const seenQueryIds = new Set(targetQueryIds);

    for (const queryId of queryIds) {
      const normalizedQueryId = normalizeGraphqlQueryId(queryId);

      if (!normalizedQueryId || seenQueryIds.has(normalizedQueryId)) {
        continue;
      }

      seenQueryIds.add(normalizedQueryId);
      targetQueryIds.push(normalizedQueryId);
    }
  }

  function extractGraphqlQueryIdsFromScriptText(scriptText, operationName) {
    if (typeof scriptText !== 'string' || typeof operationName !== 'string' || !operationName) {
      return [];
    }

    const discoveredQueryIds = [];
    const escapedOperationName = escapeRegExp(operationName);
    const operationPatterns = [
      new RegExp(`["']?queryId["']?\\s*:\\s*["']([A-Za-z0-9_-]{10,})["'][^{}]{0,${GRAPHQL_DISCOVERY_OPERATION_WINDOW_SIZE}}["']?operationName["']?\\s*:\\s*["']${escapedOperationName}["']`, 'g'),
      new RegExp(`["']?operationName["']?\\s*:\\s*["']${escapedOperationName}["'][^{}]{0,${GRAPHQL_DISCOVERY_OPERATION_WINDOW_SIZE}}["']?queryId["']?\\s*:\\s*["']([A-Za-z0-9_-]{10,})["']`, 'g'),
      new RegExp(`params:\\s*\\{\\s*id:\\s*["'\`]([A-Za-z0-9_-]{10,})["'\`]\\s*,\\s*metadata:\\s*\\{\\s*\\}\\s*,\\s*name:\\s*["'\`]${escapedOperationName}["'\`]`, 'g')
    ];

    for (const operationPattern of operationPatterns) {
      let queryIdMatch;

      while ((queryIdMatch = operationPattern.exec(scriptText)) !== null) {
        addUniqueQueryIds(discoveredQueryIds, [queryIdMatch[1]]);
      }
    }

    return discoveredQueryIds;
  }

  function getGraphqlQueryIdCache() {
    if (!namespace.contentState) {
      namespace.contentState = {};
    }

    if (!namespace.contentState.graphqlQueryIdCache) {
      namespace.contentState.graphqlQueryIdCache = new Map();
    }

    return namespace.contentState.graphqlQueryIdCache;
  }

  function removeGraphqlQueryIdFromCache(operationName, queryId) {
    const normalizedQueryId = normalizeGraphqlQueryIds([queryId])[0];

    if (!normalizedQueryId) {
      return;
    }

    const cache = getGraphqlQueryIdCache();
    const cachedEntry = cache.get(operationName);

    if (!cachedEntry || !Array.isArray(cachedEntry.queryIds) || !cachedEntry.queryIds.includes(normalizedQueryId)) {
      return;
    }

    const remainingQueryIds = cachedEntry.queryIds
      .filter((cachedQueryId) => cachedQueryId !== normalizedQueryId);

    if (remainingQueryIds.length) {
      cache.set(operationName, {
        createdAt: cachedEntry.createdAt,
        queryIds: remainingQueryIds
      });
      return;
    }

    cache.delete(operationName);
  }

  async function discoverGraphqlQueryIds(operationName, options = {}) {
    const {
      documentRef = document,
      excludeQueryIds = [],
      fetchImpl = globalThis.fetch,
      baseOrigin = documentRef?.location?.origin || DEFAULT_X_ORIGIN,
      signal = null
    } = options;
    const cache = getGraphqlQueryIdCache();
    const cacheKey = operationName;
    const cachedEntry = cache.get(cacheKey);
    const excludedQueryIdSet = new Set(normalizeGraphqlQueryIds(excludeQueryIds));
    const now = Date.now();

    signal?.throwIfAborted?.();

    if (cachedEntry && now - cachedEntry.createdAt < GRAPHQL_DISCOVERY_CACHE_TTL_MS) {
      const cachedUsableQueryIds = cachedEntry.queryIds
        .filter((queryId) => !excludedQueryIdSet.has(queryId));

      if (cachedUsableQueryIds.length) {
        return cachedUsableQueryIds;
      }
    }

    const scriptUrls = collectGraphqlDiscoveryScriptUrls(documentRef, baseOrigin);

    if (!scriptUrls.length) {
      logContentApiInfo('No X script assets found for GraphQL query id discovery.', { operationName });
      return [];
    }

    logContentApiInfo('Scanning X script assets for GraphQL query ids.', {
      operationName,
      scriptCount: scriptUrls.length
    });

    for (const scriptUrl of scriptUrls) {
      try {
        signal?.throwIfAborted?.();
        const response = await fetchImpl(scriptUrl, {
          credentials: 'omit',
          method: 'GET',
          mode: 'cors',
          signal
        });

        if (!response?.ok || typeof response.text !== 'function') {
          continue;
        }

        const discoveredQueryIds = extractGraphqlQueryIdsFromScriptText(await response.text(), operationName);
        const usableQueryIds = discoveredQueryIds
          .filter((queryId) => !excludedQueryIdSet.has(queryId));

        if (!usableQueryIds.length) {
          continue;
        }

        cache.set(cacheKey, {
          createdAt: now,
          queryIds: discoveredQueryIds
        });
        logContentApiInfo('Discovered GraphQL query ids from X script asset.', {
          operationName,
          queryIds: usableQueryIds,
          scriptUrl
        });
        return usableQueryIds;
      } catch (error) {
        if (namespace.isAbortError(error) || signal?.aborted) {
          throw signal?.reason || error;
        }

        logContentApiError('Failed to scan X script asset for GraphQL query ids.', {
          error,
          operationName,
          scriptUrl
        });
      }
    }

    logContentApiInfo('GraphQL query id discovery finished without matches.', { operationName });
    return [];
  }

  function buildXApiHeaders(documentRef = document, extraHeaders = {}) {
    const csrfToken = namespace.getCsrfToken(documentRef);

    if (!csrfToken) {
      throw new Error('Missing ct0 csrf token cookie.');
    }

    return {
      authorization: X_WEB_BEARER_TOKEN,
      'x-csrf-token': csrfToken,
      'x-twitter-active-user': 'yes',
      'x-twitter-auth-type': 'OAuth2Session',
      'x-twitter-client-language': namespace.getClientLanguage(documentRef),
      ...extraHeaders
    };
  }

  async function buildSignedXApiHeaders(method, path, options = {}) {
    const {
      documentRef = document,
      extraHeaders = {},
      fetchImpl = globalThis.fetch,
      baseOrigin = documentRef?.location?.origin || DEFAULT_X_ORIGIN,
      signal = null
    } = options;
    const requestHeaders = buildXApiHeaders(documentRef, extraHeaders);

    if (typeof namespace.tryGenerateXClientTransactionId !== 'function') {
      signal?.throwIfAborted?.();
      return requestHeaders;
    }

    signal?.throwIfAborted?.();

    const transactionId = await namespace.tryGenerateXClientTransactionId(method, path, {
      baseOrigin,
      documentRef,
      fetchImpl,
      signal
    });

    signal?.throwIfAborted?.();

    if (transactionId) {
      requestHeaders['x-client-transaction-id'] = transactionId;
    }

    return requestHeaders;
  }

  function buildUserLookupUrls(screenName, baseOrigin = DEFAULT_X_ORIGIN, queryIds = USER_BY_SCREEN_NAME_QUERY_IDS) {
    const normalizedScreenName = typeof screenName === 'string'
      ? screenName.trim().replace(/^@/, '')
      : '';

    if (!normalizedScreenName) {
      return [];
    }

    const variablesParam = JSON.stringify({
      screenName: normalizedScreenName,
      withIdentity: false,
      ...USER_BY_SCREEN_NAME_PROVIDED_VARIABLES
    });

    return queryIds.map((queryId) => {
      const lookupUrl = new URL(`/i/api/graphql/${queryId}/UserByScreenName`, baseOrigin);

      lookupUrl.searchParams.set('variables', variablesParam);

      return lookupUrl.toString();
    });
  }

  function parseUserLookupRestId(payload) {
    if (!payload || typeof payload !== 'object') {
      return null;
    }

    return normalizeRestId(payload?.data?.user?.result?.rest_id)
      || normalizeRestId(payload?.data?.user_result_by_screen_name?.result?.rest_id);
  }

  function createGraphqlErrorsError(operationName, graphqlErrors) {
    const errorMessage = graphqlErrors
      .map((error) => error?.message)
      .filter(Boolean)
      .join('; ') || 'Unknown GraphQL error';

    return new Error(`${operationName} returned GraphQL errors: ${errorMessage}`);
  }

  function extractTimelineInstructions(payload, pathSegments) {
    let current = payload;

    for (const segment of pathSegments) {
      if (!current || typeof current !== 'object') {
        return null;
      }

      current = current[segment];
    }

    if (Array.isArray(current?.timeline?.instructions)) {
      return current.timeline.instructions;
    }

    if (Array.isArray(current?.instructions)) {
      return current.instructions;
    }

    return null;
  }

  function extractFollowersEntryUserResults(entry) {
    const userResults = [];
    const directResult = entry?.content?.itemContent?.user_results?.result;

    if (directResult && typeof directResult === 'object') {
      userResults.push(directResult);
    }

    const moduleItems = Array.isArray(entry?.content?.items) ? entry.content.items : [];

    for (const moduleItem of moduleItems) {
      const moduleResult = moduleItem?.item?.itemContent?.user_results?.result;

      if (moduleResult && typeof moduleResult === 'object') {
        userResults.push(moduleResult);
      }
    }

    return userResults;
  }

  function parseTimelineOwnerRestId(payload) {
    const result = payload?.data?.user_result_by_screen_name?.result;
    const directRestId = normalizeRestId(result?.rest_id);

    if (directRestId) {
      return directRestId;
    }

    if (typeof result?.id !== 'string' || typeof globalThis.atob !== 'function') {
      return null;
    }

    try {
      const decodedId = globalThis.atob(result.id.trim());
      const decodedRestIdMatch = decodedId.match(/^User:(\d+)$/);

      return decodedRestIdMatch ? normalizeRestId(decodedRestIdMatch[1]) : null;
    } catch {
      return null;
    }
  }

  function parseFollowersUserResult(userResult) {
    if (!userResult || typeof userResult !== 'object') {
      return null;
    }

    const relationshipPerspectives = userResult.relationship_perspectives || {};
    const username = namespace.normalizeUsername(
      userResult?.core?.screen_name || userResult?.legacy?.screen_name || ''
    );
    const restId = normalizeRestId(userResult?.rest_id);

    if (!username && !restId) {
      return null;
    }

    if (typeof relationshipPerspectives.blocking !== 'boolean') {
      throw new Error('Followers timeline user entry is missing relationship_perspectives.blocking.');
    }

    return {
      blockedBy: Boolean(relationshipPerspectives.blocked_by),
      blocking: relationshipPerspectives.blocking,
      restId,
      username
    };
  }

  function parseFollowersPage(payload, source = DEFAULT_FOLLOWERS_SOURCE, expectedRestId = '') {
    const sourceConfig = getFollowTimelineSourceConfig(source);
    const graphqlErrors = Array.isArray(payload?.errors) ? payload.errors : [];

    if (graphqlErrors.length) {
      throw createGraphqlErrorsError(sourceConfig.operationName, graphqlErrors);
    }

    const normalizedExpectedRestId = normalizeRestId(expectedRestId);

    if (normalizedExpectedRestId) {
      const ownerRestId = parseTimelineOwnerRestId(payload);

      if (!ownerRestId) {
        throw new Error(`${sourceConfig.operationName} response did not include a valid result.rest_id.`);
      }

      if (ownerRestId !== normalizedExpectedRestId) {
        throw new Error(`${sourceConfig.operationName} returned a timeline for a different account (rest_id ${ownerRestId}, expected ${normalizedExpectedRestId}).`);
      }
    }

    const instructions = extractTimelineInstructions(payload, [
      'data',
      'user_result_by_screen_name',
      'result',
      sourceConfig.timelineField
    ]);

    if (!instructions) {
      throw new Error(`${sourceConfig.operationName} response did not include ${sourceConfig.timelineField}.timeline.instructions.`);
    }

    const users = [];
    let nextCursor = null;

    for (const instruction of instructions) {
      const entries = Array.isArray(instruction?.entries) ? [...instruction.entries] : [];

      if (instruction?.entry) {
        entries.push(instruction.entry);
      }

      for (const entry of entries) {
        for (const userResult of extractFollowersEntryUserResults(entry)) {
          const parsedUser = parseFollowersUserResult(userResult);

          if (parsedUser) {
            users.push(parsedUser);
          }
        }

        const cursorType = entry?.content?.cursor_type ?? entry?.content?.cursorType;

        if (cursorType === 'Bottom' && typeof entry?.content?.value === 'string' && entry.content.value) {
          nextCursor = entry.content.value;
        }
      }
    }

    return {
      hasNext: Boolean(nextCursor),
      nextCursor,
      users
    };
  }

  function getFollowTimelineSourceConfig(source) {
    const normalizedSource = normalizeFollowersSource(source);
    return {
      source: normalizedSource,
      ...FOLLOW_TIMELINE_SOURCE_CONFIGS[normalizedSource]
    };
  }

  function formatResponseBodySnippet(responseText) {
    const normalizedText = String(responseText || '').replace(/\s+/g, ' ').trim();
    return normalizedText ? normalizedText.slice(0, 200) : 'empty response body';
  }

  async function readJsonResponse(response, contextLabel, signal = null) {
    const responseStatus = response?.status || 'unknown';

    if (typeof response?.text === 'function') {
      let responseText;

      try {
        responseText = await response.text();
      } catch (error) {
        if (namespace.isAbortError(error) || signal?.aborted) {
          throw signal?.reason || error;
        }

        throw error;
      }

      signal?.throwIfAborted?.();

      try {
        return JSON.parse(responseText);
      } catch {
        const contentType = response?.headers?.get?.('content-type') || 'unknown';
        throw new Error(`${contextLabel} returned invalid JSON (status ${responseStatus}, content-type ${contentType}): ${formatResponseBodySnippet(responseText)}`);
      }
    }

    if (typeof response?.json === 'function') {
      let payload;

      try {
        payload = await response.json();
      } catch (error) {
        if (namespace.isAbortError(error) || signal?.aborted) {
          throw signal?.reason || error;
        }

        throw new Error(`${contextLabel} returned invalid JSON (status ${responseStatus}): ${error instanceof Error ? error.message : String(error)}`);
      }

      signal?.throwIfAborted?.();
      return payload;
    }

    throw new Error(`${contextLabel} did not expose a readable response body.`);
  }

  function summarizeGraphqlErrorBody(responseText) {
    let payload = null;

    try {
      payload = JSON.parse(responseText);
    } catch (error) {
      return formatResponseBodySnippet(responseText);
    }

    const firstError = Array.isArray(payload?.errors) ? payload.errors[0] : null;
    const message = typeof firstError?.message === 'string' ? firstError.message.trim() : '';
    const code = typeof firstError?.code === 'string'
      ? firstError.code.trim()
      : (typeof firstError?.extensions?.code === 'string' ? firstError.extensions.code.trim() : '');

    if (message) {
      return code && code !== message ? `${code}: ${message}` : message;
    }

    return formatResponseBodySnippet(responseText);
  }

  async function createNonOkResponseError(operationName, response, signal = null) {
    let detail = '';

    signal?.throwIfAborted?.();

    if (typeof response?.text === 'function') {
      try {
        detail = summarizeGraphqlErrorBody(await response.text());
        signal?.throwIfAborted?.();
      } catch (error) {
        if (namespace.isAbortError(error) || signal?.aborted) {
          throw signal?.reason || error;
        }

        detail = '';
      }
    }

    return new Error(`${operationName} request failed with HTTP ${response.status}${detail ? `: ${detail}` : ''}`);
  }

  function buildFollowersLookupUrls(screenName, options = {}) {
    const normalizedScreenName = typeof screenName === 'string'
      ? screenName.trim().replace(/^@/, '')
      : '';

    if (!normalizedScreenName) {
      return [];
    }

    const {
      baseOrigin = DEFAULT_X_ORIGIN,
      count = FOLLOWERS_PAGE_SIZE,
      cursor = '',
      source = DEFAULT_FOLLOWERS_SOURCE
    } = options;
    const sourceConfig = getFollowTimelineSourceConfig(source);
    const queryIds = options.queryIds || sourceConfig.queryIds;
    const variables = {
      count: clampRoundedNumber(count, FOLLOWERS_PAGE_SIZE, 1, FOLLOWERS_PAGE_SIZE),
      screenName: normalizedScreenName,
      ...FOLLOW_TIMELINE_PROVIDED_VARIABLES
    };

    if (cursor) {
      variables.cursor = cursor;
    }

    const variablesParam = JSON.stringify(variables);

    return normalizeGraphqlQueryIds(queryIds).map((queryId) => {
      const lookupUrl = new URL(`/i/api/graphql/${queryId}/${sourceConfig.operationName}`, baseOrigin);

      lookupUrl.searchParams.set('variables', variablesParam);

      return lookupUrl.toString();
    });
  }

  async function fetchFollowersPage(screenName, options = {}) {
    const normalizedScreenName = typeof screenName === 'string'
      ? screenName.trim().replace(/^@/, '')
      : '';

    if (!normalizedScreenName) {
      throw new Error('Missing screen name for followers lookup.');
    }

    const {
      count = FOLLOWERS_PAGE_SIZE,
      cursor = '',
      documentRef = document,
      expectedRestId = '',
      fetchImpl = globalThis.fetch,
      baseOrigin = documentRef?.location?.origin || DEFAULT_X_ORIGIN,
      signal = null,
      source = DEFAULT_FOLLOWERS_SOURCE
    } = options;
    const sourceConfig = getFollowTimelineSourceConfig(source);
    const queryIds = options.queryIds || sourceConfig.queryIds;
    const primaryQueryIds = normalizeGraphqlQueryIds(queryIds);
    const attemptedQueryIdSet = new Set(primaryQueryIds);
    let lastError = null;
    let shouldTryDiscovery = false;

    async function tryFetchFollowersPage(lookupQueryIds, queryIdOrigin) {
      signal?.throwIfAborted?.();

      const normalizedLookupQueryIds = normalizeGraphqlQueryIds(lookupQueryIds);

      for (const normalizedQueryId of normalizedLookupQueryIds) {
        attemptedQueryIdSet.add(normalizedQueryId);
      }

      const lookupUrls = buildFollowersLookupUrls(normalizedScreenName, {
        baseOrigin,
        count,
        cursor,
        queryIds: normalizedLookupQueryIds,
        source: sourceConfig.source
      });

      if (!lookupUrls.length) {
        return null;
      }

      logContentApiInfo(`Fetching ${sourceConfig.operationName} page.`, {
        count,
        cursor,
        operationName: sourceConfig.operationName,
        queryIdOrigin,
        queryIds: normalizedLookupQueryIds,
        screenName: normalizedScreenName,
        source: sourceConfig.source
      });

      for (let lookupIndex = 0; lookupIndex < lookupUrls.length; lookupIndex += 1) {
        const lookupUrl = lookupUrls[lookupIndex];
        const lookupQueryId = normalizedLookupQueryIds[lookupIndex];
        let response;

        try {
          signal?.throwIfAborted?.();
          const requestHeaders = await buildSignedXApiHeaders('GET', new URL(lookupUrl).pathname, {
            baseOrigin,
            documentRef,
            extraHeaders: {
              'content-type': 'application/json'
            },
            fetchImpl,
            signal
          });

          response = await fetchImpl(lookupUrl, {
            method: 'GET',
            headers: requestHeaders,
            credentials: 'include',
            mode: 'cors',
            signal
          });
        } catch (error) {
          if (namespace.isAbortError(error) || signal?.aborted) {
            throw signal?.reason || error;
          }

          logContentApiError(`${sourceConfig.operationName} request threw an exception.`, {
            error,
            source: sourceConfig.source,
            url: lookupUrl
          });
          throw error;
        }

        if (!response.ok) {
          const responseError = await createNonOkResponseError(sourceConfig.operationName, response, signal);
          logContentApiError(`${sourceConfig.operationName} request returned a non-ok response.`, {
            source: sourceConfig.source,
            status: response.status,
            url: lookupUrl
          });

          if (response.status === 404) {
            lastError = responseError;
            shouldTryDiscovery = true;
            removeGraphqlQueryIdFromCache(sourceConfig.operationName, lookupQueryId);
            continue;
          }

          throw responseError;
        }

        let payload;

        try {
          payload = await readJsonResponse(response, `${sourceConfig.operationName} response`, signal);
        } catch (error) {
          if (namespace.isAbortError(error) || signal?.aborted) {
            throw signal?.reason || error;
          }

          throw error;
        }

        const page = parseFollowersPage(payload, sourceConfig.source, expectedRestId);

        logContentApiInfo(`${sourceConfig.operationName} page fetched successfully.`, {
          hasNext: page.hasNext,
          nextCursor: page.nextCursor,
          operationName: sourceConfig.operationName,
          screenName: normalizedScreenName,
          source: sourceConfig.source,
          userCount: page.users.length
        });
        return page;
      }

      return null;
    }

    const primaryPage = await tryFetchFollowersPage(primaryQueryIds, 'known');

    if (primaryPage) {
      return primaryPage;
    }

    signal?.throwIfAborted?.();

    while (shouldTryDiscovery) {
      shouldTryDiscovery = false;

      const discoveredQueryIds = await discoverGraphqlQueryIds(sourceConfig.operationName, {
        baseOrigin,
        documentRef,
        excludeQueryIds: Array.from(attemptedQueryIdSet),
        fetchImpl,
        signal
      });
      const discoveredOnlyQueryIds = normalizeGraphqlQueryIds(discoveredQueryIds)
        .filter((discoveredQueryId) => !attemptedQueryIdSet.has(discoveredQueryId));

      if (!discoveredOnlyQueryIds.length) {
        logContentApiInfo(`No additional discovered ${sourceConfig.operationName} query ids to try.`, {
          attemptedQueryIds: Array.from(attemptedQueryIdSet),
          discoveredQueryIds,
          operationName: sourceConfig.operationName,
          screenName: normalizedScreenName
        });
        break;
      }

      const discoveredPage = await tryFetchFollowersPage(discoveredOnlyQueryIds, 'discovered');

      if (discoveredPage) {
        return discoveredPage;
      }

      signal?.throwIfAborted?.();
    }

    throw lastError || new Error(`Unable to fetch ${sourceConfig.operationName} for @${normalizedScreenName}`);
  }

  async function scanFollowersForBlocking(options = {}, runtimeOptions = {}) {
    const {
      documentRef = document,
      fetchImpl = globalThis.fetch,
      baseOrigin = documentRef?.location?.origin || DEFAULT_X_ORIGIN,
      signal = null,
      userLookupQueryIds = USER_BY_SCREEN_NAME_QUERY_IDS
    } = runtimeOptions;
    const sourceConfig = getFollowTimelineSourceConfig(options.source);
    const queryIds = runtimeOptions.queryIds || sourceConfig.queryIds;
    const targetScreenName = namespace.readScreenNameFromProfilePage(documentRef);

    if (!targetScreenName) {
      throw new Error('Open a profile, followers, or following page in the active X tab first.');
    }

    const blockLimit = normalizeFollowersBlockLimit(options.blockLimit);
    const scanLimit = normalizeFollowersScanLimit(options.scanLimit);
    const maxInspectedUsers = clampRoundedNumber(
      runtimeOptions.maxInspectedUsers,
      scanLimit + MAX_FOLLOWERS_SCAN_LIMIT,
      1,
      MAX_FOLLOWER_SCAN_INSPECTED_USERS
    );
    const normalizedResumeState = normalizeFollowerScanResumeState(options.resumeState);
    signal?.throwIfAborted?.();

    const targetRestId = await lookupUserRestId(targetScreenName, {
      baseOrigin,
      cache: namespace.getUserRestIdCache(),
      documentRef,
      fetchImpl,
      signal,
      queryIds: userLookupQueryIds
    });
    const candidates = [];
    // X can yield one cursor-only transit page before the next batch arrives.
    // Two consecutive empty pages with hasNext=true usually mean the cursor is
    // stuck or throttled, so stop before we loop forever on empty responses.
    const MAX_CONSECUTIVE_EMPTY_PAGES = 2;
    const seenAlreadyBlockedKeys = new Set(normalizedResumeState.alreadyBlockedKeys);
    const seenCandidateKeys = new Set(normalizedResumeState.existingReadyKeys);
    const existingReadyCount = normalizedResumeState.existingReadyCount;
    let alreadyBlockedCount = 0;
    let consecutiveEmptyPageCount = 0;
    let cursor = normalizedResumeState.nextCursor;
    let pendingUsers = normalizedResumeState.pendingUsers.slice();
    let processedUserCount = 0;
    let hasMorePages = pendingUsers.length > 0 || Boolean(cursor) || normalizedResumeState.hasMorePages === true;
    let stoppedByScanLimit = false;
    let stoppedBySafetyLimit = false;

    if (existingReadyCount >= scanLimit) {
      return {
        alreadyBlockedCount: 0,
        blockLimit,
        candidates: [],
        hasMorePages,
        readyCount: 0,
        resumeState: normalizedResumeState.raw
          ? { ...normalizedResumeState.raw }
          : createFollowerScanResumeStateOutput({
            alreadyBlockedKeys: normalizedResumeState.alreadyBlockedKeys,
            hasMorePages,
            nextCursor: cursor,
            pendingUsers
          }),
        scanLimit,
        scannedCount: 0,
        source: sourceConfig.source,
        stoppedBySafetyLimit: false,
        stoppedByScanLimit: true,
        targetRestId,
        targetScreenName
      };
    }

    function consumeUsers(users) {
      for (let index = 0; index < users.length; index += 1) {
        const user = users[index];

        signal?.throwIfAborted?.();

        if (processedUserCount >= maxInspectedUsers) {
          stoppedBySafetyLimit = true;
          return users.slice(index);
        }

        processedUserCount += 1;

        if (user.blocking) {
          const normalizedAlreadyBlockedUser = normalizeFollowerBlockCandidate(user);
          const identityKeys = getFollowerCandidateIdentityKeys(normalizedAlreadyBlockedUser);

          if (!identityKeys.some((identityKey) => seenAlreadyBlockedKeys.has(identityKey))) {
            for (const identityKey of identityKeys) {
              seenAlreadyBlockedKeys.add(identityKey);
            }

            if (identityKeys.length) {
              alreadyBlockedCount += 1;
            }
          }

          continue;
        }

        const normalizedCandidate = normalizeFollowerBlockCandidate(user);

        if (!normalizedCandidate) {
          continue;
        }

        const identityKeys = getFollowerCandidateIdentityKeys(normalizedCandidate);

        if (!identityKeys.length || identityKeys.some((identityKey) => seenCandidateKeys.has(identityKey))) {
          continue;
        }

        for (const identityKey of identityKeys) {
          seenCandidateKeys.add(identityKey);
        }

        candidates.push(normalizedCandidate);

        if (existingReadyCount + candidates.length >= scanLimit) {
          stoppedByScanLimit = true;
          return users.slice(index + 1);
        }
      }

      return null;
    }

    while (processedUserCount < maxInspectedUsers && existingReadyCount + candidates.length < scanLimit) {
      if (pendingUsers.length) {
        const remainingPendingUsers = consumeUsers(pendingUsers);

        if (remainingPendingUsers) {
          pendingUsers = normalizeFollowerPendingUsers(remainingPendingUsers);
          hasMorePages = pendingUsers.length > 0 || Boolean(cursor) || normalizedResumeState.hasMorePages === true;
          break;
        }

        pendingUsers = [];
      }

      if (stoppedBySafetyLimit || stoppedByScanLimit) {
        hasMorePages = pendingUsers.length > 0 || Boolean(cursor) || normalizedResumeState.hasMorePages === true;
        break;
      }

      if (normalizedResumeState.hasExplicitResumeState && !pendingUsers.length && !cursor && normalizedResumeState.hasMorePages === false) {
        hasMorePages = false;
        break;
      }

      signal?.throwIfAborted?.();

      const page = await fetchFollowersPage(targetScreenName, {
        baseOrigin,
        count: FOLLOWERS_PAGE_SIZE,
        cursor: cursor || '',
        documentRef,
        expectedRestId: targetRestId,
        fetchImpl,
        queryIds,
        signal,
        source: sourceConfig.source
      });
      const users = Array.isArray(page.users) ? page.users : [];
      const isEmptyPage = users.length === 0;

      // Phase 1 — empty-page streak guard (pre-harvest).
      // One empty page with a cursor is a valid transit page (X returns
      // cursor-only pages before the next batch). 2+ empties in a row while
      // hasNext stays true = stuck/throttled cursor → stop. Terminal empties
      // (no hasNext) have no users to harvest and fall through to the
      // continuation guard below.
      consecutiveEmptyPageCount = isEmptyPage ? consecutiveEmptyPageCount + 1 : 0;

      if (isEmptyPage && page.hasNext && consecutiveEmptyPageCount >= MAX_CONSECUTIVE_EMPTY_PAGES) {
        logContentApiInfo('Stopped scanning followers: reached maximum consecutive empty pages limit.', {
          consecutiveEmptyPageCount,
          nextCursor: page.nextCursor
        });
        cursor = page.nextCursor || null;
        hasMorePages = Boolean(page.hasNext && page.nextCursor);
        break;
      }

      const remainingPageUsers = consumeUsers(users);

      if (remainingPageUsers) {
        pendingUsers = normalizeFollowerPendingUsers(remainingPageUsers);
        cursor = page.nextCursor || null;
        hasMorePages = Boolean(page.hasNext && page.nextCursor);
        break;
      }

      pendingUsers = [];

      if (stoppedBySafetyLimit || stoppedByScanLimit) {
        cursor = page.nextCursor || null;
        hasMorePages = Boolean(page.hasNext && page.nextCursor);
        break;
      }

      // Phase 2 — continuation guard (post-harvest).
      // Stop at end of stream (!hasNext) or when hasNext is set but no cursor
      // is offered. Also covers terminal empty pages, so no separate guard
      // is needed for them above.
      if (!page.hasNext || !page.nextCursor) {
        cursor = null;
        hasMorePages = false;
        break;
      }

      hasMorePages = true;
      cursor = page.nextCursor;
    }

    if (
      processedUserCount >= maxInspectedUsers
      && existingReadyCount + candidates.length < scanLimit
      && hasMorePages
    ) {
      stoppedBySafetyLimit = true;
    }

    logContentApiInfo(`${sourceConfig.operationName} preview scan finished.`, {
      alreadyBlockedCount,
      blockLimit,
      candidateCount: candidates.length,
      hasMorePages,
      pendingUserCount: pendingUsers.length,
      scanLimit,
      scannedCount: processedUserCount,
      stoppedBySafetyLimit,
      source: sourceConfig.source,
      targetRestId,
      targetScreenName
    });

    return {
      alreadyBlockedCount,
      blockLimit,
      candidates,
      hasMorePages,
      readyCount: candidates.length,
      resumeState: createFollowerScanResumeStateOutput({
        alreadyBlockedKeys: Array.from(seenAlreadyBlockedKeys),
        hasMorePages,
        nextCursor: cursor,
        pendingUsers
      }),
      scanLimit,
      // Keep the public field name for popup/UI compatibility.
      scannedCount: processedUserCount,
      source: sourceConfig.source,
      stoppedBySafetyLimit,
      stoppedByScanLimit,
      targetRestId,
      targetScreenName
    };
  }

  async function lookupUserRestId(screenName, options = {}) {
    const normalizedScreenName = typeof screenName === 'string' ? screenName.trim().replace(/^@/, '') : '';

    if (!normalizedScreenName) {
      throw new Error('Missing screen name for API block lookup.');
    }

    const {
      documentRef = document,
      fetchImpl = globalThis.fetch,
      baseOrigin = documentRef?.location?.origin || DEFAULT_X_ORIGIN,
      queryIds = USER_BY_SCREEN_NAME_QUERY_IDS,
      cache = namespace.getUserRestIdCache(),
      signal = null
    } = options;
    const cacheKey = normalizedScreenName.toLowerCase();

    signal?.throwIfAborted?.();

    if (cache.has(cacheKey)) {
      return cache.get(cacheKey);
    }

    const primaryQueryIds = normalizeGraphqlQueryIds(queryIds);
    const attemptedQueryIdSet = new Set(primaryQueryIds);
    let lastError = null;
    let shouldTryDiscovery = false;

    async function tryLookupQueryIds(lookupQueryIds) {
      const normalizedLookupQueryIds = normalizeGraphqlQueryIds(lookupQueryIds);

      for (const normalizedQueryId of normalizedLookupQueryIds) {
        attemptedQueryIdSet.add(normalizedQueryId);
      }

      const lookupUrls = buildUserLookupUrls(normalizedScreenName, baseOrigin, normalizedLookupQueryIds);

      for (let lookupIndex = 0; lookupIndex < lookupUrls.length; lookupIndex += 1) {
        const lookupUrl = lookupUrls[lookupIndex];
        const lookupQueryId = normalizedLookupQueryIds[lookupIndex];
        let response;

        try {
          signal?.throwIfAborted?.();
          const requestHeaders = await buildSignedXApiHeaders('GET', new URL(lookupUrl).pathname, {
            baseOrigin,
            documentRef,
            fetchImpl,
            signal
          });

          response = await fetchImpl(lookupUrl, {
            method: 'GET',
            headers: requestHeaders,
            credentials: 'include',
            mode: 'cors',
            signal
          });
        } catch (error) {
          if (namespace.isAbortError(error) || signal?.aborted) {
            throw signal?.reason || error;
          }

          throw error;
        }

        if (!response.ok) {
          const responseError = await createNonOkResponseError('UserByScreenName', response, signal);

          if (response.status === 404) {
            lastError = responseError;
            shouldTryDiscovery = true;
            removeGraphqlQueryIdFromCache('UserByScreenName', lookupQueryId);
            continue;
          }

          throw responseError;
        }

        const payload = await readJsonResponse(response, 'UserByScreenName response', signal);
        const graphqlErrors = Array.isArray(payload?.errors) ? payload.errors : [];

        if (graphqlErrors.length) {
          throw createGraphqlErrorsError('UserByScreenName', graphqlErrors);
        }

        const restId = parseUserLookupRestId(payload);

        if (!restId) {
          throw new Error(`UserByScreenName response did not include a valid rest_id for @${normalizedScreenName}.`);
        }

        cache.set(cacheKey, restId);
        return restId;
      }

      return null;
    }

    const primaryRestId = await tryLookupQueryIds(primaryQueryIds);

    if (primaryRestId) {
      return primaryRestId;
    }

    signal?.throwIfAborted?.();

    while (shouldTryDiscovery) {
      shouldTryDiscovery = false;

      const discoveredQueryIds = await discoverGraphqlQueryIds('UserByScreenName', {
        baseOrigin,
        documentRef,
        excludeQueryIds: Array.from(attemptedQueryIdSet),
        fetchImpl,
        signal
      });
      const discoveredOnlyQueryIds = normalizeGraphqlQueryIds(discoveredQueryIds)
        .filter((discoveredQueryId) => !attemptedQueryIdSet.has(discoveredQueryId));

      if (!discoveredOnlyQueryIds.length) {
        break;
      }

      const discoveredRestId = await tryLookupQueryIds(discoveredOnlyQueryIds);

      if (discoveredRestId) {
        return discoveredRestId;
      }

      signal?.throwIfAborted?.();
    }

    throw lastError || new Error(`Unable to resolve rest_id for @${normalizedScreenName}`);
  }

  async function runApiBlockFlow(tweet, options = {}) {
    const screenName = namespace.readScreenNameFromTweet(tweet);

    if (!screenName) {
      throw new Error('Unable to resolve tweet author screen name for API block.');
    }

    return blockUserByScreenNameViaApi(screenName, options);
  }

  async function postBlockMutationByRestId(restId, mutationConfig, options = {}) {
    const normalizedRestId = normalizeRestId(restId);

    if (!normalizedRestId) {
      throw new Error(mutationConfig.invalidRestIdErrorMessage);
    }

    const {
      documentRef = document,
      fetchImpl = globalThis.fetch,
      baseOrigin = documentRef?.location?.origin || DEFAULT_X_ORIGIN,
      signal = null,
      screenName = null
    } = options;
    signal?.throwIfAborted?.();

    const requestHeaders = await buildSignedXApiHeaders('POST', mutationConfig.path, {
      baseOrigin,
      documentRef,
      extraHeaders: {
        'content-type': 'application/x-www-form-urlencoded'
      },
      fetchImpl,
      signal
    });

    const response = await fetchImpl(new URL(mutationConfig.path, baseOrigin).toString(), {
      method: 'POST',
      headers: requestHeaders,
      body: new URLSearchParams({
        user_id: normalizedRestId
      }).toString(),
      credentials: 'include',
      mode: 'cors',
      signal
    });

    if (!response.ok) {
      let responseBody = '';

      try {
        responseBody = await response.text();
      } catch {
        responseBody = '';
      }

      throw new Error(`${mutationConfig.failureLabel} with ${response.status}${responseBody ? `: ${responseBody.slice(0, 200)}` : ''}`);
    }

    let payload = null;

    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    return {
      payload,
      restId: normalizedRestId,
      screenName: namespace.normalizeUsername(screenName)
    };
  }

  async function blockUserByRestIdViaApi(restId, options = {}) {
    return postBlockMutationByRestId(restId, {
      failureLabel: 'Block API failed',
      invalidRestIdErrorMessage: 'Unable to resolve a valid user ID for API block.',
      path: '/i/api/1.1/blocks/create.json'
    }, options);
  }

  async function postBlockMutationByScreenName(screenName, mutationConfig, options = {}) {
    const normalizedUsername = namespace.normalizeUsername(screenName);

    if (!normalizedUsername) {
      throw new Error(mutationConfig.invalidUsernameErrorMessage);
    }

    const {
      documentRef = document,
      fetchImpl = globalThis.fetch,
      baseOrigin = documentRef?.location?.origin || DEFAULT_X_ORIGIN,
      queryIds = USER_BY_SCREEN_NAME_QUERY_IDS,
      cache = namespace.getUserRestIdCache(),
      signal = null
    } = options;
    signal?.throwIfAborted?.();

    const restId = await lookupUserRestId(normalizedUsername, {
      cache,
      documentRef,
      fetchImpl,
      baseOrigin,
      queryIds,
      signal
    });
    return mutationConfig.mutateByRestId(restId, {
      baseOrigin,
      documentRef,
      fetchImpl,
      signal,
      screenName: normalizedUsername
    });
  }

  async function blockUserByScreenNameViaApi(screenName, options = {}) {
    return postBlockMutationByScreenName(screenName, {
      invalidUsernameErrorMessage: 'Unable to resolve a valid username for API block.',
      mutateByRestId: blockUserByRestIdViaApi
    }, options);
  }

  async function unblockUserByRestIdViaApi(restId, options = {}) {
    return postBlockMutationByRestId(restId, {
      failureLabel: 'Unblock API failed',
      invalidRestIdErrorMessage: 'Unable to resolve a valid user ID for API unblock.',
      path: '/i/api/1.1/blocks/destroy.json'
    }, options);
  }

  async function unblockUserByScreenNameViaApi(screenName, options = {}) {
    return postBlockMutationByScreenName(screenName, {
      invalidUsernameErrorMessage: 'Unable to resolve a valid username for API unblock.',
      mutateByRestId: unblockUserByRestIdViaApi
    }, options);
  }

  async function blockFollowerCandidatesViaApi(candidates, options = {}) {
    const normalizedCandidates = createFollowerBlockCandidates(candidates);
    const normalizedDelayMs = namespace.normalizeBatchBlockDelayMs(options.delayMs);
    const onProgress = typeof options.onProgress === 'function' ? options.onProgress : null;
    const signal = options.signal || null;
    const sleepImpl = options.sleepImpl || namespace.sleep;
    const results = [];
    let failureCount = 0;
    let successCount = 0;

    function reportProgress(phase, details = {}) {
      if (!onProgress) {
        return;
      }

      try {
        onProgress({
          completed: results.length,
          delayMs: normalizedDelayMs,
          failureCount,
          phase,
          successCount,
          total: normalizedCandidates.length,
          ...details
        });
      } catch (error) {
        logContentApiError('Follower block progress callback failed.', error);
      }
    }

    signal?.throwIfAborted?.();

    logContentApiInfo('Starting follower candidate block run.', {
      candidateCount: normalizedCandidates.length,
      delayMs: normalizedDelayMs
    });
    reportProgress('started');

    for (const [index, candidate] of normalizedCandidates.entries()) {
      signal?.throwIfAborted?.();
      reportProgress('blocking', {
        candidate,
        currentIndex: index + 1
      });

      try {
        const result = candidate.restId
          ? await blockUserByRestIdViaApi(candidate.restId, {
            ...options,
            screenName: candidate.username
          })
          : await blockUserByScreenNameViaApi(candidate.username, options);

        results.push({
          ok: true,
          restId: result.restId,
          username: result.screenName || candidate.username || ''
        });
        successCount += 1;
        reportProgress('blocked', {
          candidate,
          completed: results.length,
          currentIndex: index + 1
        });
      } catch (error) {
        if (namespace.isAbortError(error) || signal?.aborted) {
          throw signal?.reason || error;
        }

        logContentApiError('Follower candidate block failed.', {
          candidate,
          error
        });
        results.push({
          error: error instanceof Error ? error.message : String(error),
          ok: false,
          restId: candidate.restId || null,
          username: candidate.username || ''
        });
        failureCount += 1;
        reportProgress('failed', {
          candidate,
          completed: results.length,
          currentIndex: index + 1,
          error: error instanceof Error ? error.message : String(error)
        });
      }

      if (index < normalizedCandidates.length - 1) {
        reportProgress('waiting', {
          currentIndex: index + 1,
          nextIndex: index + 2
        });
        await waitForDelay(normalizedDelayMs, sleepImpl, signal);
      }
    }

    logContentApiInfo('Follower candidate block run finished.', results);
    reportProgress('finished', {
      completed: results.length
    });

    return results;
  }

  async function blockUsernamesViaApi(usernames, options = {}) {
    const normalizedUsernames = Array.from(namespace.createUsernameSet(usernames));
    const normalizedDelayMs = namespace.normalizeBatchBlockDelayMs(options.delayMs);
    const sleepImpl = options.sleepImpl || namespace.sleep;
    const signal = options.signal || null;
    const results = [];

    signal?.throwIfAborted?.();

    for (const [index, username] of normalizedUsernames.entries()) {
      signal?.throwIfAborted?.();

      try {
        const result = await blockUserByScreenNameViaApi(username, options);

        results.push({
          ok: true,
          restId: result.restId,
          username
        });
      } catch (error) {
        if (namespace.isAbortError(error) || signal?.aborted) {
          throw signal?.reason || error;
        }

        results.push({
          error: error instanceof Error ? error.message : String(error),
          ok: false,
          username
        });
      }

      if (index < normalizedUsernames.length - 1) {
        await waitForDelay(normalizedDelayMs, sleepImpl, signal);
      }
    }

    return results;
  }

  function runImmediateBlockInPageContext(usernames, delayMs, globalRef = globalThis) {
    return blockUsernamesViaApi(usernames, {
      delayMs,
      documentRef: globalRef.document
    });
  }

  const apiExports = {
    DEFAULT_FOLLOWERS_BLOCK_LIMIT,
    DEFAULT_FOLLOWERS_SCAN_LIMIT,
    FOLLOWERS_PAGE_SIZE,
    FOLLOWERS_QUERY_IDS,
    FOLLOWING_QUERY_IDS,
    blockFollowerCandidatesViaApi,
    blockUserByRestIdViaApi,
    unblockUserByRestIdViaApi,
    USER_BY_SCREEN_NAME_FIELD_TOGGLES,
    USER_BY_SCREEN_NAME_FEATURES,
    USER_BY_SCREEN_NAME_QUERY_IDS,
    blockUserByScreenNameViaApi,
    unblockUserByScreenNameViaApi,
    blockUsernamesViaApi,
    buildFollowersLookupUrls,
    buildUserLookupUrls,
    buildXApiHeaders,
    createFollowerBlockCandidates,
    discoverGraphqlQueryIds,
    extractGraphqlQueryIdsFromScriptText,
    fetchFollowersPage,
    lookupUserRestId,
    normalizeFollowerBlockCandidate,
    parseFollowersPage,
    parseUserLookupRestId,
    runApiBlockFlow,
    runImmediateBlockInPageContext,
    scanFollowersForBlocking
  };

  Object.assign(namespace, apiExports);

  if (typeof module !== 'undefined') {
    module.exports = apiExports;
  }
})();
