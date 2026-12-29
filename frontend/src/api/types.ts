// Mirrors CONTRACT.md. All money is integer paise.

export interface User {
  id: number;
  name: string;
  email: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface GroupSummary {
  id: number;
  name: string;
  member_count: number;
  your_net_paise: number;
}

export interface Member {
  id: number;
  name: string;
}

export interface GroupDetail {
  id: number;
  name: string;
  invite_code: string;
  owner_id: number;
  members: Member[];
  /** People who left. Kept so that old expenses still show their names. */
  former_members: Member[];
}

export interface InvitePreview {
  group_id: number;
  name: string;
  member_count: number;
  already_member: boolean;
}

export type Category = 'food' | 'travel' | 'rent' | 'utilities' | 'shopping' | 'other';
export type SplitType = 'equal' | 'custom';

export interface Share {
  user_id: number;
  share_paise: number;
}

export interface Expense {
  id: number;
  description: string;
  amount_paise: number;
  paid_by: number;
  category: Category;
  spent_on: string;
  split_type: SplitType;
  shares: Share[];
  version: number;
  created_by: number;
  created_at: string;
  updated_at: string;
}

export interface ExpenseInput {
  description: string;
  amount_paise: number;
  paid_by: number;
  category: Category;
  spent_on: string;
  split_type: SplitType;
  participant_ids?: number[];
  shares?: Share[];
}

export interface Balance {
  user_id: number;
  name: string;
  net_paise: number;
}

export interface Transfer {
  from_user_id: number;
  to_user_id: number;
  amount_paise: number;
}

export interface Balances {
  balances: Balance[];
  transfers: Transfer[];
}

export type SettlementStatus = 'pending' | 'confirmed' | 'rejected' | 'cancelled';
export type SettlementAction = 'confirm' | 'reject' | 'cancel';

export interface Settlement {
  id: number;
  from_user_id: number;
  to_user_id: number;
  amount_paise: number;
  status: SettlementStatus;
  created_by: number;
  created_at: string;
  resolved_at: string | null;
}

export interface SettlementInput {
  from_user_id: number;
  to_user_id: number;
  amount_paise: number;
}

export interface Activity {
  id: number;
  actor_name: string;
  action: string;
  summary: string;
  created_at: string;
}
