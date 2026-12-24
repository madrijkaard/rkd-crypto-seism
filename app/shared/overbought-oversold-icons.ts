// Ícones de Sobrecomprado e Sobrevendido (spec 0044): velocímetro em arco, 24×24, desenhado no código.

/** Arco do medidor (spec 0044), reaproveitado pela Lateralização (spec 0070). */
export const GAUGE_ARC =
  '<path d="M3 19 A9 9 0 0 1 6.2 12.1" fill="none" stroke="#ef5350" stroke-width="3.2"/>' +
  '<path d="M7.3 11.1 A9 9 0 0 1 16.7 11.1" fill="none" stroke="#ffffff" stroke-width="3.2"/>' +
  '<path d="M17.8 12.1 A9 9 0 0 1 21 19" fill="none" stroke="#26a69a" stroke-width="3.2"/>';

const svgOpen =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">';

/** Sobrecomprado: agulha e pivô verdes apontando para a direita (área verde). */
export const OVERBOUGHT_ICON =
  svgOpen +
  GAUGE_ARC +
  '<polygon points="12,17.6 19.2,14.4 12,19.6" fill="#26a69a"/>' +
  '<circle cx="12" cy="18.6" r="2.3" fill="#26a69a"/>' +
  '</svg>';

/** Sobrevendido: agulha e pivô vermelhos apontando para a esquerda (área vermelha). */
export const OVERSOLD_ICON =
  svgOpen +
  GAUGE_ARC +
  '<polygon points="12,17.6 4.8,18.2 12,19.6" fill="#ef5350"/>' +
  '<circle cx="12" cy="18.6" r="2.3" fill="#ef5350"/>' +
  '</svg>';
