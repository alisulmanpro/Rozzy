/** Task 19: Settings screen: shop info, language change, logout asks first. */
import { Alert } from 'react-native';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';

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
  it('shows the shop name and city', async () => {
    await render(setup().tree);
    expect(await screen.findByText('Khan General Store')).toBeTruthy();
    expect(screen.getByText(/Multan/)).toBeTruthy();
  });

  it('saves the language when it is changed', async () => {
    const { shops, tree } = setup();
    await render(tree);
    await screen.findByText('Khan General Store');
    await userEvent.press(screen.getByText('Punjabi'));
    await waitFor(() => expect(shops.updateLanguage).toHaveBeenCalledWith('s1', 'Punjabi'));
  });

  it('asks before logging out', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await render(setup().tree);
    await screen.findByText('Khan General Store');
    await userEvent.press(screen.getByText(/Logout/i));
    expect(alert).toHaveBeenCalled();
    expect(alert.mock.calls[0][0]).toBe('Logout');
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
