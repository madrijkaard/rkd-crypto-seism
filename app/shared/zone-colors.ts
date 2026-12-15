/** Cores das zonas iguais às do indicador Pine Script (tabela de caminho), texto branco. Índice = número da zona (1..8). */
export const ZONE_COLORS: Readonly<Record<number, string>> = {
  1: 'rgb(180, 0, 0)',
  2: 'rgb(200, 80, 0)',
  3: 'rgb(180, 150, 0)',
  4: 'rgb(120, 160, 0)',
  5: 'rgb(60, 160, 60)',
  6: 'rgb(0, 180, 100)',
  7: 'rgb(0, 160, 180)',
  8: 'rgb(0, 100, 200)',
};

/** Cor de fundo de uma zona; cinza para valores fora de 1..8 (como o "=> color.gray" do Pine). */
export function zoneColor(zone: number): string {
  return ZONE_COLORS[zone] ?? 'rgb(120, 123, 134)';
}
