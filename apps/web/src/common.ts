import { useCallback, useState } from "react";

type WipBody = { column: string; limit: number; count: number };

export type Result<T> =
  | { status: 200 | 201; data: T }
  | {
      status: 401 | 403 | 404 | 409 | 422;
      data: { error: string; code?: string } & Partial<WipBody>;
    };

/** ข้อผิดพลาดจาก API พร้อมสถานะ HTTP ให้หน้าจอแยกกรณี (เช่น 409 ให้โหลดบอร์ดใหม่) */
export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const messages: Record<number, string> = {
  401: "session หมดอายุ กรุณาเข้าสู่ระบบใหม่",
  403: "บทบาทของคุณทำรายการนี้ไม่ได้",
  404: "ไม่พบข้อมูล หรือคุณไม่ได้เป็นสมาชิก Workspace นี้",
  409: "ข้อมูลถูกเปลี่ยนไปแล้ว โหลดใหม่แล้วลองอีกครั้ง",
  422: "ข้อมูลไม่ถูกต้อง",
};

/** ข้อความของผล 422 `WIP_LIMIT_REACHED` (งานไม่ถูกย้ายหรือไม่ถูกสร้าง) */
export function wipRefusal(body: WipBody) {
  return `คอลัมน์ ${body.column} เต็ม (${body.count} / ${body.limit}) ไม่สามารถเพิ่มงานได้ งานยังอยู่ที่เดิม`;
}

export function wipWarningText(warning: {
  column: string;
  limit: number;
  count: number;
}) {
  return `คำเตือน: คอลัมน์ ${warning.column} มี ${warning.count} งาน เกินเพดาน ${warning.limit}`;
}

export function ok<T>(result: Result<T>): T {
  if (result.status === 200 || result.status === 201) return result.data;
  const { status, data } = result;
  if (
    status === 422 &&
    data.code === "WIP_LIMIT_REACHED" &&
    data.column !== undefined &&
    data.limit !== undefined &&
    data.count !== undefined
  )
    throw new ApiError(
      422,
      wipRefusal({ column: data.column, limit: data.limit, count: data.count }),
    );
  throw new ApiError(
    result.status,
    messages[result.status] ?? `ทำรายการไม่สำเร็จ (HTTP ${result.status})`,
  );
}

export function reason(error: unknown) {
  if (error instanceof ApiError) return error.message;
  if (error && typeof error === "object" && "status" in error) {
    const status = Number(error.status);
    return messages[status] ?? `ทำรายการไม่สำเร็จ (HTTP ${status})`;
  }
  return error instanceof Error ? error.message : "ทำรายการไม่สำเร็จ";
}

export function field(form: HTMLFormElement, name: string) {
  return String(new FormData(form).get(name) ?? "").trim();
}

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = useCallback(async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(reason(cause));
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, run };
}
