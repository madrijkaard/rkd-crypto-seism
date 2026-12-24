// Ícone de Lateralização na linha de status (spec 0043; spec 0051: o botão não mostra mais percentual).
// Spec 0057: troca de imagens com a Zona de Acumulação; a Lateralização passa a mostrar a mola (desenho da spec 0048).
// Spec 0069: o botão voltou a mostrar percentual.
// Spec 0070: a mola foi substituída pelo mesmo medidor dos botões de Sobrecomprado e Sobrevendido,
// com agulha e pivô brancos apontando para cima, para o centro da região branca do arco.

import { GAUGE_ARC } from './overbought-oversold-icons.js';

export const LATERAL_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">' +
  GAUGE_ARC +
  '<polygon points="11,18.6 12,10.8 13,18.6" fill="#ffffff"/>' +
  '<circle cx="12" cy="18.6" r="2.3" fill="#ffffff"/>' +
  '</svg>';
