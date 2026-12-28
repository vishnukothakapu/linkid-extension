// Run from the repo root: node --test
const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const fs = require('node:fs');

const source = (file) => fs.readFileSync(`${__dirname}/../${file}`, 'utf8');
const copy = (value) => JSON.parse(JSON.stringify(value));
const tick = () => new Promise(setImmediate);

const profile = (username, name, urls) => ({
  user: { username, name, image: null },
  links: urls.map((url) => ({ platform: 'github', label: 'GitHub', url })),
});
const OLD = profile('asha', 'Asha Old', ['https://github.com/asha-old', 'https://example.com/deleted']);
const NEW = profile('asha', 'Asha New', ['https://github.com/asha-new', 'https://linkedin.com/in/asha-added']);
const BOB = profile('bob', 'Bob', ['https://github.com/bob']);
const saved = ({ user, links }) => ({ connectedUser: user.username, linkid_user: user, linkid_links: links });
const urls = ({ links }) => links.map((link) => link.url);

function fakeElement(hidden) {
  const classes = new Set(hidden ? ['hidden'] : []);
  const listeners = {};
  return {
    children: [],
    style: {},
    textContent: '',
    classList: {
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
      contains: (name) => classes.has(name),
    },
    set innerHTML(html) { this.children = []; },
    appendChild(child) { this.children.push(child); },
    addEventListener(type, listener) { listeners[type] = listener; },
    click() { return listeners.click(); },
  };
}

// The popup and the background worker, sharing one fake chrome.storage.
function extension(initial = {}) {
  const store = copy(initial);
  const changeListeners = [];
  const fetches = [];
  const sent = [];
  const copied = [];
  let onExternalMessage;

  function write(keys, update, callback) {
    const before = copy(store);
    update();
    const changes = {};
    for (const key of keys) {
      if (JSON.stringify(before[key]) !== JSON.stringify(store[key])) changes[key] = {};
    }
    return Promise.resolve().then(() => {
      if (Object.keys(changes).length) changeListeners.forEach((listener) => listener(changes, 'local'));
      if (callback) callback();
    });
  }

  const local = {
    get(keys, callback) {
      const result = {};
      for (const key of keys) {
        if (key in store) result[key] = copy(store[key]);
      }
      const done = Promise.resolve(result);
      return callback ? void done.then(callback) : done;
    },
    set: (items, callback) => write(Object.keys(items), () => Object.assign(store, copy(items)), callback),
    remove: (keys, callback) => write(keys, () => keys.forEach((key) => delete store[key]), callback),
  };

  const chrome = {
    storage: { local, onChanged: { addListener: (listener) => changeListeners.push(listener) } },
    tabs: {
      query: async () => [{ id: 1 }],
      sendMessage(tabId, message, callback) {
        sent.push(copy(message.links).map((link) => link.url));
        callback({ success: true, filledCount: message.links.length });
      },
    },
    runtime: { id: 'test', onMessageExternal: { addListener: (listener) => { onExternalMessage = listener; } } },
  };

  // Every request stays pending until the test settles it.
  const fetch = (url, options) => new Promise((resolve, reject) => {
    fetches.push({
      url,
      options,
      reply: (body) => resolve({ ok: true, json: async () => copy(body) }),
      status: (status) => resolve({ ok: false, status }),
      reject: () => reject(new TypeError('Failed to fetch')),
    });
  });

  const elements = {};
  const element = (id) => {
    elements[id] ??= fakeElement(['readyState', 'errorMsg'].includes(id));
    return elements[id];
  };
  let onLoad;
  const globals = {
    chrome,
    fetch,
    AbortSignal,
    alert: () => {},
    setTimeout: () => {},
    console: { log: () => {}, error: () => {} },
    navigator: { clipboard: { writeText: async (text) => { copied.push(text); } } },
  };
  vm.runInNewContext(source('background.js'), { ...globals });
  const document = {
    getElementById: element,
    createElement: () => fakeElement(false),
    addEventListener: (type, listener) => { onLoad = listener; },
  };

  const shown = (id) => !element(id).classList.contains('hidden');

  return {
    store,
    fetches,
    sent,
    openPopup() {
      vm.runInNewContext(source('popup.js'), { ...globals, document });
      onLoad();
      return tick();
    },
    click(id) {
      element(id).click();
      return tick();
    },
    connect(username) {
      const reply = {};
      reply.keptOpen = onExternalMessage({ type: 'LINKID_CONNECT', username }, {}, (response) => {
        reply.response = copy(response);
      });
      return tick().then(() => reply);
    },
    screen: () => ({ connect: shown('connectState'), ready: shown('readyState') }),
    error: () => (shown('errorMsg') ? element('errorMsg').textContent : ''),
    async view() {
      copied.length = 0;
      // Each rendered row is [label, copy button].
      for (const row of element('linksContainer').children) await row.children[1].onclick();
      return { name: element('readyName').textContent, urls: [...copied] };
    },
  };
}

const READY = { connect: false, ready: true };
const CONNECT = { connect: true, ready: false };

test('reopening shows the saved profile first, then the refreshed one', async () => {
  const ext = extension(saved(OLD));
  await ext.openPopup();
  assert.deepStrictEqual(ext.screen(), READY);
  assert.deepStrictEqual(await ext.view(), { name: 'Asha Old', urls: urls(OLD) });

  ext.fetches[0]?.reply(NEW);
  await tick();
  assert.deepStrictEqual(await ext.view(), { name: 'Asha New', urls: urls(NEW) });
  assert.deepStrictEqual(ext.store, saved(NEW));
});

