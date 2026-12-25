/**
 * The app's services (Task 7): one object with everything the screens may ask the data layer.
 * Screens get it with `useServices()` and never import repositories or the database directly
 * (ESLint enforces this). Tests pass fakes: `createAppServices({ bills: fakeBills })`.
 */
import type {
  BillRecord,
  CancelBillResult,
  CreateBillInput,
  CreateCustomerInput,
  CreateProductInput,
  CreateShopInput,
  CustomerLedgerEntry,
  CustomerRecord,
  DashboardSummary,
  ProductRecord,
  RecordPaymentInput,
  Shop,
  UpdateProductInput,
} from '@/domain/records';
import type { AccountProfile, CloudShop, LocalProfile, ProfileEvent, ShopLocation } from '@/domain/account';

import * as accountApi from './api/account';
import * as api from './api/client';
import { detectLocation } from './device/location';
import { pickPhoto, removeSavedPhotos } from './device/photo';
import * as profileEvents from './events/profileEvents';
import * as profileRepo from './repositories/profileRepository';
import { signInWithGoogle, signOutGoogle } from './api/nativeGoogleAuth';
import {
  saveGoogleSession,
  getGoogleSession,
  clearGoogleSession,
} from './api/googleSession';
import { getDatabase } from './db/database';
import * as developerDatabase from './db/developerDatabase';
import { cloud as cloudApi, sendTrainingSample, type CloudStatus } from './sync/cloud';
import { createTelemetry, type Telemetry } from './telemetry/telemetry';
import * as deviceSettings from './repositories/deviceSettings';
import { phoneParser, type SentenceParser } from './parsers/sentenceParser';
import * as billRepo from './repositories/billRepository';
import * as cartDraftRepo from './repositories/cartDraftRepository';
import * as catalogueRepo from './repositories/catalogueSeeder';
import * as customerRepo from './repositories/customerRepository';
import * as dashboardRepo from './repositories/dashboardRepository';
import * as ledgerRepo from './repositories/customerLedgerRepository';
import * as productRepo from './repositories/productRepository';
import * as shopRepo from './repositories/shopRepository';

export interface BillService {
  create(input: CreateBillInput): Promise<BillRecord>;
  cancel(billId: string, reason?: string): Promise<CancelBillResult>;
  getById(billId: string): Promise<BillRecord | null>;
  list(search?: string, limit?: number, offset?: number): Promise<BillRecord[]>;
}

export interface ProductService {
  create(input: CreateProductInput): Promise<ProductRecord>;
  getById(productId: string): Promise<ProductRecord | null>;
  list(search?: string, limit?: number): Promise<ProductRecord[]>;
  update(productId: string, input: UpdateProductInput): Promise<ProductRecord>;
  remove(productId: string): Promise<void>;
  ensureCatalogueSeeded(shopId: string): Promise<number>;
}

export interface CustomerService {
  create(input: CreateCustomerInput): Promise<CustomerRecord>;
  getById(customerId: string): Promise<CustomerRecord | null>;
  list(search?: string): Promise<CustomerRecord[]>;
  ledger(customerId: string): Promise<CustomerLedgerEntry[]>;
  recordPayment(input: RecordPaymentInput): Promise<CustomerLedgerEntry>;
}

export interface ShopService {
  create(input: CreateShopInput, accountId?: string): Promise<Shop>;
  getActive(): Promise<Shop | null>;
  startSession(): Promise<Shop | null>;
  startGoogleSession(accountId: string): Promise<Shop | null>;
  endSession(): Promise<void>;
  updateLanguage(shopId: string, language: string): Promise<void>;
}

export interface CartDraftService {
  save<T>(data: T): Promise<void>;
  load<T>(): Promise<T | null>;
  clear(): Promise<void>;
}

export interface DashboardService {
  summary(): Promise<DashboardSummary>;
}

export interface CloudService {
  status(): Promise<CloudStatus>;
  enable(): Promise<CloudStatus>;
  join(code: string): Promise<CloudStatus>;
  syncNow(): Promise<CloudStatus>;
  disable(deleteCloudCopy: boolean): Promise<CloudStatus>;
}

