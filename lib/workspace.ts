const DEFAULT_WORKSPACE_MEMBER_LIMIT = 20;

export function getWorkspaceMemberLimit() {
  const configured = Number.parseInt(process.env.WORKSPACE_MAX_USERS || String(DEFAULT_WORKSPACE_MEMBER_LIMIT), 10);
  if (!Number.isFinite(configured) || configured < 1) return DEFAULT_WORKSPACE_MEMBER_LIMIT;
  return Math.min(configured, 500);
}
