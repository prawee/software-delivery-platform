import { z } from "zod";

export const getMe = {
  method: "get",
  path: "/api/v1/me",
  operationId: "getMe",
  responses: {
    200: {
      description: "ผู้ใช้ปัจจุบัน",
      content: {
        "application/json": {
          schema: z.object({ id: z.string().min(1), email: z.string().min(1) }),
        },
      },
    },
    401: {
      description: "ไม่มี session ที่ใช้งานได้",
      content: {
        "application/json": {
          schema: z.strictObject({ error: z.literal("Unauthorized") }),
        },
      },
    },
  },
} as const;
type Responses = typeof getMe.responses;
export type MeResult = {
  [S in keyof Responses]: {
    status: S;
    data: z.infer<Responses[S]["content"]["application/json"]["schema"]>;
  };
}[keyof Responses];
