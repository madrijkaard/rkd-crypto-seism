import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Spec 0096: o cabeçalho fixo (thead th) deve ficar acima do recipiente da coluna
// "Variação Zona" (.extreme-reservoir) ao rolar a tabela, e abaixo de tooltips e modais.

const root = path.resolve(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'static', 'styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

type Rule = { selectors: string[]; body: string };

/** Regras CSS mais internas (inclusive dentro de @media). */
function rules(source: string): Rule[] {
  const out: Rule[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) {
    out.push({ selectors: m[1].split(',').map((s) => s.trim().replace(/\s+/g, ' ')), body: m[2] });
  }
  return out;
}

function declarations(body: string, prop: string): string[] {
  const re = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, 'gi');
  return [...body.matchAll(re)].map((m) => m[1].trim());
}

const all = rules(css);

/** Último valor declarado da propriedade em regras cujo seletor é exatamente um dos informados. */
function lastValue(selectors: string[], prop: string): string | undefined {
  let value: string | undefined;
  for (const r of all) {
    if (!r.selectors.some((s) => selectors.includes(s))) continue;
    const vals = declarations(r.body, prop);
    if (vals.length) value = vals[vals.length - 1];
  }
  return value;
}

function zIndexOf(selectors: string[]): number | undefined {
  const v = lastValue(selectors, 'z-index');
  if (v === undefined || v === 'auto') return undefined;
  return Number(v);
}

/** Todos os z-index declarados em qualquer regra cujo seletor mencione a classe (inclui :hover, modificadores etc.). */
function zIndexesMentioning(className: string): number[] {
  const token = new RegExp(`\\.${className.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`);
  const out: number[] = [];
  for (const r of all) {
    if (!r.selectors.some((s) => token.test(s))) continue;
    for (const v of declarations(r.body, 'z-index')) if (v !== 'auto') out.push(Number(v));
  }
  return out;
}

describe('spec 0096: empilhamento do cabeçalho fixo acima do reservatório de Variação Zona', () => {
  it('thead th mantém position: sticky, top: 0 e z-index inteiro positivo (>= 1)', () => {
    expect(lastValue(['thead th'], 'position')).toBe('sticky');
    expect(lastValue(['thead th'], 'top')).toBe('0');
    const z = lastValue(['thead th'], 'z-index');
    expect(z).toBeDefined();
    expect(z).toMatch(/^\d+$/);
    expect(Number(z)).toBeGreaterThanOrEqual(1);
  });

  it('thead th fica abaixo de .tooltip e de .reservoir-backdrop', () => {
    const head = zIndexOf(['thead th']);
    const tooltip = zIndexOf(['.tooltip']);
    const backdrop = zIndexOf(['.reservoir-backdrop']);
    expect(head).toBeDefined();
    expect(tooltip).toBeDefined();
    expect(backdrop).toBeDefined();
    expect(head!).toBeLessThan(tooltip!);
    expect(head!).toBeLessThan(backdrop!);
  });

  it.each(['extreme-reservoir', 'extreme-reservoir-chamber', 'extreme-reservoir-water', 'extreme-reservoir-cell'])(
    '.%s não declara z-index maior ou igual ao de thead th',
    (cls) => {
      const head = zIndexOf(['thead th'])!;
      expect(head).toBeGreaterThanOrEqual(1);
      for (const z of zIndexesMentioning(cls)) {
        expect(z).toBeLessThan(head);
      }
    },
  );
});
