import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

type PackageJson = {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  pnpm?: { overrides?: Record<string, string> };
};

const pkg = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'),
) as PackageJson;

function numericVersion(value: string): [number, number, number] {
  const match = value.match(/(\d+)\.(\d+)\.(\d+)/);
  if (!match) throw new Error(`No semver found in ${value}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function expectAtLeast(value: string, floor: string) {
  const actual = numericVersion(value);
  const minimum = numericVersion(floor);
  expect(actual[0] * 1e6 + actual[1] * 1e3 + actual[2]).toBeGreaterThanOrEqual(
    minimum[0] * 1e6 + minimum[1] * 1e3 + minimum[2],
  );
}

describe('production dependency security floors', () => {
  it('keeps direct runtime packages above known advisory cutoffs', () => {
    expectAtLeast(pkg.dependencies?.['next'] ?? '', '16.4.1');
    expectAtLeast(pkg.dependencies?.['dompurify'] ?? '', '3.5.0');
    expectAtLeast(pkg.devDependencies?.['sharp'] ?? '', '0.35.4');
  });

  it('keeps security-sensitive transitive overrides patched', () => {
    const overrides = pkg.pnpm?.overrides ?? {};
    expectAtLeast(overrides['fast-uri'] ?? '', '3.1.9');
    expectAtLeast(overrides['browserslist'] ?? '', '4.28.7');
    expectAtLeast(overrides['baseline-browser-mapping'] ?? '', '2.11.0');
    expectAtLeast(overrides['qs'] ?? '', '6.16.1');
    expectAtLeast(overrides['glob@>=13 <14.0.9'] ?? '', '14.0.9');
    expectAtLeast(overrides['minimatch@>=7 <11.0.25'] ?? '', '11.0.25');
    expectAtLeast(overrides['cross-spawn@>=7 <7.1.2'] ?? '', '7.1.2');
    expectAtLeast(overrides['proxy-addr@>=2 <2.0.8'] ?? '', '2.0.8');
    expectAtLeast(overrides['handlebars'] ?? '', '4.7.10');
    expectAtLeast(overrides['hono'] ?? '', '4.13.16');
    expectAtLeast(overrides['gray-matter>js-yaml'] ?? '', '4.3.3');
    expectAtLeast(overrides['js-yaml@>=4 <4.3.3'] ?? '', '4.3.3');
    expectAtLeast(overrides['js-yaml@3.14.2'] ?? '', '3.15.3');
    expectAtLeast(overrides['js-yaml@3.15.1'] ?? '', '3.15.3');
  });

  it.each([
    ['js-yaml', 4, '4.3.3'],
    ['glob', 14, '14.0.9'],
    ['minimatch', 11, '11.0.25'],
  ] as const)('checks every resolved %s package in the patched major', (name, major, floor) => {
    const lock = fs.readFileSync(path.join(process.cwd(), 'pnpm-lock.yaml'), 'utf8');
    const versions = Array.from(
      lock.matchAll(/^ {2}(js-yaml|glob|minimatch)@(\d+\.\d+\.\d+):\s*$/gm),
      ([, pkgName, version]) => (pkgName === name ? version : undefined),
    ).filter((v): v is string => !!v && v.startsWith(`${major}.`));
    expect(versions.length).toBeGreaterThan(0);
    for (const version of new Set(versions)) expectAtLeast(version, floor);
  });

  it('uses patched and matching test and preview toolchains', () => {
    const dev = pkg.devDependencies ?? {};
    expectAtLeast(dev['vite'] ?? '', '6.4.6');
    expectAtLeast(dev['vitest'] ?? '', '4.1.12');
    expect(dev['@vitest/ui']).toBe(dev['vitest']);
    expect(dev['@vitest/coverage-v8']).toBe(dev['vitest']);
    expectAtLeast(dev['storybook'] ?? '', '10.6.11');
    for (const name of ['react', 'nextjs-vite', 'addon-docs', 'addon-links']) {
      expect(dev[`@storybook/${name}`]).toBe(dev['storybook']);
    }
  });
});
