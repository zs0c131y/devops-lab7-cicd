'use strict';

const fs = require('node:fs');
const path = require('node:path');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const PACKAGE_VERSION = require('../package.json').version;

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

/**
 * Build metadata comes from environment variables that the CI/CD pipelines
 * pass in as Docker build arguments, so every running container can report
 * exactly which commit and pipeline run produced it.
 */
function buildInfo(env = process.env) {
  return {
    app: 'lab7-cicd',
    version: env.APP_VERSION || PACKAGE_VERSION,
    commit: env.GIT_COMMIT || 'local',
    build: env.BUILD_NUMBER || 'dev',
    pipeline: env.PIPELINE || 'local',
    environment: env.DEPLOY_ENV || 'development',
    builtAt: env.BUILD_TIME || null,
  };
}

function createTaskStore() {
  let nextId = 1;
  const tasks = new Map();

  return {
    list() {
      return [...tasks.values()];
    },
    get(id) {
      return tasks.get(id);
    },
    add(title) {
      const task = { id: nextId++, title, done: false, createdAt: new Date().toISOString() };
      tasks.set(task.id, task);
      return task;
    },
    toggle(id) {
      const task = tasks.get(id);
      if (!task) return undefined;
      task.done = !task.done;
      return task;
    },
    remove(id) {
      return tasks.delete(id);
    },
  };
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': CONTENT_TYPES['.json'],
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

function readJsonBody(req, limit = 10_000) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > limit) {
        reject(Object.assign(new Error('Request body too large'), { status: 413 }));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('Body must be valid JSON'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(res, pathname) {
  const relative = pathname === '/' ? 'index.html' : pathname.slice(1);
  const filePath = path.normalize(path.join(PUBLIC_DIR, relative));
  if (!filePath.startsWith(PUBLIC_DIR + path.sep)) {
    return sendJson(res, 403, { error: 'Forbidden' });
  }
  fs.readFile(filePath, (err, data) => {
    if (err) return sendJson(res, 404, { error: 'Not found' });
    res.writeHead(200, {
      'Content-Type': CONTENT_TYPES[path.extname(filePath)] || 'application/octet-stream',
    });
    res.end(data);
  });
}

function createApp({ env = process.env, store = createTaskStore() } = {}) {
  const startedAt = Date.now();

  return async function handler(req, res) {
    const { pathname, searchParams } = new URL(req.url, 'http://localhost');
    const taskMatch = pathname.match(/^\/api\/tasks\/(\d+)$/);

    try {
      if (req.method === 'GET' && pathname === '/health') {
        return sendJson(res, 200, {
          status: 'ok',
          uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
        });
      }

      if (req.method === 'GET' && (pathname === '/api/version' || pathname === '/version.json')) {
        return sendJson(res, 200, buildInfo(env));
      }

      if (pathname === '/api/tasks') {
        if (req.method === 'GET') {
          // Optional ?done=true|false filter.
          const done = searchParams.get('done');
          const tasks = store.list();
          if (done === 'true' || done === 'false') {
            return sendJson(res, 200, tasks.filter((t) => t.done === (done === 'true')));
          }
          return sendJson(res, 200, tasks);
        }
        if (req.method === 'POST') {
          const body = await readJsonBody(req);
          const title = typeof body.title === 'string' ? body.title.trim() : '';
          if (!title) return sendJson(res, 400, { error: 'title is required' });
          if (title.length > 200) return sendJson(res, 400, { error: 'title is too long' });
          return sendJson(res, 201, store.add(title));
        }
        return sendJson(res, 405, { error: 'Method not allowed' });
      }

      if (taskMatch) {
        const id = Number(taskMatch[1]);
        if (req.method === 'GET') {
          const task = store.get(id);
          return task ? sendJson(res, 200, task) : sendJson(res, 404, { error: 'Task not found' });
        }
        if (req.method === 'PATCH') {
          const task = store.toggle(id);
          return task ? sendJson(res, 200, task) : sendJson(res, 404, { error: 'Task not found' });
        }
        if (req.method === 'DELETE') {
          if (!store.remove(id)) return sendJson(res, 404, { error: 'Task not found' });
          res.writeHead(204);
          return res.end();
        }
        return sendJson(res, 405, { error: 'Method not allowed' });
      }

      if (req.method === 'GET') return serveStatic(res, pathname);
      return sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      return sendJson(res, err.status || 500, { error: err.message || 'Internal error' });
    }
  };
}

module.exports = { createApp, createTaskStore, buildInfo };
