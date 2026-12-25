/** Task 19: UI tests with React Native Testing Library. Fake services, no database, no network. */
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import ErrorBoundary from '@/shared/ui/ErrorBoundary';
import BillScreen from '@/features/billing/BillScreen';
import LoginScreen from '@/features/authentication/LoginScreen';
import ProductsScreen from '@/features/products/ProductsScreen';
import { emptyCart, useCartStore } from '@/state/cartStore';

import { cheeni, fakeServices, withServices } from '../helpers/uiServices';

const mockReplace = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { replace: (...a: unknown[]) => mockReplace(...a), push: (...a: unknown[]) => mockPush(...a), back: jest.fn() },
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, []),
}));

const noDrafts = { load: jest.fn(async () => null), save: jest.fn(async () => undefined), clear: jest.fn(async () => undefined) };

beforeEach(() => {
  jest.clearAllMocks();
  useCartStore.setState({ ...emptyCart() });
});

describe('ErrorBoundary', () => {
  it('shows a friendly message instead of a white screen, and can try again', async () => {
    let explode = true;
    const Bomb = () => (explode ? (() => { throw new Error('kharabi'); })() : <Text>theek hai</Text>);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const onError = jest.fn();
    await render(<ErrorBoundary onError={onError}><Bomb /></ErrorBoundary>);
    expect(onError).toHaveBeenCalled();
    explode = false;
    await userEvent.press(await screen.findByText(/Dobara try/i));
    expect(await screen.findByText('theek hai')).toBeTruthy();
  });
});

describe('LoginScreen', () => {
  it('opens the shop on this phone and goes home', async () => {
    const shops = { startSession: jest.fn(async () => ({ id: 's1', name: 'Test Store' })), getActive: jest.fn(async () => null) };
    await render(withServices(fakeServices({ shops }), <LoginScreen />));
    await userEvent.press(await screen.findByText('Dukaan kholein'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/home'));
  });

  it('goes to shop setup when the phone has no shop yet', async () => {
    const shops = { startSession: jest.fn(async () => null), getActive: jest.fn(async () => null) };
    await render(withServices(fakeServices({ shops }), <LoginScreen />));
    await userEvent.press(await screen.findByText('Dukaan kholein'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/shop-setup'));
  });

  it('shows an error message when loading fails', async () => {
    const shops = { startSession: jest.fn(async () => { throw new Error('db'); }), getActive: jest.fn(async () => null) };
    await render(withServices(fakeServices({ shops }), <LoginScreen />));
    await userEvent.press(await screen.findByText('Dukaan kholein'));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });
});

describe('ProductsScreen', () => {
  it('leaves an empty shop empty when opened', async () => {
    const ensureCatalogueSeeded = jest.fn();
    const products = { list: jest.fn(async () => []), ensureCatalogueSeeded };
    await render(withServices(fakeServices({ products }), <ProductsScreen />));
    expect(await screen.findByText('Abhi koi product nahi')).toBeTruthy();
    expect(ensureCatalogueSeeded).not.toHaveBeenCalled();
  });
});

describe('BillScreen (manual billing)', () => {
  const services = () =>
    fakeServices({
      products: { list: jest.fn(async () => [cheeni]) },
      customers: { list: jest.fn(async () => []) },
      cartDraft: noDrafts,
    });

  it('starts empty with the save button disabled', async () => {
    await render(withServices(services(), <BillScreen />));
    expect(await screen.findByText(/Bill items \(0\)/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Bill save karein/ })).toBeDisabled();
  });

  it('adds a product to the bill and shows the total', async () => {
    await render(withServices(services(), <BillScreen />));
    await userEvent.press(await screen.findByLabelText('Cheeni bill me add karein'));
    expect(await screen.findByText(/Bill items \(1\)/)).toBeTruthy();
    expect(useCartStore.getState().items).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Bill save karein/ })).toBeEnabled();
  });

  it('the mic button opens the voice screen', async () => {
    await render(withServices(services(), <BillScreen />));
    await userEvent.press(await screen.findByLabelText('Bol kar items add karein'));
    expect(mockPush).toHaveBeenCalledWith('/voice');
  });
});
