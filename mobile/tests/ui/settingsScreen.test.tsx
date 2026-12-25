/** Task 19: Settings screen: profile link, voice preferences, logout asks first. */
import { Alert } from 'react-native';
import { render, screen, userEvent } from '@testing-library/react-native';

import SettingsScreen from '@/features/settings/SettingsScreen';

import { fakeServices, withServices } from '../helpers/uiServices';

const mockReplace = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: (...a: unknown[]) => mockPush(...a) }),
  router: { replace: (...a: unknown[]) => mockReplace(...a) },
}));
jest.mock('@/features/settings/components/CloudCard', () => () => null);
jest.mock('@/features/settings/components/PrivacyCard', () => () => null);
jest.mock('@/features/settings/components/ServerCard', () => () => null);
jest.mock('@/features/settings/components/DeveloperCard', () => () => null);

const setup = () => withServices(fakeServices(), <SettingsScreen />);

describe('SettingsScreen', () => {
  afterEach(() => jest.restoreAllMocks());

  it('opens the profile screen', async () => {
    await render(setup());
    await userEvent.press(screen.getByRole('button', { name: 'Profile' }));
    expect(mockPush).toHaveBeenCalledWith('/profile');
  });

  it('shows Urdu female assistant preferences', async () => {
    await render(setup());
    await userEvent.press(screen.getByRole('button', { name: 'Voice Assistant' }));
    expect(screen.getByText('Urdu')).toBeTruthy();
    expect(screen.getByText('Female')).toBeTruthy();
    expect(screen.getByText('Hello Rozzy')).toBeTruthy();
  });

  it('asks before signing out', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await render(setup());
    await userEvent.press(screen.getByRole('button', { name: 'Sign Out' }));
    expect(alert).toHaveBeenCalled();
    expect(alert.mock.calls[0][0]).toBe('Sign Out');
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
