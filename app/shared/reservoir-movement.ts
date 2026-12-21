/**
 * Spec 0053: último movimento de cada cripto entre zonas, para colorir as bolhas do reservatório.
 * Subiu de nível -> 'up' (verde); caiu -> 'down' (vermelho); zona igual -> mantém o último status.
 */

import type { MonitorRow } from './monitor-types.js';

export type Movement = 'up' | 'down' | 'neutral';

interface MovementState {
  zone: number;
  movement: Movement;
}

function validZone(z: unknown): z is number {
  return typeof z === 'number' && Number.isInteger(z) && z >= 1 && z <= 8;
}

/**
 * Estado inicial a partir do caminho de zonas (da mais antiga para a mais recente):
 * compara as duas últimas zonas do path; com menos de duas zonas, 'neutral'.
 */
export function initialMovement(path: readonly number[] | undefined | null, _zone?: number): Movement {
  const zones = (path ?? []).filter(validZone);
  if (zones.length < 2) return 'neutral';
  const last = zones[zones.length - 1];
  const prev = zones[zones.length - 2];
  if (last > prev) return 'up';
  if (last < prev) return 'down';
  return 'neutral';
}

export function movementLabel(m: Movement): string {
  if (m === 'up') return 'subiu';
  if (m === 'down') return 'caiu';
  return 'sem movimento observado';
}

export class ReservoirMovementTracker {
  private states = new Map<string, MovementState>();
  private timeframe: string | undefined;

  /** Troca de tempo gráfico: zera o acompanhamento para não misturar zonas de tempos diferentes. */
  setTimeframe(timeframe: string): void {
    if (this.timeframe !== undefined && this.timeframe !== timeframe) this.states.clear();
    this.timeframe = timeframe;
  }

  /** Atualiza com as linhas de um snapshot novo. */
  update(rows: readonly MonitorRow[]): void {
    const seen = new Set<string>();
    for (const row of rows) {
      if (row.status !== 'ok' || !validZone(row.zone)) continue;
      seen.add(row.symbol);
      const st = this.states.get(row.symbol);
      if (!st) {
        this.states.set(row.symbol, { zone: row.zone, movement: initialMovement(row.path, row.zone) });
        continue;
      }
      if (row.zone > st.zone) st.movement = 'up';
      else if (row.zone < st.zone) st.movement = 'down';
      st.zone = row.zone;
    }
    for (const symbol of [...this.states.keys()]) {
      if (!seen.has(symbol)) this.states.delete(symbol);
    }
  }

  movementOf(symbol: string): Movement {
    return this.states.get(symbol)?.movement ?? 'neutral';
  }

  get size(): number {
    return this.states.size;
  }
}
