"use client";

// ChatView reads/writes the mobile app's real chat_threads/chat_messages
// (sender_type='specialist') and tracks the specialist-presence Realtime
// channel — see src/lib/db.ts and CLAUDE.md.
import { AccessGate } from "@/components/AccessGate";
import { AppShell } from "@/components/shell/AppShell";
import { NAV_CARE } from "@/lib/adminMockData";
import { ChatView } from "@/components/views/ChatView";
import { OrdersView } from "@/components/views/OrdersView";
import { AppointmentsView } from "@/components/views/AppointmentsView";
import { ActivationView } from "@/components/views/ActivationView";
import { UsersView } from "@/components/views/UsersView";
import { NotificationsAdminView } from "@/components/views/NotificationsAdminView";
import { ReportsView } from "@/components/views/ReportsView";
import { CommunityView } from "@/components/views/CommunityView";
import { InsightsView } from "@/components/views/InsightsView";
import { SubscribersView } from "@/components/views/SubscribersPanel";
import { CoinsView } from "@/components/views/CoinsView";
import { StoreCampaignsView } from "@/components/views/StoreCampaignsView";

export default function CarePage() {
  return (
    <AccessGate requiredRole="cskh">
      <AppShell badgeLabel="CSKH" userInitial="C" userRoleLabel="Chăm sóc khách hàng" navItems={NAV_CARE} initialActive="chat">
        {(active) => (
          <>
            {active === "chat" && <ChatView />}
            {active === "orders" && <OrdersView />}
            {active === "appointments" && <AppointmentsView />}
            {active === "activation" && <ActivationView />}
            {active === "community" && <CommunityView />}
            {active === "reports" && <ReportsView />}
            {active === "insights" && <InsightsView />}
            {active === "subscribers" && <SubscribersView />}
            {active === "coins" && <CoinsView />}
            {active === "store-campaigns" && <StoreCampaignsView />}
            {active === "notifications" && <NotificationsAdminView />}
            {active === "users" && <UsersView role="care" />}
          </>
        )}
      </AppShell>
    </AccessGate>
  );
}
