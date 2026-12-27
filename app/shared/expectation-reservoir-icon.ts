// Spec 0105: ícone do botão "Expectativa de Mercado" (à direita do "Top 50 Marketcap vs BTC"), 22×22 px.
// Reservatório retangular arredondado dividido em 3 faixas horizontais — topo verde, meio branco e base vermelha —
// com linhas divisórias sutis e pequenos círculos internos representando as criptos flutuando.
export const EXPECTATION_RESERVOIR_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">' +
  '<defs>' +
  '<clipPath id="expectation-icon-clip-0105"><rect x="3" y="2.5" width="18" height="19" rx="3"/></clipPath>' +
  '<linearGradient id="expectation-icon-green-0105" x1="0" y1="0" x2="0" y2="1">' +
  '<stop offset="0" stop-color="#22c55e"/><stop offset="1" stop-color="#16a34a"/>' +
  '</linearGradient>' +
  '<linearGradient id="expectation-icon-red-0105" x1="0" y1="0" x2="0" y2="1">' +
  '<stop offset="0" stop-color="#ef4444"/><stop offset="1" stop-color="#dc2626"/>' +
  '</linearGradient>' +
  '</defs>' +
  '<g clip-path="url(#expectation-icon-clip-0105)">' +
  '<rect x="3" y="2.5" width="18" height="6.34" fill="url(#expectation-icon-green-0105)"/>' +
  '<rect x="3" y="8.84" width="18" height="6.33" fill="#f4f6f8"/>' +
  '<rect x="3" y="15.17" width="18" height="6.33" fill="url(#expectation-icon-red-0105)"/>' +
  '<line x1="3" y1="8.84" x2="21" y2="8.84" stroke="#0f172a" stroke-opacity="0.28" stroke-width="0.6"/>' +
  '<line x1="3" y1="15.17" x2="21" y2="15.17" stroke="#0f172a" stroke-opacity="0.28" stroke-width="0.6"/>' +
  '<circle cx="8" cy="5.6" r="1.7" fill="#f0fdf4" stroke="#14532d" stroke-opacity="0.45" stroke-width="0.5"/>' +
  '<circle cx="15.6" cy="6.1" r="1.4" fill="#f0fdf4" stroke="#14532d" stroke-opacity="0.45" stroke-width="0.5"/>' +
  '<circle cx="11.8" cy="12" r="1.7" fill="#1e293b"/>' +
  '<circle cx="7.4" cy="18.3" r="1.4" fill="#fef2f2" stroke="#7f1d1d" stroke-opacity="0.45" stroke-width="0.5"/>' +
  '<circle cx="16" cy="18.1" r="1.7" fill="#fef2f2" stroke="#7f1d1d" stroke-opacity="0.45" stroke-width="0.5"/>' +
  '</g>' +
  '<rect x="3" y="2.5" width="18" height="19" rx="3" fill="none" stroke="#cbd5e1" stroke-opacity="0.75" stroke-width="1.1"/>' +
  '</svg>';
