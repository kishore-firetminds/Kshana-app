import type { CurrentUser } from "./api/types";
import { can } from "./api/types";

export type AccessRule = {
  onboarding?: boolean;
  capability?: string;
  requiresAgents?: boolean;
  permission?: string;
  anyPermission?: readonly string[];
  platformOnly?: boolean;
};

export const isPlatformAdmin = (user: CurrentUser | null) =>
  user?.role === "PLATFORM_ADMIN" || user?.role === "PLATFORM_SUPER_ADMIN";

export function canAccess(user: CurrentUser | null, rule: AccessRule = {}) {
  if (!user) return false;
  if (
    rule.onboarding &&
    (user.role !== "OWNER" || user.onboardingProgress?.isComplete !== false)
  )
    return false;
  if (rule.requiresAgents && !user.entitlements?.aiAgentsEnabled) return false;
  if (
    rule.capability &&
    user.entitlements &&
    !user.entitlements.capabilities?.includes(rule.capability)
  )
    return false;
  if (rule.platformOnly && !isPlatformAdmin(user)) return false;
  if (rule.permission && !can(user, rule.permission)) return false;
  if (rule.anyPermission?.length && !can(user, ...rule.anyPermission))
    return false;
  return true;
}

const tabAccess: Record<string, AccessRule> = {
  Home: { permission: "dashboard.read" },
  Inbox: {
    anyPermission: ["conversations.read.all", "conversations.read.own"],
  },
  Campaigns: { permission: "whatsapp_campaigns.read" },
  Alerts: { permission: "notifications.read" },
  Profile: {},
};

export const canAccessTab = (user: CurrentUser | null, tab: string) =>
  canAccess(user, tabAccess[tab] ?? { permission: "__unknown_feature__" });

export const workspacePages = {
  BrandStickers: {
    title: "Brand stickers",
    web: "/app/settings/brand-stickers",
    permission: "settings.write",
    capability: "settings",
  },
  Invoices: {
    title: "Customer invoices",
    web: "/app/commercial-invoices",
    permission: "billing.read",
    capability: "billing",
  },

  Onboarding: {
    title: "Business setup",
    web: "/app/onboarding",
    onboarding: true,
  },
  Calls: {
    title: "WhatsApp calls",
    web: "/app/calls",
    anyPermission: ["conversations.read.all", "conversations.read.own"],
    capability: "inbox",
  },
  Catalog: {
    title: "Product catalog",
    web: "/app/catalog",
    anyPermission: ["commerce.manage", "orders.read"],
    capability: "catalog",
  },
  Orders: {
    title: "Orders",
    web: "/app/orders",
    anyPermission: ["orders.read", "orders.manage"],
    capability: "orders",
  },
  Agents: {
    title: "AI agents",
    web: "/app/ai-agents",
    permission: "ai_agents.read",
    requiresAgents: true,
  },
  Operations: {
    title: "Operational alerts",
    web: "/app/operations",
    permission: "operational_monitoring.read",
  },
  Reports: {
    title: "Workspace reports",
    web: "/app/reports",
    permission: "reports.read",
  },
  Today: {
    title: "Today’s dashboard",
    web: "/app/dashboard",
    permission: "dashboard.read",
    capability: "dashboard",
  },
  PlatformCalling: {
    title: "Calling settings",
    web: "/app/platform/calling",
    permission: "platform.workspaces.read",
    platformOnly: true,
  },
  PlatformPlans: {
    title: "AI plans",
    web: "/app/platform/ai-plans",
    permission: "platform.settings.read",
    platformOnly: true,
  },
  Stickers: {
    title: "Sticker catalog",
    web: "/app/platform/sticker-catalog",
    permission: "platform.settings.read",
    platformOnly: true,
  },
  Locations: {
    title: "Locations",
    web: "/app/platform/locations",
    permission: "platform.settings.read",
    platformOnly: true,
  },
  PlatformOps: {
    title: "Platform operations",
    web: "/app/platform/operations",
    permission: "platform.workspaces.read",
    platformOnly: true,
  },
  PlatformAccess: {
    title: "Role access",
    web: "/app/platform/access",
    permission: "platform.role_access.manage",
    platformOnly: true,
  },
  PlatformUsers: {
    title: "Platform users",
    web: "/app/platform/users",
    permission: "platform.users.read",
    platformOnly: true,
  },
  AdminSettings: {
    title: "Admin settings",
    web: "/app/admin-settings",
    permission: "platform.settings.read",
    platformOnly: true,
  },
} satisfies Record<string, AccessRule & { title: string; web: string }>;

