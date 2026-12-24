import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { API_BASE_URL } from '../config';
import { User, Sock, SockMatch, LoginRequest, RegisterRequest, AuthResponse, MatchCreate, Match, SuggestedPair } from '../types';

const api = axios.create({
  baseURL: API_BASE_URL,
});

// Token management
const TOKEN_KEY = 'auth_token';
const REFRESH_TOKEN_KEY = 'refresh_token';
const IMAGE_TOKEN_KEY = 'image_token';

// Check if we're on web or native
const isWeb = Platform.OS === 'web';

export const saveToken = async (token: string) => {
  if (isWeb) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  }
};

export const getToken = async () => {
  if (isWeb) {
    return localStorage.getItem(TOKEN_KEY);
  } else {
    return await SecureStore.getItemAsync(TOKEN_KEY);
  }
};

// Token for image URLs. It can only read images, so a leaked URL never gives away the account.
// Sessions from before image tokens existed fall back to the access token until their next refresh.
export const getImageToken = async () => {
  if (isWeb) {
    return getImageTokenSync();
  }
  return (await SecureStore.getItemAsync(IMAGE_TOKEN_KEY)) || (await getToken());
};

// Synchronous version for web (used in image URLs)
export const getImageTokenSync = () => {
  if (isWeb) {
    return localStorage.getItem(IMAGE_TOKEN_KEY) || localStorage.getItem(TOKEN_KEY);
  }
  // For native, this won't work synchronously, should use async version
  throw new Error('getImageTokenSync is only available on web');
};

export const removeToken = async () => {
  if (isWeb) {
    localStorage.removeItem(TOKEN_KEY);
  } else {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  }
};

// Refresh token management
export const saveRefreshToken = async (token: string) => {
  if (isWeb) {
    localStorage.setItem(REFRESH_TOKEN_KEY, token);
  } else {
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token);
  }
};

export const getRefreshToken = async () => {
  if (isWeb) {
    return localStorage.getItem(REFRESH_TOKEN_KEY);
  } else {
    return await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
  }
};

export const removeRefreshToken = async () => {
  if (isWeb) {
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  } else {
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  }
};

// Store everything that a login or refresh returns
export const saveSession = async (session: AuthResponse) => {
  await saveToken(session.access_token);
  await saveRefreshToken(session.refresh_token);
  if (isWeb) {
    localStorage.setItem(IMAGE_TOKEN_KEY, session.image_token);
  } else {
    await SecureStore.setItemAsync(IMAGE_TOKEN_KEY, session.image_token);
  }
};

export const clearSession = async () => {
  await removeToken();
  await removeRefreshToken();
  if (isWeb) {
    localStorage.removeItem(IMAGE_TOKEN_KEY);
  } else {
    await SecureStore.deleteItemAsync(IMAGE_TOKEN_KEY);
  }
};

