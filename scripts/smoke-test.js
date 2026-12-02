'use strict';

// Post-deployment smoke test used by every pipeline's deploy stage.
// Usage: node scripts/smoke-test.js <base-url> [expected-commit]
// Retries until the deployment answers, then checks health, version and a
// full create/delete round trip against the task API.

const baseUrl = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const expectedCommit = process.argv[3];
const attempts = Number(process.env.SMOKE_ATTEMPTS) || 30;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForHealthy() {
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetch(`${baseUrl}/health`);
      if (res.ok) return res.json();
    } catch {
      // Container is still starting.
    }
    console.log(`Waiting for ${baseUrl}/health (attempt ${i}/${attempts})`);
    await sleep(2000);
  }
  throw new Error(`${baseUrl} did not become healthy`);
}

function check(condition, message) {
  if (!condition) throw new Error(`Smoke test failed: ${message}`);
  console.log(`PASS ${message}`);
}

(async () => {
  const health = await waitForHealthy();
  check(health.status === 'ok', 'GET /health returns status ok');

  const version = await (await fetch(`${baseUrl}/api/version`)).json();
  console.log(`Deployed build: ${JSON.stringify(version)}`);
  if (expectedCommit) {
    check(
      expectedCommit.startsWith(version.commit) || version.commit.startsWith(expectedCommit),
      `deployed commit ${version.commit} matches ${expectedCommit}`,
    );
  }

  const page = await fetch(`${baseUrl}/`);
  check(page.ok && (await page.text()).includes('Lab 7'), 'GET / serves the frontend');

  const created = await fetch(`${baseUrl}/api/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'smoke test task' }),
  });
  check(created.status === 201, 'POST /api/tasks creates a task');
  const task = await created.json();

  const removed = await fetch(`${baseUrl}/api/tasks/${task.id}`, { method: 'DELETE' });
  check(removed.status === 204, 'DELETE /api/tasks/:id removes it');

  console.log(`Smoke test passed for ${baseUrl}`);
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
