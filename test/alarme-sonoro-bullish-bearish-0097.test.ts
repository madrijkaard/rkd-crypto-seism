// Spec 0097: alarme sonoro automático para sinais bullish e bearish.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { MonitorRow } from '../app/shared/monitor-types';
import { supportResistanceShare, isSupportCandidate, isResistanceCandidate } from '../app/shared/support-resistance-share';
import { marketSignalShare } from '../app/shared/market-signal-share';
import { accumulationLevel, accumulationReservoirEntries } from '../app/shared/accumulation-reservoir';
import { marketSignal } from '../app/shared/market-signal';
import {
  ALARM_COOLDOWN_MS,
  ALARM_REPEAT_COUNT,
  ALARM_REPEAT_INTERVAL_MS,
  ALARM_SOUND_PATHS,
  createMarketSoundAlarmGate,
  evaluateMarketSoundAlarm,
  scheduleSoundAlarmBurst,
} from '../app/shared/market-sound-alarm';

const root = path.resolve(__dirname, '..');
let seq = 0;
const row = (over: Partial<MonitorRow>): MonitorRow => ({ symbol: 'T' + seq++ + 'USDT', status: 'ok', ...over });

// Suporte fora do reservatório (3 mais ativas não vizinhas): zona acima das 3 mais ativas.
const support = () => row({ zone: 8, mostActiveZones: [2, 4, 6], leastActiveZones: [1, 3] });
// Resistência fora do reservatório: zona abaixo das 3 mais ativas.
const resistance = () => row({ zone: 1, mostActiveZones: [2, 4, 6], leastActiveZones: [3, 5] });
// Touro (compra): zona acima das 3 mais ativas vizinhas e presente nas 2 menos ativas.
const bull = () => row({ zone: 6, mostActiveZones: [3, 4, 5], leastActiveZones: [6, 1] });
// Urso (venda): zona abaixo das 3 mais ativas vizinhas e presente nas 2 menos ativas.
const bear = () => row({ zone: 2, mostActiveZones: [3, 4, 5], leastActiveZones: [2, 8] });
// Níveis da Acumulação em 3 Zonas mais Ativas (sem sinal).
const level5 = () => row({ zone: 6, mostActiveZones: [3, 4, 5], leastActiveZones: [1, 2] });
const level4 = () => row({ zone: 5, mostActiveZones: [3, 4, 5], leastActiveZones: [1, 2] });
const level3 = () => row({ zone: 4, mostActiveZones: [3, 4, 5], leastActiveZones: [1, 2] });
const level2 = () => row({ zone: 3, mostActiveZones: [3, 4, 5], leastActiveZones: [1, 2] });
const level1 = () => row({ zone: 2, mostActiveZones: [3, 4, 5], leastActiveZones: [7, 8] });

const many = (n: number, make: () => MonitorRow) => Array.from({ length: n }, make);

interface Counts {
  support?: number;
  resistance?: number;
  bull?: number;
  bear?: number;
  l1?: number;
  l2?: number;
  l4?: number;
  l5?: number;
  total?: number;
}

/** Monta um snapshot com total (padrão 100) linhas ok; o restante é preenchido com linhas neutras (nível 3). */
function build(c: Counts): MonitorRow[] {
  const total = c.total ?? 100;
  const rows = [
    ...many(c.support ?? 0, support),
    ...many(c.resistance ?? 0, resistance),
    ...many(c.bull ?? 0, bull),
    ...many(c.bear ?? 0, bear),
    ...many(c.l1 ?? 0, level1),
    ...many(c.l2 ?? 0, level2),
    ...many(c.l4 ?? 0, level4),
    ...many(c.l5 ?? 0, level5),
  ];
  if (rows.length > total) throw new Error('contagens excedem o total');
  rows.push(...many(total - rows.length, level3));
  return rows;
}

function metrics(rows: MonitorRow[]) {
  const sr = supportResistanceShare(rows);
  const sig = marketSignalShare(rows);
  const lv = [0, 0, 0, 0, 0, 0];
  for (const e of accumulationReservoirEntries(rows)) lv[e.zone]++;
  return {
    support: Math.round(sr.supportPct ?? NaN),
    resistance: Math.round(sr.resistancePct ?? NaN),
    bull: Math.round(sig.bullPct ?? NaN),
    bear: Math.round(sig.bearPct ?? NaN),
    l1: lv[1],
    l2: lv[2],
    l4: lv[4],
    l5: lv[5],
  };
}

