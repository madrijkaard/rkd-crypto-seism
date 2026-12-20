// Ícone de mola da "Zona de Acumulação" (spec 0048, opção 1 aprovada): mola vertical comprimida entre duas placas
// horizontais brancas, com a espiral em branco e azul-ciano #38bdf8. SVG 24×24, desenhado no código.

const CYAN = '#38bdf8';
const WHITE = '#ffffff';

/** Volta da espiral: arco da esquerda para a direita, levemente inclinado, com um brilho claro por dentro. */
function coil(y: number, color: string): string {
  const d = 'M6.2 ' + (y + 0.7) + ' C8.4 ' + (y - 1.1) + ', 15.6 ' + (y - 1.9) + ', 17.8 ' + (y - 2.6);
  return (
    '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="1.9" stroke-linecap="round"/>' +
    '<path d="' + d + '" fill="none" stroke="#ffffff" stroke-opacity="' + (color === WHITE ? '0' : '0.35') +
    '" stroke-width="0.6" stroke-linecap="round" transform="translate(0 -0.35)"/>'
  );
}

const plate = (y: number) =>
  '<rect x="3.2" y="' + y + '" width="17.6" height="2.6" rx="1.3" fill="' + WHITE + '"/>' +
  '<rect x="3.2" y="' + (y + 1.7) + '" width="17.6" height="0.9" rx="0.45" fill="#cbd5e1"/>';

export const ACCUMULATION_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">' +
  plate(1.4) +
  coil(7.4, CYAN) +
  coil(9.9, WHITE) +
  coil(12.4, CYAN) +
  coil(14.9, WHITE) +
  coil(17.4, CYAN) +
  plate(20) +
  '</svg>';
