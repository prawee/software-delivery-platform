import { getMe, type MeResult } from "@platform/contracts";

export function createSdk(url: string, transport: typeof fetch = fetch) {
  const base = url.replace(/\/+$/, "");
  return {
    async getMe(): Promise<MeResult> {
      const response = await transport(base + getMe.path, {
        method: getMe.method.toUpperCase(),
      });
      const { status } = response;
      if (status !== 200 && status !== 401)
        throw new Error(`GET ${getMe.path}: HTTP ${status}`);
      if (
        !/^application\/json(?:;|$)/i.test(
          response.headers.get("content-type") ?? "",
        )
      )
        throw new Error("Expected application/json");
      const data: unknown = await response.json();
      const schemas = getMe.responses;
      if (status === 401)
        return {
          status,
          data: schemas[401].content["application/json"].schema.parse(data),
        };
      return {
        status,
        data: schemas[200].content["application/json"].schema.parse(data),
      };
    },
  };
}
