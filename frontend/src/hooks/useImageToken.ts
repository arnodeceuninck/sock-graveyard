import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { getImageToken, getImageTokenSync } from '../services/api';

/** The token that image URLs need. Null while it is still being read. */
export function useImageToken(): string | null {
  const isWeb = Platform.OS === 'web';
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    if (!isWeb) getImageToken().then((value) => setToken(value ?? ''));
  }, []);

  // Read on every render, because a refresh may have replaced it
  return isWeb ? getImageTokenSync() ?? '' : token;
}
