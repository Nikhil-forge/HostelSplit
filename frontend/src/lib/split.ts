import type { Share } from '../api/types';
import { parseRupees } from './money';

/** Same rule as the server: leftover paise go to the lowest user ids. */
export function equalShares(amountPaise: number, participantIds: number[]): Share[] {
  const ids = [...participantIds].sort((a, b) => a - b);
  if (ids.length === 0) return [];
  const extra = amountPaise % ids.length;
  const base = (amountPaise - extra) / ids.length;
  return ids.map((user_id, index) => ({ user_id, share_paise: base + (index < extra ? 1 : 0) }));
}

export interface CustomPreview {
  shares: Share[];
  assignedPaise: number;
  /** Negative when over-assigned. Null until the total amount is valid. */
  remainingPaise: number | null;
  invalidIds: number[];
}

/** `entries` holds what was typed per user id. Blank means not part of the split. */
export function previewCustom(
  amountPaise: number | null,
  entries: Record<number, string>,
): CustomPreview {
  const shares: Share[] = [];
  const invalidIds: number[] = [];
  let assignedPaise = 0;

  for (const [key, text] of Object.entries(entries)) {
    if (text.trim() === '') continue;
    const user_id = Number(key);
    const share_paise = parseRupees(text);
    if (share_paise === null) {
      invalidIds.push(user_id);
    } else {
      shares.push({ user_id, share_paise });
      assignedPaise += share_paise;
    }
  }

  return {
    shares,
    assignedPaise,
    remainingPaise: amountPaise === null ? null : amountPaise - assignedPaise,
    invalidIds,
  };
}
