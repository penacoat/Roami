import { useSyncExternalStore } from 'react';

// Tracks profile setup across the auth transition from sign-up to the app.
let failed = false;
let signingUp = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function reportProfileSetupFailed(): void {
  if (failed) return;
  failed = true;
  emit();
}

export function clearProfileSetupFailed(): void {
  if (!failed) return;
  failed = false;
  emit();
}

export function setProfileSignupPending(pending: boolean): void {
  if (signingUp === pending) return;
  signingUp = pending;
  emit();
}

export function useProfileSignupPending(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => signingUp,
    () => signingUp,
  );
}

export function useProfileSetupFailed(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => failed,
    () => failed,
  );
}
