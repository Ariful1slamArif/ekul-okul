/** The few things that differ between the web version and the Android and iOS apps. */
import { Capacitor } from '@capacitor/core';

const KEY = 'ekul-okul.save';

export const isNative = (): boolean => Capacitor.isNativePlatform();

/** The copy of the save in native storage, if there is one. Never holds up the start for long. */
export async function readNativeSave(): Promise<string | null> {
  if (!isNative()) return null;
  try {
    const { Preferences } = await import('@capacitor/preferences');
    const wait = new Promise<null>((r) => setTimeout(() => r(null), 1500));
    const read = Preferences.get({ key: KEY }).then((v) => v.value);
    return await Promise.race([read, wait]);
  } catch {
    return null;
  }
}

export async function nativeMirror(): Promise<((text: string) => void) | null> {
  if (!isNative()) return null;
  const { Preferences } = await import('@capacitor/preferences');
  return (text) => void Preferences.set({ key: KEY, value: text }).catch(() => undefined);
}

export async function makeBuzzer(): Promise<((ms: number) => void) | null> {
  if (isNative()) {
    try {
      const { Haptics, ImpactStyle } = await import('@capacitor/haptics');
      return (ms) => void Haptics.impact({ style: ms > 50 ? ImpactStyle.Heavy : ms > 20 ? ImpactStyle.Medium : ImpactStyle.Light }).catch(() => undefined);
    } catch {
      return null;
    }
  }
  return typeof navigator.vibrate === 'function' ? (ms) => void navigator.vibrate(ms) : null;
}

export async function bindNativeEvents(on: { back: () => void; pause: () => void; resume: () => void }): Promise<(() => void) | null> {
  if (!isNative()) return null;
  try {
    const { App } = await import('@capacitor/app');
    await App.addListener('backButton', on.back);
    await App.addListener('pause', on.pause);
    await App.addListener('resume', on.resume);
    return () => void App.exitApp();
  } catch {
    return null;
  }
}
