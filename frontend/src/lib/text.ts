// Small shared wording for people and balances.
import type { Member } from '../api/types';
import { formatPaise } from './money';

export const memberName = (members: Member[], id: number) =>
  members.find((member) => member.id === id)?.name ?? 'Unknown member';

/** "Asha paid Ravi" / "You paid Ravi" / "Asha paid you". */
export function betweenText(
  members: Member[],
  fromId: number,
  toId: number,
  userId: number,
  verb: 'paid' | 'pays',
): string {
  const from = fromId === userId ? 'You' : memberName(members, fromId);
  const to = toId === userId ? 'you' : memberName(members, toId);
  const action = fromId === userId && verb === 'pays' ? 'pay' : verb;
  return `${from} ${action} ${to}`;
}

export function netText(netPaise: number, subject: 'you' | 'them'): string {
  if (netPaise === 0) return 'settled up';
  const amount = formatPaise(Math.abs(netPaise));
  if (netPaise > 0) return `${subject === 'you' ? 'you are' : 'is'} owed ${amount}`;
  return `${subject === 'you' ? 'you owe' : 'owes'} ${amount}`;
}
