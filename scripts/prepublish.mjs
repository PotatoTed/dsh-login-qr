#!/usr/bin/env node
/**
 * Publish preflight for the dsh-login-qr bundle.
 *
 *   node scripts/prepublish.mjs           # block on real problems, warn on recommended-but-missing
 *   node scripts/prepublish.mjs --strict  # also fail on warnings (what a release pipeline should use)
 *
 * It never prints file contents, so a leaked credential cannot be echoed
 * back out by the check that is supposed to catch it.
 */
import { readFile, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const strict = process.argv.includes('--strict');
const fails = [];
const warns = [];

const fail = (m) => fails.push(m);
const warn = (m) => warns.push(m);

async function readJson(rel) {
  try {
    return JSON.parse(await readFile(join(ROOT, rel), 'utf8'));
  } catch (err) {
    fail(`${rel}: cannot read or parse JSON (${err.message})`);
    return null;
  }
}

async function exists(rel) {
  try {
    await stat(join(ROOT, rel));
    return true;
  } catch {
    return false;
  }
}

/* ---------------------------------------------------------------- package.json */

const pkg = await readJson('package.json');
if (pkg) {
  if (pkg.private === true) fail('package.json: "private": true blocks npm publish — set it to false to release');
  if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(pkg.version ?? '')) fail('package.json: version is not semver');
  if (typeof pkg.name !== 'string' || pkg.name.trim() === '') fail('package.json: missing name');

  // Publish-relevant metadata. A catalog entry cannot be built without some of these.
  if (!pkg.license) warn('package.json: no "license" — registries and catalogs expect one (the vendored encoder is MIT)');
  if (!pkg.repository?.url) warn('package.json: no "repository.url" — dshfind only indexes packages that correspond to a GitHub repository');
  if (!pkg.homepage) warn('package.json: no "homepage"');
  if (!Array.isArray(pkg.keywords) || pkg.keywords.length === 0) warn('package.json: no "keywords"');
  if (!pkg.author) warn('package.json: no "author"');

  const dsh = pkg.dsh ?? {};
  if (dsh.bundle?.patch !== './cordis.patch.yml') fail('package.json: dsh.bundle.patch must be "./cordis.patch.yml"');
  if (dsh.client?.platform !== 'web') fail('package.json: dsh.client.platform must be "web"');
  for (const key of ['.', './client', './locale/*.json', './icon']) {
    if (!pkg.exports?.[key]) fail(`package.json: exports is missing "${key}"`);
  }
  if (!Array.isArray(pkg.files) || !pkg.files.includes('index.js')) fail('package.json: "files" must list the runtime files');

  if (Array.isArray(pkg.files)) {
    for (const needed of ['index.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'locale', 'docs']) {
      if (!pkg.files.some((entry) => entry === needed || entry.startsWith(`${needed.split('/')[0]}/`))) {
        warn(`package.json: "files" does not ship ${needed}`);
      }
    }
  }
}

/* --------------------------------------------------------------------- layout */

const REQUIRED = [
  'index.js',
  'client.js',
  'cordis.patch.yml',
  'icon.svg',
  'locale/en.json',
  'locale/zh.json',
  'docs/DETAIL.md',
  'README.md',
];
for (const rel of REQUIRED) {
  if (!(await exists(rel))) fail(`missing required file: ${rel}`);
}

/* ----------------------------------------------------------------------- icon */

if (await exists('icon.svg')) {
  const { size } = await stat(join(ROOT, 'icon.svg'));
  const text = await readFile(join(ROOT, 'icon.svg'), 'utf8');
  if (size > 256 * 1024) fail(`icon.svg: ${size} bytes exceeds the 256 KiB icon limit`);
  if (!text.trimStart().startsWith('<svg')) fail('icon.svg: does not start with <svg');
}

/* --------------------------------------------------------------------- locale */

for (const lang of ['en', 'zh']) {
  const doc = await readJson(`locale/${lang}.json`);
  if (!doc) continue;
  const meta = doc.meta ?? {};
  for (const key of ['title', 'description', 'detail']) {
    if (typeof meta[key] !== 'string' || meta[key].trim() === '') {
      fail(`locale/${lang}.json: meta.${key} is required and must be non-empty`);
    }
  }
}

/* ---------------------------------------------------------------- cordis patch */

if (await exists('cordis.patch.yml')) {
  const yml = await readFile(join(ROOT, 'cordis.patch.yml'), 'utf8');
  if (!/- insert:/.test(yml)) fail('cordis.patch.yml: expected an "- insert:" entry');
  const name = /name:\s*'([^']+)'/.exec(yml)?.[1] ?? /name:\s*"([^"]+)"/.exec(yml)?.[1];
  if (!name) fail('cordis.patch.yml: no row name found');
  else if (pkg?.name && name !== pkg.name) {
    fail(`cordis.patch.yml: row name "${name}" must equal package.json name "${pkg.name}"`);
  }
}

/* ------------------------------------------------------- credential-shaped text */

const SUSPECT = /(?:^|[?&])token=[A-Za-z0-9_-]{24,}/;
for (const rel of ['index.js', 'client.js', 'README.md', 'docs/DETAIL.md']) {
  if (!(await exists(rel))) continue;
  const text = await readFile(join(ROOT, rel), 'utf8');
  if (SUSPECT.test(text)) fail(`${rel}: contains something that looks like a real login token (not echoed here)`);
}

/* ------------------------------------------------------------------ syntax gate */

for (const rel of ['index.js', 'client.js']) {
  if (!(await exists(rel))) continue;
  try {
    execFileSync(process.execPath, ['--check', join(ROOT, rel)], { stdio: 'pipe' });
  } catch (err) {
    const first = String(err.stderr ?? '').split('\n').filter(Boolean).slice(0, 3).join(' | ');
    fail(`${rel}: syntax check failed${first ? ` — ${first}` : ''}`);
  }
}

/* ---------------------------------------------------------------------- report */

const label = strict ? 'strict' : 'default';
console.log(`[prepublish:${label}] ${pkg?.name ?? '?'}@${pkg?.version ?? '?'}`);
for (const w of warns) console.log(`  warn  ${w}`);
for (const f of fails) console.log(`  FAIL  ${f}`);

const blocked = fails.length > 0 || (strict && warns.length > 0);
if (blocked) {
  console.log(`\n${fails.length} blocking issue(s), ${warns.length} warning(s) — publish stopped.`);
  process.exit(1);
}
console.log(`\nOK — ${warns.length} warning(s), nothing blocking.`);
