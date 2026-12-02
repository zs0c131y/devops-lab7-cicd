'use strict';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createApp, createTaskStore, buildInfo } = require('../src/app');

let server;
let baseUrl;

before(async () => {
  server = http.createServer(
    createApp({
      env: { APP_VERSION: '9.9.9', GIT_COMMIT: 'abc1234', BUILD_NUMBER: '42', PIPELINE: 'test' },
    }),
  );
  await new Promise((resolve) => server.listen(0, resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

describe('health and version endpoints', () => {
  test('GET /health returns ok', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(typeof body.uptimeSeconds, 'number');
  });

  test('GET /api/version reports the build metadata', async () => {
    const res = await fetch(`${baseUrl}/api/version`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.version, '9.9.9');
    assert.equal(body.commit, 'abc1234');
    assert.equal(body.build, '42');
    assert.equal(body.pipeline, 'test');
  });

  test('buildInfo falls back to local defaults', () => {
    const info = buildInfo({});
    assert.equal(info.commit, 'local');
    assert.equal(info.environment, 'development');
  });
});

describe('task API', () => {
  test('creates, reads, toggles and deletes a task', async () => {
    const created = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Write the Jenkinsfile' }),
    });
    assert.equal(created.status, 201);
    const task = await created.json();
    assert.equal(task.title, 'Write the Jenkinsfile');
    assert.equal(task.done, false);

    const list = await (await fetch(`${baseUrl}/api/tasks`)).json();
    assert.ok(list.some((t) => t.id === task.id));

    const toggled = await fetch(`${baseUrl}/api/tasks/${task.id}`, { method: 'PATCH' });
    assert.equal((await toggled.json()).done, true);

    const deleted = await fetch(`${baseUrl}/api/tasks/${task.id}`, { method: 'DELETE' });
    assert.equal(deleted.status, 204);

    const missing = await fetch(`${baseUrl}/api/tasks/${task.id}`);
    assert.equal(missing.status, 404);
  });

  test('filters tasks by completion state', async () => {
    const post = (title) =>
      fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
      }).then((r) => r.json());
    const open = await post('open task');
    const finished = await post('finished task');
    await fetch(`${baseUrl}/api/tasks/${finished.id}`, { method: 'PATCH' });

    const done = await (await fetch(`${baseUrl}/api/tasks?done=true`)).json();
    const pending = await (await fetch(`${baseUrl}/api/tasks?done=false`)).json();
    assert.ok(done.some((t) => t.id === finished.id));
    assert.ok(!done.some((t) => t.id === open.id));
    assert.ok(pending.some((t) => t.id === open.id));
    assert.ok(pending.every((t) => t.done === false));
  });

  test('rejects a task without a title', async () => {
    const res = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '   ' }),
    });
    assert.equal(res.status, 400);
  });

  test('rejects invalid JSON', async () => {
    const res = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{not json',
    });
    assert.equal(res.status, 400);
  });

  test('task store assigns increasing ids', () => {
    const store = createTaskStore();
    const a = store.add('a');
    const b = store.add('b');
    assert.ok(b.id > a.id);
    assert.equal(store.list().length, 2);
  });
});

describe('static frontend', () => {
  test('GET / serves the HTML page', async () => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /text\/html/);
    assert.match(await res.text(), /Lab 7/);
  });

  test('blocks path traversal', async () => {
    const res = await fetch(`${baseUrl}/..%2fpackage.json`);
    assert.notEqual(res.status, 200);
  });

  test('unknown files return 404', async () => {
    const res = await fetch(`${baseUrl}/missing.txt`);
    assert.equal(res.status, 404);
  });
});
