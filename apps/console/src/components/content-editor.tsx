"use client";

import {
  ContentSection,
  type ContentState,
  FacilityType,
  INDIAN_STATES,
  type RevisionStatus,
  SourceType,
} from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import {
  Alert,
  Badge,
  Button,
  Card,
  PageHeader,
  SelectField,
  Spinner,
  TextAreaField,
  TextField,
} from "@mds/ui-web";
import { type ReactNode, useCallback, useEffect, useId, useMemo, useState } from "react";
import { api } from "@/lib/api";
import {
  type ContentForm,
  emptyForm,
  emptyGate,
  emptyMedia,
  emptySource,
  emptyTiming,
  fromDocument,
  type TextsForm,
  toDocument,
} from "@/lib/content-model";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";

const WEB_URL = process.env.NEXT_PUBLIC_WEB_URL ?? "http://localhost:3000";
const dateFmt = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

type Mode = "temple" | "platform";
interface Issue {
  path: string;
  message: string;
}
type ApiResult = { data?: ContentState; error?: unknown; response: Response };

/** All content endpoints exist twice: temple-scoped (content.edit) and platform-scoped (platform.content.edit). */
function endpoints(mode: Mode, templeId: string) {
  if (mode === "temple") {
    const p = { params: { path: { templeId } } };
    return {
      load: () => api.GET("/v1/temples/{templeId}/content", p) as Promise<ApiResult>,
      save: (document: Record<string, unknown>) =>
        api.PUT("/v1/temples/{templeId}/content/draft", { ...p, body: { document } }) as Promise<ApiResult>,
      submit: () => api.POST("/v1/temples/{templeId}/content/submit", p) as Promise<ApiResult>,
      withdraw: () => api.POST("/v1/temples/{templeId}/content/withdraw", p) as Promise<ApiResult>,
    };
  }
  const p = { params: { path: { id: templeId } } };
  return {
    load: () => api.GET("/v1/admin/temples/{id}/content", p) as Promise<ApiResult>,
    save: (document: Record<string, unknown>) =>
      api.PUT("/v1/admin/temples/{id}/content/draft", { ...p, body: { document } }) as Promise<ApiResult>,
    submit: () => api.POST("/v1/admin/temples/{id}/content/submit", p) as Promise<ApiResult>,
    withdraw: () => api.POST("/v1/admin/temples/{id}/content/withdraw", p) as Promise<ApiResult>,
  };
}

function statusTone(s: RevisionStatus | "NONE"): "neutral" | "info" | "success" | "warning" {
  return s === "PUBLISHED"
    ? "success"
    : s === "IN_REVIEW"
      ? "info"
      : s === "REJECTED"
        ? "warning"
        : "neutral";
}

