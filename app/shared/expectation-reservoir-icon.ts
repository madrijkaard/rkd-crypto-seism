import { ACCUMULATION_ICON } from './accumulation-icon.js';

// Ícone do botão "Acumulação em 2 Zonas mais Ativas" (à direita do botão da tela "Acumulação em 3 Zonas mais Ativas", spec 0125).
// Spec 0126: mesmo desenho da "Acumulação em 3 Zonas mais Ativas", 24×24 px.
// Somente as duas linhas paralelas ficam azuis (#4dabff); a faixa translúcida continua âmbar (#f0b90b)
// e o ziguezague e seus pontos continuam claros (#d1d4dc). O gradiente tem identificador próprio.
export const EXPECTATION_RESERVOIR_ICON = ACCUMULATION_ICON
  .split('<line ')
  .map((part, i) => (i === 0 ? part : part.replace('stroke="#f0b90b"', 'stroke="#4dabff"')))
  .join('<line ')
  .split('lateral-band-0043')
  .join('expectation-band-0126');
