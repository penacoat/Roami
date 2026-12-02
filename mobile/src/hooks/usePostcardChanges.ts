import { useEffect, useState } from 'react';
import type { CityLocation } from '@roami/shared';

export type PostcardOrigin = 'home' | 'profile' | 'postcards' | 'place' | 'inline';
type PostcardChange = { origin: PostcardOrigin; city?: CityLocation };
const listeners = new Set<(change: PostcardChange) => void>();

export function notifyPostcardCreated(origin: PostcardOrigin, city?: CityLocation) {
  listeners.forEach((listener) => listener({ origin, city }));
}

export function usePostcardChanges(origin: PostcardOrigin) {
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState(false);
  const [change, setChange] = useState<PostcardChange | null>(null);
  useEffect(() => {
    const listener = (next: PostcardChange) => {
      setVersion((value) => value + 1);
      setChange(next);
      if (next.origin === origin) setNotice(true);
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, [origin]);
  return { version, notice, change, clearNotice: () => setNotice(false) };
}