export function ContentEditor({ mode, templeId }: { mode: Mode; templeId: string }) {
  const api_ = useMemo(() => endpoints(mode, templeId), [mode, templeId]);
  const [state, setState] = useState<ContentState | null>(null);
  const [form, setForm] = useState<ContentForm>(emptyForm);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<"save" | "submit" | "withdraw" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);

  const adopt = useCallback((s: ContentState) => {
    setState(s);
    setForm(fromDocument(s.working?.document ?? s.published?.document ?? null));
    setDirty(false);
  }, []);

  useEffect(() => {
    void (async () => {
      const { data, error: err } = await api_.load();
      if (data) adopt(data);
      else setError(problemMessage(err));
    })();
  }, [api_, adopt]);

  // Warn before leaving with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const update = useCallback((fn: (f: ContentForm) => void) => {
    setForm((prev) => {
      const next = structuredClone(prev);
      fn(next);
      return next;
    });
    setDirty(true);
  }, []);

  async function run(kind: "save" | "submit" | "withdraw") {
    setBusy(kind);
    setError(null);
    setNotice(null);
    setIssues([]);
    try {
      if (kind !== "withdraw" && (dirty || kind === "save" || !state?.working)) {
        const saved = await api_.save(toDocument(form));
        if (!saved.data) return setError(problemMessage(saved.error));
        adopt(saved.data);
        if (kind === "save") return setNotice(t("content.saved"));
      }
      const res = kind === "submit" ? await api_.submit() : await api_.withdraw();
      if (res.data) {
        adopt(res.data);
        setNotice(kind === "submit" ? t("content.submitted") : t("content.withdrawn"));
      } else {
        const p = (res.error ?? {}) as { errors?: Issue[] };
        if (p.errors?.length) setIssues(p.errors);
        setError(problemMessage(res.error));
      }
    } catch {
      setError(t("common.networkError"));
    } finally {
      setBusy(null);
    }
  }

  if (!state) {
    return error ? <Alert tone="error">{error}</Alert> : <Spinner label={t("common.loading")} />;
  }

  const status: RevisionStatus | "NONE" = state.working?.status ?? state.published?.status ?? "NONE";
  const locked = state.working?.status === "IN_REVIEW";
  const err = (path: string) => issues.find((i) => i.path === path)?.message ?? null;
  const publicSlug = state.templeSlug;

  return (
    <>
      <PageHeader
        title={`${t("content.title")}: ${state.templeName}`}
        subtitle={mode === "platform" ? t("content.platformSubtitle") : t("content.subtitle")}
      />

      <Card className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium">{t("content.status")}:</span>
          <Badge tone={statusTone(status)}>{t(`content.status.${status}` as MessageKey)}</Badge>
          {state.published && publicSlug && (
            <a
              href={`${WEB_URL}/temples/${publicSlug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              {t("content.viewPublic")} ↗
            </a>
          )}
        </div>
        <p className="text-sm text-text-muted">
          {state.published?.publishedAt
            ? t("content.publishedOn", { date: dateFmt.format(new Date(state.published.publishedAt)) })
            : t("content.notPublished")}
        </p>
        {state.working?.status === "REJECTED" && state.working.reviewComment && (
          <Alert tone="info">
            <p className="font-medium">{t("content.rejected")}</p>
            <p className="whitespace-pre-line">{state.working.reviewComment}</p>
          </Alert>
        )}
        {locked && <Alert tone="info">{t("content.underReview")}</Alert>}
      </Card>

      {notice && <Alert tone="success">{notice}</Alert>}
      {error && (
        <Alert tone="error">
          <p>{error}</p>
          {issues.length > 0 && (
            <>
              <p className="mt-2 font-medium">{t("content.fixErrors")}</p>
              <ul className="mt-1 list-disc pl-5">
                {issues.map((i) => (
                  <li key={`${i.path}:${i.message}`}>
                    <code className="text-xs">{i.path || "document"}</code>: {i.message}
                  </li>
                ))}
              </ul>
            </>
          )}
        </Alert>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run("save");
        }}
        className="flex flex-col gap-6"
      >
        <fieldset disabled={locked || busy !== null} className="flex flex-col gap-6 disabled:opacity-80">
          <EditorSection title={t("content.section.texts")}>
            <TextsFields
              value={form.en}
              prefix="texts.en"
              err={err}
              onChange={(k, v) => update((f) => void (f.en[k] = v))}
              required
            />
          </EditorSection>

          <EditorSection title={t("content.section.hindi")} help={t("content.section.hindiHelp")} collapsible>
            <TextsFields
              value={form.hi}
              prefix="texts.hi"
              err={err}
              onChange={(k, v) => update((f) => void (f.hi[k] = v))}
              lang="hi"
            />
            <MachineTranslationToggle
              status={form.translation.hi}
              onChange={(v) => update((f) => void (f.translation.hi = v))}
            />
          </EditorSection>

          <EditorSection title={t("content.section.tamil")} help={t("content.section.tamilHelp")} collapsible>
            <TextsFields
              value={form.ta}
              prefix="texts.ta"
              err={err}
              onChange={(k, v) => update((f) => void (f.ta[k] = v))}
              lang="ta"
            />
            <MachineTranslationToggle
              status={form.translation.ta}
              onChange={(v) => update((f) => void (f.translation.ta = v))}
            />
          </EditorSection>

          <EditorSection
            title={t("content.section.telugu")}
            help={t("content.section.teluguHelp")}
            collapsible
          >
            <TextsFields
              value={form.te}
              prefix="texts.te"
              err={err}
              onChange={(k, v) => update((f) => void (f.te[k] = v))}
              lang="te"
            />
            <MachineTranslationToggle
              status={form.translation.te}
              onChange={(v) => update((f) => void (f.translation.te = v))}
            />
          </EditorSection>

          <EditorSection title={t("content.section.location")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label={t("content.field.lat")}
                inputMode="decimal"
                value={form.location.lat}
                error={err("location.lat")}
                help={t("content.field.latLngHelp")}
                onChange={(e) => update((f) => void (f.location.lat = e.target.value))}
              />
              <TextField
                label={t("content.field.lng")}
                inputMode="decimal"
                value={form.location.lng}
                error={err("location.lng")}
                onChange={(e) => update((f) => void (f.location.lng = e.target.value))}
              />
              <div className="sm:col-span-2">
                <TextField
                  label={t("content.field.addressLine")}
                  value={form.location.addressLine}
                  error={err("location.addressLine")}
                  onChange={(e) => update((f) => void (f.location.addressLine = e.target.value))}
                />
              </div>
              <TextField
                label={t("content.field.city")}
                value={form.location.city}
                error={err("location.city")}
                onChange={(e) => update((f) => void (f.location.city = e.target.value))}
              />
              <TextField
                label={t("content.field.district")}
                value={form.location.district}
                error={err("location.district")}
                onChange={(e) => update((f) => void (f.location.district = e.target.value))}
              />
              <SelectField
                label={t("content.field.state")}
                value={form.location.stateCode}
                error={err("location.stateCode")}
                onChange={(e) => update((f) => void (f.location.stateCode = e.target.value))}
              >
                <option value="">—</option>
                {Object.entries(INDIAN_STATES).map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </SelectField>
              <TextField
                label={t("content.field.pincode")}
                inputMode="numeric"
                maxLength={6}
                value={form.location.pincode}
                error={err("location.pincode")}
                onChange={(e) => update((f) => void (f.location.pincode = e.target.value))}
              />
            </div>
          </EditorSection>

          <EditorSection title={t("content.section.deities")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label={t("content.field.deities")}
                help={t("content.field.deitiesHelp")}
                value={form.deities}
                error={err("deities")}
                onChange={(e) => update((f) => void (f.deities = e.target.value))}
              />
              <TextField
                label={t("content.field.tags")}
                help={t("content.field.tagsHelp")}
                value={form.tags}
                error={err("tags")}
                onChange={(e) => update((f) => void (f.tags = e.target.value))}
              />
            </div>
          </EditorSection>

          <EditorSection title={t("content.section.timings")}>
            <Rows
              items={form.timings}
              onAdd={() => update((f) => void f.timings.push(emptyTiming()))}
              onRemove={(i) => update((f) => void f.timings.splice(i, 1))}
              render={(row, i) => (
                <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
                  <TextField
                    label={t("content.field.label")}
                    value={row.label}
                    error={err(`timings.${i}.label`)}
                    onChange={(e) => update((f) => void (f.timings[i]!.label = e.target.value))}
                  />
                  <TextField
                    label={t("content.field.opens")}
                    type="time"
                    value={row.opens}
                    error={err(`timings.${i}.opens`)}
                    onChange={(e) => update((f) => void (f.timings[i]!.opens = e.target.value))}
                  />
                  <TextField
                    label={t("content.field.closes")}
                    type="time"
                    value={row.closes}
                    error={err(`timings.${i}.closes`)}
                    onChange={(e) => update((f) => void (f.timings[i]!.closes = e.target.value))}
                  />
                  <fieldset className="sm:col-span-3">
                    <legend className="mb-1 text-sm font-medium">{t("content.field.days")}</legend>
                    <div className="flex flex-wrap gap-3">
                      {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                        <label key={d} className="flex min-h-10 items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            className="size-4"
                            checked={row.days.includes(d)}
                            onChange={(e) =>
                              update((f) => {
                                const days = f.timings[i]!.days;
                                f.timings[i]!.days = e.target.checked
                                  ? [...days, d]
                                  : days.filter((x) => x !== d);
                              })
                            }
                          />
                          {t(`day.${d}` as MessageKey)}
                        </label>
                      ))}
                    </div>
                    {err(`timings.${i}.days`) && (
                      <p className="text-sm text-danger">{err(`timings.${i}.days`)}</p>
                    )}
                  </fieldset>
                </div>
              )}
            />
            <TextField
              label={`${t("content.field.timingsNote")} ${t("content.optional")}`}
              value={form.timingsNote}
              onChange={(e) => update((f) => void (f.timingsNote = e.target.value))}
            />
          </EditorSection>

          <EditorSection title={t("content.section.facilities")}>
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              {FacilityType.options.map((type) => (
                <div key={type} className="grid grid-cols-[1fr_1.2fr] items-end gap-3">
                  <SelectField
                    label={t(`facility.${type}` as MessageKey)}
                    value={form.facilities[type].state}
                    onChange={(e) =>
                      update((f) => void (f.facilities[type].state = e.target.value as "" | "yes" | "no"))
                    }
                  >
                    <option value="">{t("content.field.facilityUnknown")}</option>
                    <option value="yes">{t("content.field.facilityYes")}</option>
                    <option value="no">{t("content.field.facilityNo")}</option>
                  </SelectField>
                  <TextField
                    label={`${t("content.field.note")} ${t("content.optional")}`}
                    value={form.facilities[type].note}
                    disabled={form.facilities[type].state === ""}
                    onChange={(e) => update((f) => void (f.facilities[type].note = e.target.value))}
                  />
                </div>
              ))}
            </div>
          </EditorSection>

          <EditorSection title={t("content.section.gates")}>
            <Rows
              items={form.gates}
              onAdd={() => update((f) => void f.gates.push(emptyGate()))}
              onRemove={(i) => update((f) => void f.gates.splice(i, 1))}
              render={(g, i) => (
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    label={t("content.field.key")}
                    help={t("content.field.keyHelp")}
                    value={g.key}
                    error={err(`gates.${i}.key`)}
                    onChange={(e) => update((f) => void (f.gates[i]!.key = e.target.value))}
                  />
                  <TextField
                    label={t("content.field.gateName")}
                    value={g.name}
                    error={err(`gates.${i}.name`)}
                    onChange={(e) => update((f) => void (f.gates[i]!.name = e.target.value))}
                  />
                  <TextField
                    label={`${t("content.field.lat")} ${t("content.optional")}`}
                    inputMode="decimal"
                    value={g.lat}
                    error={err(`gates.${i}.lat`)}
                    onChange={(e) => update((f) => void (f.gates[i]!.lat = e.target.value))}
                  />
                  <TextField
                    label={`${t("content.field.lng")} ${t("content.optional")}`}
                    inputMode="decimal"
                    value={g.lng}
                    error={err(`gates.${i}.lng`)}
                    onChange={(e) => update((f) => void (f.gates[i]!.lng = e.target.value))}
                  />
                  <TextField
                    label={`${t("content.field.note")} ${t("content.optional")}`}
                    value={g.note}
                    onChange={(e) => update((f) => void (f.gates[i]!.note = e.target.value))}
                  />
                  <label className="flex min-h-12 items-center gap-2 self-end text-sm font-medium">
                    <input
                      type="checkbox"
                      className="size-4"
                      checked={g.accessible}
                      onChange={(e) => update((f) => void (f.gates[i]!.accessible = e.target.checked))}
                    />
                    {t("content.field.stepFree")}
                  </label>
                </div>
              )}
            />
          </EditorSection>

          <EditorSection title={t("content.section.media")} help={t("content.section.mediaHelp")}>
            <Rows
              items={form.media}
              onAdd={() => update((f) => void f.media.push(emptyMedia()))}
              onRemove={(i) => update((f) => void f.media.splice(i, 1))}
              render={(m, i) => (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <TextField
                      label={t("content.field.imageUrl")}
                      type="url"
                      value={m.url}
                      error={err(`media.${i}.url`)}
                      placeholder="https://upload.wikimedia.org/wikipedia/commons/…"
                      onChange={(e) => update((f) => void (f.media[i]!.url = e.target.value))}
                    />
                  </div>
                  <TextField
                    label={t("content.field.sourcePageUrl")}
                    type="url"
                    value={m.sourcePageUrl}
                    error={err(`media.${i}.sourcePageUrl`)}
                    onChange={(e) => update((f) => void (f.media[i]!.sourcePageUrl = e.target.value))}
                  />
                  <TextField
                    label={t("content.field.alt")}
                    value={m.alt}
                    error={err(`media.${i}.alt`)}
                    onChange={(e) => update((f) => void (f.media[i]!.alt = e.target.value))}
                  />
                  <TextField
                    label={t("content.field.credit")}
                    value={m.credit}
                    error={err(`media.${i}.credit`)}
                    onChange={(e) => update((f) => void (f.media[i]!.credit = e.target.value))}
                  />
                  <TextField
                    label={t("content.field.licence")}
                    value={m.licence}
                    error={err(`media.${i}.licence`)}
                    onChange={(e) => update((f) => void (f.media[i]!.licence = e.target.value))}
                  />
                  <TextField
                    label={`${t("content.field.licenceUrl")} ${t("content.optional")}`}
                    type="url"
                    value={m.licenceUrl}
                    error={err(`media.${i}.licenceUrl`)}
                    onChange={(e) => update((f) => void (f.media[i]!.licenceUrl = e.target.value))}
                  />
                  <div className="grid grid-cols-2 gap-4">
                    <TextField
                      label={t("content.field.width")}
                      inputMode="numeric"
                      value={m.width}
                      error={err(`media.${i}.width`)}
                      onChange={(e) => update((f) => void (f.media[i]!.width = e.target.value))}
                    />
                    <TextField
                      label={t("content.field.height")}
                      inputMode="numeric"
                      value={m.height}
                      error={err(`media.${i}.height`)}
                      onChange={(e) => update((f) => void (f.media[i]!.height = e.target.value))}
                    />
                  </div>
                  <label className="flex min-h-12 items-center gap-2 text-sm font-medium">
                    <input
                      type="radio"
                      name="primary-photo"
                      className="size-4"
                      checked={m.primary}
                      onChange={() => update((f) => f.media.forEach((x, j) => (x.primary = j === i)))}
                    />
                    {t("content.field.primary")}
                  </label>
                </div>
              )}
            />
            {err("media") && <p className="text-sm text-danger">{err("media")}</p>}
          </EditorSection>

          <EditorSection title={t("content.section.links")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label={`${t("content.field.officialWebsite")} ${t("content.optional")}`}
                type="url"
                value={form.links.officialWebsite}
                error={err("links.officialWebsite")}
                onChange={(e) => update((f) => void (f.links.officialWebsite = e.target.value))}
              />
              <TextField
                label={t("content.field.officialBookingUrl")}
                help={t("content.field.officialBookingHelp")}
                type="url"
                value={form.links.officialBookingUrl}
                error={err("links.officialBookingUrl")}
                onChange={(e) => update((f) => void (f.links.officialBookingUrl = e.target.value))}
              />
            </div>
          </EditorSection>

          <EditorSection title={t("content.section.sources")} help={t("content.section.sourcesHelp")}>
            <Rows
              items={form.sources}
              onAdd={() => update((f) => void f.sources.push(emptySource()))}
              onRemove={(i) => update((f) => void f.sources.splice(i, 1))}
              render={(s, i) => (
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    label={t("content.field.key")}
                    help={t("content.field.keyHelp")}
                    value={s.key}
                    error={err(`sources.${i}.key`)}
                    onChange={(e) => update((f) => void (f.sources[i]!.key = e.target.value))}
                  />
                  <SelectField
                    label={t("content.field.sourceType")}
                    value={s.type}
                    onChange={(e) => update((f) => void (f.sources[i]!.type = e.target.value as SourceType))}
                  >
                    {SourceType.options.map((o) => (
                      <option key={o} value={o}>
                        {t(`sourceType.${o}` as MessageKey)}
                      </option>
                    ))}
                  </SelectField>
                  <TextField
                    label={t("content.field.sourceTitle")}
                    value={s.title}
                    error={err(`sources.${i}.title`)}
                    onChange={(e) => update((f) => void (f.sources[i]!.title = e.target.value))}
                  />
                  <TextField
                    label={`${t("content.field.sourceUrl")} ${t("content.optional")}`}
                    type="url"
                    value={s.url}
                    error={err(`sources.${i}.url`)}
                    onChange={(e) => update((f) => void (f.sources[i]!.url = e.target.value))}
                  />
                  <TextField
                    label={t("content.field.capturedAt")}
                    type="date"
                    value={s.capturedAt}
                    error={err(`sources.${i}.capturedAt`)}
                    onChange={(e) => update((f) => void (f.sources[i]!.capturedAt = e.target.value))}
                  />
                </div>
              )}
            />
            {err("sources") && <p className="text-sm text-danger">{err("sources")}</p>}
          </EditorSection>

          <EditorSection title={t("content.section.provenance")}>
            <div className="flex flex-col gap-4">
              {ContentSection.options.map((section) => (
                <div key={section} className="grid items-start gap-3 sm:grid-cols-[10rem_1fr_12rem]">
                  <p className="pt-9 text-sm font-medium capitalize">{section}</p>
                  <SelectField
                    label={t("content.field.source")}
                    value={form.provenance[section].sourceKey}
                    error={err(`provenance.${section}`) ?? err(`provenance.${section}.sourceKey`)}
                    onChange={(e) => update((f) => void (f.provenance[section].sourceKey = e.target.value))}
                  >
                    <option value="">{t("content.field.noSource")}</option>
                    {form.sources
                      .filter((s) => s.key)
                      .map((s) => (
                        <option key={s.key} value={s.key}>
                          {s.title || s.key}
                        </option>
                      ))}
                  </SelectField>
                  <TextField
                    label={t("content.field.verifiedAt")}
                    type="date"
                    value={form.provenance[section].verifiedAt}
                    error={err(`provenance.${section}.verifiedAt`)}
                    onChange={(e) => update((f) => void (f.provenance[section].verifiedAt = e.target.value))}
                  />
                </div>
              ))}
            </div>
          </EditorSection>
        </fieldset>

        <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center gap-3 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-lg sm:border">
          {locked ? (
            <Button
              type="button"
              variant="secondary"
              loading={busy === "withdraw"}
              onClick={() => void run("withdraw")}
            >
              {t("content.withdraw")}
            </Button>
          ) : (
            <>
              <Button type="submit" variant="secondary" loading={busy === "save"} disabled={busy !== null}>
                {t("content.saveDraft")}
              </Button>
              <Button
                type="button"
                loading={busy === "submit"}
                disabled={busy !== null}
                onClick={() => void run("submit")}
              >
                {t("content.submit")}
              </Button>
            </>
          )}
          {dirty && !locked && <span className="text-sm text-text-muted">{t("content.unsaved")}</span>}
        </div>
      </form>
    </>
  );
}

function EditorSection({
  title,
  help,
  collapsible,
  children,
}: {
  title: string;
  help?: string;
  collapsible?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  if (collapsible) {
    return (
      <details className="rounded-lg border border-border bg-surface p-5 sm:p-6">
        <summary className="cursor-pointer text-lg font-semibold">{title}</summary>
        {help && <p className="mt-1 text-sm text-text-muted">{help}</p>}
        <div className="mt-4 flex flex-col gap-4">{children}</div>
      </details>
    );
  }
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 sm:p-6"
    >
      <div>
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        {help && <p className="mt-1 text-sm text-text-muted">{help}</p>}
      </div>
      {children}
    </section>
  );
}

function TextsFields({
  value,
  prefix,
  err,
  onChange,
  required,
  lang,
}: {
  value: TextsForm;
  prefix: string;
  err: (path: string) => string | null;
  onChange: (key: keyof TextsForm, v: string) => void;
  required?: boolean;
  lang?: string;
}) {
  const opt = (label: string) => (required ? label : `${label} ${t("content.optional")}`);
  const area = (key: keyof TextsForm, label: string, rows = 3) => (
    <TextAreaField
      lang={lang}
      label={label}
      rows={rows}
      value={value[key]}
      error={err(`${prefix}.${key}`)}
      onChange={(e) => onChange(key, e.target.value)}
    />
  );
  return (
    <div className="flex flex-col gap-4">
      <TextField
        lang={lang}
        label={opt(t("content.field.name"))}
        value={value.name}
        error={err(`${prefix}.name`)}
        onChange={(e) => onChange("name", e.target.value)}
      />
      <TextField
        lang={lang}
        label={opt(t("content.field.shortDescription"))}
        value={value.shortDescription}
        maxLength={300}
        error={err(`${prefix}.shortDescription`)}
        onChange={(e) => onChange("shortDescription", e.target.value)}
      />
      {area("about", opt(t("content.field.about")), 6)}
      {area("rules", `${t("content.field.rules")} ${t("content.optional")}`)}
      {area("dressCode", `${t("content.field.dressCode")} ${t("content.optional")}`, 2)}
      {area("accessibility", `${t("content.field.accessibility")} ${t("content.optional")}`)}
      {area("visitingTips", `${t("content.field.visitingTips")} ${t("content.optional")}`)}
    </div>
  );
}

function Rows<T>({
  items,
  onAdd,
  onRemove,
  render,
}: {
  items: T[];
  onAdd: () => void;
  onRemove: (i: number) => void;
  render: (item: T, i: number) => ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4">
      {items.map((item, i) => (
        <div key={i} className="flex flex-col gap-3 rounded-md border border-border p-4">
          {render(item, i)}
          <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => onRemove(i)}>
            {t("content.remove")} #{i + 1}
          </Button>
        </div>
      ))}
      <Button type="button" variant="secondary" size="sm" className="self-start" onClick={onAdd}>
        + {t("content.add")}
      </Button>
    </div>
  );
}

/**
 * Shown only for a machine translation (ADR-053): ticking it records that a native speaker has checked the
 * text, and the website and app stop showing the "machine translation" note.
 */
function MachineTranslationToggle({
  status,
  onChange,
}: {
  status: "" | "MACHINE" | "REVIEWED";
  onChange: (v: "MACHINE" | "REVIEWED") => void;
}) {
  if (status === "") return null;
  return (
    <label className="mt-2 flex min-h-12 items-center gap-2 text-sm font-medium">
      <input
        type="checkbox"
        className="size-4"
        checked={status === "REVIEWED"}
        onChange={(e) => onChange(e.target.checked ? "REVIEWED" : "MACHINE")}
      />
      {t("content.translationChecked")}
    </label>
  );
}
