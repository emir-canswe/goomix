import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // Change this to your own reverse-domain id BEFORE the first store upload.
  // It can never be changed once the app is published.
  appId: 'com.goomix.colormerge',
  appName: 'Goomix',
  webDir: 'dist',
  backgroundColor: '#ffe9f1',
  android: {
    backgroundColor: '#ffe9f1',
  },
  ios: {
    contentInset: 'never',
    backgroundColor: '#ffe9f1',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: false,
      backgroundColor: '#ffe9f1',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
      splashFullScreen: true,
      splashImmersive: true,
    },
  },
};

export default config;
