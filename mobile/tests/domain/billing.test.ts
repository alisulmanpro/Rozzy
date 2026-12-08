import { computeBill, computeLine, type BillLineInput } from '@/domain/billing';
import { MoneyError, formatPaisa, rupeesToPaisa } from '@/domain/money';
import { parseQuantityMilli } from '@/domain/quantity';
import type { ProductUnit } from '@/domain/catalogue/products';

type PerUnitCase = {
  name: string;
  qty: string;
  unit: ProductUnit;
  price: string; // rupees per priceUnit
  priceUnit: ProductUnit;
  lineTotal: number; // paisa
  unitPrice: number; // paisa per billed unit
};

function perUnit(c: PerUnitCase): BillLineInput {
  return {
    quantityMilli: parseQuantityMilli(c.qty, c.unit),
    unit: c.unit,
    pricing: { kind: 'per_unit', pricePaisa: rupeesToPaisa(c.price), priceUnit: c.priceUnit },
  };
}

// units x price types. Every expected value was worked out by hand.
const perUnitCases: PerUnitCase[] = [
  // --- the two examples from the task plan ---
  { name: '3 kg atta @ Rs 100/kg', qty: '3', unit: 'kg', price: '100', priceUnit: 'kg', lineTotal: 30000, unitPrice: 10000 },
  { name: '2 anday @ Rs 120/dozen', qty: '2', unit: 'piece', price: '120', priceUnit: 'dozen', lineTotal: 2000, unitPrice: 1000 },
  // --- B4: used to show Rs 60.01 because of the 4-decimal round ---
  { name: '2 piece @ Rs 360/dozen (B4)', qty: '2', unit: 'piece', price: '360', priceUnit: 'dozen', lineTotal: 6000, unitPrice: 3000 },
  { name: '1 piece @ Rs 360/dozen', qty: '1', unit: 'piece', price: '360', priceUnit: 'dozen', lineTotal: 3000, unitPrice: 3000 },
  { name: '5 piece @ Rs 360/dozen', qty: '5', unit: 'piece', price: '360', priceUnit: 'dozen', lineTotal: 15000, unitPrice: 3000 },
  { name: '6 piece @ Rs 360/dozen', qty: '6', unit: 'piece', price: '360', priceUnit: 'dozen', lineTotal: 18000, unitPrice: 3000 },
  { name: '1 dozen @ Rs 360/dozen', qty: '1', unit: 'dozen', price: '360', priceUnit: 'dozen', lineTotal: 36000, unitPrice: 36000 },
  { name: '0.5 dozen @ Rs 360/dozen', qty: '0.5', unit: 'dozen', price: '360', priceUnit: 'dozen', lineTotal: 18000, unitPrice: 36000 },
  { name: '2 dozen @ Rs 30/piece', qty: '2', unit: 'dozen', price: '30', priceUnit: 'piece', lineTotal: 72000, unitPrice: 36000 },
  { name: '12 piece @ Rs 30/piece', qty: '12', unit: 'piece', price: '30', priceUnit: 'piece', lineTotal: 36000, unitPrice: 3000 },
  // --- price per dozen that does not divide evenly: rounded once, on the line ---
  { name: '3 piece @ Rs 100/dozen', qty: '3', unit: 'piece', price: '100', priceUnit: 'dozen', lineTotal: 2500, unitPrice: 833 },
  { name: '1 piece @ Rs 100/dozen', qty: '1', unit: 'piece', price: '100', priceUnit: 'dozen', lineTotal: 833, unitPrice: 833 },
  { name: '2 piece @ Rs 100/dozen', qty: '2', unit: 'piece', price: '100', priceUnit: 'dozen', lineTotal: 1667, unitPrice: 833 },
  // --- weight ---
  { name: '500 gram @ Rs 200/kg', qty: '500', unit: 'gram', price: '200', priceUnit: 'kg', lineTotal: 10000, unitPrice: 20 },
  { name: '750 gram @ Rs 160/kg', qty: '750', unit: 'gram', price: '160', priceUnit: 'kg', lineTotal: 12000, unitPrice: 16 },
  { name: '100 gram @ Rs 9/gram', qty: '100', unit: 'gram', price: '9', priceUnit: 'gram', lineTotal: 90000, unitPrice: 900 },
  { name: '1 pao @ Rs 560/kg', qty: '1', unit: 'pao', price: '560', priceUnit: 'kg', lineTotal: 14000, unitPrice: 14000 },
  { name: '2 pao @ Rs 240/kg', qty: '2', unit: 'pao', price: '240', priceUnit: 'kg', lineTotal: 12000, unitPrice: 6000 },
  { name: '3 kg @ Rs 60/pao', qty: '3', unit: 'kg', price: '60', priceUnit: 'pao', lineTotal: 72000, unitPrice: 24000 },
  { name: '2.5 kg @ Rs 40/kg', qty: '2.5', unit: 'kg', price: '40', priceUnit: 'kg', lineTotal: 10000, unitPrice: 4000 },
  { name: '0.3 kg @ Rs 10/kg (float gives 3.0000000000000004)', qty: '0.3', unit: 'kg', price: '10', priceUnit: 'kg', lineTotal: 300, unitPrice: 1000 },
  { name: '0.7 kg @ Rs 3/kg (float gives 2.0999999999999996)', qty: '0.7', unit: 'kg', price: '3', priceUnit: 'kg', lineTotal: 210, unitPrice: 300 },
  { name: '1 kg @ 1 paisa/kg', qty: '1', unit: 'kg', price: '0.01', priceUnit: 'kg', lineTotal: 1, unitPrice: 1 },
  { name: '10 gram @ Rs 0.50/kg (exact half paisa -> up)', qty: '10', unit: 'gram', price: '0.5', priceUnit: 'kg', lineTotal: 1, unitPrice: 0 },
  // --- volume ---
  { name: '1.5 litre @ Rs 200/litre', qty: '1.5', unit: 'litre', price: '200', priceUnit: 'litre', lineTotal: 30000, unitPrice: 20000 },
  { name: '0.25 litre @ Rs 520/litre', qty: '0.25', unit: 'litre', price: '520', priceUnit: 'litre', lineTotal: 13000, unitPrice: 52000 },
  // --- packet ---
  { name: '1 packet @ Rs 60/packet', qty: '1', unit: 'packet', price: '60', priceUnit: 'packet', lineTotal: 6000, unitPrice: 6000 },
  { name: '3 packet @ Rs 60.50/packet', qty: '3', unit: 'packet', price: '60.5', priceUnit: 'packet', lineTotal: 18150, unitPrice: 6050 },
  { name: '0.5 packet @ Rs 80/packet', qty: '0.5', unit: 'packet', price: '80', priceUnit: 'packet', lineTotal: 4000, unitPrice: 8000 },
];

