import { describe, expect, it } from "vitest";
import { createServiceActivities } from "../src/service-activities.js";
import { requestCustomers, type Notifier } from "../src/notifier.js";
import { memDb } from "./mem-db.js";

// Workspace w1 has brands A and B. Notifications about brand B must reach only people app.brand_perm lets see B.
const members = [
  { workspace_id: "w1", user_id: "owner", role: "owner", status: "active", brand_restricted: false },
  { workspace_id: "w1", user_id: "adminA", role: "admin", status: "active", brand_restricted: true },      // limited to brand A
  { workspace_id: "w1", user_id: "revB", role: "reviewer", status: "active", brand_restricted: true },     // limited to brand B
  { workspace_id: "w1", user_id: "writerB", role: "contributor", status: "active", brand_restricted: false }, // reviewer on brand B only
  { workspace_id: "w1", user_id: "editorViewerB", role: "editor", status: "active", brand_restricted: false }, // only a viewer on brand B
];
const brandMembers = [
  { brand_id: "A", workspace_id: "w1", user_id: "adminA", role: null },
  { brand_id: "B", workspace_id: "w1", user_id: "revB", role: null },
  { brand_id: "B", workspace_id: "w1", user_id: "writerB", role: "reviewer" },
  { brand_id: "B", workspace_id: "w1", user_id: "editorViewerB", role: "viewer" },
];

describe("brand-scoped notification recipients", () => {
  it("service-request notices skip members who cannot approve on the request's brand", async () => {
    const m = memDb({ workspace_members: members, brand_members: brandMembers });
    const who = await requestCustomers(m.db, { workspace_id: "w1", brand_id: "B", created_by: "owner" });
    expect(who.sort()).toEqual(["owner", "revB", "writerB"]);
  });

  it("the awaiting-approval reminder follows the same rule", async () => {
    const m = memDb({
      service_requests: [{ id: "r1", workspace_id: "w1", brand_id: "B", title: "Logo", offering_key: "logo", status: "delivered", due_at: null, delivered_at: "2026-11-20T00:00:00Z", assignee_id: null, created_by: null, reservation_id: null, extra_reservation_ids: [] }],
      service_offerings: [], service_staff: [], service_events: [], notifications: [], credit_reservations: [],
      workspace_members: members, brand_members: brandMembers,
    });
    const sent: Array<{ to: { userId: string } }> = [];
    const notifier = { send: async (items: typeof sent) => { sent.push(...items); return []; } } as unknown as Notifier;
    await createServiceActivities({ db: m.db, now: () => new Date("2026-11-28T12:00:00Z"), notifier }).serviceMaintenance();
    expect(sent.map((s) => s.to.userId).sort()).toEqual(["owner", "revB", "writerB"]);
  });

  it("review-window reminders for brand B skip members restricted to brand A", async () => {
    const m = memDb({
      brands: [{ id: "B", deleted_at: null }],
      campaigns: [{ id: "c1", workspace_id: "w1", brand_id: "B", name: "Launch", status: "active", review_window_hours: 48 }],
      campaign_topics: [{ campaign_id: "c1", planned_for: "2026-11-30", content_item_id: null, status: "approved" }],
      content_items: [], users: [], workspace_members: members, brand_members: brandMembers,
    });
    const sent: Array<{ to: { userId: string } }> = [];
    const notifier = { send: async (items: typeof sent) => { sent.push(...items); return items; } } as unknown as Notifier;
    await createServiceActivities({ db: m.db, now: () => new Date("2026-11-28T12:00:00Z"), notifier }).reviewReminders();
    expect(sent.map((s) => s.to.userId).sort()).toEqual(["owner", "revB", "writerB"]);
  });
});