export interface TelemetryService extends Telemetry {
  /** Shopkeeper agreed to share scrubbed voice sentences for retraining (Task 17). */
  isTrainingConsent(): Promise<boolean>;
  setTrainingConsent(enabled: boolean): Promise<void>;
  sendTrainingSample(sample: { text: string; final_items: unknown[] }): Promise<void>;
  isEnabled(): Promise<boolean>;
  setEnabled(enabled: boolean): Promise<void>;
}

export interface ServerSettings {
  defaultUrl: string;
  /** false in production builds: the address is fixed and the setting is hidden (Task 12). */
  editable: boolean;
  getUrl(): Promise<string>;
  setUrl(url: string): Promise<string>;
  test(url?: string): ReturnType<typeof api.testApiConnection>;
}

export interface DatabaseService {
  /** Removes everything on this phone (after the account is deleted). */
  wipe(): Promise<void>;
  /** Opens the database and runs migrations. The app waits for this before the first screen. */
  open(): Promise<void>;
  listTables(): Promise<string[]>;
  readRows(table: string, page: number): Promise<{ rows: Record<string, unknown>[]; total: number }>;
  flush(): Promise<void>;
}

export interface AccountService {
  signOut(): Promise<void>;
  getProfile(): Promise<AccountProfile>;
  updateFullName(fullName: string): Promise<void>;
  updatePhoto(photo: { uri: string; mimeType: string }): Promise<void>;
  getShop(): Promise<CloudShop | null>;
  saveShop(shop: { id?: string; name: string; location?: ShopLocation }): Promise<void>;
  delete(): Promise<void>;
}

/** The profile on this phone, and the events that carry its changes to the cloud. */
export interface ProfileService {
  get(accountId: string): Promise<LocalProfile>;
  cache(accountId: string, profile: AccountProfile): Promise<void>;
  save(accountId: string, changes: ProfileEvent[]): Promise<void>;
  flush(): Promise<void>;
  /** Stops sending; returns the function that starts it again. */
  pause(): Promise<() => void>;
  subscribe(listener: () => void): () => void;
}

export type AppServices = {
  profile: ProfileService;
  account: AccountService;
  device: {
    detectLocation(): Promise<ShopLocation>;
    pickPhoto(): Promise<{ uri: string; mimeType: string } | null>;
    removeSavedPhotos(): void;
  };
  auth: {
    signInWithGoogle: typeof signInWithGoogle;
    signOutGoogle: typeof signOutGoogle;
    saveSession: typeof saveGoogleSession;
    getSession: typeof getGoogleSession;
    clearSession: typeof clearGoogleSession;
  };
  database: DatabaseService;
  bills: BillService;
  products: ProductService;
  customers: CustomerService;
  shops: ShopService;
  cartDraft: CartDraftService;
  dashboard: DashboardService;
  parser: SentenceParser;
  server: ServerSettings;
  telemetry: TelemetryService;
  cloud: CloudService;
};

/** What a write changed, so screens showing it can read again (see state/dataVersion.ts). */
export type ChangedData = 'products' | 'customers' | 'bills' | 'shop';
export type OnDataChange = (...changed: ChangedData[]) => void;

/** Wraps a write so it reports what it changed once it succeeds. */
function reporting<A extends unknown[], R>(
  write: (...args: A) => Promise<R>,
  onChange: OnDataChange,
  changed: ChangedData[],
): (...args: A) => Promise<R> {
  return async (...args: A) => {
    const result = await write(...args);
    onChange(...changed);
    return result;
  };
}

