import { Platform } from "react-native";
import { commonsThumb } from "./format";

/**
 * Image source for a Wikimedia Commons photo. Wikimedia refuses requests without a descriptive User-Agent
 * (its robot policy), which is why photos did not load in the Android app; browsers send their own.
 */
export function commonsSource(url: string, width: number) {
  const uri = commonsThumb(url, width);
  return Platform.OS === "web"
    ? { uri }
    : {
        uri,
        cache: "force-cache" as const,
        headers: {
          "User-Agent":
            "MandirDarshanSeva/0.1 (https://mandir-e-ticket-seva.vercel.app; mandirdarshanseva@gmail.com)",
        },
      };
}
