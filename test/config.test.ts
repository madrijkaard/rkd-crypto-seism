import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ConfigError, loadConfig, validateConfig, resolveConfigPath, DEFAULT_CONFIG_PATH } from '../app/config/app-config';
import { capabilitiesLookup, listExchanges } from '../app/sources/registry';

const valid = { exchange: 'binance', timeframe: '15m', candleCount: 200, symbol: 'BTCUSDT', pollIntervalSeconds: 10 };
const v = (raw: unknown) => validateConfig(raw, capabilitiesLookup, listExchanges);
function issuesOf(raw: unknown) {
  try { v(raw); } catch (e) { return (e as ConfigError).issues; }
  throw new Error('esperava ConfigError');
}

describe('validação da configuração', () => {
  it('aceita a configuração da spec 0001 (symbol único) por compatibilidade', () => {
    expect(v(valid)).toEqual({ ...valid, symbols: ['BTCUSDT'], timeframes: ['15m'], dailyChangeTimeZone: '0', maxConcurrentRequests: 10 });
  });

  it('o arquivo config/app.config.json do projeto é válido e tem os valores iniciais', () => {
    const cfg = loadConfig(DEFAULT_CONFIG_PATH, capabilitiesLookup, listExchanges);
    expect(cfg).toMatchObject({ exchange: 'binance', timeframe: '15m', timeframes: ['15m', '30m', '1h', '4h'], candleCount: 200, pollIntervalSeconds: 10, dailyChangeTimeZone: '0', maxConcurrentRequests: 10, symbol: 'BTCUSDT' });
    expect(cfg.symbols).toHaveLength(136);
    expect(cfg.symbols.slice(0, 3)).toEqual(['BTCUSDT', 'ETHUSDT', 'BNBUSDT']);
    expect(cfg.symbols.slice(-3)).toEqual(['GASUSDT', 'BANANAS31USDT', 'ZRXUSDT']);
    expect(cfg.symbols).toContain('币安人生USDT');
    expect(cfg.symbols.indexOf('币安人生USDT')).toBe(46);
    expect(JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'config', 'app.config.json'), 'utf8')).symbols).toEqual(cfg.symbols);
  });

  it('normaliza exchange para minúsculas e symbol para maiúsculas', () => {
    expect(v({ ...valid, exchange: 'Binance', symbol: ' btcusdt ' })).toMatchObject({ exchange: 'binance', symbol: 'BTCUSDT' });
  });

  it('rejeita exchange sem adaptador registrado', () => {
    const issues = issuesOf({ ...valid, exchange: 'kraken' });
    expect(issues).toHaveLength(1);
    expect(issues[0].field).toBe('exchange');
    expect(issues[0].reason).toMatch(/não tem adaptador/);
  });

  it('rejeita timeframe não aceito pela exchange', () => {
    expect(issuesOf({ ...valid, timeframe: '7m' })[0]).toMatchObject({ field: 'timeframe' });
  });

  it('aceita todos os períodos da Binance, inclusive 1M', () => {
    for (const tf of capabilitiesLookup('binance')!.supportedTimeframes()) {
      expect(v({ ...valid, timeframe: tf }).timeframe).toBe(tf);
    }
  });

  it.each([0, -5, 1.5, '200', 1001])('rejeita candleCount inválido: %s', (candleCount) => {
    expect(issuesOf({ ...valid, candleCount })[0].field).toBe('candleCount');
  });

  it('aceita candleCount = 1000 (limite da Binance)', () => {
    expect(v({ ...valid, candleCount: 1000 }).candleCount).toBe(1000);
  });

  it('rejeita symbol vazio ou não textual', () => {
    expect(issuesOf({ ...valid, symbol: '   ' })[0].field).toBe('symbol');
    expect(issuesOf({ ...valid, symbol: 42 })[0].field).toBe('symbol');
  });

  it.each([0, -1, 2.5, '10'])('rejeita pollIntervalSeconds inválido: %s', (pollIntervalSeconds) => {
    expect(issuesOf({ ...valid, pollIntervalSeconds })[0].field).toBe('pollIntervalSeconds');
  });

  it('lista todos os campos ausentes de uma vez', () => {
    const issues = issuesOf({});
    expect(issues.map((i) => i.field).sort()).toEqual(['candleCount', 'exchange', 'pollIntervalSeconds', 'symbols', 'timeframe']);
  });

  it('a mensagem de erro diz qual campo e por quê', () => {
    try {
      v({ ...valid, candleCount: 0, pollIntervalSeconds: 0 });
      throw new Error('esperava erro');
    } catch (e) {
      expect(e).toBeInstanceOf(ConfigError);
      expect((e as Error).message).toContain('candleCount');
      expect((e as Error).message).toContain('pollIntervalSeconds');
    }
  });

  it('aceita baseUrl opcional e rejeita baseUrl inválida', () => {
    expect(v({ ...valid, baseUrl: 'https://data-api.binance.vision/' }).baseUrl).toBe('https://data-api.binance.vision');
    expect(issuesOf({ ...valid, baseUrl: 'ftp://x' })[0].field).toBe('baseUrl');
  });

  it('marketCap.cmcIds é opcional: sem a chave, a configuração não ganha o campo', () => {
    expect(v(valid)).not.toHaveProperty('marketCap');
  });

  it('aceita marketCap.cmcIds e normaliza os símbolos para maiúsculas', () => {
    expect(v({ ...valid, marketCap: { cmcIds: { uni: 7083, ' xrp ': 52 } } }).marketCap).toEqual({ cmcIds: { UNI: 7083, XRP: 52 } });
    expect(v({ ...valid, marketCap: {} }).marketCap).toEqual({});
  });

  it('rejeita marketCap e cmcIds inválidos, apontando o campo', () => {
    expect(issuesOf({ ...valid, marketCap: 'x' })[0].field).toBe('marketCap');
    expect(issuesOf({ ...valid, marketCap: [] })[0].field).toBe('marketCap');
    expect(issuesOf({ ...valid, marketCap: { cmcIds: [1] } })[0].field).toBe('marketCap.cmcIds');
    expect(issuesOf({ ...valid, marketCap: { cmcIds: { UNI: 0 } } })[0].field).toBe('marketCap.cmcIds.UNI');
    expect(issuesOf({ ...valid, marketCap: { cmcIds: { UNI: 1.5 } } })[0].field).toBe('marketCap.cmcIds.UNI');
    expect(issuesOf({ ...valid, marketCap: { cmcIds: { UNI: '7083' } } })[0].field).toBe('marketCap.cmcIds.UNI');
    expect(issuesOf({ ...valid, marketCap: { cmcIds: { uni: 1, UNI: 2 } } })[0].reason).toMatch(/repetido/);
  });

  it('erro claro para arquivo ausente ou JSON malformado', () => {
    expect(() => loadConfig('/nao/existe.json', capabilitiesLookup, listExchanges)).toThrow(/não encontrado/);
    const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cfg-')), 'bad.json');
    fs.writeFileSync(tmp, '{oops');
    expect(() => loadConfig(tmp, capabilitiesLookup, listExchanges)).toThrow(/malformado/);
  });

  it('resolve o caminho por --config, APP_CONFIG_PATH ou padrão', () => {
    expect(resolveConfigPath(['node', 'x', '--config=/tmp/a.json'], {})).toBe('/tmp/a.json');
    expect(resolveConfigPath(['node'], { APP_CONFIG_PATH: '/tmp/b.json' })).toBe('/tmp/b.json');
    expect(resolveConfigPath(['node'], {})).toBe(DEFAULT_CONFIG_PATH);
  });
});
