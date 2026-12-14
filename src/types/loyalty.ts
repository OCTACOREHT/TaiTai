export type LoyaltyClientStatus = "active" | "pending";

export type Reward = { stamp: number; text: string };

export interface LoyaltyClient {
  reward_overrides?: Reward[];
  id: string;
  first_name: string;
  last_name: string;
  birth_date: string | null;
  phone: string | null;
  email: string | null;
  qr_token: string;
  stamps_count: number;
  gifts_count: number;
  saved_gifts?: {cycle:number; text:string}[];
  status: LoyaltyClientStatus;
  last_birthday_sent_year: number | null;
  created_at: string;
  updated_at: string;
}

export interface LoyaltyStamp {
  id: string;
  client_id: string;
  type: "stamp" | "gift_redeemed";
  added_by: string | null;
  note: string | null;
  created_at: string;
  first_name?: string;
  last_name?: string;
}

export interface LoyaltySettings {
  id: string;
  rewards?: Reward[];
  stamps_required: number;
  birthday_message: string;
  auto_approve: boolean;
  updated_at: string;
}

export interface LoyaltyDashboardData {
  totalClients: number;
  pendingClients: number;
  totalStamps: number;
  totalGifts: number;
  todayBirthdays: LoyaltyClient[];
  recentClients: LoyaltyClient[];
  recentStamps: LoyaltyStamp[];
  settings: LoyaltySettings;
}
