import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function loadSource(relativePath, dependencies, globals = {}) {
  const source = readFileSync(new URL(`../../${relativePath}`, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  });
  const module = { exports: {} };
  vm.runInNewContext(outputText, {
    module,
    exports: module.exports,
    require(id) {
      assert.ok(id in dependencies, `Unexpected import ${id}`);
      return dependencies[id];
    },
    console,
    ...globals
  });
  return module.exports;
}

const steamId = '76561198000000001';
const appId = 123;
const sourceId = '456';
function emptyData(id = appId, user = steamId) {
  return { appid: id, steamid: user, schema_hash: 77, achievements: {}, groups: {} };
}
function snapshot(unlocked = true) {
  return {
    snapshotKey: `snapshot-${unlocked}`,
    query: {
      appid: appId,
      schema_hash: 77,
      achievements: { 256: { internal_key: 256, unlocked, unlock_time: unlocked ? 100 : 0, progress: 3 } },
      groups: { 0: { groupid: 0, is_achievable: true } }
    }
  };
}

// Runs our patch against an in-memory cache. Steam discovery and rendering require CEF validation.
function harness() {
  const cacheListeners = new Set();
  const stateListeners = new Set();
  const dataListeners = new Set();
  const queries = [];
  const snapshots = new Map([
    [true, snapshot(true)],
    [false, snapshot(false)]
  ]);
  const state = { sentinel: true, eligible: true, native: false };
  const requests = [];
  let pendingResult;
  const cache = {
    getAll: () => queries,
    subscribe(listener) {
      cacheListeners.add(listener);
      return () => cacheListeners.delete(listener);
    }
  };
  function emit(query, type = 'updated') {
    for (const listener of cacheListeners) listener({ type, query });
  }
  function addQuery({ id = appId, user = steamId, data = emptyData(id, user) } = {}) {
    const query = {
      queryKey: ['achievements', id, 'user_achievements', user],
      state: { data, status: 'success', dataUpdatedAt: 10, error: null, errorUpdatedAt: 0, isInvalidated: false },
      setData(value, options) {
        this.state = { ...this.state, data: value, status: 'success', dataUpdatedAt: options.updatedAt };
        emit(this);
        return value;
      },
      setState(value) {
        this.state = { ...this.state, ...value };
        emit(this);
      }
    };
    queries.push(query);
    emit(query, 'added');
    return query;
  }
  const client = { getQueryCache: () => cache, getQueryData() {}, setQueryData() {} };
  const runtime = (id) =>
    id === 'contract'
      ? {
          key: function (id, user) {
            return ['achievements', id, 'user_achievements', user];
          }
        }
      : { client };
  runtime.m = {
    contract: { toString: () => 'GetGameAchievements GetUserAchievements user_achievements schema_hash' }
  };
  const window = {
    webpackChunksteamui: { push: (chunk) => chunk[2](runtime) },
    appDetailsStore: {
      m_CMInterface: { m_steamid: { ConvertTo64BitString: () => steamId } },
      GetAppDetails: () => ({ bIsSubscribedTo: true })
    },
    appStore: { GetAppOverviewByAppID: (id) => (id === Number(sourceId) ? { BIsShortcut: () => true } : null) }
  };
  const mapping = { shortcutAppId: sourceId, steamAppId: String(appId), saveToSteam: true };
  const exports = loadSource(
    'src/tabs/your-stuff-tab/achievement-query-patch.ts',
    {
      '@decky/ui': { findModule: () => ({ client }) },
      '@/shared/backend-state/state-service': {
        getMappingsSnapshot: () => (state.eligible ? [mapping] : []),
        getPreservedMappingSnapshot: (id) => (state.eligible && id === String(appId) ? mapping : undefined),
        getSettingsSnapshot: () => ({ showUnlockedAchievements: state.sentinel }),
        subscribeBackendState(listener) {
          stateListeners.add(listener);
          return () => stateListeners.delete(listener);
        }
      },
      '@/shared/utils/mapped-achievements': {
        getLatestMappedAchievementData: (_id, enabled) => snapshots.get(enabled),
        getSharedMappedAchievementDataRequest(_id, enabled) {
          requests.push(enabled);
          return pendingResult ?? Promise.resolve();
        },
        subscribeMappedAchievementData(listener) {
          dataListeners.add(listener);
          return () => dataListeners.delete(listener);
        }
      },
      '@/tabs/your-stuff-tab/achievement-store-patch': { hasPopulatedNativeAchievementData: () => state.native }
    },
    { window }
  );
  return {
    addQuery,
    queries,
    snapshots,
    state,
    requests,
    cacheListeners,
    stateListeners,
    dataListeners,
    install: exports.installAchievementQueryPatch,
    changeState: () => {
      for (const listener of stateListeners) listener();
    },
    publish: () => {
      for (const listener of dataListeners) listener(appId);
    },
    nativeUpdate(query, data) {
      query.state = { ...query.state, data };
      emit(query);
    },
    setPending(promise) {
      pendingResult = promise;
    }
  };
}

test('unload restores the original query state and removes subscriptions', () => {
  const h = harness();
  const query = h.addQuery();
  const original = { ...query.state, status: 'error', error: new Error('original failure'), errorUpdatedAt: 5 };
  query.state = original;
  const uninstall = h.install();
  assert.notEqual(query.state.data, original.data);
  uninstall();
  assert.deepEqual(query.state, original);
  assert.equal(h.cacheListeners.size + h.stateListeners.size + h.dataListeners.size, 0);
});