describe('computeLine, per-unit price (units x price units)', () => {
  it.each(perUnitCases)('$name', (c) => {
    const result = computeLine(perUnit(c));
    expect(result.lineTotalPaisa).toBe(c.lineTotal);
    expect(result.unitPricePaisa).toBe(c.unitPrice);
    expect(Number.isInteger(result.lineTotalPaisa)).toBe(true);
  });

  it('shows the plan examples exactly as the shopkeeper expects', () => {
    const atta = computeLine(perUnit(perUnitCases[0]));
    expect(formatPaisa(atta.lineTotalPaisa)).toBe('Rs. 300.00');

    const anday = computeLine(perUnit(perUnitCases[1]));
    expect(formatPaisa(anday.lineTotalPaisa)).toBe('Rs. 20.00');
  });

  it('B4: 2 anday at Rs 360/dozen is Rs 60.00, not Rs 60.01', () => {
    const line = computeLine(perUnit(perUnitCases[2]));
    expect(formatPaisa(line.lineTotalPaisa)).toBe('Rs. 60.00');
  });

  it('a dozen and 12 pieces cost the same', () => {
    const dozen = computeLine(perUnit({ ...perUnitCases[6] }));
    const pieces = computeLine(perUnit({ ...perUnitCases[5], qty: '12', price: '360' }));
    expect(pieces.lineTotalPaisa).toBe(dozen.lineTotalPaisa);
  });

  it('doubling the quantity doubles an exact total', () => {
    for (const c of perUnitCases.filter((x) => x.lineTotal % 2 === 0 && x.lineTotal > 100)) {
      const double = computeLine({
        ...perUnit(c),
        quantityMilli: parseQuantityMilli(c.qty, c.unit) * 2,
      });
      // not strict for rounded lines: allow 1 paisa
      expect(Math.abs(double.lineTotalPaisa - 2 * c.lineTotal)).toBeLessThanOrEqual(1);
    }
  });
});

describe('computeLine, spoken TOTAL price', () => {
  const totalCases: { name: string; qty: string; unit: ProductUnit; total: string; lineTotal: number; unitPrice: number }[] = [
    { name: '3 kg for Rs 300', qty: '3', unit: 'kg', total: '300', lineTotal: 30000, unitPrice: 10000 },
    { name: '3 kg for Rs 100 (not divisible)', qty: '3', unit: 'kg', total: '100', lineTotal: 10000, unitPrice: 3333 },
    { name: '500 gram for Rs 75', qty: '500', unit: 'gram', total: '75', lineTotal: 7500, unitPrice: 15 },
    { name: '2 piece for Rs 50', qty: '2', unit: 'piece', total: '50', lineTotal: 5000, unitPrice: 2500 },
    { name: '1 dozen for Rs 330', qty: '1', unit: 'dozen', total: '330', lineTotal: 33000, unitPrice: 33000 },
    { name: '2 pao for Rs 120', qty: '2', unit: 'pao', total: '120', lineTotal: 12000, unitPrice: 6000 },
    { name: '1.5 litre for Rs 310', qty: '1.5', unit: 'litre', total: '310', lineTotal: 31000, unitPrice: 20667 },
    { name: '3 packet for Rs 100', qty: '3', unit: 'packet', total: '100', lineTotal: 10000, unitPrice: 3333 },
  ];

  it.each(totalCases)('$name', (c) => {
    const result = computeLine({
      quantityMilli: parseQuantityMilli(c.qty, c.unit),
      unit: c.unit,
      pricing: { kind: 'total', totalPaisa: rupeesToPaisa(c.total) },
    });
    expect(result.lineTotalPaisa).toBe(c.lineTotal);
    expect(result.unitPricePaisa).toBe(c.unitPrice);
  });

  it('keeps the spoken total even when the unit price had to be rounded', () => {
    const result = computeLine({
      quantityMilli: 3000,
      unit: 'kg',
      pricing: { kind: 'total', totalPaisa: 10000 },
    });
    // 3 x 33.33 = 99.99, but the customer was told Rs 100.00
    expect(result.lineTotalPaisa).toBe(10000);
  });
});

