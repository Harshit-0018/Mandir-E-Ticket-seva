import type { MessageKey } from "./en";

/**
 * Translation without the catalogues, for browsers: the website's server passes the page language's messages
 * (website keys only) to the client, so the JavaScript bundle carries no message catalogue at all.
 */
export type Messages = Partial<Record<MessageKey, string>>;
export type Translator = (key: MessageKey, params?: Record<string, string | number>) => string;

export function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`));
}

/** A translator over the given messages; a missing key shows the key itself (never crashes the page). */
export function translatorFrom(messages: Messages): Translator {
  return (key, params) => interpolate(messages[key] ?? key, params);
}