export function createAppServices(
  overrides: Partial<AppServices> = {},
  onChange: OnDataChange = () => {},
): AppServices {
  // a bill moves stock, and udhaar moves the customer's balance
  const allData = ['bills', 'products', 'customers'] as ChangedData[];
  const billWrite = ['bills', 'products', 'customers'] as ChangedData[];

  const telemetry = createTelemetry({
    enabled: deviceSettings.getTelemetryEnabled,
    send: (events) => api.sendEvents(events),
  });

  return {
    account: {
      signOut: accountApi.signOutAccount,
      getProfile: accountApi.getProfile,
      updateFullName: accountApi.updateFullName,
      updatePhoto: accountApi.updatePhoto,
      getShop: accountApi.getCloudShop,
      saveShop: accountApi.saveCloudShop,
      delete: accountApi.deleteAccount,
    },
    device: { detectLocation, pickPhoto, removeSavedPhotos },
    profile: {
      get: profileRepo.getLocalProfile,
      cache: profileRepo.cacheProfile,
      save: reporting(profileRepo.saveProfileChanges, onChange, ['shop']),
      flush: profileEvents.flushProfileEvents,
      pause: profileEvents.pauseProfileEvents,
      subscribe: profileEvents.subscribeProfileEvents,
    },
    auth: {
      signInWithGoogle,
      signOutGoogle,
      saveSession: saveGoogleSession,
      getSession: getGoogleSession,
      clearSession: clearGoogleSession,
    },
    database: { wipe: developerDatabase.wipeLocalData, open: async () => void (await getDatabase()), listTables: developerDatabase.listDatabaseTables, readRows: developerDatabase.readDatabaseRows, flush: developerDatabase.flushLocalDatabase },
    bills: {
      create: reporting(billRepo.createBill, onChange, billWrite),
      cancel: reporting(billRepo.cancelBill, onChange, billWrite),
      getById: billRepo.getBillById,
      list: billRepo.listBills,
    },
    products: {
      create: reporting(productRepo.createProduct, onChange, ['products']),
      getById: productRepo.getProductById,
      list: productRepo.listProducts,
      update: reporting(productRepo.updateProduct, onChange, ['products']),
      remove: reporting(productRepo.deleteProduct, onChange, ['products']),
      ensureCatalogueSeeded: reporting(catalogueRepo.ensureShopCatalogueSeeded, onChange, ['products']),
    },
    customers: {
      create: reporting(customerRepo.createCustomer, onChange, ['customers']),
      getById: customerRepo.getCustomerById,
      list: customerRepo.listCustomers,
      ledger: ledgerRepo.listCustomerLedger,
      recordPayment: reporting(ledgerRepo.recordCustomerPayment, onChange, ['customers', 'bills']),
    },
    shops: {
      create: reporting(shopRepo.createShop, onChange, ['shop']),
      getActive: shopRepo.getActiveShop,
      startSession: reporting(shopRepo.startSession, onChange, ['shop']),
      startGoogleSession: reporting(shopRepo.startGoogleSession, onChange, ['shop']),
      endSession: reporting(shopRepo.endSession, onChange, ['shop', 'products', 'customers', 'bills']),
      updateLanguage: reporting(shopRepo.updateShopLanguage, onChange, ['shop']),
    },
    cartDraft: {
      save: cartDraftRepo.saveCartDraft,
      load: cartDraftRepo.loadCartDraft,
      clear: cartDraftRepo.clearCartDraft,
    },
    dashboard: { summary: dashboardRepo.getDashboardSummary },
    parser: phoneParser,
    server: {
      defaultUrl: api.DEFAULT_API_URL,
      editable: !api.IS_PRODUCTION,
      getUrl: api.getApiUrl,
      setUrl: api.setApiUrl,
      test: api.testApiConnection,
    },
    // sync changes bills, stock and customers behind the screens' back, so every screen reads again
    cloud: {
      status: cloudApi.status,
      enable: reporting(cloudApi.enable, onChange, allData),
      join: reporting(cloudApi.join, onChange, ['shop', ...allData]),
      syncNow: reporting(cloudApi.syncNow, onChange, allData),
      disable: cloudApi.disable,
    },
    telemetry: {
      track: telemetry.track,
      flush: telemetry.flush,
      isEnabled: deviceSettings.getTelemetryEnabled,
      setEnabled: deviceSettings.setTelemetryEnabled,
      isTrainingConsent: deviceSettings.getTrainingConsent,
      setTrainingConsent: deviceSettings.setTrainingConsent,
      sendTrainingSample,
    },
    ...overrides,
  };
}