describe('computeLine, bad input', () => {
  it('refuses a rate in another unit family', () => {
    expect(() =>
      computeLine({
        quantityMilli: 2000,
        unit: 'kg',
        pricing: { kind: 'per_unit', pricePaisa: 36000, priceUnit: 'dozen' },
      }),
    ).toThrow(MoneyError);
  });

  it.each([0, -1, 1.5, Number.NaN])('refuses quantity %p', (quantityMilli) => {
    expect(() =>
      computeLine({
        quantityMilli,
        unit: 'kg',
        pricing: { kind: 'per_unit', pricePaisa: 100, priceUnit: 'kg' },
      }),
    ).toThrow(MoneyError);
  });
});

describe('computeBill, the one total function', () => {
  const atta = perUnit(perUnitCases[0]); // Rs 300.00
  const anday = perUnit(perUnitCases[1]); // Rs 20.00

  it('adds the lines: 300.00 + 20.00 = 320.00', () => {
    const bill = computeBill([atta, anday]);
    expect(bill.subtotalPaisa).toBe(32000);
    expect(bill.totalPaisa).toBe(32000);
    expect(bill.lines.map((l) => l.lineTotalPaisa)).toEqual([30000, 2000]);
    expect(bill.issues).toEqual([]);
  });

  it('subtracts the discount from the total', () => {
    const bill = computeBill([atta, anday], 2050);
    expect(bill.subtotalPaisa).toBe(32000);
    expect(bill.totalPaisa).toBe(29950);
  });

  it('works out the udhaar left after a partial payment', () => {
    const bill = computeBill([atta, anday], 0, 20000);
    expect(bill.paidPaisa).toBe(20000);
    expect(bill.outstandingPaisa).toBe(12000);
  });

  it('treats "not paid yet" (null) as zero', () => {
    const bill = computeBill([atta], 0, null);
    expect(bill.paidPaisa).toBe(0);
    expect(bill.outstandingPaisa).toBe(30000);
  });

  it('flags a discount bigger than the subtotal', () => {
    const bill = computeBill([anday], 5000);
    expect(bill.issues).toContain('discount_exceeds_subtotal');
  });

  it('flags a payment bigger than the total', () => {
    const bill = computeBill([anday], 0, 2001);
    expect(bill.issues).toContain('paid_exceeds_total');
    expect(bill.outstandingPaisa).toBe(0);
  });

  it('an empty bill is zero', () => {
    const bill = computeBill([]);
    expect(bill.subtotalPaisa).toBe(0);
    expect(bill.totalPaisa).toBe(0);
  });

  it('rule test: total = sum(lines) - discount for 500 generated bills', () => {
    // small deterministic generator so a failure is reproducible
    let seed = 12345;
    const next = (max: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % max;
    };

    const units: ProductUnit[] = ['kg', 'gram', 'pao', 'litre', 'piece', 'dozen', 'packet'];
    const familyUnits: Record<string, ProductUnit[]> = {
      weight: ['kg', 'gram', 'pao'],
      volume: ['litre'],
      count: ['piece', 'dozen'],
      packet: ['packet'],
    };
    const familyOf = (u: ProductUnit) =>
      Object.keys(familyUnits).find((f) => familyUnits[f].includes(u)) as string;

    for (let i = 0; i < 500; i += 1) {
      const lineCount = 1 + next(6);
      const inputs: BillLineInput[] = [];

      for (let j = 0; j < lineCount; j += 1) {
        const unit = units[next(units.length)];
        const sameFamily = familyUnits[familyOf(unit)];
        const priceUnit = sameFamily[next(sameFamily.length)];
        inputs.push({
          quantityMilli: 1 + next(50000),
          unit,
          pricing:
            next(4) === 0
              ? { kind: 'total', totalPaisa: next(500000) }
              : { kind: 'per_unit', pricePaisa: next(300000), priceUnit },
        });
      }

      const subtotal = computeBill(inputs).subtotalPaisa;
      const discount = subtotal === 0 ? 0 : next(subtotal + 1);
      const bill = computeBill(inputs, discount);

      const sumOfLines = bill.lines.reduce((sum, line) => sum + line.lineTotalPaisa, 0);
      expect(bill.subtotalPaisa).toBe(sumOfLines);
      expect(bill.totalPaisa).toBe(sumOfLines - discount);
      expect(Number.isInteger(bill.totalPaisa)).toBe(true);
      expect(bill.issues).toEqual([]);
    }
  });
});
