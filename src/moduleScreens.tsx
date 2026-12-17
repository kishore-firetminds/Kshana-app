import React from "react";
import { View } from "react-native";
import { WorkspaceScreen } from "./WorkspaceScreen";
import { useAppStore } from "./store";
import { canAccess, workspacePages, type AccessRule } from "./access";
import { AccessNotice, l } from "./liveUi";
import { BrandHeader } from "./figmaComponents";
import { MobileAnalyticsScreen } from "./MobileAnalyticsScreen";

export const moduleConfig: Record<
  string,
  AccessRule & { title: string; web: string }
> = {
  ...workspacePages,
  Templates: {
    permission: "whatsapp_templates.read",
    title: "Message templates",
    web: "/app/templates",
  },
  Flows: {
    anyPermission: ["whatsapp_templates.read", "automation_flows.read"],
    capability: "templates",
    title: "WhatsApp Flows",
    web: "/app/flows",
  },
  Automations: {
    permission: "automation_flows.read",
    title: "Automations",
    web: "/app/automation",
  },
  Contacts: {
    permission: "contacts.read",
    title: "Contacts",
    web: "/app/contacts",
  },
  Leads: { permission: "leads.read", title: "Leads", web: "/app/leads" },
  Companies: {
    permission: "companies.read",
    title: "Businesses",
    web: "/app/companies",
  },
  Tasks: { permission: "tasks.read", title: "Follow-ups", web: "/app/tasks" },
  Library: {
    anyPermission: ["settings.read", "whatsapp_templates.read"],
    capability: "template_library",
    title: "Template library",
    web: "/app/library",
  },
  QuickReplies: {
    permission: "settings.read",
    title: "Quick replies",
    web: "/app/settings/quick-replies",
  },
  Analytics: {
    permission: "reports.read",
    title: "Analytics",
    web: "/app/reports",
  },
  Team: {
    permission: "users.read",
    title: "Team management",
    web: "/app/team",
  },
  Integrations: {
    permission: "settings.read",
    title: "Integrations",
    web: "/app/settings?tab=Integrations",
  },
  Developer: {
    permission: "integrations.read",
    title: "Developers",
    web: "/app/developer",
  },
  Billing: {
    permission: "billing.read",
    title: "Billing & Usage",
    web: "/app/billing",
  },
  Usage: {
    permission: "billing.read",
    title: "Message Usage",
    web: "/app/usage",
  },
  MetaPayments: {
    permission: "billing.read",
    title: "Meta Payments",
    web: "/app/meta-payments",
  },
  Compliance: {
    permission: "settings.read",
    title: "Messaging Compliance",
    web: "/app/settings/messaging-compliance",
  },
  IndustryCatalog: {
    permission: "platform.settings.read",
    platformOnly: true,
    title: "Industry Catalog",
    web: "/app/platform/catalog",
  },
  PlatformAdmin: {
    permission: "platform.workspaces.read",
    platformOnly: true,
    title: "Platform Admin",
    web: "/app/platform",
  },
  AuditLogs: {
    platformOnly: true,
    title: "Audit Logs",
    web: "/app/platform/audit-logs",
  },
  Settings: {
    permission: "settings.read",
    title: "Workspace settings",
    web: "/app/settings",
  },
  Help: { title: "Help & support", web: "/support" },
};
export function ModuleScreen({ route, navigation }: any) {
  const user = useAppStore((s) => s.user);
  const config = moduleConfig[route.name];
  if (!canAccess(user, config))
    return (
      <View style={l.page}>
        <BrandHeader onAvatar={() => navigation.openDrawer()} />
        <AccessNotice />
      </View>
    );
  if (route.name === "Analytics")
    return <MobileAnalyticsScreen navigation={navigation} />;
  return <WorkspaceScreen path={config.web} title={config.title} />;
}
