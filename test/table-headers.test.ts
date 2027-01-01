import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('cabeçalhos da tabela', () => {
  const html = fs.readFileSync(path.resolve(__dirname, '..', 'static', 'index.html'), 'utf8');
  const head = html.slice(html.indexOf('<thead>'), html.indexOf('</thead>'));
  const labels = Array.from(head.matchAll(/<th(?:\s[^>]*)?>([^<]*)/g)).map((m) => m[1].trim());

  it('usa os nomes curtos, na ordem das colunas', () => {
    expect(labels).toEqual(['#', 'Par', 'Variação', 'vs BTC', 'Zona', 'Variação Zona', '3 Mais Ativas', '2 Menos Ativas', 'Extremo', 'Acumulação', 'Sinal', 'Detalhe', 'Probabilidade']);
  });

  it('não mostra mais os nomes antigos', () => {
    for (const old of ['Paridade', 'Variação do dia', 'Variação vs BTC', 'Zona atual', 'Último extremo', 'Candles desde o extremo', 'Caminho']) {
      expect(labels).not.toContain(old);
    }
  });

  it('mantém as chaves de ordenação e as 13 colunas (spec 0091)', () => {
    const keys = Array.from(head.matchAll(/data-key="([^"]+)"/g)).map((m) => m[1]);
    expect(keys).toEqual(['symbol', 'dailyChange', 'btcChange', 'zone', 'zoneVariation', 'mostActive', 'leastActive', 'lastExtreme', 'sinceExtreme', 'signal']);
    expect(head.match(/<th[ >]/g)).toHaveLength(13);
  });
});
