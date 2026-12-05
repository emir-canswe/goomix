// Thin wrapper around native device features with browser fallbacks.
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { App } from '@capacitor/app';
import { Share } from '@capacitor/share';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { save } from './storage';
import type { Haptic } from './game';

export const isNative = Capacitor.isNativePlatform();
let lastHaptic = 0;

export function haptic(kind: Haptic) {
  if (!save.settings.haptics) return;
  const now = performance.now();
  if (now - lastHaptic < 45 && kind === 'light') return;
  lastHaptic = now;
  if (isNative) {
    if (kind === 'success') void Haptics.notification({ type: NotificationType.Success });
    else if (kind === 'warning') void Haptics.notification({ type: NotificationType.Warning });
    else void Haptics.impact({ style: kind === 'heavy' ? ImpactStyle.Heavy : kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light });
  } else if ('vibrate' in navigator && (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive !== false) {
    try {
      navigator.vibrate(kind === 'heavy' ? 40 : kind === 'medium' ? 18 : 8);
    } catch {
      /* ignore */
    }
  }
}

export interface NativeHooks {
  onBack(): void;
  onPause(): void;
  onResume(): void;
}

export async function initNative(h: NativeHooks) {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) h.onPause();
    else h.onResume();
  });
  if (!isNative) return;
  try {
    await StatusBar.setOverlaysWebView({ overlay: true });
    await StatusBar.hide();
  } catch {
    /* not available on all platforms */
  }
  void App.addListener('backButton', () => h.onBack());
  void App.addListener('pause', () => h.onPause());
  void App.addListener('resume', () => h.onResume());
}

export function setStatusStyle(dark: boolean) {
  if (!isNative) return;
  void StatusBar.setStyle({ style: dark ? Style.Light : Style.Dark }).catch(() => undefined);
}

export function hideSplash() {
  if (isNative) void SplashScreen.hide({ fadeOutDuration: 300 }).catch(() => undefined);
}

export function exitApp() {
  if (isNative) void App.exitApp();
}

export function openUrl(url: string) {
  window.open(url, '_blank');
}

/** Shares an image (data URL) plus text with the OS share sheet. */
export async function shareImage(dataUrl: string, text: string) {
  try {
    if (isNative) {
      const base64 = dataUrl.split(',')[1];
      const file = await Filesystem.writeFile({
        path: `goomix-${Date.now()}.png`,
        data: base64,
        directory: Directory.Cache,
      });
      await Share.share({ title: 'GOOMIX', text, files: [file.uri], dialogTitle: 'GOOMIX' });
      return;
    }
    const blob = await (await fetch(dataUrl)).blob();
    const f = new File([blob], 'goomix.png', { type: 'image/png' });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.share && nav.canShare?.({ files: [f] })) {
      await nav.share({ files: [f], text, title: 'GOOMIX' });
      return;
    }
    if (nav.share) {
      await nav.share({ text, title: 'GOOMIX' });
      return;
    }
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = 'goomix.png';
    a.click();
  } catch (e) {
    console.warn('[share]', e);
  }
}