// Add token to requests
api.interceptors.request.use(async (config) => {
  const token = await getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor to handle token refresh on 401 errors
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (value?: any) => void;
  reject: (reason?: any) => void;
}> = [];

const processQueue = (error: any = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve();
    }
  });
  failedQueue = [];
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // If error is 401 and we haven't tried to refresh yet
    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        // If already refreshing, queue this request
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then(() => {
            return api(originalRequest);
          })
          .catch((err) => {
            return Promise.reject(err);
          });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const refreshToken = await getRefreshToken();
        if (!refreshToken) {
          throw new Error('No refresh token available');
        }

        // Call refresh endpoint
        const response = await axios.post<AuthResponse>(
          `${API_BASE_URL}/auth/refresh`,
          { refresh_token: refreshToken }
        );

        await saveSession(response.data);

        // Update authorization header
        originalRequest.headers.Authorization = `Bearer ${response.data.access_token}`;

        // Process queued requests
        processQueue();

        return api(originalRequest);
      } catch (refreshError) {
        // If refresh fails, clear tokens and reject all queued requests
        processQueue(refreshError);
        await clearSession();
        
        // Optionally, trigger a logout event or redirect to login
        // You might want to dispatch an event here that AuthContext can listen to
        
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  register: async (data: RegisterRequest): Promise<User> => {
    const response = await api.post<User>('/auth/register', data);
    return response.data;
  },

  login: async (data: LoginRequest): Promise<AuthResponse> => {
    const formData = new FormData();
    formData.append('username', data.email);
    formData.append('password', data.password);
    
    const response = await api.post<AuthResponse>('/auth/login', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  logout: async (): Promise<void> => {
    const refreshToken = await getRefreshToken();
    if (refreshToken) {
      await axios.post(`${API_BASE_URL}/auth/logout`, { refresh_token: refreshToken });
    }
  },

  me: async (): Promise<User> => {
    const response = await api.get<User>('/auth/me');
    return response.data;
  },

  googleAuth: async (idToken: string, termsAccepted: boolean = false, privacyAccepted: boolean = false): Promise<AuthResponse> => {
    const response = await api.post<AuthResponse>('/auth/google', {
      id_token: idToken,
      terms_accepted: termsAccepted,
      terms_version: '1.0',
      privacy_accepted: privacyAccepted,
      privacy_version: '1.0',
    });
    return response.data;
  },

  acceptTerms: async (email: string, password: string): Promise<AuthResponse> => {
    const response = await api.post<AuthResponse>('/auth/accept-terms', {
      email,
      password,
      terms_version: '1.0',
      privacy_version: '1.0',
    });
    return response.data;
  },

  acceptTermsForCurrentUser: async (): Promise<{ message: string }> => {
    const response = await api.post<{ message: string }>('/auth/accept-terms-for-current-user', {
      terms_version: '1.0',
      privacy_version: '1.0',
    });
    return response.data;
  },
};

// Socks API
export const socksAPI = {
  upload: async (uri: string): Promise<Sock> => {
    const maxRetries = 3;
    let lastError: any;
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const formData = new FormData();
        
        if (isWeb) {
          // For web, fetch the blob from the URI and create a File object
          const response = await fetch(uri);
          const blob = await response.blob();
          formData.append('file', blob, 'sock.jpg');
        } else {
          // For React Native - use the URI exactly as provided by ImagePicker
          const fileName = uri.split('/').pop() || 'sock.jpg';
          formData.append('file', {
            uri: uri,
            type: 'image/jpeg',
            name: fileName,
          } as any);
        }

        if (!isWeb) {
          // On mobile, use fetch API directly as axios has issues with FormData
          const token = await getToken();
          const response = await fetch(`${API_BASE_URL}/singles/upload`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${token}`,
              // Don't set Content-Type - let fetch set it with boundary
            },
            body: formData,
          });
          
          if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Upload failed: ${response.status} ${errorText}`);
          }
          
          const data = await response.json();
          return data;
        } else {
          // On web, use axios as usual
          const response = await api.post<Sock>('/singles/upload', formData, {
            headers: {
              'Content-Type': 'multipart/form-data',
            },
          });
          return response.data;
        }
      } catch (error: any) {
        lastError = error;
        
        // If this was the last attempt, throw the error
        if (attempt === maxRetries) {
          throw error;
        }
        
        // Wait before retrying (exponential backoff: 1s, 2s)
        const delayMs = attempt * 1000;
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
    }
    
    // Should never reach here, but just in case
    throw lastError;
  },

  list: async (): Promise<Sock[]> => {
    const response = await api.get<Sock[]>('/singles/list');
    return response.data;
  },

  get: async (sockId: number): Promise<Sock> => {
    const response = await api.get<Sock>(`/singles/${sockId}`);
    return response.data;
  },

  // Search for similar socks using an existing sock's ID (uses stored embedding)
  searchBySockId: async (sockId: number, limit: number = 10): Promise<SockMatch[]> => {
    const response = await api.get<SockMatch[]>(`/singles/${sockId}/search`, {
      params: { limit },
    });
    return response.data;
  },

  // Get image URL with authentication token
  // Pass token explicitly (from AsyncStorage on mobile, from localStorage on web)
  // useThumbnail: if true, requests a smaller, optimized version for list views
  getImageUrl: (sockId: number, token?: string, useThumbnail: boolean = false): string => {
    // Both web and mobile need token in URL because:
    // - Web: <img> tags can't send custom headers
    // - Mobile: React Native Image component doesn't send custom headers
    
    if (!token && isWeb) {
      try {
        token = getImageTokenSync() ?? undefined;
      } catch (e) {
        console.warn('[API] Could not get token synchronously');
      }
    }
    
    const params = new URLSearchParams();
    if (token) {
      params.append('token', token);
    }
    if (useThumbnail) {
      params.append('thumbnail', 'true');
      params.append('quality', '85');
    }
    
    return `${API_BASE_URL}/singles/${sockId}/image?${params.toString()}`;
  },

  // Get background-removed image URL with authentication token
  // The sock without its background, hanging from its cuff.
  // With the angle in the address, a sock that was just turned is not shown from memory.
  getCutoutUrl: (sockId: number, token: string, angle?: number | null): string =>
    `${API_BASE_URL}/singles/${sockId}/image-no-bg?token=${encodeURIComponent(token)}&thumbnail=true&upright=${angle ?? ''}`,

  /** A quarter turn clockwise */
  turn: async (sockId: number): Promise<Sock> => {
    const response = await api.post<Sock>(`/singles/${sockId}/turn`);
    return response.data;
  },

  delete: async (sockId: number): Promise<void> => {
    await api.delete(`/singles/${sockId}`);
  },
};

// Matches API
export const matchesAPI = {
  create: async (data: MatchCreate): Promise<Match> => {
    const response = await api.post<Match>('/matches', data);
    return response.data;
  },

  list: async (): Promise<Match[]> => {
    const response = await api.get<Match[]>('/matches');
    return response.data;
  },

  /** Singles that probably belong together, most alike first */
  suggestions: async (): Promise<SuggestedPair[]> => {
    const response = await api.get<SuggestedPair[]>('/matches/suggestions');
    return response.data;
  },

  /** These two are not a pair: don't suggest them again */
  reject: async (data: MatchCreate): Promise<void> => {
    await api.post('/matches/suggestions/reject', data);
  },

  get: async (matchId: number): Promise<Match> => {
    const response = await api.get<Match>(`/matches/${matchId}`);
    return response.data;
  },

  delete: async (matchId: number, decouple: boolean = false): Promise<void> => {
    await api.delete(`/matches/${matchId}`, {
      params: { decouple },
    });
  },
};

export default api;
