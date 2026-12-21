/**
 * Money is always an integer number of piastres (1 EGP = 100 piastres).
 * Floats are never used for storage or arithmetic — only for input conversion.
 */
export type Piastres = number;

/** 10,000,000 EGP — a hard ceiling that keeps arithmetic inside safe integers. */
export const MAX_MONEY_PIASTRES = 1_000_000_000;

export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MoneyError';
  }
}

export function assertPiastres(value: number, field = 'amount'): void {
  if (!Number.isFinite(value)) throw new MoneyError(`${field}: must be a finite number`);
  if (!Number.isInteger(value))
    throw new MoneyError(`${field}: must be an integer number of piastres`);
  if (value < 0) throw new MoneyError(`${field}: must not be negative`);
  if (value > MAX_MONEY_PIASTRES) throw new MoneyError(`${field}: exceeds the maximum allowed`);
}

export function egpToPiastres(egp: number): Piastres {
  if (!Number.isFinite(egp)) throw new MoneyError('egp: must be a finite number');
  const piastres = Math.round(egp * 100);
  assertPiastres(piastres, 'egp');
  return piastres;
}

export function piastresToEgp(piastres: Piastres): number {
  assertPiastres(piastres);
  return piastres / 100;
}

export interface OrderLine {
  unitPricePiastres: Piastres;
  quantity: number;
  /** Sum of the selected option deltas for one unit. */
  optionsDeltaPiastres?: Piastres;
}

export function lineTotal(line: OrderLine): Piastres {
  const { unitPricePiastres, quantity, optionsDeltaPiastres = 0 } = line;
  assertPiastres(unitPricePiastres, 'unitPricePiastres');
  assertPiastres(optionsDeltaPiastres, 'optionsDeltaPiastres');
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new MoneyError('quantity: must be a positive integer');
  }
  const total = (unitPricePiastres + optionsDeltaPiastres) * quantity;
  assertPiastres(total, 'lineTotal');
  return total;
}

export function subtotal(lines: readonly OrderLine[]): Piastres {
  return lines.reduce((sum, line) => sum + lineTotal(line), 0);
}

export interface OrderTotalsInput {
  subtotalPiastres: Piastres;
  deliveryFeePiastres: Piastres;
  discountPiastres?: Piastres;
}

export interface OrderTotals {
  subtotalPiastres: Piastres;
  deliveryFeePiastres: Piastres;
  discountPiastres: Piastres;
  totalPiastres: Piastres;
}

/** Mirrors the database CHECK constraints: total = subtotal + fee - discount. */
export function computeOrderTotals(input: OrderTotalsInput): OrderTotals {
  const discountPiastres = input.discountPiastres ?? 0;
  assertPiastres(input.subtotalPiastres, 'subtotalPiastres');
  assertPiastres(input.deliveryFeePiastres, 'deliveryFeePiastres');
  assertPiastres(discountPiastres, 'discountPiastres');
  if (discountPiastres > input.subtotalPiastres) {
    throw new MoneyError('discountPiastres: cannot exceed the subtotal');
  }
  const totalPiastres = input.subtotalPiastres + input.deliveryFeePiastres - discountPiastres;
  assertPiastres(totalPiastres, 'totalPiastres');
  return {
    subtotalPiastres: input.subtotalPiastres,
    deliveryFeePiastres: input.deliveryFeePiastres,
    discountPiastres,
    totalPiastres,
  };
}

const formatter = new Intl.NumberFormat('ar-EG-u-nu-latn', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Latin digits with Arabic grouping, per the design system decision. */
export function formatEGP(piastres: Piastres, options: { withCurrency?: boolean } = {}): string {
  assertPiastres(piastres);
  const amount = formatter.format(piastres / 100);
  return options.withCurrency === false ? amount : `${amount} ج.م`;
}
