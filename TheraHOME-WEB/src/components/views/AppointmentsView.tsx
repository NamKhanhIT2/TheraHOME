"use client";

// Lịch hẹn — customers book a time with a specialist in the app, and the
// visit happens in the specialist's Google Meet room.
//
// Three jobs on one tab, top to bottom in the order a specialist meets them:
//   1. "Phòng Meet của tôi" — the name customers see and the permanent Meet
//      link. Without a link the app still books, but cannot send anyone in.
//   2. "Mở giờ trống" — cut a stretch of a day into visits.
//   3. The schedule — every slot from a week back to a month ahead, open or
//      held, with the visit behind each held one.
//
// Cancelling is the only action that tells the customer anything, so it goes
// through the `cancel_appointment` RPC (which writes into their support
// thread). Marking a visit done or missed is a plain update and tells nobody.

import { useCallback, useEffect, useMemo, useState } from "react";
import { TableShell } from "@/components/ui/TableShell";
import { Modal } from "@/components/ui/Modal";
import { Badge, GhostBtn, PrimaryBtn, StatCard, FieldLabel, inputStyle } from "@/components/ui/primitives";
import { pushToast } from "@/components/ui/Toast";
import { errorMessage } from "@/lib/errorMessage";
import {
  TOPIC_LABEL,
  cancelAppointmentAsStaff,
  currentStaffId,
  fetchSchedule,
  fetchSpecialists,
  markAppointment,
  normalizeMeetUrl,
  openSlots,
  saveMySpecialist,
  sendAdvice,
  withdrawSlot,
  type Appointment,
  type AppointmentStatus,
  type Slot,
  type Specialist,
} from "@/lib/appointments";

type RowState = AppointmentStatus | "open" | "overdue";

const STATE: Record<RowState, { label: string; color: string; bg: string }> = {
  open: { label: "Còn trống", color: "var(--text-secondary)", bg: "var(--bg-card-alt)" },
  booked: { label: "Đã có khách", color: "var(--color-primary-dark)", bg: "var(--color-primary-tint-10)" },
  overdue: { label: "Cần đánh dấu", color: "var(--warning)", bg: "var(--warning-tint)" },
  completed: { label: "Đã gặp", color: "var(--success)", bg: "var(--success-tint)" },
  no_show: { label: "Khách không vào", color: "var(--text-muted)", bg: "var(--bg-card-alt)" },
  cancelled: { label: "Đã huỷ", color: "var(--error)", bg: "var(--error-tint)" },
};

const FILTER_ALL = "Tất cả";
const FILTERS = [FILTER_ALL, STATE.booked.label, STATE.open.label, STATE.overdue.label, STATE.completed.label, STATE.no_show.label, STATE.cancelled.label];

/** One line of the schedule: a slot, the live visit on it if any, plus
 * cancelled visits shown on their own line so the history stays readable. */
type Row = { key: string; startsAt: string; endsAt: string; specialistId: string; slot: Slot | null; appointment: Appointment | null; state: RowState };

const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

function dayLabel(iso: string): string {
  const d = new Date(iso);
  return `${WEEKDAY[d.getDay()]} ${d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" })}`;
}

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

