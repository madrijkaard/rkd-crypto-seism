import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  defaultAppSettings,
  defaultSoundAlarmSettings,
  normalizeAppSettings,
  validateAppSettings,
  cloneAppSettings,
} from '../app/shared/app-settings';
import {
  alarmValues,
  evaluateAlarmBlock,
  evaluateMarketSoundAlarm,
  meetsThreshold,
  type AlarmValues,
} from '../app/shared/market-sound-alarm';
import { readAppSettings, saveAppSettings } from '../app/config/app-settings-store';
import { loadConfig } from '../app/config/app-config';
import { capabilitiesLookup, listExchanges } from '../app/sources/registry';

// Spec 0141: modal de configurações, temas e alerta sonoro configurável.
const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');
const html = read('static', 'index.html');
const css = read('static', 'styles.css');
const renderer = read('app', 'renderer', 'renderer.ts');
const readme = read('README.md');

const baseValues = (): AlarmValues => ({
  bullPct: 10, bearPct: 4, supportPct: 40, resistancePct: 10,
  level1: 2, level2: 3, level4: 5, level5: 6, accumulationAvailable: true,
  above: 5, below: 2, expectationAvailable: true,
  overbought: 4, oversold: 1, overboughtOversoldAvailable: true,
  probabilityUp: 35, probabilityDown: 0, weatherPct: 71,
});

const none = () => {
  const s = defaultSoundAlarmSettings();
  s.supportResistanceDiff.enabled = false;
  s.buy.accumulation3.enabled = false;
  s.sell.accumulation3.enabled = false;
  return s;
};

describe('spec 0141: padrões e leitura da configuração', () => {
  it('usa os padrões quando as chaves não existem', () => {
    const { settings, issues } = normalizeAppSettings({ timeframe: '15m' });
    expect(issues).toEqual([]);
    expect(settings).toEqual(defaultAppSettings());
    expect(settings.soundAlarm.supportResistanceDiff).toEqual({ enabled: true, min: 25 });
    expect(settings.soundAlarm.buy.accumulation3).toEqual({ enabled: true, level5VsLevel1: 'level5>level1', level4VsLevel2: 'level4>level2' });
    expect(settings.soundAlarm.sell.accumulation3).toEqual({ enabled: true, level5VsLevel1: 'level1>level5', level4VsLevel2: 'level2>level4' });
    expect(settings.soundAlarm.buy.bull.enabled).toBe(false);
    expect(settings.soundAlarm.buy.overboughtOversold.criterion).toBe('overbought>oversold');
    expect(settings.soundAlarm.sell.overboughtOversold.criterion).toBe('oversold>overbought');
    expect(settings.soundAlarm.sell.accumulation2.aboveVsBelow).toBe('below>above');
  });

  it('troca valores inválidos pelo padrão e registra o problema', () => {
    const { settings, issues } = normalizeAppSettings({
      theme: 'light',
      soundAlarm: { supportResistanceDiff: { enabled: 'sim', min: 0 }, buy: { bull: { enabled: true, min: 101 } } },
    });
    expect(settings.theme).toBe('dark-default');
    expect(settings.soundAlarm.supportResistanceDiff).toEqual({ enabled: true, min: 25 });
    expect(settings.soundAlarm.buy.bull).toEqual({ enabled: true, min: 1 });
    expect(issues.length).toBeGreaterThanOrEqual(3);
  });

  it('rejeita para salvar um conteúdo incompleto ou inválido', () => {
    expect(validateAppSettings(defaultAppSettings())).toEqual(defaultAppSettings());
    expect(validateAppSettings({ theme: 'dark-graphite' })).toBeUndefined();
    const bad = cloneAppSettings(defaultAppSettings());
    bad.soundAlarm.buy.weather.min = 0;
    expect(validateAppSettings(bad)).toBeUndefined();
  });

  it('carrega o arquivo real sem as novas chaves', () => {
    const config = loadConfig(path.join(root, 'config', 'app.config.json'), capabilitiesLookup, listExchanges);
    expect(config.timeframes).toEqual(['15m', '30m', '1h', '4h']);
    expect(['dark-default', 'dark-graphite', 'dark-deep-blue']).toContain(readAppSettings(path.join(root, 'config', 'app.config.json')).settings.theme);
  });
});

