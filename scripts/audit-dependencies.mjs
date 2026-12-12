import { spawnSync } from 'node:child_process';

const audit = spawnSync('npm', ['audit', '--json'], { encoding: 'utf8' });
if (audit.error) throw audit.error;

let report;
try {
  report = JSON.parse(audit.stdout);
} catch {
  throw new Error(`npm audit did not return JSON.${audit.stderr ? `\n${audit.stderr.trim()}` : ''}`);
}
if (report.error || !report.metadata || !report.vulnerabilities) {
  throw new Error(`npm audit could not produce a complete report: ${report.error?.summary || audit.stderr || 'missing audit data'}`);
}

const monitored = ['jspdf', 'xlsx'];
const failures = monitored.flatMap(name => {
  const vulnerability = report.vulnerabilities[name];
  if (!vulnerability) return [];
  return [`${name}: ${vulnerability.severity} advisory affecting ${vulnerability.range}`];
});
if (failures.length) throw new Error(`Monitored dependency advisories found:\n${failures.join('\n')}`);

const unrelated = Object.entries(report.vulnerabilities);
if (unrelated.length) {
  console.warn(`npm audit found ${unrelated.length} advisory-affected package(s) outside the monitored PDF/spreadsheet dependencies:`);
  unrelated.forEach(([name, vulnerability]) => console.warn(`- ${name}: ${vulnerability.severity} advisory affecting ${vulnerability.range}`));
} else {
  console.log('No advisories found in the dependency tree.');
}
