import { Platform } from 'react-native';
import { RemoteSystemConfig, UserQuota } from './api';
import { getCurrentIdToken } from './firebase';

export const ADMIN_EMAIL = 'orjidom@yahoo.com';

export function isAdminUserEmail(email: string | null | undefined): boolean {
  return String(email || '').trim().toLowerCase() === ADMIN_EMAIL;
}

function getBaseUrl(): string {
  const configured = (process.env.EXPO_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  if (Platform.OS === 'web') {
    if (
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1')
    ) {
      return 'https://sermon-voicenote.vercel.app';
    }
    return '';
  }
  return 'https://sermon-voicenote.vercel.app';
}

const API_BASE = getBaseUrl();

export interface AdminUserRecord extends UserQuota {
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface FullSystemConfig extends RemoteSystemConfig {
  transcriptionModel: string;
  structuringModel: string;
}

async function adminFetch<T>(
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<T> {
  const token = await getCurrentIdToken();
  if (!token) {
    throw new Error('Admin session required. Please sign in.');
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method || 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Admin request failed (${res.status}).`);
  }
  return data;
}

export async function fetchAdminUsers(): Promise<AdminUserRecord[]> {
  const res = await adminFetch<{ users: AdminUserRecord[] }>('/api/admin/users');
  return res.users || [];
}

export async function updateAdminUser(
  uid: string,
  patch: {
    displayName?: string;
    defaultChurch?: string;
    plan?: string;
    monthlyMinutes?: number;
    topupMinutes?: number;
    addTopupMinutes?: number;
    subscriptionProductId?: string | null;
    subscriptionExpiresAt?: string | null;
    subscriptionCanceled?: boolean;
  }
): Promise<AdminUserRecord> {
  const res = await adminFetch<{ user: AdminUserRecord }>('/api/admin/users', {
    method: 'PUT',
    body: { uid, ...patch },
  });
  return res.user;
}

export async function deleteAdminUser(uid: string): Promise<void> {
  await adminFetch('/api/admin/users', {
    method: 'DELETE',
    body: { uid },
  });
}

export async function fetchAdminSystemConfig(): Promise<FullSystemConfig> {
  const res = await adminFetch<{ config: FullSystemConfig }>('/api/admin/config');
  return res.config;
}

export async function saveAdminSystemConfig(
  config: Partial<FullSystemConfig>
): Promise<FullSystemConfig> {
  const res = await adminFetch<{ config: FullSystemConfig }>('/api/admin/config', {
    method: 'PUT',
    body: { config },
  });
  return res.config;
}
