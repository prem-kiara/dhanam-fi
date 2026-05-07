// Role-based access control helpers.
// All ROLES allowed in the system (mirrors values in DB):
export const ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'BRANCH_MANAGER',
  'CREDIT_MANAGER',
  'FIELD_OFFICER',
  'OPERATIONS',
  'MANAGEMENT',
] as const;
export type Role = (typeof ROLES)[number];

export const RANK: Record<Role, number> = {
  SUPER_ADMIN: 100,
  ADMIN: 90,
  MANAGEMENT: 80,
  BRANCH_MANAGER: 70,
  CREDIT_MANAGER: 60,
  OPERATIONS: 40,
  FIELD_OFFICER: 30,
};

// Capability → roles allowed.
export const CAPABILITIES = {
  // Admin
  MANAGE_USERS:        ['SUPER_ADMIN', 'ADMIN'],
  MANAGE_BRANCHES:     ['SUPER_ADMIN', 'ADMIN'],
  MANAGE_CUSTOMERS:    ['SUPER_ADMIN', 'ADMIN'],
  MANAGE_PRODUCTS:     ['SUPER_ADMIN', 'ADMIN'],
  MANAGE_QUESTIONNAIRES:['SUPER_ADMIN', 'ADMIN'],
  MANAGE_SETTINGS:     ['SUPER_ADMIN', 'ADMIN'],
  VIEW_AUDIT_LOGS:     ['SUPER_ADMIN', 'ADMIN'],

  // Cases
  CREATE_CASE:         ['SUPER_ADMIN', 'ADMIN', 'BRANCH_MANAGER', 'OPERATIONS'],
  VIEW_ALL_CASES:      ['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT'],
  VIEW_BRANCH_CASES:   ['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'BRANCH_MANAGER', 'CREDIT_MANAGER', 'OPERATIONS'],

  // FI
  ASSIGN_FI:           ['SUPER_ADMIN', 'ADMIN', 'BRANCH_MANAGER'],
  PERFORM_FI:          ['FIELD_OFFICER'],
  VIEW_FI:             ['SUPER_ADMIN', 'ADMIN', 'BRANCH_MANAGER', 'CREDIT_MANAGER', 'MANAGEMENT', 'FIELD_OFFICER', 'OPERATIONS'],

  // Credit
  PERFORM_CREDIT_ANALYSIS:['SUPER_ADMIN', 'CREDIT_MANAGER'],
  GENERATE_CREDIT_REPORT:['SUPER_ADMIN', 'CREDIT_MANAGER'],

  // Approval
  APPROVE_BRANCH_LEVEL:['SUPER_ADMIN', 'BRANCH_MANAGER'],
  APPROVE_CREDIT_LEVEL:['SUPER_ADMIN', 'CREDIT_MANAGER'],
  APPROVE_SENIOR_LEVEL:['SUPER_ADMIN', 'MANAGEMENT'],

  // Dashboards
  VIEW_DASHBOARD:      ['SUPER_ADMIN', 'ADMIN', 'BRANCH_MANAGER', 'CREDIT_MANAGER', 'MANAGEMENT', 'OPERATIONS', 'FIELD_OFFICER'],
} as const;
export type Capability = keyof typeof CAPABILITIES;

export function can(role: string | undefined | null, capability: Capability): boolean {
  if (!role) return false;
  return (CAPABILITIES[capability] as readonly string[]).includes(role);
}

export function isAdmin(role: string | undefined | null): boolean {
  return role === 'SUPER_ADMIN' || role === 'ADMIN';
}

export function isSuperAdmin(role: string | undefined | null): boolean {
  return role === 'SUPER_ADMIN';
}
