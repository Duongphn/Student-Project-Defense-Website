// Nguồn sự thật duy nhất về giá/credits phía server.
// Client chỉ gửi packageId — KHÔNG BAO GIỜ tin amount từ client.
// Phải khớp với tiers trong frontend/src/app/components/PricingPage.tsx.

export type CreditPackageId = 'fast' | 'standard' | 'student-pro' | 'group';

export interface CreditPackage {
  name: string;
  amount: number; // VND
  credits: number;
}

export const CREDIT_PACKAGES: Record<CreditPackageId, CreditPackage> = {
  fast: { name: 'Cấp Tốc', amount: 39000, credits: 15 },
  standard: { name: 'Tiêu Chuẩn', amount: 59000, credits: 30 },
  'student-pro': { name: 'Student Pro', amount: 149000, credits: 120 },
  group: { name: 'Nhóm', amount: 299000, credits: 350 },
};

export function getPackage(id: string): (CreditPackage & { id: CreditPackageId }) | null {
  if (!(id in CREDIT_PACKAGES)) return null;
  const pkgId = id as CreditPackageId;
  return { id: pkgId, ...CREDIT_PACKAGES[pkgId] };
}
