export const LEAD_STATUSES = [
  'New Lead',
  'Contacted',
  'Connected',
  'Interested',
  'Demo Scheduled',
  'Demo Completed',
  'Negotiation',
  'Payment Pending',
  'Won',
  'Lost',
];

export const LEAD_SOURCES = [
  'Meta Ads',
  'Instagram Ads',
  'WhatsApp',
  'CSV Import',
  'Manual',
  'Website',
  'Referral',
];

export function formatCurrency(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0);
}

export function getStatusBadgeClass(status) {
  if (status === 'Won') return 'badge badge-success';
  if (status === 'Lost') return 'badge badge-danger';
  if (['Interested', 'Demo Scheduled', 'Demo Completed', 'Negotiation', 'Payment Pending'].includes(status)) {
    return 'badge badge-dark';
  }
  return 'badge';
}


export const ROLE_LABELS = {
  super_admin: 'Super Admin',
  admin: 'Super Admin',
  executive: 'Sales Executive',
  intern: 'Intern',
  finance_manager: 'Finance Manager',
  developer: 'Developer',
};

export function isSuperAdmin(user) {
  return Boolean(user && (user.role === 'super_admin' || user.role === 'admin'));
}
