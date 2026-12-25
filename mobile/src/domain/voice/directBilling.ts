import type { ParsedItem } from '@/domain/nlu';
import type { CreateBillItemInput } from '@/domain/records';
import { computeBill, type BillLineInput } from '@/domain/billing';
import { parseQuantityMilli, areSameFamily } from '@/domain/quantity';
import { rupeesToPaisa } from '@/domain/money';
import { reconcileNluUnit } from '@/domain/units';
import { catalogueIdToName } from '@/domain/catalogue/products';

export type DirectBillingResult =
  | {
      ok: true;
      items: CreateBillItemInput[];
      totalPaisa: number;
    }
  | {
      ok: false;
      message: string;
    };

export function prepareDirectVoiceBill(
  parsedItems: readonly ParsedItem[],
): DirectBillingResult {
  const items: CreateBillItemInput[] = [];
  const lines: BillLineInput[] = [];

  if (parsedItems.length === 0) {
    return {
      ok: false,
      message: 'جی، items بولیں۔',
    };
  }

  try {
    for (const item of parsedItems) {
      const name = item.surface?.trim() ||
        (item.product && item.product !== 'unknown'
          ? catalogueIdToName(item.product)
          : '');

      if (!name || name.length > 150) {
        return {
          ok: false,
          message: 'Item کا نام دوبارہ بولیں۔',
        };
      }

      if (
        item.needs_review ||
        !Number.isFinite(item.confidence) ||
        item.confidence < 0.9
      ) {
        return {
          ok: false,
          message: 'Sorry، item کی details دوبارہ بولیں۔',
        };
      }

      const unit = reconcileNluUnit(item.unit).productUnit;

      if (!unit || item.qty === null) {
        return {
          ok: false,
          message: 'Quantity اور unit بولیں۔',
        };
      }

      const quantityMilli = parseQuantityMilli(item.qty, unit);

      if (
        item.price === null ||
        !Number.isFinite(item.price) ||
        item.price <= 0
      ) {
        return {
          ok: false,
          message: 'Item کا rate بولیں۔',
        };
      }

      const pricePaisa = rupeesToPaisa(item.price);

      if (pricePaisa <= 0) {
        return {
          ok: false,
          message: 'صحیح rate بولیں۔',
        };
      }

      const base: CreateBillItemInput = {
        productId: null,
        productName: name,
        quantity: item.qty,
        unit,
      };

      if (item.price_type === 'total') {
        items.push({ ...base, lineTotal: item.price });

        lines.push({
          quantityMilli,
          unit,
          pricing: {
            kind: 'total',
            totalPaisa: pricePaisa,
          },
        });

        continue;
      }

      if (item.price_type !== 'per_unit') {
        return {
          ok: false,
          message: 'یہ per unit rate ہے یا total price؟',
        };
      }

      const priceUnit = item.price_per
        ? reconcileNluUnit(item.price_per).productUnit
        : unit;

      if (!priceUnit || !areSameFamily(unit, priceUnit)) {
        return {
          ok: false,
          message: 'Quantity اور rate کی unit دوبارہ بولیں۔',
        };
      }

      items.push({
        ...base,
        unitPrice: item.price,
        priceUnit,
      });

      lines.push({
        quantityMilli,
        unit,
        pricing: {
          kind: 'per_unit',
          pricePaisa,
          priceUnit,
        },
      });
    }

    return {
      ok: true,
      items,
      totalPaisa: computeBill(lines).totalPaisa,
    };
  } catch {
    return {
      ok: false,
      message: 'Sorry، quantity یا rate دوبارہ بولیں۔',
    };
  }
}
