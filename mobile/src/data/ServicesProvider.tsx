/**
 * Dependency injection for screens (Task 7).
 * The app wraps everything in <ServicesProvider>; a screen calls useServices().
 * Tests can pass their own services: <ServicesProvider services={fake}>.
 */
import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { bumpData } from '@/state/dataVersion';

import { createAppServices, type AppServices } from './services';

const ServicesContext = createContext<AppServices | null>(null);

let defaultServices: AppServices | null = null;

/** The real services, made once. Also used outside React (e.g. the cart draft sync). */
export function getAppServices(): AppServices {
  defaultServices ??= createAppServices({}, bumpData);
  return defaultServices;
}

export function ServicesProvider({ services, children }: { services?: AppServices; children: ReactNode }) {
  const value = useMemo(() => services ?? getAppServices(), [services]);
  return <ServicesContext.Provider value={value}>{children}</ServicesContext.Provider>;
}

export function useServices(): AppServices {
  // outside a provider (a quick test) the real services are used
  return useContext(ServicesContext) ?? getAppServices();
}
