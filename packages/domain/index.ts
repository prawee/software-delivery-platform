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
