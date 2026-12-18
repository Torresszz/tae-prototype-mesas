// Formato de fechas para el módulo de Asistente.

export function soloFecha(valor) {
  if (!valor) return "—";

  const [a, m, d] = String(valor).slice(0, 10).split("-");

  return d ? `${d}/${m}/${a}` : String(valor);
}

export function fechaHora(valor) {
  if (!valor) return "—";

  const fecha = new Date(valor);

  return Number.isNaN(fecha.getTime())
    ? String(valor)
    : fecha.toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" });
}

export function tamanoLegible(bytes) {
  const n = Number(bytes) || 0;

  return n > 1048576
    ? `${(n / 1048576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`;
}
