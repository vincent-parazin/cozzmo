export type UserRole = 'student' | 'business';

export interface User {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  role: UserRole;
  university: string;
  graduation_year: number | null;
  major: string | null;
  created_at: string;
  updated_at: string;
}

export interface Business {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  address: string;
  lat: number;
  lng: number;
  category: string;
  logo_url: string | null;
  cover_image_url: string | null;
  phone: string | null;
  website: string | null;
  is_verified: boolean;
  created_at: string;
  updated_at: string;
}

export type DealType = 'percent_off' | 'fixed_amount' | 'bogo' | 'free_item' | 'custom';

export interface Deal {
  id: string;
  business_id: string;
  title: string;
  description: string | null;
  discount_value: number;
  deal_type: DealType;
  qr_code: string;
  expires_at: string | null;
  is_active: boolean;
  max_redemptions: number | null;
  current_redemptions: number;
  image_url: string | null;
  terms: string | null;
  valid_days: number[];    // 0=Sun,1=Mon,...,6=Sat
  valid_start_time: string; // "HH:MM:SS"
  valid_end_time: string;   // "HH:MM:SS"
  created_at: string;
  updated_at: string;
  // Joined data
  business?: Business;
}

export interface Redemption {
  id: string;
  deal_id: string;
  student_id: string;
  redeemed_at: string;
  qr_scan_code: string;
  points_earned: number;
  // Joined data
  deal?: Deal;
}

export interface CheckIn {
  id: string;
  user_id: string;
  business_id: string;
  checked_in_at: string;
  lat: number;
  lng: number;
  // Joined data
  business?: Business;
}

export interface Post {
  id: string;
  user_id: string;
  business_id: string | null;
  image_url: string;
  caption: string | null;
  likes_count: number;
  created_at: string;
  // Joined data
  user?: User;
  business?: Business;
}

export interface UserStreak {
  id: string;
  user_id: string;
  current_streak: number;
  longest_streak: number;
  last_redemption_date: string | null;
  total_redemptions: number;
  total_points: number;
  updated_at: string;
}

export type RewardType = 'discount' | 'free_item' | 'badge' | 'experience';

export interface Reward {
  id: string;
  name: string;
  description: string;
  points_required: number;
  reward_type: RewardType;
  image_url: string | null;
  is_active: boolean;
  created_at: string;
}

export interface UserReward {
  id: string;
  user_id: string;
  reward_id: string;
  earned_at: string;
  redeemed: boolean;
  redeemed_at: string | null;
  // Joined data
  reward?: Reward;
}

// Navigation param types
export type AuthStackParamList = {
  Welcome: undefined;
  Login: undefined;
  Register: { role?: UserRole };
};

export type StudentTabParamList = {
  Deals: undefined;
  Map: undefined;
  Pass: undefined;
  Feed: undefined;
  Profile: undefined;
};

export type BusinessTabParamList = {
  Dashboard: undefined;
  Deals: undefined;
  Scanner: undefined;
  Analytics: undefined;
};

export type RootStackParamList = {
  Auth: undefined;
  Student: undefined;
  Business: undefined;
};
