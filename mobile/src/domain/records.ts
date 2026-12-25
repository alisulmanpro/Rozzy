/**
 * The app's records (what the data layer gives the screens). Plain types only:
 * domain code uses them without importing the database.
 */
import type { ProductUnit } from '@/domain/catalogue/products';
import type { Paisa } from '@/domain/money';

// from productRepository
export type ProductRecord = {
  id: string;
  shop_id: string;
  name: string;
  aliases: string[];
  barcode: string | null;
  unit: ProductUnit;
  /** Price per `unit`, in whole paisa. */
  pricePaisa: Paisa;
  /** Stock in milli-units (see domain/quantity.ts). Can be negative. */
  stockMilli: number;
  lowStockMilli: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

// from productRepository
export type CreateProductInput = {
  name: string;
  aliases?: string[];
  barcode?: string;
  unit: ProductUnit;
  pricePaisa: Paisa;
  stockMilli?: number;
  lowStockMilli?: number;
};

// from productRepository
export type UpdateProductInput = CreateProductInput;

// from customerRepository
export type CustomerRecord = {
  id: string;
  shop_id: string;
  name: string;
  phone: string | null;
  outstandingPaisa: number;
  created_at: string;
  updated_at: string;
};

// from customerRepository
export type CreateCustomerInput = {
  name: string;
  phone?: string;
};

// from billRepository
export type BillPaymentMethod = 'cash' | 'bank' | 'other';

// from billRepository
export type StockMovementType = 'sale' | 'restock' | 'adjustment' | 'return';

// from billRepository
export type StockMovementRecord = {
  id: string;
  shop_id: string;
  product_id: string;
  bill_id: string | null;
  movement_type: StockMovementType;
  quantity_milli: number;
  previous_stock_milli: number;
  resulting_stock_milli: number;
  notes: string | null;
  created_at: string;
};

// from billRepository
export type BillPaymentStatus = 'paid' | 'partial' | 'udhaar';

// from billRepository
export type CreateBillItemInput = {
  productId?: string | null;
  productName?: string;
  /** Decimal number or text in `unit`, e.g. "2.5". */
  quantity: string | number;
  /** The unit the customer asked in. Defaults to the product's unit ('piece' for custom items). */
  unit?: ProductUnit;
  /** Rupees per `priceUnit`. Defaults to the catalogue price for catalogue items. */
  unitPrice?: string | number;
  /** The unit the rate is "per". Defaults to `unit`. */
  priceUnit?: ProductUnit;
  /** Rupees for the whole line, when the shopkeeper said the total. Wins over `unitPrice`. */
  lineTotal?: string | number;
};

// from billRepository
export type CreateBillInput = {
  voiceSession?: {
    accountId: string;
    shopId: string;
  };
  items: CreateBillItemInput[];
  customerId?: string | null;
  discountPaisa?: Paisa;
  paidPaisa: Paisa;
  paymentMethod?: BillPaymentMethod | null;
  notes?: string;
  /**
   * Made once when the Bill screen opens (B14). Saving twice with the same id gives the
   * same bill back instead of a second bill, so a double tap or a retry is safe.
   */
  clientBillId?: string;
};

// from billRepository
export type BillItemRecord = {
  id: string;
  bill_id: string;
  product_id: string | null;
  product_name: string;
  quantity_milli: number;
  unit: string;
  unit_price_paisa: number;
  line_total_paisa: number;
};

// from billRepository
export type BillRecord = {
  id: string;
  shop_id: string;
  bill_number: string;
  customer_id: string | null;
  bill_status: 'draft' | 'finalized' | 'cancelled';
  subtotal_paisa: number;
  discount_paisa: number;
  total_paisa: number;
  paid_paisa: number;
  payment_status: BillPaymentStatus;
  payment_method: BillPaymentMethod | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  client_bill_id: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  outstandingPaisa: number;
  items: BillItemRecord[];
};

// from billRepository
export type CancelBillResult = {
  bill: BillRecord;
  /** Cash the customer already paid for this bill: the shopkeeper gives it back. */
  refundPaisa: Paisa;
};

// from customerLedgerRepository
export type PaymentMethod = 'cash' | 'bank' | 'other';

// from customerLedgerRepository
export type CustomerLedgerEntry = {
  id: string;
  entry_type: 'bill_udhaar' | 'payment_received' | 'adjustment';
  direction: 'debit' | 'credit';
  amount_paisa: number;
  payment_method: string | null;
  notes: string | null;
  created_at: string;
  bill_number: string | null;
};

// from customerLedgerRepository
export type RecordPaymentInput = {
  customerId: string;
  amountPaisa: number; // whole paisa
  paymentMethod?: PaymentMethod;
  notes?: string;
};

// from shopRepository
export type Shop = {
  id: string;
  name: string;
  city: string | null;
  language: string;
  bill_footer: string | null;
  created_at: string;
  updated_at: string;
};

// from shopRepository
export type CreateShopInput = {
  /** Set when restoring the account's shop from the cloud, so both sides keep the same id. */
  id?: string;
  name: string;
  city?: string;
  language?: string;
  billFooter?: string;
};

// from dashboardRepository
export type DashboardSummary = {
  saleTotalPaisa: number;
  billCount: number;
  udhaarTotalPaisa: number;
  recentBills: BillRecord[];
};
