import { api } from '../api/endpoints';
import type { Activity, Balances, Expense, GroupDetail, Settlement } from '../api/types';
import { useResource } from './useResource';

export interface GroupData {
  group: GroupDetail;
  expenses: Expense[];
  balances: Balances;
  settlements: Settlement[];
  activity: Activity[];
}

async function loadGroup(groupId: number): Promise<GroupData> {
  const [group, expenses, balances, settlements, activity] = await Promise.all([
    api.getGroup(groupId),
    api.listExpenses(groupId),
    api.getBalances(groupId),
    api.listSettlements(groupId),
    api.listActivity(groupId),
  ]);
  return { group, expenses, balances, settlements, activity };
}

export const useGroupData = (groupId: number) => useResource(() => loadGroup(groupId));
