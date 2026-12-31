// Spec 0105/0106: ícone do botão "Acumulação em 2 Zonas mais Ativas" (à direita do botão da tela "Acumulação em 3 Zonas mais Ativas", spec 0125), 22×22 px.
// Spec 0106: bola de cristal de previsão de mercado — esfera violeta/índigo luminosa com brilho especular,
// faísca de 4 pontas e traço ascendente de tendência no interior, sobre um pedestal curvo.
export const EXPECTATION_RESERVOIR_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">' +
  '<defs>' +
  '<radialGradient id="expectation-crystal-sphere-0106" cx="36%" cy="30%" r="75%">' +
  '<stop offset="0" stop-color="#c4b5fd"/><stop offset="0.5" stop-color="#6366f1"/><stop offset="1" stop-color="#1e1b4b"/>' +
  '</radialGradient>' +
  '<linearGradient id="expectation-crystal-base-0106" x1="0" y1="0" x2="0" y2="1">' +
  '<stop offset="0" stop-color="#cbd5e1"/><stop offset="0.45" stop-color="#94a3b8"/><stop offset="1" stop-color="#475569"/>' +
  '</linearGradient>' +
  '<clipPath id="expectation-crystal-clip-0106"><circle cx="12" cy="9.8" r="7.6"/></clipPath>' +
  '</defs>' +
  // Pedestal curvo abaixo da esfera.
  '<path d="M7.3 16.6h9.4c.5 1.1 1.2 2 2.1 2.7.4.3.2.9-.3.9H5.5c-.5 0-.7-.6-.3-.9.9-.7 1.6-1.6 2.1-2.7z" fill="url(#expectation-crystal-base-0106)" stroke="#475569" stroke-opacity="0.7" stroke-width="0.5" stroke-linejoin="round"/>' +
  '<path d="M6.4 19.1h11.2" stroke="#cbd5e1" stroke-opacity="0.7" stroke-width="0.5" stroke-linecap="round"/>' +
  // Esfera.
  '<circle cx="12" cy="9.8" r="7.6" fill="url(#expectation-crystal-sphere-0106)" stroke="#ddd6fe" stroke-opacity="0.75" stroke-width="0.8"/>' +
  '<g clip-path="url(#expectation-crystal-clip-0106)">' +
  // Traço ascendente de tendência/previsão de mercado.
  '<polyline points="6.6,13.6 9.3,11.9 11.4,12.8 15.2,8.9" fill="none" stroke="#6ee7b7" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>' +
  '<polyline points="13.4,8.7 15.4,8.6 15.3,10.6" fill="none" stroke="#a7f3d0" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round"/>' +
  // Brilho especular curvo no quadrante superior esquerdo.
  '<path d="M6.3 8.6c.3-2 1.7-3.6 3.6-4.2" fill="none" stroke="#ffffff" stroke-opacity="0.85" stroke-width="1.2" stroke-linecap="round"/>' +
  '<ellipse cx="7.2" cy="10.4" rx="0.55" ry="0.8" transform="rotate(18 7.2 10.4)" fill="#ffffff" fill-opacity="0.55"/>' +
  '</g>' +
  // Faísca/estrela de 4 pontas brilhante.
  '<path d="M14.6 4.9c.25 1.45.75 1.95 2.2 2.2-1.45.25-1.95.75-2.2 2.2-.25-1.45-.75-1.95-2.2-2.2 1.45-.25 1.95-.75 2.2-2.2z" fill="#fef9c3" stroke="#ffffff" stroke-width="0.3" stroke-linejoin="round"/>' +
  '</svg>';