function todayInput(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function buildRows(slots: Slot[], appointments: Appointment[], now: number): Row[] {
  const stateOf = (a: Appointment): RowState =>
    a.status === "booked" && new Date(a.endsAt).getTime() < now ? "overdue" : a.status;

  const slotIds = new Set(slots.map((s) => s.id));
  const live = new Map<string, Appointment>();
  for (const a of appointments) {
    if (a.status !== "cancelled" && a.slotId) live.set(a.slotId, a);
  }

  const rows: Row[] = slots.map((slot) => {
    const a = live.get(slot.id) ?? null;
    return { key: slot.id, startsAt: slot.startsAt, endsAt: slot.endsAt, specialistId: slot.specialistId, slot, appointment: a, state: a ? stateOf(a) : "open" };
  });
  // Cancelled visits get their own line, so the history stays readable; so
  // does a live visit whose slot is outside the loaded range or withdrawn.
  for (const a of appointments) {
    if (a.status !== "cancelled" && a.slotId && slotIds.has(a.slotId)) continue;
    rows.push({ key: `a-${a.id}`, startsAt: a.startsAt, endsAt: a.endsAt, specialistId: a.specialistId, slot: null, appointment: a, state: stateOf(a) });
  }
  return rows.sort((x, y) => x.startsAt.localeCompare(y.startsAt));
}

export function AppointmentsView() {
  const [specialists, setSpecialists] = useState<Specialist[] | null>(null);
  const [myId, setMyId] = useState<string | null>(null);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [filter, setFilter] = useState(FILTER_ALL);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<Row | null>(null);
  // "Now" as of the last load. Read once there rather than during render, so
  // a re-render cannot move a visit from "booked" to "overdue" under the
  // specialist's cursor; "Tải lại" moves it.
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(() => {
    Promise.all([fetchSpecialists(), fetchSchedule(), currentStaffId()])
      .then(([specs, schedule, me]) => {
        setNow(Date.now());
        setSpecialists(specs);
        setSlots(schedule.slots);
        setAppointments(schedule.appointments);
        setMyId(me);
      })
      .catch((e) => {
        pushToast(errorMessage(e) || "Không tải được lịch hẹn");
        setSpecialists((prev) => prev ?? []);
        setSlots((prev) => prev ?? []);
      });
  }, []);
  useEffect(() => { load(); }, [load]);

  const names = useMemo(() => new Map((specialists ?? []).map((s) => [s.userId, s.displayName])), [specialists]);
  const me = useMemo(() => (specialists ?? []).find((s) => s.userId === myId) ?? null, [specialists, myId]);
  const rows = useMemo(() => buildRows(slots ?? [], appointments, now), [slots, appointments, now]);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (filter !== FILTER_ALL && STATE[row.state].label !== filter) return false;
      if (!needle) return true;
      const a = row.appointment;
      return Boolean(
        a &&
          ((a.customerName ?? "").toLowerCase().includes(needle) ||
            (a.customerPhone ?? "").replace(/\D/g, "").includes(needle.replace(/\D/g, "") || "\u0000") ||
            (a.customerEmail ?? "").toLowerCase().includes(needle)),
      );
    });
  }, [rows, filter, search]);

  // Counted over everything loaded — a filter must not hide waiting work.
  const stats = useMemo(() => {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start.getTime() + 86_400_000);
    const inToday = (iso: string) => {
      const t = new Date(iso).getTime();
      return t >= start.getTime() && t < end.getTime();
    };
    return {
      today: rows.filter((r) => r.state === "booked" && inToday(r.startsAt)).length,
      upcoming: rows.filter((r) => r.state === "booked").length,
      open: rows.filter((r) => r.state === "open" && new Date(r.startsAt).getTime() > now).length,
      overdue: rows.filter((r) => r.state === "overdue").length,
    };
  }, [rows, now]);

  let lastDay = "";

  return (
    <>
      <div style={{ display: "flex", gap: 14, marginBottom: 18, flexWrap: "wrap" }}>
        <StatCard icon="calendar" label="Khách hẹn hôm nay" value={stats.today} tint="var(--color-primary-tint-10)" />
        <StatCard icon="clock" label="Lịch hẹn sắp tới" value={stats.upcoming} tint="var(--color-primary-tint-05)" />
        <StatCard icon="check" label="Giờ trống còn lại" value={stats.open} tint="var(--success-tint)" />
        <StatCard icon="flag" label="Cần đánh dấu" value={stats.overdue} tint="var(--warning-tint)" />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16, marginBottom: 18 }}>
        <MyRoomCard
          key={specialists === null ? "loading" : me?.userId ?? "new"}
          me={me}
          loading={specialists === null}
          onSaved={(saved) => setSpecialists((prev) => {
            const list = prev ?? [];
            return list.some((s) => s.userId === saved.userId) ? list.map((s) => (s.userId === saved.userId ? saved : s)) : [...list, saved];
          })}
        />
        <OpenSlotsCard specialists={(specialists ?? []).filter((s) => s.active)} myId={myId} onOpened={load} />
      </div>

      <TableShell
        subtitle={slots === null ? "Đang tải..." : `${visible.length} dòng · từ 7 ngày trước tới 1 tháng tới`}
        action={<GhostBtn onClick={load}>Tải lại</GhostBtn>}
        searchPlaceholder="Tìm theo tên, số điện thoại, email..."
        searchValue={search}
        onSearchChange={setSearch}
        filterOptions={FILTERS}
        filterValue={filter}
        onFilterChange={setFilter}
        columns={["Giờ", "Chuyên viên", "Khách hàng", "Chủ đề", "Trạng thái", ""]}
        modals={open ? (
          <AppointmentModal
            row={open}
            specialist={(specialists ?? []).find((s) => s.userId === open.specialistId) ?? null}
            onClose={() => setOpen(null)}
            onChanged={() => { setOpen(null); load(); }}
          />
        ) : null}
      >
        {slots === null ? (
          <tr><td colSpan={6} style={{ padding: 18, color: "var(--text-secondary)", fontSize: 13 }}>Đang tải...</td></tr>
        ) : visible.length === 0 ? (
          <tr>
            <td colSpan={6} style={{ padding: 18, color: "var(--text-muted)", fontSize: 13 }}>
              {rows.length === 0 ? "Chưa có giờ trống nào. Mở giờ ở khung bên trên để khách đặt được lịch." : "Không có dòng nào khớp bộ lọc."}
            </td>
          </tr>
        ) : (
          visible.flatMap((row) => {
            const day = dayLabel(row.startsAt);
            const header = day !== lastDay ? (
              <tr key={`d-${row.key}`} style={{ background: "var(--bg-card-alt)" }}>
                <td colSpan={6} style={{ padding: "8px 20px", fontWeight: 700, fontSize: 12.5, color: "var(--text-secondary)" }}>{day}</td>
              </tr>
            ) : null;
            lastDay = day;
            const a = row.appointment;
            return [
              header,
              <tr key={row.key} style={{ borderTop: "1px solid var(--divider)" }}>
                <td style={{ padding: "12px 20px", fontWeight: 700, fontSize: 13 }}>{timeLabel(row.startsAt)}–{timeLabel(row.endsAt)}</td>
                <td style={{ padding: "12px 20px", fontSize: 13 }}>{names.get(row.specialistId) ?? "—"}</td>
                <td style={{ padding: "12px 20px", fontSize: 13 }}>
                  {a ? (
                    <>
                      <div style={{ fontWeight: 600 }}>{a.customerName || "Khách chưa đặt tên"}{a.isReview ? " · App Review" : ""}</div>
                      <div style={{ color: "var(--text-muted)", fontSize: 12 }}>{a.customerPhone || a.customerEmail || ""}</div>
                    </>
                  ) : <span style={{ color: "var(--text-muted)" }}>—</span>}
                </td>
                <td style={{ padding: "12px 20px", fontSize: 13 }}>{a ? TOPIC_LABEL[a.topic] : "—"}</td>
                <td style={{ padding: "12px 20px" }}>
                  <Badge color={STATE[row.state].color} bg={STATE[row.state].bg}>{STATE[row.state].label}</Badge>
                </td>
                <td style={{ padding: "12px 20px", textAlign: "right", whiteSpace: "nowrap" }}>
                  {a ? (
                    <GhostBtn onClick={() => setOpen(row)}>Xem</GhostBtn>
                  ) : row.slot && new Date(row.startsAt).getTime() > now ? (
                    <GhostBtn
                      color="var(--error)"
                      onClick={() => {
                        withdrawSlot(row.slot!.id)
                          .then(() => {
                            pushToast("Đã rút giờ trống");
                            setSlots((prev) => (prev ?? []).filter((s) => s.id !== row.slot!.id));
                          })
                          .catch((e) => { pushToast(errorMessage(e) || "Không rút được"); load(); });
                      }}
                    >
                      Rút giờ
                    </GhostBtn>
                  ) : null}
                </td>
              </tr>,
            ];
          })
        )}
      </TableShell>
    </>
  );
}

