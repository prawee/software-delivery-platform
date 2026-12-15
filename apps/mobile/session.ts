import { authClient } from "@platform/auth-client";
import * as secure from "expo-secure-store";
export function mobileClient(url: string) {
  const key = `platform.session.${Array.from(url, (c) => c.charCodeAt(0)).join("-")}`;
  return authClient(url, {
    read: () => secure.getItemAsync(key),
    write: (value) => secure.setItemAsync(key, value),
    clear: () => secure.deleteItemAsync(key),
  });
}
