import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as vm from 'node:vm';
import ts from 'typescript';
import {
  PROBABILITY_THRESHOLDS,
  cloneAppSettings,
  defaultAlarmBlock,
  defaultAppSettings,
  defaultSoundAlarmSettings,
  normalizeAppSettings,
  validateAppSettings,
  type AlarmSide,
} from '../app/shared/app-settings';
import { evaluateAlarmBlock, meetsThreshold, type AlarmValues } from '../app/shared/market-sound-alarm';
import { readAppSettings, saveAppSettings } from '../app/config/app-settings-store';

// Spec 0145: os campos de probabilidade oferecem somente os totais possíveis.
const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const renderer = read('app', 'renderer', 'renderer.ts');
const expected = [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80];
const sides: AlarmSide[] = ['buy', 'sell'];
const fields = ['upMin', 'downMin'] as const;

function rawWith(side: AlarmSide, field: 'upMin' | 'downMin', value: unknown, enabled = true): unknown {
  return { theme: 'dark-default', soundAlarm: { buy: {}, sell: {}, supportResistanceDiff: { enabled: false, min: 25 }, [side]: { probability: { enabled, [field]: value } } } };
}

const values = (up: number | undefined, down: number | undefined): AlarmValues => ({
  bullPct: 10, bearPct: 4, supportPct: 40, resistancePct: 10,
  level1: 2, level2: 3, level4: 5, level5: 6, accumulationAvailable: true,
  above: 5, below: 2, expectationAvailable: true,
  overbought: 4, oversold: 1, overboughtOversoldAvailable: true,
  probabilityUp: up, probabilityDown: down, weatherPct: 71,
});

function fn(name: string): string {
  const start = renderer.indexOf('function ' + name + '(');
  expect(start, name).toBeGreaterThan(-1);
  return renderer.slice(start, renderer.indexOf('\n}\n', start) + 3);
}

