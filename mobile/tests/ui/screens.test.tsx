/** Task 19: UI tests with React Native Testing Library. Fake services, no database, no network. */
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Alert, Text } from 'react-native';

import ErrorBoundary from '@/shared/ui/ErrorBoundary';
import BillScreen from '@/features/billing/BillScreen';
import LoginScreen from '@/features/authentication/LoginScreen';
import ProductsScreen from '@/features/products/ProductsScreen';
import { useSessionStore } from '@/state/sessionStore';
import { emptyCart, useCartStore } from '@/state/cartStore';

import { cheeni, fakeServices, withServices } from '../helpers/uiServices';

const mockReplace = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({
    replace: (...a: unknown[]) => mockReplace(...a),
    push: (...a: unknown[]) => mockPush(...a),
    back: jest.fn(),
  }),
  router: { replace: (...a: unknown[]) => mockReplace(...a), push: (...a: unknown[]) => mockPush(...a), back: jest.fn() },
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, []),
}));

const noDrafts = { load: jest.fn(async () => null), save: jest.fn(async () => undefined), clear: jest.fn(async () => undefined) };

beforeEach(() => {
  jest.clearAllMocks();
  useSessionStore.getState().setSession(null, null);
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
  afterEach(() => jest.restoreAllMocks());

  it.each([
    [null],
    [{ id: 's1', name: 'Test Shop' }],
  ])('establishes the correct protected session for shop %j', async (shop) => {
    const auth = {
      signInWithGoogle: jest.fn(async () => ({
        verified: true as const,
        account_id: 'google-test-account',
        email: 'test@example.com',
        name: 'Test User',
      })),
      saveSession: jest.fn(async () => undefined),
      getSession: jest.fn(async () => null),
      clearSession: jest.fn(async () => undefined),
    };

    const shops = {
      endSession: jest.fn(async () => undefined),
      startGoogleSession: jest.fn(async () => shop),
    };

    await render(
      withServices(fakeServices({ auth, shops, account: { getShop: jest.fn(async () => null) } }), <LoginScreen />),
    );

    await userEvent.press(
      screen.getByRole('button', { name: 'Continue with Google' }),
    );

    await waitFor(() => {
      const session = useSessionStore.getState();

      expect(session.checked).toBe(true);
      expect(session.accountId).toBe('google-test-account');
      expect(session.shop).toEqual(shop);
    });

    expect(mockReplace).not.toHaveBeenCalled();

    expect(auth.signInWithGoogle).toHaveBeenCalledTimes(1);
    expect(shops.startGoogleSession).toHaveBeenCalledWith(
      'google-test-account',
    );
    expect(auth.saveSession).toHaveBeenCalledWith(
      'google-test-account',
    );
  });

  it('stays on login when Google sign-in is cancelled', async () => {
    const auth = { signInWithGoogle: jest.fn(async () => null) };
    await render(withServices(fakeServices({ auth }), <LoginScreen />));
    await userEvent.press(screen.getByRole('button', { name: 'Continue with Google' }));
    await waitFor(() => expect(auth.signInWithGoogle).toHaveBeenCalled());
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('shows an error when Google authentication fails', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const auth = {
      signInWithGoogle: jest.fn(async () => {
        throw new Error('Verification failed');
      }),
    };

    await render(withServices(fakeServices({ auth }), <LoginScreen />));
    await userEvent.press(screen.getByRole('button', { name: 'Continue with Google' }));
    await waitFor(() => expect(alert).toHaveBeenCalledWith(
      'Google Sign-In',
      'Verification failed',
    ));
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