const routeAccess: Record<string, AccessRule> = {
  ...workspacePages,
  Contacts: { permission: "contacts.read" },
  Templates: { permission: "whatsapp_templates.read" },
  Flows: {
    anyPermission: ["whatsapp_templates.read", "automation_flows.read"],
    capability: "templates",
  },
  Library: {
    anyPermission: ["settings.read", "whatsapp_templates.read"],
    capability: "template_library",
  },
  Automations: { permission: "automation_flows.read" },
  QuickReplies: { permission: "settings.read" },
  Billing: { permission: "billing.read" },
};

export const canAccessRoute = (user: CurrentUser | null, route: string) =>
  route in tabAccess
    ? canAccessTab(user, route)
    : canAccess(
        user,
        routeAccess[route] ?? { permission: "__unknown_feature__" },
      );

const workspaceRules: Array<{
  matches: (path: string) => boolean;
  rule: AccessRule;
}> = [
  ...Object.values(workspacePages).map((rule) => ({
    matches: (path: string) => inSection(path, rule.web),
    rule,
  })),
  {
    matches: (path) => path === "/app",
    rule: { permission: "dashboard.read" },
  },
  {
    matches: (path) => inSection(path, "/app/inbox"),
    rule: {
      anyPermission: ["conversations.read.all", "conversations.read.own"],
    },
  },
  {
    matches: (path) => inSection(path, "/app/campaigns"),
    rule: { permission: "whatsapp_campaigns.read" },
  },
  {
    matches: (path) => inSection(path, "/app/templates"),
    rule: { permission: "whatsapp_templates.read" },
  },
  {
    matches: (path) => inSection(path, "/app/library"),
    rule: routeAccess.Library,
  },
  { matches: (path) => inSection(path, "/app/flows"), rule: routeAccess.Flows },
  {
    matches: (path) => inSection(path, "/app/automation"),
    rule: { permission: "automation_flows.read" },
  },
  {
    matches: (path) => inSection(path, "/app/contacts"),
    rule: { permission: "contacts.read" },
  },
  {
    matches: (path) => inSection(path, "/app/companies"),
    rule: { permission: "companies.read" },
  },
  {
    matches: (path) => inSection(path, "/app/leads"),
    rule: { permission: "leads.read" },
  },
  {
    matches: (path) => inSection(path, "/app/tasks"),
    rule: { permission: "tasks.read" },
  },
  {
    matches: (path) => inSection(path, "/app/reports"),
    rule: { permission: "reports.read" },
  },
  {
    matches: (path) => inSection(path, "/app/team"),
    rule: { permission: "users.read" },
  },
  {
    matches: (path) => inSection(path, "/app/developer"),
    rule: { permission: "integrations.read" },
  },
  {
    matches: (path) =>
      ["/app/billing", "/app/usage", "/app/meta-payments"].some((prefix) =>
        inSection(path, prefix),
      ),
    rule: { permission: "billing.read" },
  },
  {
    matches: (path) => inSection(path, "/app/settings"),
    rule: { permission: "settings.read" },
  },
  {
    matches: (path) => inSection(path, "/app/platform/catalog"),
    rule: { permission: "platform.settings.read", platformOnly: true },
  },
  {
    matches: (path) => inSection(path, "/app/platform"),
    rule: { platformOnly: true },
  },
  { matches: (path) => inSection(path, "/app/profile"), rule: {} },
  { matches: (path) => path === "/support", rule: {} },
];

function inSection(path: string, prefix: string) {
  return path === prefix || path.startsWith(prefix + "/");
}

export function canAccessWorkspacePath(
  user: CurrentUser | null,
  href: string,
  siteOrigin?: string,
) {
  let url: URL;
  try {
    const base = siteOrigin || "https://workspace.invalid";
    url = new URL(href, base);
    if (siteOrigin && url.origin !== new URL(siteOrigin).origin) return false;
    if (!siteOrigin && /^[a-z][a-z\d+.-]*:/i.test(href)) return false;
  } catch {
    return false;
  }
  const match = workspaceRules.find((entry) => entry.matches(url.pathname));
  return Boolean(match && canAccess(user, match.rule));
}
