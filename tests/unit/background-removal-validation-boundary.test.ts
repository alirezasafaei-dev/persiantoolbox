import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'));

describe('reviewed background-removal validation boundary', () => {
  it('requires typed pixels and rejects model configuration even with skipLibCheck enabled', () => {
    const filename = path.join(process.cwd(), 'tests/unit/background-removal-type-probe.ts');
    const text = `import type { clearPlainBackground } from '../../features/image-tools/utils/plain-background';
      type Input = Parameters<typeof clearPlainBackground>[0];
      type IsAny<T> = 0 extends (1 & T) ? true : false;
      const mustRemainTyped: IsAny<Input> = false;
      // @ts-expect-error A model or arbitrary configuration must never be accepted.
      const invalid: Input = { width:3, height:3, data:new Uint8ClampedArray(36), model: 'invalid-synthetic-model' };
      void mustRemainTyped; void invalid;`;
    const options: ts.CompilerOptions = {
      strict: true,
      skipLibCheck: true,
      noEmit: true,
      types: [],
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
    };
    const host = ts.createCompilerHost(options);
    const read = host.getSourceFile.bind(host);
    host.getSourceFile = (file, language, onError, createNew) =>
      path.resolve(file) === filename
        ? ts.createSourceFile(file, text, language, true)
        : read(file, language, onError, createNew);
    const program = ts.createProgram([filename], options, host);
    expect(
      ts
        .getPreEmitDiagnostics(program)
        .map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n')),
    ).toEqual([]);
  }, 30000);

  it('requires a new review before restoring a model dependency, override or patch', () => {
    const lock = fs.readFileSync('pnpm-lock.yaml', 'utf8');
    for (const text of [JSON.stringify(pkg), lock]) {
      expect(text).not.toContain('@imgly/background-removal');
      expect(text).not.toContain('onnxruntime-web');
    }
    expect(pkg.pnpm.overrides['zod@>=4 <4.6.6']).toBe('4.6.6');
    expect(
      fs.readdirSync('patches').filter((name) => name.toLowerCase().includes('imgly')),
    ).toEqual([]);
  });

  it('does not ship external model assets in place of the local algorithm', () => {
    const shipped: string[] = [];
    const visit = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) visit(file);
        else if (/(?:imgly|u2net|u²-net|onnxruntime|background.remov.*\.onnx)/iu.test(file))
          shipped.push(file);
      }
    };
    visit('public');
    expect(shipped).toEqual([]);
  });

  for (const [format, kind] of [
    ['mjs', ts.ModuleKind.ESNext],
    ['cjs', ts.ModuleKind.CommonJS],
  ] as const) {
    it(`keeps the ${format} pixel algorithm free from model and network runtimes`, () => {
      const src = fs.readFileSync('features/image-tools/utils/plain-background.ts', 'utf8');
      const code = ts.transpileModule(src, {
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: kind },
      }).outputText;
      expect(code).toContain('clearPlainBackground');
      expect(code).not.toMatch(
        /\b(?:import|require|fetch|XMLHttpRequest|Worker|WebSocket|Function|eval|WebAssembly|zod|validateConfig|ConfigSchema)\b/,
      );
      expect(code).not.toMatch(/(?:staticimgly|onnxruntime|https?:|\.onnx|\.wasm)/i);
    });
  }

  it('passes canvas pixels and a cancellation signal without user configuration', () => {
    const filename = 'components/features/image-tools/image-background-remover.tsx';
    const source = ts.createSourceFile(
      filename,
      fs.readFileSync(filename, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const calls: ts.CallExpression[] = [];
    function visit(node: ts.Node) {
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === 'clearPlainBackground'
      )
        calls.push(node);
      ts.forEachChild(node, visit);
    }
    visit(source);
    expect(calls).toHaveLength(1);
    const call = calls[0];
    if (!call) throw new Error('Reviewed local call is missing');
    expect(call.arguments.map((arg) => arg.getText(source))).toEqual(['pixels', 'signal']);
    expect(source.text).toMatch(/const pixels = \w+\.getImageData\(/);
    expect(source.text).not.toMatch(/\b(?:fetch|XMLHttpRequest|Worker|WebAssembly)\b/);
  });

  it('requires review when any production source imports the external package or fetches its assets', () => {
    const importers: string[] = [];
    function scan(dir: string) {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) scan(file);
        else if (
          /\.[cm]?[jt]sx?$/.test(file) &&
          /(?:@imgly\/background-removal|staticimgly\.com)/i.test(fs.readFileSync(file, 'utf8'))
        ) {
          importers.push(file.split(path.sep).join('/'));
        }
      }
    }
    for (const dir of ['app', 'components', 'features', 'lib', 'shared', 'hooks', 'workers', 'src'])
      scan(dir);
    expect(importers).toEqual([]);
  });
});