const BULLISH: Counts = { support: 36, resistance: 15, bull: 10, bear: 4, l5: 6, l1: 2, l4: 5, l2: 3 };
const BEARISH: Counts = { support: 15, resistance: 36, bull: 4, bear: 10, l5: 2, l1: 6, l4: 3, l2: 5 };

describe('spec 0097: fixtures', () => {
  it('cada tipo de linha é classificado como esperado', () => {
    expect(isSupportCandidate(support())).toBe(true);
    expect(accumulationLevel(support())).toBeUndefined();
    expect(isResistanceCandidate(resistance())).toBe(true);
    expect(accumulationLevel(resistance())).toBeUndefined();
    expect(marketSignal(bull())).toBe('bull');
    expect(marketSignal(bear())).toBe('bear');
    expect(accumulationLevel(level5())).toBe(5);
    expect(accumulationLevel(level4())).toBe(4);
    expect(accumulationLevel(level3())).toBe(3);
    expect(accumulationLevel(level2())).toBe(2);
    expect(accumulationLevel(level1())).toBe(1);
    expect(isSupportCandidate(level5())).toBe(true);
    expect(isResistanceCandidate(level1())).toBe(true);
  });

  it('constantes', () => {
    expect(ALARM_COOLDOWN_MS).toBe(600_000);
    expect(ALARM_REPEAT_COUNT).toBe(5);
    expect(ALARM_REPEAT_INTERVAL_MS).toBe(3_000);
    expect(ALARM_SOUND_PATHS).toEqual({ bullish: './sounds/sinal-bullish.mp3', bearish: './sounds/sinal-bearish.mp3' });
  });
});

describe('spec 0097: avaliação bullish', () => {
  it('dispara bullish no limite exato de 25 pontos', () => {
    const rows = build(BULLISH);
    const m = metrics(rows);
    expect(m.support - m.resistance).toBe(25);
    expect(m.bull).toBeGreaterThan(m.bear);
    expect(m.bull).toBeGreaterThan(0);
    expect(m.l5).toBeGreaterThan(m.l1);
    expect(m.l4).toBeGreaterThan(m.l2);
    expect(evaluateMarketSoundAlarm({ rows })).toBe('bullish');
  });

  it('dispara bullish com diferença maior que 25', () => {
    expect(evaluateMarketSoundAlarm({ rows: build({ ...BULLISH, support: 50 })})).toBe('bullish');
  });

  it('não dispara com diferença de 24', () => {
    const rows = build({ ...BULLISH, support: 35 });
    expect(metrics(rows).support - metrics(rows).resistance).toBe(24);
    expect(evaluateMarketSoundAlarm({ rows })).toBeUndefined();
  });

  it('spec 0141: a comparação relativa entre compra e venda deixou de fazer parte do padrão', () => {
    expect(evaluateMarketSoundAlarm({ rows: build({ ...BULLISH, bull: 4 })})).toBe('bullish');
  });

  it('spec 0141: compra igual a zero não impede o padrão, que não exige Touro', () => {
    const rows = build({ ...BULLISH, bull: 0, bear: 0 });
    expect(metrics(rows).bull).toBe(0);
    expect(evaluateMarketSoundAlarm({ rows })).toBe('bullish');
  });

  it('não dispara com nível 5 <= nível 1', () => {
    expect(evaluateMarketSoundAlarm({ rows: build({ ...BULLISH, support: 50, l5: 2 })})).toBeUndefined();
    expect(evaluateMarketSoundAlarm({ rows: build({ ...BULLISH, support: 50, l5: 1 })})).toBeUndefined();
  });

  it('não dispara com nível 4 <= nível 2', () => {
    expect(evaluateMarketSoundAlarm({ rows: build({ ...BULLISH, l4: 3 })})).toBeUndefined();
    expect(evaluateMarketSoundAlarm({ rows: build({ ...BULLISH, l4: 2 })})).toBeUndefined();
  });

  it('não dispara com linhas vazias', () => {
    expect(evaluateMarketSoundAlarm({ rows: [] })).toBeUndefined();
    expect(evaluateMarketSoundAlarm({ rows: [row({ status: 'loading' })] })).toBeUndefined();
  });
});

