import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Alert, type AlertButton } from 'react-native';

import ProfileScreen from '@/features/profile/ProfileScreen';
import ShopSetupScreen from '@/features/shop/ShopSetupScreen';
import { useSessionStore } from '@/state/sessionStore';

import { fakeServices, withServices } from '../helpers/uiServices';

jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn() }) }));

const shop = { id: 's1', name: 'Ali Store', city: null, language: 'Roman Urdu', bill_footer: null, created_at: '', updated_at: '' };

const services = () => {
  const account = {
    getProfile: jest.fn(async () => ({ email: 'a@b.c', fullName: 'Ali', photoUrl: null })),
    updateFullName: jest.fn(async () => undefined),
    updatePhoto: jest.fn(async () => undefined),
    getShop: jest.fn(async () => ({ id: 's1', name: 'Ali Store', address: null })),
    saveShop: jest.fn(async () => undefined),
    signOut: jest.fn(async () => undefined),
    delete: jest.fn(async () => undefined),
  };
  const device = {
    pickPhoto: jest.fn(async () => ({ uri: 'file:///a.jpg', mimeType: 'image/jpeg' })),
    detectLocation: jest.fn(async () => ({ latitude: 1, longitude: 2, accuracyM: 3, address: null, city: 'Narowal' })),
  };
  const shops = { updateName: jest.fn(async () => undefined), create: jest.fn(async () => shop), startGoogleSession: jest.fn(async () => null), endSession: jest.fn(async () => undefined) };
  const auth = { getSession: jest.fn(async () => 'google-1'), clearSession: jest.fn(async () => undefined), signOutGoogle: jest.fn(async () => undefined) };
  const cloud = { status: jest.fn(async () => ({ enabled: false })) };
  const database = { wipe: jest.fn(async () => undefined) };
  return { account, device, shops, auth, cloud, database };
};

/** Presses the confirming button of every Alert that offers one. */
const confirmAlerts = () =>
  jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons?: AlertButton[]) => {
    buttons?.find((b) => b.style === 'destructive')?.onPress?.();
  });

beforeEach(() => useSessionStore.getState().setSession('google-1', shop));
afterEach(() => jest.restoreAllMocks());

it('updates full name, shop name and photo', async () => {
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const fake = services();
  await render(withServices(fakeServices(fake), <ProfileScreen />));
  await waitFor(() => expect(screen.getByLabelText('Full name').props.value).toBe('Ali'));
  await userEvent.type(screen.getByLabelText('Full name'), ' Sulman');
  await userEvent.type(screen.getByLabelText('Shop name'), ' 2');
  await userEvent.press(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(fake.shops.updateName).toHaveBeenCalledWith('s1', 'Ali Store 2'));
  expect(fake.account.updateFullName).toHaveBeenCalledWith('Ali Sulman');
  await userEvent.press(screen.getByRole('button', { name: 'Photo badlein' }));
  await waitFor(() => expect(fake.account.updatePhoto).toHaveBeenCalled());
});

it('logs out after confirmation and keeps the phone data', async () => {
  confirmAlerts();
  const fake = services();
  await render(withServices(fakeServices(fake), <ProfileScreen />));
  await userEvent.press(await screen.findByRole('button', { name: 'Logout' }));
  await waitFor(() => expect(useSessionStore.getState().accountId).toBeNull());
  expect(fake.account.signOut).toHaveBeenCalled();
  expect(fake.database.wipe).not.toHaveBeenCalled();
});

it('deletes the account and the phone data after confirmation', async () => {
  confirmAlerts();
  const fake = services();
  await render(withServices(fakeServices(fake), <ProfileScreen />));
  await userEvent.press(await screen.findByRole('button', { name: 'Delete Account' }));
  await waitFor(() => expect(fake.database.wipe).toHaveBeenCalled());
  expect(fake.account.delete).toHaveBeenCalled();
  expect(useSessionStore.getState().accountId).toBeNull();
});

it('keeps the phone data when the account could not be deleted', async () => {
  const alert = confirmAlerts();
  const fake = services();
  fake.account.delete.mockRejectedValue(new Error('offline'));
  await render(withServices(fakeServices(fake), <ProfileScreen />));
  await userEvent.press(await screen.findByRole('button', { name: 'Delete Account' }));
  await waitFor(() => expect(alert).toHaveBeenCalledWith('Account delete nahi hua', 'offline'));
  expect(fake.database.wipe).not.toHaveBeenCalled();
});

it('registers a shop with only its name and the detected location', async () => {
  useSessionStore.getState().setSession('google-1', null);
  const fake = services();
  await render(withServices(fakeServices(fake), <ShopSetupScreen />));
  await userEvent.type(screen.getByLabelText('Shop name *'), 'Ali Store');
  await userEvent.press(screen.getByRole('button', { name: 'Get Started' }));
  await waitFor(() => expect(useSessionStore.getState().shop).toEqual(shop));
  expect(fake.device.detectLocation).toHaveBeenCalled();
  expect(fake.account.saveShop).toHaveBeenCalledWith(expect.objectContaining({ name: 'Ali Store', location: expect.anything() }));
});