describe('spec 0141: gravação', () => {
  it('grava tema e alerta, preserva as demais chaves e a indentação e relê o mesmo conteúdo', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seism-0141-'));
    const file = path.join(dir, 'app.config.json');
    fs.copyFileSync(path.join(root, 'config', 'app.config.json'), file);
    const before = JSON.parse(fs.readFileSync(file, 'utf8'));
    const next = cloneAppSettings(defaultAppSettings());
    next.theme = 'dark-graphite';
    next.soundAlarm.buy.bull = { enabled: true, min: 7 };
    next.soundAlarm.supportResistanceDiff.min = 30;
    saveAppSettings(file, next);
    const text = fs.readFileSync(file, 'utf8');
    const after = JSON.parse(text);
    expect(text).toContain('\n  "exchange"');
    expect(text.endsWith('\n')).toBe(true);
    for (const key of Object.keys(before)) {
      if (key === 'theme' || key === 'soundAlarm') continue;
      expect(after[key]).toEqual(before[key]);
    }
    expect(readAppSettings(file).settings).toEqual(next);
    expect(fs.readdirSync(dir)).toEqual(['app.config.json']);
    expect(() => saveAppSettings(file, { theme: 'x' })).toThrow();
    expect(readAppSettings(file).settings).toEqual(next);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('spec 0141: avaliação das regras', () => {
  it('aplica maior ou igual e exige exatamente 100 quando o limite é 100', () => {
    expect(meetsThreshold(25, 25)).toBe(true);
    expect(meetsThreshold(24, 25)).toBe(false);
    expect(meetsThreshold(100, 100)).toBe(true);
    expect(meetsThreshold(99, 100)).toBe(false);
    expect(meetsThreshold(undefined, 1)).toBe(false);
  });

  it('usa os padrões próximos da regra anterior', () => {
    const v = baseValues();
    const s = defaultSoundAlarmSettings();
    expect(evaluateAlarmBlock('buy', s, v)).toBe(true);
    expect(evaluateAlarmBlock('sell', s, v)).toBe(false);
    expect(evaluateAlarmBlock('buy', s, { ...v, supportPct: 34 })).toBe(false);
    expect(evaluateAlarmBlock('buy', s, { ...v, level5: 2 })).toBe(false);
    const bear = { ...v, supportPct: 10, resistancePct: 40, level1: 6, level5: 2, level2: 5, level4: 3 };
    expect(evaluateAlarmBlock('sell', s, bear)).toBe(true);
    expect(evaluateAlarmBlock('sell', s, { ...bear, resistancePct: 34 })).toBe(false);
  });

  it('nunca dispara um bloco sem nenhuma condição habilitada', () => {
    const s = none();
    expect(evaluateAlarmBlock('buy', s, baseValues())).toBe(false);
    expect(evaluateAlarmBlock('sell', s, baseValues())).toBe(false);
  });

  it('combina por E as condições habilitadas de porcentagem', () => {
    const s = none();
    s.buy.bull = { enabled: true, min: 10 };
    s.buy.weather = { enabled: true, min: 71 };
    expect(evaluateAlarmBlock('buy', s, baseValues())).toBe(true);
    expect(evaluateAlarmBlock('buy', s, { ...baseValues(), bullPct: 9 })).toBe(false);
    expect(evaluateAlarmBlock('buy', s, { ...baseValues(), weatherPct: 70 })).toBe(false);
    s.buy.support = { enabled: true, min: 100 };
    expect(evaluateAlarmBlock('buy', s, { ...baseValues(), supportPct: 100 })).toBe(true);
    expect(evaluateAlarmBlock('buy', s, baseValues())).toBe(false);
  });

  it('avalia Suporte, Resistência, Urso e a diferença compartilhada', () => {
    const s = none();
    s.sell.bear = { enabled: true, min: 4 };
    s.sell.resistance = { enabled: true, min: 10 };
    s.sell.support = { enabled: true, min: 40 };
    expect(evaluateAlarmBlock('sell', s, baseValues())).toBe(true);
    s.supportResistanceDiff = { enabled: true, min: 30 };
    expect(evaluateAlarmBlock('sell', s, baseValues())).toBe(false);
    expect(evaluateAlarmBlock('sell', s, { ...baseValues(), resistancePct: 70 })).toBe(true);
  });

  it('avalia os radio-buttons com desigualdade estrita', () => {
    const s = none();
    s.buy.accumulation3 = { enabled: true, level5VsLevel1: 'level5>level1', level4VsLevel2: 'level2>level4' };
    expect(evaluateAlarmBlock('buy', s, baseValues())).toBe(false);
    expect(evaluateAlarmBlock('buy', s, { ...baseValues(), level2: 8 })).toBe(true);

    s.buy.accumulation2 = { enabled: true, aboveVsBelow: 'below>above' };
    expect(evaluateAlarmBlock('buy', s, { ...baseValues(), level2: 8 })).toBe(false);
    expect(evaluateAlarmBlock('buy', s, { ...baseValues(), level2: 8, above: 1, below: 3 })).toBe(true);
    expect(evaluateAlarmBlock('buy', s, { ...baseValues(), level2: 8, above: 3, below: 3 })).toBe(false);

    s.buy.overboughtOversold = { enabled: true, criterion: 'oversold>overbought' };
    expect(evaluateAlarmBlock('buy', s, { ...baseValues(), level2: 8, above: 1, below: 3 })).toBe(false);
    expect(evaluateAlarmBlock('buy', s, { ...baseValues(), level2: 8, above: 1, below: 3, overbought: 1, oversold: 2 })).toBe(true);
  });

  it('avalia as duas probabilidades e não vale quando um valor está indisponível', () => {
    const s = none();
    s.buy.probability = { enabled: true, upMin: 35, downMin: 1 };
    expect(evaluateAlarmBlock('buy', s, baseValues())).toBe(false);
    expect(evaluateAlarmBlock('buy', s, { ...baseValues(), probabilityDown: 1 })).toBe(true);
    expect(evaluateAlarmBlock('buy', s, { ...baseValues(), probabilityDown: 1, probabilityUp: undefined })).toBe(false);
  });

  it('dá prioridade à compra quando os dois blocos valem', () => {
    const s = none();
    s.buy.weather = { enabled: true, min: 1 };
    s.sell.weather = { enabled: true, min: 1 };
    expect(evaluateMarketSoundAlarm({ rows: [], btcPanorama: undefined }, s)).toBeUndefined();
    const values = baseValues();
    expect(evaluateAlarmBlock('buy', s, values) && evaluateAlarmBlock('sell', s, values)).toBe(true);
  });

  it('lê os valores do snapshot', () => {
    const v = alarmValues({ rows: [], btcPanorama: undefined });
    expect(v.bullPct).toBeUndefined();
    expect(v.accumulationAvailable).toBe(false);
    expect(v.probabilityUp).toBeUndefined();
  });
});

describe('spec 0141: interface', () => {
  it('coloca a engrenagem no extremo direito da linha do tempo gráfico', () => {
    const header = html.slice(html.indexOf('<header class="toolbar">'), html.indexOf('</header>'));
    expect(header).toContain('id="settings-open"');
    expect(header.indexOf('id="settings-open"')).toBeGreaterThan(header.indexOf('btc-queue-group'));
    expect(css).toMatch(/\.settings-open \{ margin-left: auto;/);
  });

  it('cria o modal com Tema, Alerta sonoro, Salvar e Cancelar', () => {
    expect(html).toContain('id="settings-modal"');
    expect(html).toContain('id="settings-save"');
    expect(html).toContain('id="settings-cancel"');
    expect(renderer).toContain("themeTitle.textContent = 'Tema';");
    expect(renderer).toContain("alarmTitle.textContent = 'Alerta sonoro';");
    expect(renderer).toContain("side === 'buy' ? 'Compra' : 'Venda'");
    expect(renderer).toContain("'Diferença Suporte × Resistência'");
    for (const label of ['Nível 5 > Nível 1', 'Nível 1 > Nível 5', 'Nível 4 > Nível 2', 'Nível 2 > Nível 4', 'Acima > Abaixo', 'Abaixo > Acima', 'Sobrecompra > Sobrevenda', 'Sobrevenda > Sobrecompra']) {
      expect(renderer).toContain(label);
    }
  });

  it('volta os campos ao padrão ao desmarcar ou marcar o checkbox', () => {
    const start = renderer.indexOf("check.addEventListener('change'");
    const body = renderer.slice(start, start + 400);
    expect(body).toContain('spec.reset();');
    expect(body).toContain('spec.setEnabled(check.checked);');
  });

  it('define os três temas e descarta a pré-visualização ao cancelar', () => {
    expect(css).toContain(':root[data-theme="dark-graphite"]');
    expect(css).toContain(':root[data-theme="dark-deep-blue"]');
    expect(renderer).toContain('if (revertTheme) applyTheme(savedSettings.theme);');
    expect(readme).toContain('Dark grafite');
    expect(readme).toContain('Dark azul profundo');
  });
});
