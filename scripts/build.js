'use strict';

// Build stage: produce a versioned, deployable static bundle in dist/.
// The pipelines archive dist/ as a build artifact, and GitHub Actions deploys
// it to GitHub Pages as the production static site.

const fs = require('node:fs');
const path = require('node:path');
const { buildInfo } = require('../src/app');

const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');

fs.rmSync(dist, { recursive: true, force: true });
fs.cpSync(path.join(root, 'public'), dist, { recursive: true });

const info = buildInfo({
  ...process.env,
  BUILD_TIME: process.env.BUILD_TIME || new Date().toISOString(),
  DEPLOY_ENV: process.env.DEPLOY_ENV || 'static',
});
fs.writeFileSync(path.join(dist, 'version.json'), JSON.stringify(info, null, 2) + '\n');

const files = fs.readdirSync(dist);
console.log(`Built ${files.length} files into dist/: ${files.join(', ')}`);
console.log(JSON.stringify(info));
