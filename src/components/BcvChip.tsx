'use client';
/**
 * F2 — Chip "Dólar BCV" de la barra superior.
 * Muestra la tasa activa en todo el sistema con su estado:
 *  · verde  → tasa verificada contra la publicación oficial del BCV.
 *  · ámbar  → tasa de respaldo (bcv.today) o actualización pendiente.
 *  · gris   → todavía sin tasa verificada.
 * Solo lectura: la interacción completa sigue en el botón flotante (dock).
 */
import { BACKUP_SOURCE, BCV_SOURCE, isVerified } from '@/lib/exchange';
import { useCurrency } from '@/components/CurrencyTools';
import './bcv-chip.css';

const displayDate = (s: string) => s.split('-').reverse().join('/');
const format = (n: number) => new Intl.NumberFormat('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

export function BcvChip() {
  const { rate, warning } = useCurrency();
  if (!rate) {
    return <span className="bcv-chip bcv-chip-pending" title="Esperando la primera verificación de la tasa BCV.">
      <span className="bcv-chip-dot" aria-hidden="true" />
      <span className="bcv-chip-rate">BCV …</span>
      <small className="bcv-chip-date">sin tasa</small>
    </span>;
  }
  const oficial = isVerified(rate);
  const estado = oficial && !warning ? 'verificada' : 'respaldo';
  const detalle = `${oficial ? 'Publicación oficial del BCV' : 'Respaldo bcv.today (CC BY 4.0)'} · vigencia ${displayDate(rate.valueDate)} · 1 USD = ${format(Number(rate.rate))} Bs${warning ? ' · ' + warning : ''}`;
  return <span className={`bcv-chip bcv-chip-${estado}`} title={detalle}>
    <span className="bcv-chip-dot" aria-hidden="true" />
    <span className="bcv-chip-rate">1 USD = {format(Number(rate.rate))} Bs</span>
    <small className="bcv-chip-date">vig. {displayDate(rate.valueDate)}</small>
  </span>;
}
