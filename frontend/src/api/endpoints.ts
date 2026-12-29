// One function per route in CONTRACT.md.
import { getBlob, getJson, sendJson, sendNoContent } from './client';
import type {
  Activity,
  AuthResponse,
  Balances,
  Expense,
  ExpenseInput,
  GroupDetail,
  GroupSummary,
  InvitePreview,
  Settlement,
  SettlementAction,
  SettlementInput,
} from './types';

const group = (groupId: number) => `/api/groups/${groupId}`;
const invite = (code: string) => `/api/invites/${encodeURIComponent(code)}`;

export const api = {
  googleLogin: (credential: string) =>
    sendJson<AuthResponse>('POST', '/api/auth/google', { credential }),
  devLogin: (name: string, email: string) =>
    sendJson<AuthResponse>('POST', '/api/auth/dev', { name, email }),

  listGroups: () => getJson<GroupSummary[]>('/api/groups'),
  createGroup: (name: string) => sendJson<GroupDetail>('POST', '/api/groups', { name }),
  getGroup: (groupId: number) => getJson<GroupDetail>(group(groupId)),

  renameGroup: (groupId: number, name: string) =>
    sendJson<GroupDetail>('PUT', group(groupId), { name }),
  deleteGroup: (groupId: number) => sendNoContent('DELETE', group(groupId)),
  leaveGroup: (groupId: number) => sendNoContent('POST', `${group(groupId)}/leave`),
  removeMember: (groupId: number, userId: number) =>
    sendJson<GroupDetail>('DELETE', `${group(groupId)}/members/${userId}`),
  resetInvite: (groupId: number) => sendJson<GroupDetail>('POST', `${group(groupId)}/invite/reset`),

  previewInvite: (code: string) => getJson<InvitePreview>(invite(code)),
  joinInvite: (code: string) => sendJson<GroupDetail>('POST', `${invite(code)}/join`),

  listExpenses: (groupId: number) => getJson<Expense[]>(`${group(groupId)}/expenses`),
  createExpense: (groupId: number, input: ExpenseInput & { client_request_id: string }) =>
    sendJson<Expense>('POST', `${group(groupId)}/expenses`, input),
  updateExpense: (groupId: number, expenseId: number, input: ExpenseInput & { version: number }) =>
    sendJson<Expense>('PUT', `${group(groupId)}/expenses/${expenseId}`, input),
  deleteExpense: (groupId: number, expenseId: number, version: number) =>
    sendNoContent('DELETE', `${group(groupId)}/expenses/${expenseId}?version=${version}`),

  getBalances: (groupId: number) => getJson<Balances>(`${group(groupId)}/balances`),
  listSettlements: (groupId: number) => getJson<Settlement[]>(`${group(groupId)}/settlements`),
  createSettlement: (groupId: number, input: SettlementInput & { client_request_id: string }) =>
    sendJson<Settlement>('POST', `${group(groupId)}/settlements`, input),
  actOnSettlement: (groupId: number, settlementId: number, action: SettlementAction) =>
    sendJson<Settlement>('POST', `${group(groupId)}/settlements/${settlementId}/${action}`),

  listActivity: (groupId: number) => getJson<Activity[]>(`${group(groupId)}/activity`),
  exportCsv: (groupId: number) => getBlob(`${group(groupId)}/export.csv`),
};
