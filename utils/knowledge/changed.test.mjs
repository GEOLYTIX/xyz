import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  changedFiles,
  commitConcepts,
  conceptLinks,
  diffLines,
  freshness,
  hunksBumpOnly,
  lostCoverage,
  malformedReport,
  mergeBase,
  parseArgs,
  releaseVersion,
  versionBumpOnly,
} from './changed.mjs';

const roots = [];

afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

function write(root, files) {
  for (const [path, content] of Object.entries(files)) {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

function fixture(files) {
  const root = mkdtempSync(join(tmpdir(), 'xyz-changed-'));
  roots.push(root);
  write(root, files);
  return root;
}

const BUNDLE = {
  'knowledge/index.md': '# Index',
  'knowledge/a.md':
    '---\ntype: Guide\nresource: ../apps/a.js\nsources:\n  - resource: ../apps/a.test.js\n  - resource: https://example.com/a\n---\n',
  'knowledge/dir/b.md':
    '---\ntype: Guide\nresource: /../apps/b\nsources:\n  - resource: ../../apps/a.js\n---\n',
  'knowledge/broken.md': '---\ntype: [\n---\n',
};

describe('knowledge freshness:', () => {
  it('collects the local resource and sources of each concept', () => {
    expect(conceptLinks(fixture(BUNDLE))).toEqual([
      {
        concept: 'knowledge/a.md',
        resource: 'apps/a.js',
        sources: ['apps/a.test.js'],
      },
      {
        concept: 'knowledge/dir/b.md',
        resource: 'apps/b',
        sources: ['apps/a.js'],
      },
    ]);
  });

  it('fails on a changed resource and warns on changed sources', () => {
    const concepts = conceptLinks(fixture(BUNDLE));
    expect(
      freshness(concepts, ['apps/a.js', 'apps/a.test.js', 'apps/b/c.js']),
    ).toEqual({
      errors: [
        'apps/a.js changed; review knowledge/a.md, which describes it',
        'apps/b/c.js changed; review knowledge/dir/b.md, which describes it',
      ],
      warnings: [
        'apps/a.test.js changed; knowledge/a.md cites it in sources',
        'apps/a.js changed; knowledge/dir/b.md cites it in sources',
      ],
    });
  });

  it('passes when the concept changed with its modules', () => {
    const concepts = conceptLinks(fixture(BUNDLE));
    expect(
      freshness(concepts, [
        'apps/a.js',
        'knowledge/a.md',
        'apps/bc.js',
        'knowledge/dir/b.md',
      ]),
    ).toEqual({ errors: [], warnings: [] });
  });

  it('does not match a resource directory by a path prefix', () => {
    const concepts = conceptLinks(fixture(BUNDLE));
    expect(freshness(concepts, ['apps/bc.js'])).toEqual({
      errors: [],
      warnings: [],
    });
  });

  it('reports concepts whose frontmatter does not parse', () => {
    const malformed = [];
    const root = fixture({
      ...BUNDLE,
      'knowledge/empty.md': '# No frontmatter',
    });
    conceptLinks(root, undefined, malformed);
    expect(malformed).toEqual([
      { concept: 'knowledge/broken.md', error: expect.any(String) },
      { concept: 'knowledge/empty.md', error: 'Concept has no frontmatter' },
    ]);
    expect(malformedReport(malformed.slice(1), 'on the branch')).toEqual([
      'knowledge/empty.md is malformed on the branch, so the modules it links were not compared: Concept has no frontmatter',
    ]);
  });

  it('reads the changes since the merge base with the base', () => {
    const root = fixture({ 'apps/a.js': '1' });
    const git = (...args) =>
      execFileSync('git', args, { cwd: root, encoding: 'utf8' });
    git('init', '-q', '-b', 'base');
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'add', '.');
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'a');
    git('checkout', '-qb', 'branch');
    write(root, { 'apps/b.js': '1' });
    git('add', '.');
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'b');
    git('checkout', '-q', 'base');
    write(root, { 'apps/a.js': '2' });
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qam', 'c');
    git('checkout', '-q', 'branch');
    expect(changedFiles(root, 'base')).toEqual(['apps/b.js']);
  });

  it('leaves out files whose only change is the release version bump', () => {
    const root = fixture({
      'package.json': '{\n  "name": "xyz",\n  "version": "v5.1.0"\n}\n',
      'README.md': '**v5.1.0**\n\nText\n',
      'apps/mapp/package.json':
        '{\n  "version": "5.1.0",\n  "dependencies": {\n    "ol": "^10.8.0"\n  }\n}\n',
      'apps/mapp/lib/mapp.mjs': "const mapp = {\n  version: '5.1.0',\n};\n",
      'apps/a.js': 'const a = 1;\n',
    });
    const git = (...args) =>
      execFileSync('git', args, { cwd: root, encoding: 'utf8' });
    git('init', '-q', '-b', 'base');
    // A user config without the a/ and b/ diff prefixes must not change the result.
    git('config', 'diff.noprefix', 'true');
    git('add', '.');
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'a');
    git('checkout', '-qb', 'branch');
    write(root, {
      'package.json': '{\n  "name": "xyz",\n  "version": "v5.1.1"\n}\n',
      'README.md': '**v5.1.1**\n\nText\n',
      // The version bump and a dependency change in the same file count.
      'apps/mapp/package.json':
        '{\n  "version": "5.1.1",\n  "dependencies": {\n    "ol": "^10.9.0"\n  }\n}\n',
      // The version bump and another change in the same line count.
      'apps/mapp/lib/mapp.mjs':
        "const mapp = {\n  version: '5.1.1', a: 1,\n};\n",
      'apps/a.js': 'const a = 2;\n',
    });
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qam', 'b');
    expect(releaseVersion(root, 'base')).toBe('5.1.0');
    expect(releaseVersion(root, 'HEAD')).toBe('5.1.1');
    expect(changedFiles(root, 'base')).toEqual([
      'apps/a.js',
      'apps/mapp/lib/mapp.mjs',
      'apps/mapp/package.json',
    ]);
  });

  it('counts every changed file when the release version is unchanged', () => {
    const root = fixture({
      'package.json': '{\n  "version": "v5.1.0"\n}\n',
      'README.md': '**v5.1.0**\n',
    });
    const git = (...args) =>
      execFileSync('git', args, { cwd: root, encoding: 'utf8' });
    git('init', '-q', '-b', 'base');
    git('add', '.');
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'a');
    git('checkout', '-qb', 'branch');
    write(root, { 'README.md': '**v5.1.1**\n' });
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qam', 'b');
    expect(changedFiles(root, 'base')).toEqual(['README.md']);
  });

  it('detects a diff which only bumps the release version', () => {
    expect(
      versionBumpOnly(
        ['  "version": "v5.1.0",'],
        ['  "version": "v5.1.1",'],
        '5.1.0',
        '5.1.1',
      ),
    ).toBe(true);
    // A longer version which contains the release version is not replaced.
    expect(
      versionBumpOnly(
        ['"ol": "^15.1.0"'],
        ['"ol": "^15.1.1"'],
        '5.1.0',
        '5.1.1',
      ),
    ).toBe(false);
    expect(
      versionBumpOnly(['"5.1.0-rc.1"'], ['"5.1.1-rc.1"'], '5.1.0', '5.1.1'),
    ).toBe(false);
    expect(
      versionBumpOnly(
        ['"5.1.0+build.1"'],
        ['"5.1.1+build.1"'],
        '5.1.0',
        '5.1.1',
      ),
    ).toBe(false);
    // An added or removed line, an unchanged line, or no change count.
    expect(versionBumpOnly(['5.1.0'], ['5.1.1', 'a'], '5.1.0', '5.1.1')).toBe(
      false,
    );
    expect(versionBumpOnly(['a'], ['a'], '5.1.0', '5.1.1')).toBe(false);
    expect(versionBumpOnly([], [], '5.1.0', '5.1.1')).toBe(false);
    expect(versionBumpOnly(['5.1.0'], ['5.1.0'], '5.1.0', '5.1.0')).toBe(false);
  });

  it('pairs the version lines within each hunk', () => {
    const bump = { removed: ["  v: '5.1.0',"], added: ["  v: '5.1.1',"] };
    expect(hunksBumpOnly([bump, bump], '5.1.0', '5.1.1')).toBe(true);
    // A line removed in one hunk and added, bumped, in another has moved.
    expect(
      hunksBumpOnly(
        [
          { removed: ["  v: '5.1.0',"], added: [] },
          { removed: [], added: ["  v: '5.1.1',"] },
        ],
        '5.1.0',
        '5.1.1',
      ),
    ).toBe(false);
    expect(hunksBumpOnly([], '5.1.0', '5.1.1')).toBe(false);
  });

  it('collects the removed and added lines of each file of a diff', () => {
    const diff = [
      'diff --git a/a.md b/a.md',
      'index 1..2 100644',
      '--- a/a.md',
      '+++ b/a.md',
      '@@ -1 +1 @@',
      '--- removed list item',
      '+++ added list item',
      'diff --git a/dir/b c.js b/dir/b c.js',
      '--- a/dir/b c.js',
      '+++ b/dir/b c.js',
      '@@ -2,0 +3 @@',
      '+x',
      '@@ -5 +5,0 @@',
      '-y',
    ].join('\n');
    expect(diffLines(diff)).toEqual(
      new Map([
        [
          'a.md',
          [
            {
              removed: ['-- removed list item'],
              added: ['++ added list item'],
            },
          ],
        ],
        [
          'dir/b c.js',
          [
            { removed: [], added: ['x'] },
            { removed: ['y'], added: [] },
          ],
        ],
      ]),
    );
  });

  it('fails on a module which lost its concept and still exists', () => {
    const before = [
      { concept: 'knowledge/a.md', resource: 'apps/a.js', sources: [] },
      { concept: 'knowledge/b.md', resource: 'apps/b/c.js', sources: [] },
      { concept: 'knowledge/d.md', resource: 'apps/d.js', sources: [] },
      { concept: 'knowledge/e.md', resource: 'apps/e.js', sources: [] },
    ];
    // a.md was deleted, b.md's resource widened to the directory, d.md moved
    // to x.md, and apps/e.js was deleted with its concept.
    const after = [
      { concept: 'knowledge/b.md', resource: 'apps/b', sources: [] },
      { concept: 'knowledge/x.md', resource: 'apps/d.js', sources: [] },
    ];
    const exists = (path) => path !== 'apps/e.js';
    expect(lostCoverage(before, after, [], exists)).toEqual({
      errors: [
        'apps/a.js lost its concept; knowledge/a.md described it at the merge base and no concept describes it now',
      ],
      warnings: [],
    });
  });

  it('warns on a changed module which lost its citation', () => {
    const before = [
      {
        concept: 'knowledge/a.md',
        resource: undefined,
        sources: ['apps/a.test.js', 'apps/b.test.js', 'apps/c.test.js'],
      },
    ];
    const after = [
      { concept: 'knowledge/x.md', resource: 'apps/c.test.js', sources: [] },
    ];
    expect(
      lostCoverage(
        before,
        after,
        ['apps/a.test.js', 'apps/c.test.js'],
        () => true,
      ),
    ).toEqual({
      errors: [],
      warnings: [
        'apps/a.test.js changed and lost its citation; knowledge/a.md cited it at the merge base and no concept cites it now',
      ],
    });
  });

  it('reads the concepts of the merge base', () => {
    const root = fixture({
      ...BUNDLE,
      'knowledge/c.md': '---\ntype: Guide\nresource: ../apps/c.js\n---\n',
      'knowledge/ü.md': '---\ntitle: Grüße\nresource: ../apps/ü.js\n---\n',
      'apps/a.js': '1',
      'apps/c.js': '1',
    });
    const git = (...args) =>
      execFileSync('git', args, { cwd: root, encoding: 'utf8' });
    const commit = (message) =>
      git(
        '-c',
        'user.name=t',
        '-c',
        'user.email=t@t',
        'commit',
        '-qm',
        message,
      );
    git('init', '-q', '-b', 'base');
    git('add', '.');
    commit('a');
    git('checkout', '-qb', 'branch');
    // The branch deletes c.md and changes the module it described.
    rmSync(join(root, 'knowledge/c.md'));
    write(root, { 'apps/c.js': '2' });
    git('add', '-A');
    commit('b');

    const before = conceptLinks(
      root,
      commitConcepts(root, mergeBase(root, 'base')),
    );
    expect(before.map(({ concept, resource }) => [concept, resource])).toEqual([
      ['knowledge/a.md', 'apps/a.js'],
      ['knowledge/c.md', 'apps/c.js'],
      ['knowledge/dir/b.md', 'apps/b'],
      ['knowledge/ü.md', 'apps/ü.js'],
    ]);

    const after = conceptLinks(root);
    const changed = changedFiles(root, 'base');
    expect(freshness(after, changed).errors).toEqual([]);
    expect(
      lostCoverage(before, after, changed, (path) =>
        existsSync(join(root, path)),
      ).errors,
    ).toEqual([
      'apps/c.js lost its concept; knowledge/c.md described it at the merge base and no concept describes it now',
    ]);
  });

  it('parses the base and warn-only options', () => {
    expect(parseArgs([])).toEqual({ base: 'origin/minor', warnOnly: false });
    expect(parseArgs(['--base', 'origin/patch', '--warn-only'])).toEqual({
      base: 'origin/patch',
      warnOnly: true,
    });
    expect(() => parseArgs(['--bse'])).toThrow(/Unknown argument/);
  });
});
