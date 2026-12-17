export const statuses = [
  "Backlog",
  "Ready",
  "In Progress",
  "Code Review",
  "Testing",
  "Done",
] as const;
export type Status = (typeof statuses)[number];
export class WorkError extends Error {
  readonly status: 403 | 404 | 409 | 422;
  constructor(status: WorkError["status"]) {
    super(
      {
        403: "Forbidden",
        404: "Not Found",
        409: "Conflict",
        422: "Unprocessable Entity",
      }[status],
    );
    this.status = status;
  }
}
function manages(role: string) {
  return role === "owner" || role === "admin";
}
export function requireManager(role: string) {
  if (!manages(role)) throw new WorkError(403);
}
export function initialStatus(assigneeId: string | null): Status {
  return assigneeId === null ? "Backlog" : "Ready";
}
export function requireChange(
  role: string,
  actorId: string,
  assigneeId: string | null,
) {
  if (!manages(role) && !(role === "member" && actorId === assigneeId))
    throw new WorkError(403);
}
export function nextVersion(
  current: { status: string; version: number },
  request: { status: Status; expectedVersion: number },
) {
  if (current.version !== request.expectedVersion) throw new WorkError(409);
  if (!statuses.includes(request.status) || current.status === request.status)
    throw new WorkError(422);
  return current.version + 1;
}

export const wipStatuses = [
  "Ready",
  "In Progress",
  "Code Review",
  "Testing",
] as const;
export type WipStatus = (typeof wipStatuses)[number];
export const wipModes = ["warn", "block"] as const;
export type WipMode = (typeof wipModes)[number];
export type WipLimit = { limit: number; mode: WipMode };
export type WipWarning = { column: WipStatus; limit: number; count: number };
// PostgreSQL integer รับได้ถึงค่านี้ ค่าที่เกินต้องเป็น 422 ไม่ใช่ 500 จากฐาน
const maxWipLimit = 2_147_483_647;
export class WipLimitError extends WorkError {
  readonly code = "WIP_LIMIT_REACHED";
  readonly column: WipStatus;
  readonly limit: number;
  readonly count: number;
  constructor(column: WipStatus, limit: number, count: number) {
    super(422);
    this.column = column;
    this.limit = limit;
    this.count = count;
  }
}
export function isWipStatus(status: string): status is WipStatus {
  return (wipStatuses as readonly string[]).includes(status);
}
export type WipSetting =
  { status: WipStatus; limit: null } | ({ status: WipStatus } & WipLimit);
export function parseWipSetting(input: {
  status: string;
  limit: number | null;
  mode?: string | undefined;
}): WipSetting {
  if (!isWipStatus(input.status)) throw new WorkError(422);
  if (input.limit === null) return { status: input.status, limit: null };
  const { limit, mode } = input;
  if (!Number.isInteger(limit) || limit < 1 || limit > maxWipLimit)
    throw new WorkError(422);
  if (!(wipModes as readonly string[]).includes(mode ?? ""))
    throw new WorkError(422);
  return { status: input.status, limit, mode: mode as WipMode };
}
/**
 * ตัดสินการเข้าคอลัมน์ `status` เมื่อมีงานอยู่ `count` งาน (ยังไม่นับงานที่กำลังเข้า)
 * ไม่มีเพดานหรือไม่เกิน: null · warn และเกิน: คำเตือน (count หลังเข้า) ·
 * block และเกิน: WipLimitError (count ก่อนเข้า) ไม่มีบทบาทใดข้ามได้
 */
export function wipVerdict(
  status: WipStatus,
  wip: WipLimit | null,
  count: number,
): WipWarning | null {
  if (!wip || count + 1 <= wip.limit) return null;
  if (wip.mode === "block") throw new WipLimitError(status, wip.limit, count);
  return { column: status, limit: wip.limit, count: count + 1 };
}

// ข้อความจากผู้ใช้: ตัดช่องว่างหัวท้าย (trim ของ JS รวม U+00A0, U+3000) แล้วเก็บค่าที่ตัดแล้ว
// นับเป็น code point ให้ตรงกับ char_length ของ PostgreSQL และปฏิเสธ U+0000 ที่ฐานไม่รับ
function boundedText(value: string, max: number) {
  if (value.includes("\0")) throw new WorkError(422);
  const text = value.trim();
  const length = [...text].length;
  if (length < 1 || length > max) throw new WorkError(422);
  return text;
}
export const normalizeComment = (body: string) => boundedText(body, 5000);
export const normalizeLabelName = (name: string) => boundedText(name, 50);
export function parseLabelColor(color: string) {
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) throw new WorkError(422);
  return color;
}
export const maxLabelsPerItem = 20;
export function parseLabelIds(ids: readonly string[]) {
  if (ids.length > maxLabelsPerItem || new Set(ids).size !== ids.length)
    throw new WorkError(422);
  return [...ids].sort();
}
/** label ที่เพิ่มและถอด (เรียงแล้ว) ชุดไม่เปลี่ยนเป็น 422 */
export function diffLabels(
  current: readonly string[],
  next: readonly string[],
) {
  const had = new Set(current);
  const want = new Set(next);
  const added = [...want].filter((id) => !had.has(id)).sort();
  const removed = [...had].filter((id) => !want.has(id)).sort();
  if (!added.length && !removed.length) throw new WorkError(422);
  return { added, removed };
}
