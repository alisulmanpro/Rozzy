/** Task 19: Settings screen: shop info, language change, logout asks first. */
import { Alert } from 'react-native';
import { render, screen, userEvent } from '@testing-library/react-native';

import SettingsScreen from '@/features/settings/SettingsScreen';

import { fakeServices, withServices } from '../helpers/uiServices';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  router: { replace: (...a: unknown[]) => mockReplace(...a), push: jest.fn(), back: jest.fn() },
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, []),
}));
jest.mock('@/features/settings/components/CloudCard', () => () => null);
jest.mock('@/features/settings/components/PrivacyCard', () => () => null);
jest.mock('@/features/settings/components/ServerCard', () => () => null);
jest.mock('@/features/settings/components/DeveloperCard', () => () => null);

const shop = { id: 's1', name: 'Khan General Store', city: 'Multan', language: 'Roman Urdu', bill_footer: null };

function setup() {
  const shops = { getActive: jest.fn(async () => shop), updateLanguage: jest.fn(async () => undefined) };
  return { shops, tree: withServices(fakeServices({ shops }), <SettingsScreen />) };
}

describe('SettingsScreen', () => {
  afterEach(() => jest.restoreAllMocks());

  it('shows shop name and city inside Shop Profile', async () => {
    await render(setup().tree);
    await userEvent.press(screen.getByRole('button', { name: 'Shop Profile' }));
    expect(await screen.findByText('Khan General Store')).toBeTruthy();
    expect(screen.getByText('Multan')).toBeTruthy();
  });

  it('shows Urdu female assistant preferences', async () => {
    await render(setup().tree);
    await userEvent.press(screen.getByRole('button', { name: 'Voice Assistant' }));
    expect(screen.getByText('Urdu')).toBeTruthy();
    expect(screen.getByText('Female')).toBeTruthy();
    expect(screen.getByText('Hello Rozzy')).toBeTruthy();
  });

  it('asks before signing out', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await render(setup().tree);
    await userEvent.press(screen.getByRole('button', { name: 'Sign Out' }));
    expect(alert).toHaveBeenCalled();
    expect(alert.mock.calls[0][0]).toBe('Sign Out');
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
