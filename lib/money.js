// Formato de importes en pesos argentinos: $ 12.500 (sin decimales si es entero).
export function formatMoney(value) {
  const n = Number(value) || 0;
  const hasCents = Math.round(n * 100) % 100 !== 0;
  return '$ ' + n.toLocaleString('es-AR', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  });
}