test('a failed refresh keeps the saved profile', async (t) => {
  for (const [label, fail] of [['HTTP 500', (request) => request.status(500)], ['rejected fetch', (request) => request.reject()]]) {
    await t.test(label, async () => {
      const ext = extension(saved(OLD));
      await ext.openPopup();
      assert.strictEqual(ext.fetches.length, 1, 'a refresh request was made');
      assert.ok(ext.fetches[0].options.signal instanceof AbortSignal, 'the request can time out');

      fail(ext.fetches[0]);
      await tick();
      assert.deepStrictEqual(ext.screen(), READY);
      assert.strictEqual(ext.error(), '');
      assert.deepStrictEqual(await ext.view(), { name: 'Asha Old', urls: urls(OLD) });
      assert.deepStrictEqual(ext.store, saved(OLD));
    });
  }
});

test('Auto-Fill clicked during a refresh sends the new links', async () => {
  const ext = extension(saved(OLD));
  await ext.openPopup();
  await ext.click('autoFillBtn');

  ext.fetches[0]?.reply(NEW);
  await tick();
  assert.deepStrictEqual(ext.sent, [urls(NEW)]);
});

test('Auto-Fill sends the saved links when the refresh fails', async () => {
  const ext = extension(saved(OLD));
  await ext.openPopup();
  await ext.click('autoFillBtn');

  ext.fetches[0]?.reject();
  await tick();
  assert.deepStrictEqual(ext.sent, [urls(OLD)]);
  assert.strictEqual(ext.fetches.length, 1, 'a refresh request was made');
});

test('disconnecting during a refresh leaves storage empty', async () => {
  const ext = extension(saved(OLD));
  await ext.openPopup();
  await ext.click('disconnectBtn');
  assert.strictEqual(ext.fetches.length, 1, 'a refresh request was made');

  ext.fetches[0].reply(NEW);
  await tick();
  assert.deepStrictEqual(ext.store, {});
  assert.deepStrictEqual(ext.screen(), CONNECT);
});

test('a late response from the previous account is ignored', async (t) => {
  for (const [label, settleOld] of [['late success', (request) => request.reply(NEW)], ['late failure', (request) => request.reject()]]) {
    await t.test(label, async () => {
      const ext = extension(saved(OLD));
      await ext.openPopup();
      await ext.connect('bob');
      assert.deepStrictEqual(ext.fetches.map((request) => request.url.split('/').pop()), ['asha', 'bob']);

      // Settle the old request while the new one is still pending, then after it.
      settleOld(ext.fetches[0]);
      await tick();
      assert.strictEqual(ext.error(), '');
      assert.deepStrictEqual(ext.store, { connectedUser: 'bob' });

      ext.fetches[1].reply(BOB);
      await tick();
      assert.deepStrictEqual(ext.store, saved(BOB));
      assert.deepStrictEqual(await ext.view(), { name: 'Bob', urls: urls(BOB) });
    });
  }

  await t.test('old response after the new one', async () => {
    const ext = extension(saved(OLD));
    await ext.openPopup();
    await ext.connect('bob');
    assert.strictEqual(ext.fetches.length, 2, 'both accounts were requested');

    ext.fetches[1].reply(BOB);
    await tick();
    ext.fetches[0].reply(NEW);
    await tick();
    assert.deepStrictEqual(ext.store, saved(BOB));
    assert.deepStrictEqual(await ext.view(), { name: 'Bob', urls: urls(BOB) });
  });
});

test('a failed first load shows the error message', async () => {
  const ext = extension({ connectedUser: 'asha' });
  await ext.openPopup();
  ext.fetches[0].status(500);
  await tick();
  assert.deepStrictEqual(ext.screen(), CONNECT);
  assert.strictEqual(ext.error(), 'Error connecting profile.');
});

test('a profile saved for another account is never shown, even if the request fails', async () => {
  // v1.0 left this behind after switching from asha to bob.
  const ext = extension({ ...saved(OLD), connectedUser: 'bob' });
  await ext.openPopup();
  assert.strictEqual(ext.screen().ready, false);
  assert.deepStrictEqual(ext.store, { connectedUser: 'bob' });
  assert.strictEqual(ext.fetches[0].url.split('/').pop(), 'bob');

  ext.fetches[0].reject();
  await tick();
  assert.deepStrictEqual(ext.screen(), CONNECT);
  assert.strictEqual(ext.error(), 'Error connecting profile.');
});

test('a renamed account stays connected under its new username', async () => {
  const RENAMED = profile('asha-new', 'Asha New', urls(NEW));
  const ext = extension(saved(OLD));
  await ext.openPopup();
  ext.fetches[0].reply(RENAMED);
  await tick();
  assert.deepStrictEqual(ext.store, saved(RENAMED));

  // The next open uses the new username and still has the saved copy if it fails.
  await ext.openPopup();
  const request = ext.fetches.at(-1);
  assert.strictEqual(request.url.split('/').pop(), 'asha-new');
  request.reject();
  await tick();
  assert.deepStrictEqual(ext.screen(), READY);
  assert.deepStrictEqual(ext.store, saved(RENAMED));
});

test('approving the same account again refreshes an open popup', async () => {
  const ext = extension(saved(OLD));
  await ext.openPopup();
  ext.fetches[0]?.reply(OLD);
  await tick();

  await ext.connect('asha');
  ext.fetches.at(-1)?.reply(NEW);
  await tick();
  assert.deepStrictEqual(ext.store, saved(NEW));
  assert.deepStrictEqual(await ext.view(), { name: 'Asha New', urls: urls(NEW) });
});

test('LINKID_CONNECT drops the saved profile and stores the new username', async () => {
  const ext = extension(saved(OLD));
  const reply = await ext.connect('bob');
  assert.deepStrictEqual(ext.store, { connectedUser: 'bob' });
  assert.deepStrictEqual(reply, { keptOpen: true, response: { success: true } });
});
