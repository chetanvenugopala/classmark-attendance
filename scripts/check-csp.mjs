#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const policy = JSON.parse(fs.readFileSync(path.join(root, 'scripts/csp-policy.json'), 'utf8'));
const parts = new Map(policy.value.split(';').map(part => {
  const [name, ...sources] = part.trim().split(/\s+/);
  return [name, sources];
}));
const scripts = fs.readFileSync(path.join(root, 'www/index.html'), 'utf8');
const inlineScripts = [...scripts.matchAll(/<script\b(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script\s*>/gi)].map(match => match[1]);
const declaredScriptSources = parts.get('script-src') || [];
for (const script of inlineScripts) {
  const hash = `sha256-${crypto.createHash('sha256').update(script).digest('base64')}`;
  if (!declaredScriptSources.includes(`'${hash}'`)) failures.push(`Inline script is missing from script-src hashes: ${hash}`);
}
if (policy.header !== 'Content-Security-Policy-Report-Only') failures.push('CSP must remain report-only until violations are reviewed.');
if (declaredScriptSources.some(source => source === "'unsafe-inline'" || source === "'unsafe-eval'")) failures.push('script-src must not use unsafe-inline or unsafe-eval.');
if (!parts.has('default-src') || !parts.has('object-src') || !parts.has('base-uri')) failures.push('CSP is missing a required baseline directive.');

const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
const deployed = (vercel.headers || []).flatMap(rule => rule.headers || []).find(header => header.key.toLowerCase() === policy.header.toLowerCase());
if (!deployed || deployed.value !== policy.value) failures.push('vercel.json CSP header does not match scripts/csp-policy.json.');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
if (!server.includes('CSP_POLICY.header') || !server.includes('CSP_POLICY.value')) failures.push('Local server does not apply scripts/csp-policy.json.');

if (failures.length) {
  console.error('CSP policy check failed:');
  failures.forEach(failure => console.error(`- ${failure}`));
  process.exit(1);
}
console.log(`CSP policy check passed (${inlineScripts.length} inline scripts hashed; policy remains report-only).`);
