/** The Add/Edit product form as plain data + one check (Task 7: out of the screen). */
import { MoneyError, paisaToInputText, rupeesToPaisa } from './money';
import { formatQuantity, parseQuantityMilli } from './quantity';
import type { ProductUnit } from './catalogue/products';
import type { CreateProductInput, ProductRecord } from './records';

export type ProductForm = { name: string; unit: ProductUnit; price: string; stock: string; aliases: string[] };

export const emptyProductForm: ProductForm = { name: '', unit: 'kg', price: '', stock: '', aliases: [] };

export function productToForm(p: ProductRecord): ProductForm {
  return {
    name: p.name,
    unit: p.unit,
    price: paisaToInputText(p.pricePaisa),
    stock: formatQuantity(p.stockMilli, p.unit),
    aliases: p.aliases,
  };
}

/** Adds an alias unless it is empty, the name itself, or already there (any case). */
export function addAlias(form: ProductForm, text: string): string[] {
  const value = text.trim();
  const lower = value.toLowerCase();
  if (!value || lower === form.name.trim().toLowerCase() || form.aliases.some((a) => a.toLowerCase() === lower)) {
    return form.aliases;
  }
  return [...form.aliases, value];
}

export function formToProductInput(form: ProductForm): { ok: true; input: CreateProductInput } | { ok: false; error: string } {
  if (!form.name.trim()) return { ok: false, error: 'Cheez ka naam enter karein.' };

  let pricePaisa: number;
  try {
    if (form.price.trim() === '') throw new MoneyError('rate missing');
    pricePaisa = rupeesToPaisa(form.price);
  } catch {
    return { ok: false, error: 'Sahi rate enter karein.' };
  }

  let stockMilli: number;
  try {
    stockMilli = form.stock.trim() === '' ? 0 : parseQuantityMilli(form.stock, form.unit, { allowNegative: true, allowZero: true });
  } catch {
    return { ok: false, error: 'Sahi stock quantity enter karein.' };
  }

  return { ok: true, input: { name: form.name.trim(), aliases: form.aliases, unit: form.unit, pricePaisa, stockMilli } };
}
