import { UserQuota } from './api';

export type PlanProductId =
  | 'pro_monthly'
  | 'pro_yearly'
  | 'church_monthly'
  | 'pack_5h'
  | 'pack_15h'
  | 'pack_40h';

export interface PaywallProduct {
  id: PlanProductId;
  kind: 'subscription' | 'credit_pack';
  name: string;
  priceLabel: string;
  periodLabel: string;
  minutesIncluded: number;
  highlight?: string;
  description: string;
}

export const SUBSCRIPTION_PRODUCTS: PaywallProduct[] = [
  {
    id: 'pro_yearly',
    kind: 'subscription',
    name: 'Personal Pro — Yearly',
    priceLabel: '$59.99',
    periodLabel: '/ year',
    minutesIncluded: 900,
    highlight: 'Save 28%',
    description: '15 hours / month · Audio import, bilingual structuring & PDF/WhatsApp export',
  },
  {
    id: 'pro_monthly',
    kind: 'subscription',
    name: 'Personal Pro — Monthly',
    priceLabel: '$6.99',
    periodLabel: '/ month',
    minutesIncluded: 900,
    description: '15 hours / month · Audio import, bilingual structuring & PDF/WhatsApp export',
  },
  {
    id: 'church_monthly',
    kind: 'subscription',
    name: 'Church / Ministry',
    priceLabel: '$39.00',
    periodLabel: '/ month',
    minutesIncluded: 2400,
    description: '40 hours / month · Record services once and share bilingual notes with your congregation',
  },
];

export const CREDIT_PACK_PRODUCTS: PaywallProduct[] = [
  {
    id: 'pack_5h',
    kind: 'credit_pack',
    name: '5 Hours',
    priceLabel: '$4.99',
    periodLabel: 'one-time',
    minutesIncluded: 300,
    description: 'Never expires',
  },
  {
    id: 'pack_15h',
    kind: 'credit_pack',
    name: '15 Hours',
    priceLabel: '$11.99',
    periodLabel: 'one-time',
    minutesIncluded: 900,
    highlight: 'Popular',
    description: 'Never expires',
  },
  {
    id: 'pack_40h',
    kind: 'credit_pack',
    name: '40 Hours',
    priceLabel: '$24.99',
    periodLabel: 'one-time',
    minutesIncluded: 2400,
    description: 'Never expires',
  },
];

export interface PurchaseOptions {
  email?: string;
}

export interface PurchaseActionResult {
  ok: boolean;
  message: string;
  quota?: UserQuota | null;
}