describe('spec 0097: avaliação bearish', () => {
  it('dispara bearish no limite exato de 25 pontos', () => {
    const rows = build(BEARISH);
    const m = metrics(rows);
    expect(m.resistance - m.support).toBe(25);
    expect(m.bear).toBeGreaterThan(m.bull);
    expect(m.bear).toBeGreaterThan(0);
    expect(m.l1).toBeGreaterThan(m.l5);
    expect(m.l2).toBeGreaterThan(m.l4);
    expect(evaluateMarketSoundAlarm({ rows })).toBe('bearish');
  });

  it('dispara bearish com diferença maior que 25', () => {
    expect(evaluateMarketSoundAlarm({ rows: build({ ...BEARISH, resistance: 50 })})).toBe('bearish');
  });

  it('não dispara com diferença de 24', () => {
    const rows = build({ ...BEARISH, resistance: 35 });
    expect(metrics(rows).resistance - metrics(rows).support).toBe(24);
    expect(evaluateMarketSoundAlarm({ rows })).toBeUndefined();
  });

  it('spec 0141: a comparação relativa entre venda e compra deixou de fazer parte do padrão', () => {
    expect(evaluateMarketSoundAlarm({ rows: build({ ...BEARISH, bear: 4 })})).toBe('bearish');
  });

  it('spec 0141: venda igual a zero não impede o padrão, que não exige Urso', () => {
    const rows = build({ ...BEARISH, bear: 0, bull: 0 });
    expect(metrics(rows).bear).toBe(0);
    expect(evaluateMarketSoundAlarm({ rows })).toBe('bearish');
  });

  it('não dispara com nível 1 <= nível 5', () => {
    expect(evaluateMarketSoundAlarm({ rows: build({ ...BEARISH, resistance: 50, l1: 2 })})).toBeUndefined();
    expect(evaluateMarketSoundAlarm({ rows: build({ ...BEARISH, resistance: 50, l1: 1 })})).toBeUndefined();
  });

  it('não dispara com nível 2 <= nível 4', () => {
    expect(evaluateMarketSoundAlarm({ rows: build({ ...BEARISH, l2: 3 })})).toBeUndefined();
    expect(evaluateMarketSoundAlarm({ rows: build({ ...BEARISH, l2: 2 })})).toBeUndefined();
  });
});

describe('spec 0097: pausa de 10 minutos', () => {
  const bullRows = build(BULLISH);
  const bearRows = build(BEARISH);
  const neutral = build({});

  it('após bullish, não verifica nem dispara antes de 600.000 ms e retoma exatamente em 600.000 ms', () => {
    const gate = createMarketSoundAlarmGate();
    const t0 = 1_000_000;
    expect(gate.check({ rows: bullRows }, t0)).toBe('bullish');
    expect(gate.check({ rows: bullRows }, t0 + 1)).toBeUndefined();
    expect(gate.check({ rows: bearRows }, t0 + 300_000)).toBeUndefined();
    expect(gate.check({ rows: bullRows }, t0 + 599_999)).toBeUndefined();
    expect(gate.getState().lastTriggeredAt).toBe(t0);
    expect(gate.check({ rows: bullRows }, t0 + 600_000)).toBe('bullish');
    // Rearma nova pausa de 10 minutos.
    expect(gate.check({ rows: bullRows }, t0 + 600_000 + 599_999)).toBeUndefined();
    expect(gate.check({ rows: bullRows }, t0 + 600_000 + 600_000)).toBe('bullish');
  });

  it('após bearish, a pausa também bloqueia bullish; depois da pausa dispara o que estiver verdadeiro', () => {
    const gate = createMarketSoundAlarmGate();
    const t0 = 5_000;
    expect(gate.check({ rows: bearRows }, t0)).toBe('bearish');
    expect(gate.check({ rows: bullRows }, t0 + 599_999)).toBeUndefined();
    expect(gate.check({ rows: bearRows }, t0 + 599_999)).toBeUndefined();
    expect(gate.check({ rows: bullRows }, t0 + 600_000)).toBe('bullish');
  });

  it('sem disparo, não inicia pausa e continua verificando', () => {
    const gate = createMarketSoundAlarmGate();
    expect(gate.check({ rows: neutral }, 0)).toBeUndefined();
    expect(gate.getState().lastTriggeredAt).toBeNull();
    expect(gate.check({ rows: bearRows }, 1_000)).toBe('bearish');
    // Condição falsa após a pausa não rearma; o próximo verdadeiro dispara.
    expect(gate.check({ rows: neutral }, 1_000 + 600_000)).toBeUndefined();
    expect(gate.getState().lastTriggeredAt).toBe(1_000);
    expect(gate.check({ rows: bearRows }, 1_000 + 600_001)).toBe('bearish');
  });
});

