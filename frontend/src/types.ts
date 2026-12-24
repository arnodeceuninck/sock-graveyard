export interface User {
  id: number;
  email: string;
  created_at: string;
  terms_accepted: boolean;
  privacy_accepted: boolean;
}

export interface Sock {
  id: number;
  user_sequence_id: number;
  image_path: string;
  is_matched: boolean;
  created_at: string;
  color_palette?: string | null;  // JSON array of hex color codes
  has_cutout?: boolean;  // False when the sock could not be told apart from its background
  cutout_angle?: number | null;
  is_processing_complete?: boolean;  // Whether background removal and color extraction is complete
}

export interface SockMatch {
  sock_id: number;
  similarity: number;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  image_token: string;
  token_type: string;
}

export interface SuggestedSock {
  id: number;
  user_sequence_id: number;
}

export interface SuggestedPair {
  sock1: SuggestedSock;
  sock2: SuggestedSock;
  similarity: number;
}

export interface MatchCreate {
  sock1_id: number;
  sock2_id: number;
}

export interface Match {
  id: number;
  user_sequence_id: number;
  sock1_id: number;
  sock2_id: number;
  matched_at: string;
  sock1: Sock;
  sock2: Sock;
}