function Card({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "var(--bg-card)", border: "1px solid var(--divider)", borderRadius: 14, padding: 18 }}>
      <div style={{ fontWeight: 700, fontSize: 15 }}>{title}</div>
      <div style={{ color: "var(--text-muted)", fontSize: 12.5, margin: "4px 0 14px" }}>{hint}</div>
      {children}
    </div>
  );
}

function MyRoomCard({ me, loading, onSaved }: { me: Specialist | null; loading: boolean; onSaved: (s: Specialist) => void }) {
  // Seeded once from `me`; the parent remounts this card (`key`) when the
  // card it shows changes identity, which is the only time the fields should
  // be thrown away.
  const [displayName, setDisplayName] = useState(me?.displayName ?? "");
  const [title, setTitle] = useState(me?.title ?? "Chuyên viên vật lý trị liệu");
  const [meetUrl, setMeetUrl] = useState(me?.meetUrl ?? "");
  const [active, setActive] = useState(me?.active ?? true);
  const [saving, setSaving] = useState(false);

  async function save() {
    const name = displayName.trim();
    if (!name) { pushToast("Nhập tên hiển thị cho khách"); return; }
    let url: string | null = null;
    if (meetUrl.trim()) {
      url = normalizeMeetUrl(meetUrl);
      if (!url) { pushToast("Link chưa đúng dạng meet.google.com/abc-defg-hij"); return; }
    }
    setSaving(true);
    try {
      const saved = await saveMySpecialist({ displayName: name, title: title.trim() || null, meetUrl: url, active });
      setMeetUrl(saved.meetUrl ?? "");
      pushToast("Đã lưu phòng Meet");
      onSaved(saved);
    } catch (e) {
      pushToast(errorMessage(e) || "Không lưu được");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card
      title="Phòng Meet của tôi"
      hint="Tạo một phòng cố định trên meet.google.com bằng tài khoản Google của bạn rồi dán link vào đây. Khách sẽ bấm xin vào và bạn duyệt."
    >
      {loading ? <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>Đang tải...</div> : (
        <div style={{ display: "grid", gap: 10 }}>
          <div>
            <FieldLabel>Tên khách nhìn thấy</FieldLabel>
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="VD: Chuyên viên Lan" style={inputStyle} />
          </div>
          <div>
            <FieldLabel>Chức danh</FieldLabel>
            <input value={title} onChange={(e) => setTitle(e.target.value)} style={inputStyle} />
          </div>
          <div>
            <FieldLabel>Link phòng Google Meet</FieldLabel>
            <input value={meetUrl} onChange={(e) => setMeetUrl(e.target.value)} placeholder="https://meet.google.com/abc-defg-hij" style={inputStyle} />
          </div>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            Đang nhận lịch hẹn
          </label>
          <div style={{ display: "flex", gap: 8 }}>
            <PrimaryBtn onClick={save} disabled={saving}>{saving ? "Đang lưu..." : me ? "Lưu" : "Tạo hồ sơ chuyên viên"}</PrimaryBtn>
            {me?.meetUrl ? <GhostBtn onClick={() => window.open(me.meetUrl!, "_blank", "noopener")}>Mở phòng</GhostBtn> : null}
          </div>
        </div>
      )}
    </Card>
  );
}

function OpenSlotsCard({ specialists, myId, onOpened }: { specialists: Specialist[]; myId: string | null; onOpened: () => void }) {
  const [specialistId, setSpecialistId] = useState("");
  const [date, setDate] = useState(todayInput());
  const [from, setFrom] = useState("09:00");
  const [to, setTo] = useState("11:00");
  const [minutes, setMinutes] = useState(20);
  const [gap, setGap] = useState(10);
  const [busy, setBusy] = useState(false);

  // What is picked, or else the signed-in specialist, or else the first one.
  const chosen = specialists.some((s) => s.userId === specialistId)
    ? specialistId
    : specialists.find((s) => s.userId === myId)?.userId ?? specialists[0]?.userId ?? "";

  async function submit() {
    if (!chosen) { pushToast("Tạo hồ sơ chuyên viên trước đã"); return; }
    const start = new Date(`${date}T${from}:00`);
    const end = new Date(`${date}T${to}:00`);
    if (!(end > start)) { pushToast("Giờ kết thúc phải sau giờ bắt đầu"); return; }
    setBusy(true);
    try {
      const made = await openSlots({ specialistId: chosen, from: start, to: end, minutes, gapMinutes: gap });
      pushToast(made > 0 ? `Đã mở ${made} giờ trống` : "Không mở thêm được giờ nào (trùng giờ đã có, hoặc đã qua)");
      onOpened();
    } catch (e) {
      pushToast(errorMessage(e) || "Không mở được giờ");
    } finally {
      setBusy(false);
    }
  }

  const disabled = specialists.length === 0;

  return (
    <Card title="Mở giờ trống" hint="Chọn một khoảng trong ngày, hệ thống tự chia thành từng buổi. Giờ trùng với giờ đã mở sẽ được bỏ qua.">
      <div style={{ display: "grid", gap: 10 }}>
        <div>
          <FieldLabel>Chuyên viên</FieldLabel>
          <select value={chosen} onChange={(e) => setSpecialistId(e.target.value)} disabled={disabled} style={{ ...inputStyle, background: "var(--bg-card)" }}>
            {disabled ? <option value="">Chưa có chuyên viên nào</option> : null}
            {specialists.map((s) => <option key={s.userId} value={s.userId}>{s.displayName}{s.meetUrl ? "" : " (chưa có link Meet)"}</option>)}
          </select>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr 1fr", gap: 8 }}>
          <div><FieldLabel>Ngày</FieldLabel><input type="date" value={date} min={todayInput()} onChange={(e) => setDate(e.target.value)} style={inputStyle} /></div>
          <div><FieldLabel>Từ</FieldLabel><input type="time" value={from} onChange={(e) => setFrom(e.target.value)} style={inputStyle} /></div>
          <div><FieldLabel>Đến</FieldLabel><input type="time" value={to} onChange={(e) => setTo(e.target.value)} style={inputStyle} /></div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <div>
            <FieldLabel>Mỗi buổi</FieldLabel>
            <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} style={{ ...inputStyle, background: "var(--bg-card)" }}>
              {[15, 20, 30, 45].map((m) => <option key={m} value={m}>{m} phút</option>)}
            </select>
          </div>
          <div>
            <FieldLabel>Nghỉ giữa hai buổi</FieldLabel>
            <select value={gap} onChange={(e) => setGap(Number(e.target.value))} style={{ ...inputStyle, background: "var(--bg-card)" }}>
              {[0, 5, 10, 15].map((m) => <option key={m} value={m}>{m} phút</option>)}
            </select>
          </div>
        </div>
        <div><PrimaryBtn onClick={submit} disabled={busy || disabled}>{busy ? "Đang mở..." : "Mở giờ"}</PrimaryBtn></div>
      </div>
    </Card>
  );
}