describe('spec 0097: rajada de 5 toques', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('toca exatamente 5 vezes em 0, 3, 6, 9 e 12 s', () => {
    const play = vi.fn();
    scheduleSoundAlarmBurst(play);
    expect(play).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2_999);
    expect(play).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(play).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(3_000);
    expect(play).toHaveBeenCalledTimes(3);
    vi.advanceTimersByTime(3_000);
    expect(play).toHaveBeenCalledTimes(4);
    vi.advanceTimersByTime(3_000);
    expect(play).toHaveBeenCalledTimes(5);
    vi.advanceTimersByTime(60_000);
    expect(play).toHaveBeenCalledTimes(5);
  });

  it('cancel() interrompe os toques restantes', () => {
    const play = vi.fn();
    const cancel = scheduleSoundAlarmBurst(play);
    vi.advanceTimersByTime(3_000);
    expect(play).toHaveBeenCalledTimes(2);
    cancel();
    vi.advanceTimersByTime(60_000);
    expect(play).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('spec 0097: ativos e integração', () => {
  it('os MP3s existem em static/sounds', () => {
    for (const f of ['sinal-bullish.mp3', 'sinal-bearish.mp3']) {
      const p = path.join(root, 'static', 'sounds', f);
      expect(fs.existsSync(p)).toBe(true);
      expect(fs.statSync(p).size).toBeGreaterThan(0);
    }
  });

  it('o renderer avalia só snapshots completos, toca o áudio e cancela na troca de tempo gráfico', () => {
    const r = fs.readFileSync(path.join(root, 'app', 'renderer', 'renderer.ts'), 'utf8');
    expect(r).toContain("from '../shared/market-sound-alarm.js'");
    expect(r).toContain('checkMarketSoundAlarm(snap)');
    expect(r).toContain('if (snap.loading || total <= 0 || done < total) return;');
    expect(r).toContain('new Audio(ALARM_SOUND_PATHS[signal])');
    expect(r).toContain('scheduleSoundAlarmBurst(');
    const change = r.slice(r.indexOf("tfSelect.addEventListener('change'"));
    expect(change.slice(0, 300)).toContain('cancelMarketSoundAlarmBurst()');
  });

  it('o protocolo seism:// permite streaming de mídia e o autoplay não exige gesto do usuário', () => {
    const m = fs.readFileSync(path.join(root, 'app', 'main', 'electron-main.ts'), 'utf8');
    const reg = m.match(/protocol\.registerSchemesAsPrivileged\(\[\{ scheme: APP_SCHEME, privileges: \{([^}]*)\} \}\]\)/);
    expect(reg).not.toBeNull();
    const privileges = reg![1];
    for (const p of ['standard: true', 'secure: true', 'supportFetchAPI: true', 'corsEnabled: true', 'stream: true']) {
      expect(privileges).toContain(p);
    }
    const autoplay = "app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');";
    expect(m).toContain(autoplay);
    expect(m.indexOf('protocol.registerSchemesAsPrivileged(')).toBeLessThan(m.indexOf(autoplay));
    expect(m.indexOf(autoplay)).toBeLessThan(m.indexOf('app.whenReady()'));
  });
});
