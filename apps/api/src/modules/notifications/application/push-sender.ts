import type { PushData } from "@mds/contracts";

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data: PushData;
}

/** Result per message, in order: whether the device is gone for good (app uninstalled or token revoked). */
export interface PushResult {
  ok: boolean;
  deviceGone: boolean;
  error?: string;
}

export interface PushSender {
  send(messages: PushMessage[]): Promise<PushResult[]>;
}

export const PUSH_SENDER = Symbol("PUSH_SENDER");