function AppointmentModal({ row, specialist, onClose, onChanged }: { row: Row; specialist: Specialist | null; onClose: () => void; onChanged: () => void }) {
  const a = row.appointment!;
  const [staffNote, setStaffNote] = useState(a.staffNote ?? "");
  const [advice, setAdvice] = useState("");
  const [reason, setReason] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const live = a.status === "booked";

  async function run(action: () => Promise<void>, done: string) {
    setBusy(true);
    try {
      await action();
      pushToast(done);
      onChanged();
    } catch (e) {
      pushToast(errorMessage(e) || "Không thực hiện được");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={`${dayLabel(a.startsAt)} · ${timeLabel(a.startsAt)}–${timeLabel(a.endsAt)}`}
      onClose={onClose}
      width={560}
      footer={
        <>
          <GhostBtn onClick={onClose}>Đóng</GhostBtn>
          {staffNote !== (a.staffNote ?? "") ? (
            <PrimaryBtn disabled={busy} onClick={() => run(() => markAppointment(a.id, { staffNote: staffNote.trim() || null }), "Đã lưu ghi chú")}>Lưu ghi chú</PrimaryBtn>
          ) : null}
        </>
      }
    >
      <div style={{ display: "grid", gap: 12 }}>
        <Line label="Khách hàng" value={`${a.customerName || "Khách chưa đặt tên"}${a.isReview ? " · tài khoản App Review" : ""}`} />
        {a.customerPhone ? <Line label="Điện thoại" value={<a href={`tel:${a.customerPhone.replace(/\s/g, "")}`} style={{ color: "var(--color-primary-dark)" }}>{a.customerPhone}</a>} /> : null}
        {a.customerEmail ? <Line label="Email" value={a.customerEmail} /> : null}
        <Line label="Chủ đề" value={TOPIC_LABEL[a.topic]} />
        {a.note ? <Line label="Khách ghi chú" value={<span style={{ whiteSpace: "pre-wrap" }}>{a.note}</span>} /> : null}
        <Line label="Chuyên viên" value={specialist?.displayName ?? "—"} />
        <Line label="Trạng thái" value={<Badge color={STATE[row.state].color} bg={STATE[row.state].bg}>{STATE[row.state].label}</Badge>} />
        {a.status === "cancelled" ? (
          <Line label="Huỷ bởi" value={`${a.cancelledBy === "staff" ? "CSKH" : "Khách"}${a.cancelReason ? ` · ${a.cancelReason}` : ""}`} />
        ) : null}

        {live || a.status === "completed" || a.status === "no_show" ? (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {specialist?.meetUrl ? <PrimaryBtn onClick={() => window.open(specialist.meetUrl!, "_blank", "noopener")}>Mở phòng Meet</PrimaryBtn> : null}
            {a.status !== "completed" ? <GhostBtn disabled={busy} onClick={() => run(() => markAppointment(a.id, { status: "completed" }), "Đã đánh dấu: đã gặp")}>Đã gặp xong</GhostBtn> : null}
            {a.status !== "no_show" ? <GhostBtn disabled={busy} onClick={() => run(() => markAppointment(a.id, { status: "no_show" }), "Đã đánh dấu: khách không vào")}>Khách không vào</GhostBtn> : null}
          </div>
        ) : null}

        <div>
          <FieldLabel>Ghi chú nội bộ</FieldLabel>
          <textarea value={staffNote} onChange={(e) => setStaffNote(e.target.value)} rows={2} placeholder="Chỉ CSKH thấy" style={{ ...inputStyle, resize: "vertical" }} />
        </div>

        {a.threadId && a.status !== "cancelled" ? (
          <div>
            <FieldLabel>Lời dặn gửi khách (vào khung chat của khách)</FieldLabel>
            <textarea value={advice} onChange={(e) => setAdvice(e.target.value)} rows={3} placeholder="Bài tập nên làm thêm, điều cần tránh..." style={{ ...inputStyle, resize: "vertical" }} />
            <div style={{ marginTop: 6 }}>
              <GhostBtn disabled={busy || !advice.trim()} onClick={() => run(() => sendAdvice(a, advice.trim()), "Đã gửi lời dặn")}>Gửi lời dặn</GhostBtn>
            </div>
          </div>
        ) : null}

        {live ? (
          confirmCancel ? (
            <div style={{ border: "1px solid var(--error)", borderRadius: 10, padding: 12, display: "grid", gap: 8 }}>
              <FieldLabel>Lý do huỷ (khách sẽ đọc được)</FieldLabel>
              <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="VD: Chuyên viên có việc đột xuất" style={inputStyle} />
              <div style={{ display: "flex", gap: 8 }}>
                <GhostBtn onClick={() => setConfirmCancel(false)}>Thôi</GhostBtn>
                <GhostBtn color="var(--error)" disabled={busy} onClick={() => run(() => cancelAppointmentAsStaff(a, reason.trim() || null), "Đã huỷ lịch và báo khách")}>Huỷ lịch và báo khách</GhostBtn>
              </div>
            </div>
          ) : (
            <div><GhostBtn color="var(--error)" onClick={() => setConfirmCancel(true)}>Huỷ lịch hẹn...</GhostBtn></div>
          )
        ) : null}
      </div>
    </Modal>
  );
}

function Line({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div style={{ display: "flex", gap: 12, fontSize: 13.5 }}>
      <div style={{ width: 130, flexShrink: 0, color: "var(--text-muted)" }}>{label}</div>
      <div style={{ color: "var(--text-primary)" }}>{value}</div>
    </div>
  );
}
