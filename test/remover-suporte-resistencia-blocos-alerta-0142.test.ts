import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  defaultAlarmBlock,
  defaultAppSettings,
  normalizeAppSettings,
} from '../app/shared/app-settings';
import { evaluateAlarmBlock, type AlarmValues } from '../app/shared/market-sound-alarm';
import { readAppSettings, saveAppSettings } from '../app/config/app-settings-store';

// Spec 0142: remove as linhas individuais de Suporte e Resistência dos blocos Compra e Venda.
const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const renderer = read('app', 'renderer', 'renderer.ts');
const readme = read('README.md');

const legacy = () => ({
  theme: 'dark-default',
  soundAlarm: {
    supportResistanceDiff: { enabled: true, min: 25 },
    buy: {
      bull: { enabled: false, min: 1 },
      support: { enabled: true, min: 90 },
      resistance: { enabled: true, min: 'x' },
      accumulation3: { enabled: true, level5VsLevel1: 'level5>level1', level4VsLevel2: 'level4>level2' },
    },
    sell: {
      support: { enabled: true, min: 50 },
      resistance: 'inválido',
    },
  },
});

const values = (supportPct: number, resistancePct: number): AlarmValues => ({
  bullPct: 10, bearPct: 4, supportPct, resistancePct,
  level1: 2, level2: 3, level4: 5, level5: 6, accumulationAvailable: true,
  above: 5, below: 2, expectationAvailable: true,
  overbought: 4, oversold: 1, overboughtOversoldAvailable: true,
  probabilityUp: 35, probabilityDown: 0, weatherPct: 71,
});

describe('spec 0142: remoção de Suporte e Resistência dos blocos', () => {
  it('mantém 7 linhas em cada bloco e a linha compartilhada', () => {
    const start = renderer.indexOf('function blockRows');
    const body = renderer.slice(start, renderer.indexOf('\n}\n', start));
    const names = [...body.matchAll(/(?:^ {4}threshold\('[a-z]+', .*, '([^']+)'\),|^ {6}name: '([^']+)',)/gm)].map((m) => m[1] ?? m[2]);
    expect(names).toEqual([
      'Touro',
      'Urso',
      'Acumulação em 3 Zonas mais Ativas',
      'Acumulação em 2 Zonas mais Ativas',
      'Criptos em Sobrecompra ou Sobrevenda',
      'Probabilidade de Alta ou Baixa',
      'Condição do Tempo',
    ]);
    expect(body).not.toContain("'support'");
    expect(body).not.toContain("'resistance'");
    expect(renderer).toContain("'Diferença Suporte × Resistência'");
  });

  it('não tem mais support e resistance nos padrões dos blocos', () => {
    for (const side of ['buy', 'sell'] as const) {
      expect(Object.keys(defaultAlarmBlock(side)).sort()).toEqual([
        'accumulation2', 'accumulation3', 'bear', 'bull', 'overboughtOversold', 'probability', 'weather',
      ]);
    }
    expect(defaultAppSettings().soundAlarm.supportResistanceDiff).toEqual({ enabled: true, min: 25 });
  });

  it('ignora as chaves antigas, mesmo habilitadas ou inválidas, sem aviso', () => {
    const { settings, issues } = normalizeAppSettings(legacy());
    expect(issues).toEqual([]);
    expect(settings).toEqual(defaultAppSettings());
    expect('support' in settings.soundAlarm.buy).toBe(false);
    expect('resistance' in settings.soundAlarm.sell).toBe(false);
  });

  it('carrega um arquivo com as chaves antigas e as remove na próxima gravação', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seism-0142-'));
    const file = path.join(dir, 'app.config.json');
    const base = JSON.parse(read('config', 'app.config.json'));
    fs.writeFileSync(file, JSON.stringify({ ...base, ...legacy() }, null, 2) + '\n');
    const loaded = readAppSettings(file);
    expect(loaded.issues).toEqual([]);
    expect(loaded.settings).toEqual(defaultAppSettings());
    saveAppSettings(file, loaded.settings);
    const after = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(Object.keys(after.soundAlarm.buy)).not.toContain('support');
    expect(Object.keys(after.soundAlarm.buy)).not.toContain('resistance');
    expect(Object.keys(after.soundAlarm.sell)).not.toContain('support');
    expect(Object.keys(after.soundAlarm.sell)).not.toContain('resistance');
    expect(after.soundAlarm.supportResistanceDiff).toEqual({ enabled: true, min: 25 });
    expect(after.symbols).toEqual(base.symbols);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('mantém a regra da diferença compartilhada', () => {
    const s = defaultAppSettings().soundAlarm;
    expect(evaluateAlarmBlock('buy', s, values(40, 15))).toBe(true);
    expect(evaluateAlarmBlock('buy', s, values(39, 15))).toBe(false);
    const sell = values(15, 40);
    sell.level1 = 6; sell.level5 = 2; sell.level2 = 5; sell.level4 = 3;
    expect(evaluateAlarmBlock('sell', s, sell)).toBe(true);
    expect(evaluateAlarmBlock('sell', s, { ...sell, resistancePct: 39 })).toBe(false);
  });

  it('mantém os botões de Suporte e Resistência da barra de status', () => {
    expect(html).toContain('id="market-support"');
    expect(html).toContain('id="market-resistance"');
  });

  it('atualiza o README', () => {
    const line = readme.split('\n').find((l) => l.startsWith('| Settings button')) ?? '';
    expect(line).toContain('Since spec 0142');
    expect(line).not.toContain('Touro, Urso, Suporte, Resistência');
  });
});
