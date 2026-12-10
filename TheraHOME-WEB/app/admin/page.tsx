"use client";

import { AccessGate } from "@/components/AccessGate";
import { AppShell } from "@/components/shell/AppShell";
import { NAV_ADMIN } from "@/lib/adminMockData";
import { DashboardView } from "@/components/views/DashboardView";
import { OrdersView } from "@/components/views/OrdersView";
import { AppointmentsView } from "@/components/views/AppointmentsView";
import { UsersView } from "@/components/views/UsersView";
import { RoutineView } from "@/components/views/RoutineView";
import { ProductsView } from "@/components/views/ProductsView";
import { SubscriptionPlansView } from "@/components/views/SubscriptionPlansView";
import { CoinsView } from "@/components/views/CoinsView";
import { PopupsView } from "@/components/views/PopupsView";
import { ActivationView } from "@/components/views/ActivationView";
import { AIPromptsView } from "@/components/views/AIPromptsView";
import { NotificationsAdminView } from "@/components/views/NotificationsAdminView";
import { UpsaleNotificationsView } from "@/components/views/UpsaleNotificationsView";
import { VouchersView } from "@/components/views/VouchersView";
import { TheraAccountsView } from "@/components/views/TheraAccountsView";
import { ReportsView } from "@/components/views/ReportsView";
import { SiteContentView } from "@/components/views/SiteContentView";
import { AppContentView } from "@/components/views/AppContentView";
import { LegalContentView } from "@/components/views/LegalContentView";
import { FaqContentView } from "@/components/views/FaqContentView";
import { OnboardingContentView } from "@/components/views/OnboardingContentView";
import { LessonWatchView } from "@/components/views/LessonWatchView";

export default function AdminPage() {
  return (
    <AccessGate requiredRole="admin">
      <AppShell badgeLabel="Admin" userInitial="A" userRoleLabel="Admin" navItems={NAV_ADMIN} initialActive="dashboard">
        {(active, setActive) => (
          <>
            {active === "dashboard" && <DashboardView setActive={setActive} />}
            {active === "orders" && <OrdersView />}
            {active === "appointments" && <AppointmentsView />}
            {active === "users" && <UsersView role="admin" />}
            {active === "exercises" && <RoutineView />}
            {active === "lesson-watch" && <LessonWatchView />}
            {active === "products" && <ProductsView />}
            {active === "subscription-plans" && <SubscriptionPlansView />}
            {active === "coins" && <CoinsView />}
            {active === "store-campaigns" && <PopupsView />}
            {active === "activation" && <ActivationView />}
            {active === "site-content" && <SiteContentView />}
            {active === "app-content" && <AppContentView />}
            {active === "faq-content" && <FaqContentView />}
            {active === "onboarding-content" && <OnboardingContentView />}
            {active === "legal-content" && <LegalContentView />}
            {active === "ai" && <AIPromptsView />}
            {active === "notifications" && <NotificationsAdminView />}
            {active === "notifications-upsale" && <UpsaleNotificationsView />}
            {active === "notifications-vouchers" && <VouchersView />}
            {active === "thera-accounts" && <TheraAccountsView />}
            {active === "reports" && <ReportsView />}
          </>
        )}
      </AppShell>
    </AccessGate>
  );
}
