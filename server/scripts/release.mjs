// Keeps the version, which is what pm2 shows, in line with the commits since the last release:
//   npm run release             sets the next version and commits it
//   npm run release -- 2.0.0    or the one you want, `major`, `minor` and `patch` work as well
//   --check                     only warns when there is something to release, on every build
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const git = (...args) =>
  execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

/** Which part of the version a commit changes. The others, like `docs`, don't change the server. */
const PARTS = { feat: 'minor', fix: 'patch', perf: 'patch', refactor: 'patch', build: 'patch' };
const ORDER = ['major', 'minor', 'patch'];

const partOf = (message) => {
  const [, type, breaking] = /^(\w+)(?:\([^)]*\))?(!)?:/.exec(message) ?? [];
  if (breaking || /^BREAKING[ -]CHANGE:/m.test(message)) return 'major';
  return PARTS[type];
};

const nextVersion = (version, part) => {
  const numbers = version.split('.').map(Number);
  const index = ORDER.indexOf(part);
  return numbers.map((n, i) => (i < index ? n : i === index ? n + 1 : 0)).join('.');
};

/** The version that somebody asked for. */
const chosenVersion = (version, choice) => {
  if (ORDER.includes(choice)) return nextVersion(version, choice);
  if (!/^(0|[1-9]\d*)(\.(0|[1-9]\d*)){2}$/.test(choice))
    throw new Error(`"${choice}" has to be like 2.0.0, or one of ${ORDER.join(', ')}.`);
  const [from, to] = [version, choice].map((version) => version.split('.').map(Number));
  const changed = to.findIndex((n, i) => n !== from[i]);
  if (changed < 0 || to[changed] < from[changed])
    throw new Error(`${choice} has to be higher than ${version}.`);
  return choice;
};

const findRelease = () => {
  const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  // Not with `--grep`, which also finds commits that only mention a release below their subject
  const [, last] = /^(\w+) chore\(server\): release v/m.exec(git('log', '--format=%H %s')) ?? [];
  if (!last) throw new Error('There is no earlier release to compare with.');
  const range = `${last}..HEAD`;
  const commits = git('log', '--format=%B%x00', range, '--', '.', ':!test')
    .split('\0')
    .map((message) => message.trim())
    .filter(partOf);
  const part = ORDER.find((part) => commits.some((message) => partOf(message) === part));
  return { version, commits, next: part && nextVersion(version, part) };
};

if (process.argv.includes('--check')) {
  try {
    const { version, commits, next } = findRelease();
    if (next)
      console.warn(
        `\nThis is newer than v${version}, which pm2 will show: ${commits.length} commit(s) since. ` +
          `Use \`npm run release\` for v${next}.\n`
      );
  } catch {
    // Without git, like in a container, there is nothing to compare with
  }
} else {
  const { version, commits, next: following } = findRelease();
  const choice = process.argv[2];
  let next = following;
  try {
    if (choice) next = chosenVersion(version, choice);
  } catch ({ message }) {
    console.error(message);
    process.exit(1);
  }
  if (!next) {
    console.log(`Nothing to release since v${version}.`);
  } else if (git('status', '--porcelain', '--', '.').trim()) {
    console.error('Commit or stash the changes to the server first.');
    process.exitCode = 1;
  } else {
    const options = { cwd: root, stdio: 'inherit' };
    const flags = ['--no-git-tag-version', '--ignore-scripts'];
    execFileSync('npm', ['version', next, ...flags], options);
    const message = `chore(server): release v${next}`;
    git('commit', '-m', message, '--', 'package.json', 'package-lock.json');
    console.log(`${message}, with ${commits.length} commit(s) since v${version}`);
  }
}
