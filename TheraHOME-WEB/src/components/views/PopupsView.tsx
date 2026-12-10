"use client";

// The console's "Popup" tab: two kinds of popup the app shows, one tab
// (owner, 2026-12-10: "cho vào tab popup đang có luôn").
//   - Popup mở app — the in-app message on launch (AppPopupsView).
//   - Popup quà tặng — the gift campaign with its own prices (StoreCampaignsView).
import { useState } from "react";
import { PillTabs } from "@/components/ui/primitives";
import { AppPopupsView } from "@/components/views/AppPopupsView";
import { StoreCampaignsView } from "@/components/views/StoreCampaignsView";

type PopupKind = "launch" | "gift";

export function PopupsView() {
  const [kind, setKind] = useState<PopupKind>("launch");
  return (
    <div>
      <PillTabs
        options={[
          ["launch", "Popup khi mở app"],
          ["gift", "Popup quà tặng"],
        ]}
        value={kind}
        onChange={setKind}
      />
      {kind === "launch" ? <AppPopupsView /> : <StoreCampaignsView />}
    </div>
  );
}
