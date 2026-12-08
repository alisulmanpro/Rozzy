import { Redirect } from 'expo-router';

import ComponentsGallery from '@/features/dev/ComponentsGallery';

/** Dev builds only (Settings › Developer). */
export default function GalleryRoute() {
  if (!__DEV__) return <Redirect href="/home" />;
  return <ComponentsGallery />;
}