describe('spec 0145: valores possíveis nos campos de probabilidade', () => {
  it('oferece exatamente os totais possíveis de 10% a 80%', () => {
    expect([...PROBABILITY_THRESHOLDS]).toEqual(expected);
    let sums = new Set([0]);
    for (let i = 0; i < 4; i++) {
      sums = new Set([...sums].flatMap((s) => [0, 10, 15, 20].map((n) => s + n)));
    }
    expect([...sums].sort((a, b) => a - b)).toEqual([0, ...PROBABILITY_THRESHOLDS]);
  });

  it('usa 10% como padrão nos dois blocos, com a linha desmarcada', () => {
    for (const side of sides) {
      expect(defaultAlarmBlock(side).probability).toEqual({ enabled: false, upMin: 10, downMin: 10 });
    }
  });

  it('mantém ou arredonda para cima os valores antigos nos quatro campos, sem aviso', () => {
    const cases: [number, number][] = [
      [1, 10], [5, 10], [10, 10], [11, 15], [31, 35], [33, 35], [35, 35],
      [76, 80], [80, 80], [81, 80], [90, 80], [99, 80], [100, 80],
    ];
    for (const side of sides) for (const field of fields) for (const [saved, loaded] of cases) {
      const raw = rawWith(side, field, saved);
      const { settings, issues } = normalizeAppSettings(raw);
      expect(issues).toEqual([]);
      expect(settings.soundAlarm[side].probability[field]).toBe(loaded);
      expect(settings.soundAlarm[side].probability.enabled).toBe(true);
      expect(validateAppSettings(raw)?.soundAlarm[side].probability[field]).toBe(loaded);
    }
    for (let n = 1; n <= 100; n++) {
      const value = normalizeAppSettings(rawWith('buy', 'upMin', n)).settings.soundAlarm.buy.probability.upMin;
      expect(PROBABILITY_THRESHOLDS).toContain(value);
      if (n <= 80) {
        expect(value).toBeGreaterThanOrEqual(n);
        for (const total of [0, ...expected]) expect(total >= value).toBe(total >= n);
      } else expect(value).toBe(80);
    }
  });

  it('usa 10% para campos ausentes e inválidos, avisando somente nos inválidos', () => {
    for (const side of sides) for (const field of fields) {
      const missing = normalizeAppSettings({ soundAlarm: { [side]: { probability: { enabled: true } } } });
      expect(missing.settings.soundAlarm[side].probability[field]).toBe(10);
      expect(missing.issues).toEqual([]);
      for (const bad of [0, -1, 33.5, '33', null, 101, NaN]) {
        const raw = rawWith(side, field, bad);
        const result = normalizeAppSettings(raw);
        expect(result.settings.soundAlarm[side].probability[field]).toBe(10);
        expect(result.issues).toEqual(['soundAlarm.' + side + '.probability.' + field + ': valor inválido, usado o padrão']);
        expect(validateAppSettings(raw)).toBeUndefined();
      }
    }
  });

  it('carrega sem alterar o arquivo e grava os valores convertidos ao salvar', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seism-0145-'));
    try {
      const file = path.join(dir, 'app.config.json');
      const base = JSON.parse(read('config', 'app.config.json'));
      const legacy = defaultAppSettings();
      legacy.soundAlarm.buy.probability = { enabled: true, upMin: 1, downMin: 33 };
      legacy.soundAlarm.sell.probability = { enabled: false, upMin: 90, downMin: 100 };
      const before = JSON.stringify({ ...base, ...legacy }, null, 2) + '\n';
      fs.writeFileSync(file, before);

      const loaded = readAppSettings(file);
      expect(loaded.issues).toEqual([]);
      expect(fs.readFileSync(file, 'utf8')).toBe(before);
      expect(loaded.settings.soundAlarm.buy.probability).toEqual({ enabled: true, upMin: 10, downMin: 35 });
      expect(loaded.settings.soundAlarm.sell.probability).toEqual({ enabled: false, upMin: 80, downMin: 80 });

      const invalid: any = cloneAppSettings(loaded.settings);
      invalid.soundAlarm.buy.probability.upMin = 0;
      expect(() => saveAppSettings(file, invalid)).toThrow('Configurações inválidas.');
      expect(fs.readFileSync(file, 'utf8')).toBe(before);

      saveAppSettings(file, loaded.settings);
      const after = JSON.parse(fs.readFileSync(file, 'utf8'));
      expect(after.soundAlarm.buy.probability).toEqual({ enabled: true, upMin: 10, downMin: 35 });
      expect(after.soundAlarm.sell.probability).toEqual({ enabled: false, upMin: 80, downMin: 80 });
      for (const k of Object.keys(base)) {
        if (k !== 'theme' && k !== 'soundAlarm') expect(after[k]).toEqual(base[k]);
      }

      saveAppSettings(file, legacy);
      expect(JSON.parse(fs.readFileSync(file, 'utf8')).soundAlarm.sell.probability).toEqual({ enabled: false, upMin: 80, downMin: 80 });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('avalia sempre maior ou igual e não atende com probabilidade indisponível', () => {
    for (const side of sides) for (const min of expected) {
      const s = defaultSoundAlarmSettings();
      s.supportResistanceDiff.enabled = false;
      s[side].accumulation3.enabled = false;
      s[side].probability = { enabled: true, upMin: min, downMin: 10 };
      for (const total of [0, 10, 35, 75, 80]) {
        expect(evaluateAlarmBlock(side, s, values(total, 80))).toBe(total >= min);
      }
      expect(evaluateAlarmBlock(side, s, values(undefined, 80))).toBe(false);
      expect(evaluateAlarmBlock(side, s, values(80, undefined))).toBe(false);
      s[side].probability = { enabled: true, upMin: 10, downMin: min };
      for (const total of [0, 10, 35, 75, 80]) {
        expect(evaluateAlarmBlock(side, s, values(80, total))).toBe(total >= min);
      }
    }
  });

  it('cria os quatro seletores com a mesma lista e restaura o padrão pelo checkbox', () => {
    class Fake {
      children: unknown[] = [];
      value = '';
      textContent = '';
      options: Fake[] = [];
      listener?: () => void;
      constructor(public tag: string) {}
      append(...items: unknown[]) {
        this.children.push(...items);
        if (this.tag === 'select') this.options.push(...items as Fake[]);
      }
      addEventListener(_name: string, listener: () => void) { this.listener = listener; }
    }
    const draftSettings = defaultAppSettings();
    const ctx: any = {
      document: { createElement: (tag: string) => new Fake(tag), createTextNode: (text: string) => text },
      draftSettings,
      defaultAlarmBlock,
      PROBABILITY_THRESHOLDS,
      SIGNAL_ICONS: { bull: '', bear: '' },
      ACCUMULATION_ICON: '', EXPECTATION_RESERVOIR_ICON: '', LAYERS_ICON: '', BTC_PANORAMA_ICON: '',
      WEATHER_ICONS: ['', ''],
      radioGroup: () => undefined,
    };
    vm.createContext(ctx);
    const code = ['thresholdSelect', 'probabilitySelect', 'labeled', 'blockRows'].map(fn).join('\n');
    vm.runInContext(ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, ctx);

    draftSettings.soundAlarm.buy.probability.upMin = 35;
    for (const side of sides) {
      const rows = ctx.blockRows(side);
      const row = rows.find((r: any) => r.name === 'Probabilidade de Alta ou Baixa');
      const container = new Fake('div');
      row.fields(container);
      const selects = (container.children as Fake[]).map((label) => label.children[1] as Fake);
      expect(selects).toHaveLength(2);
      for (const select of selects) {
        expect(select.options.map((o) => Number(o.value))).toEqual(expected);
        expect(select.options.map((o) => o.textContent)).toEqual(expected.map((n) => n + '%'));
      }
      expect(selects.map((s) => s.value)).toEqual(side === 'buy' ? ['35', '10'] : ['10', '10']);
      selects[0].value = '80';
      selects[0].listener!();
      selects[1].value = '45';
      selects[1].listener!();
      expect(draftSettings.soundAlarm[side].probability).toEqual({ enabled: false, upMin: 80, downMin: 45 });
      row.reset();
      expect(draftSettings.soundAlarm[side].probability).toEqual({ enabled: false, upMin: 10, downMin: 10 });

      for (const name of ['Touro', 'Urso', 'Condição do Tempo']) {
        const other = new Fake('div');
        rows.find((r: any) => r.name === name).fields(other);
        const select = (other.children[0] as Fake).children[0] as Fake;
        expect(select.options).toHaveLength(100);
        expect(select.options[0].value).toBe('1');
        expect(select.options[99].value).toBe('100');
      }
    }
    expect(fn('blockRows')).toContain("labeled('Alta ', probabilitySelect(block.probability.upMin");
    expect(fn('blockRows')).toContain("labeled('Baixa ', probabilitySelect(block.probability.downMin");
  });

  it('mantém os demais limites de 1 a 100', () => {
    for (const n of [1, 33, 100]) {
      const s = defaultAppSettings();
      s.soundAlarm.supportResistanceDiff = { enabled: true, min: n };
      for (const side of sides) {
        s.soundAlarm[side].bull = { enabled: true, min: n };
        s.soundAlarm[side].bear = { enabled: true, min: n };
        s.soundAlarm[side].weather = { enabled: true, min: n };
      }
      expect(normalizeAppSettings(s)).toEqual({ settings: s, issues: [] });
    }
    expect(meetsThreshold(99, 100)).toBe(false);
    expect(meetsThreshold(100, 100)).toBe(true);
  });

  it('atualiza o README', () => {
    const lines = read('README.md').split('\n');
    const settings = lines.find((l) => l.startsWith('| Settings button and "Configurações" modal |')) ?? '';
    const alarm = lines.find((l) => l.startsWith('| Automatic bullish/bearish sound alarm |')) ?? '';
    expect(settings).toContain('Since spec 0145');
    expect(settings).toContain('10% to 80% in steps of 5%');
    expect(alarm).toContain('Since spec 0145');
    expect(alarm).toContain('probability thresholds always mean greater than or equal');
  });
});
