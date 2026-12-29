import type { Settlement, SettlementAction, SettlementInput } from '../api/types';

export interface PaymentDraft {
  /** "paid": I sent money. "received": money came to me. */
  direction: 'paid' | 'received';
  otherId: number | null;
  amount: string;
}

export const pendingBetween = (settlements: Settlement[], fromId: number, toId: number) =>
  settlements.find(
    (s) => s.status === 'pending' && s.from_user_id === fromId && s.to_user_id === toId,
  );

export function actionsFor(settlement: Settlement, userId: number): SettlementAction[] {
  if (settlement.status !== 'pending') return [];
  if (settlement.to_user_id === userId) return ['confirm', 'reject'];
  if (settlement.from_user_id === userId) return ['cancel'];
  return [];
}

export const matchesPayment = (saved: Settlement, input: SettlementInput) =>
  saved.from_user_id === input.from_user_id &&
  saved.to_user_id === input.to_user_id &&
  saved.amount_paise === input.amount_paise;