test('updates both new and existing queries from shared snapshots and Sentinel setting changes', () => {
  const h = harness();
  const uninstall = h.install();
  const query = h.addQuery();
  h.snapshots.set(true, { ...snapshot(false), snapshotKey: 'refreshed' });
  const timestamp = query.state.dataUpdatedAt;
  h.publish();
  assert.equal(query.state.data.achievements[256].unlocked, false);
  assert.ok(query.state.dataUpdatedAt > timestamp);
  h.state.sentinel = false;
  h.changeState();
  assert.equal(query.state.data.achievements[256].unlock_time, 0);
  assert.equal(h.requests.length, 0);
  uninstall();
});

test('leaves ordinary games, friend queries, and populated native personal state untouched', () => {
  const h = harness();
  const ordinary = h.addQuery({ id: 999 });
  const friend = h.addQuery({ user: '76561198000000002' });
  const native = h.addQuery({ data: { ...emptyData(), achievements: { 256: { unlocked: false } } } });
  const originals = [ordinary, friend, native].map((q) => q.state.data);
  const uninstall = h.install();
  [ordinary, friend, native].forEach((q, i) => assert.equal(q.state.data, originals[i]));
  uninstall();
});

test('a newer populated Steam response wins and survives teardown', () => {
  const h = harness();
  const query = h.addQuery();
  const uninstall = h.install();
  const native = { ...emptyData(), groups: { 0: { is_achievable: false } } };
  h.nativeUpdate(query, native);
  h.publish();
  assert.equal(query.state.data, native);
  uninstall();
  assert.equal(query.state.data, native);
});

test('native app-details arrival and mapping removal restore only owned overrides', () => {
  for (const key of ['native', 'eligible']) {
    const h = harness();
    const query = h.addQuery();
    const original = query.state.data;
    const uninstall = h.install();
    h.state[key] = key === 'native';
    h.changeState();
    assert.equal(query.state.data, original);
    uninstall();
  }
});

test('late data cannot reinstall after mapping removal, setting changes, or unload', async () => {
  for (const action of ['remove', 'disable', 'unload']) {
    const h = harness();
    h.snapshots.delete(true);
    let resolve;
    h.setPending(
      new Promise((done) => {
        resolve = done;
      })
    );
    const query = h.addQuery();
    const original = query.state.data;
    const uninstall = h.install();
    assert.equal(h.requests.length, 1);
    if (action === 'remove') h.state.eligible = false;
    if (action === 'disable') h.state.sentinel = false;
    if (action === 'unload') uninstall();
    else h.changeState();
    h.snapshots.set(true, snapshot(true));
    h.publish();
    resolve();
    await new Promise((done) => setImmediate(done));
    if (action === 'disable') assert.equal(query.state.data.achievements[256].unlocked, false);
    else assert.equal(query.state.data, original);
    uninstall();
  }
});

test('shared provider joins names to numeric IDs/groups and never fetches Sentinel while disabled', async () => {
  const requests = [];
  const catalog = {
    schema_hash: 77,
    groups: [{ groupid: 0 }, { groupid: 2 }],
    achievements: [
      {
        internal_name: 'FIRST',
        localized_name: 'First',
        localized_desc: 'First achievement',
        icon_gray: 'gray',
        player_percent_unlocked: '20',
        internal_key: 256,
        groupid: 2
      },
      {
        internal_name: 'SECOND',
        localized_name: 'Second',
        localized_desc: 'Second achievement',
        icon_gray: 'gray2',
        player_percent_unlocked: '10',
        internal_key: 512,
        groupid: 0
      }
    ]
  };
  const sentinel = [
    {
      AppID: String(appId),
      Achievement: {
        List: [
          { Name: 'SECOND', CurrentAch: { earned: true, earned_time: 100, progress: 4 } },
          { Name: 'FIRST', CurrentAch: { earned: false, progress: 2 } }
        ]
      }
    }
  ];
  const provider = loadSource('src/shared/utils/mapped-achievements.ts', {
    '@/shared/fetcher': {
      Fetcher: class {
        async get(url) {
          requests.push(url);
          return url.includes('GetGameAchievements') ? { response: catalog } : sentinel;
        }
      }
    },
    '@/shared/utils/utils': {
      getNumber: (value, fallback = 0) => (Number.isFinite(Number(value)) ? Number(value) : fallback)
    }
  });
  const disabled = await provider.getSharedMappedAchievementDataRequest(appId, false);
  assert.equal(requests.length, 1);
  assert.equal(disabled.query.achievements[512].unlocked, false);
  let publications = 0;
  const unsubscribe = provider.subscribeMappedAchievementData(() => {
    publications++;
  });
  const enabled = await provider.getSharedMappedAchievementDataRequest(appId, true);
  assert.equal(requests.length, 2);
  assert.equal(enabled.query.achievements[512].unlocked, true);
  assert.equal(enabled.query.achievements[512].unlock_time, 100);
  assert.equal(enabled.query.achievements[256].progress, 2);
  assert.deepEqual(Object.keys(enabled.query.achievements), ['256', '512']);
  assert.deepEqual(Object.keys(enabled.query.groups), ['0', '2']);
  assert.equal(enabled.details.nAchieved, 1);
  assert.equal(enabled.route.find((a) => a.strID === 'SECOND').bAchieved, true);
  assert.equal(publications, 1);
  await provider.getSharedMappedAchievementDataRequest(appId, true);
  assert.equal(requests.length, 2);
  unsubscribe();
  delete catalog.achievements[0].internal_key;
  const legacy = await provider.requestMappedAchievementData(appId, false);
  assert.equal(legacy.query, undefined);
  assert.equal(legacy.route.length, 2);
});
