"use client";

import type { DarshanType, DarshanTypeInputRaw } from "@mds/contracts";
import { Button, TextAreaField, TextField } from "@mds/ui-web";
import { type FormEvent, useState } from "react";
import { t } from "@/lib/i18n";

export interface FieldIssue {
  path: string;
  message: string;
}

const defaults: DarshanTypeInputRaw = {
  code: "",
  nameEn: "",
  durationMinutes: 30,
  maxGroupSize: 6,
  bookingWindowDays: 30,
  cancellationCutoffMinutes: 120,
  sortOrder: 0,
};

function fromType(d?: DarshanType): DarshanTypeInputRaw {
  if (!d) return defaults;
  const { id: _id, templeId: _t, status: _s, createdAt: _c, updatedAt: _u, ...rest } = d;
  return rest;
}

/** Create/edit form for a darshan type. Optional Hindi fields are dropped when blank. */
export function DarshanTypeForm({
  initial,
  submitLabel,
  busy,
  issues,
  disabled,
  onSubmit,
}: {
  initial?: DarshanType;
  submitLabel: string;
  busy: boolean;
  issues: FieldIssue[];
  disabled?: boolean;
  onSubmit: (input: DarshanTypeInputRaw) => void;
}) {
  const [v, setV] = useState<DarshanTypeInputRaw>(() => fromType(initial));
  const err = (p: string) => issues.find((i) => i.path === p)?.message ?? null;
  const set = <K extends keyof DarshanTypeInputRaw>(k: K, value: DarshanTypeInputRaw[K]) =>
    setV((x) => ({ ...x, [k]: value }));
  const num = (s: string) => (s === "" ? Number.NaN : Number(s));

  function submit(e: FormEvent) {
    e.preventDefault();
    const clean: DarshanTypeInputRaw = { ...v };
    for (const k of [
      "nameHi",
      "nameTa",
      "nameTe",
      "descriptionEn",
      "descriptionHi",
      "descriptionTa",
      "descriptionTe",
    ] as const) {
      if (!clean[k]?.trim()) delete clean[k];
    }
    onSubmit(clean);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <fieldset disabled={disabled || busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
        <TextField
          label={t("sched.field.nameEn")}
          value={v.nameEn}
          error={err("nameEn")}
          required
          onChange={(e) => set("nameEn", e.target.value)}
        />
        <TextField
          label={t("sched.field.code")}
          help={t("sched.field.codeHelp")}
          value={v.code}
          error={err("code")}
          required
          onChange={(e) => set("code", e.target.value)}
        />
        <TextField
          lang="hi"
          label={`${t("sched.field.nameHi")} ${t("content.optional")}`}
          value={v.nameHi ?? ""}
          error={err("nameHi")}
          onChange={(e) => set("nameHi", e.target.value)}
        />
        <TextField
          lang="ta"
          label={`${t("sched.field.nameTa")} ${t("content.optional")}`}
          value={v.nameTa ?? ""}
          error={err("nameTa")}
          onChange={(e) => set("nameTa", e.target.value)}
        />
        <TextField
          lang="te"
          label={`${t("sched.field.nameTe")} ${t("content.optional")}`}
          value={v.nameTe ?? ""}
          error={err("nameTe")}
          onChange={(e) => set("nameTe", e.target.value)}
        />
        <TextField
          label={t("sched.field.sortOrder")}
          type="number"
          min={0}
          max={999}
          value={String(v.sortOrder ?? 0)}
          error={err("sortOrder")}
          onChange={(e) => set("sortOrder", num(e.target.value))}
        />
        <div className="sm:col-span-2">
          <TextAreaField
            label={`${t("sched.field.descriptionEn")} ${t("content.optional")}`}
            rows={2}
            value={v.descriptionEn ?? ""}
            error={err("descriptionEn")}
            onChange={(e) => set("descriptionEn", e.target.value)}
          />
        </div>
        <div className="sm:col-span-2">
          <TextAreaField
            lang="hi"
            label={`${t("sched.field.descriptionHi")} ${t("content.optional")}`}
            rows={2}
            value={v.descriptionHi ?? ""}
            error={err("descriptionHi")}
            onChange={(e) => set("descriptionHi", e.target.value)}
          />
        </div>
        <div className="sm:col-span-2">
          <TextAreaField
            lang="ta"
            label={`${t("sched.field.descriptionTa")} ${t("content.optional")}`}
            rows={2}
            value={v.descriptionTa ?? ""}
            error={err("descriptionTa")}
            onChange={(e) => set("descriptionTa", e.target.value)}
          />
        </div>
        <div className="sm:col-span-2">
          <TextAreaField
            lang="te"
            label={`${t("sched.field.descriptionTe")} ${t("content.optional")}`}
            rows={2}
            value={v.descriptionTe ?? ""}
            error={err("descriptionTe")}
            onChange={(e) => set("descriptionTe", e.target.value)}
          />
        </div>
        <TextField
          label={t("sched.field.duration")}
          type="number"
          min={5}
          max={600}
          value={String(v.durationMinutes)}
          error={err("durationMinutes")}
          onChange={(e) => set("durationMinutes", num(e.target.value))}
        />
        <TextField
          label={t("sched.field.maxGroup")}
          type="number"
          min={1}
          max={20}
          value={String(v.maxGroupSize)}
          error={err("maxGroupSize")}
          onChange={(e) => set("maxGroupSize", num(e.target.value))}
        />
        <TextField
          label={t("sched.field.window")}
          help={t("sched.field.windowHelp")}
          type="number"
          min={1}
          max={90}
          value={String(v.bookingWindowDays)}
          error={err("bookingWindowDays")}
          onChange={(e) => set("bookingWindowDays", num(e.target.value))}
        />
        <TextField
          label={t("sched.field.cutoff")}
          type="number"
          min={0}
          max={10080}
          value={String(v.cancellationCutoffMinutes)}
          error={err("cancellationCutoffMinutes")}
          onChange={(e) => set("cancellationCutoffMinutes", num(e.target.value))}
        />
        <TextField
          label={t("sched.field.price")}
          help={t("sched.field.priceHelp")}
          type="number"
          min={0}
          max={100000}
          step={1}
          inputMode="numeric"
          value={String((v.pricePaise ?? 0) / 100)}
          error={err("pricePaise")}
          onChange={(e) => set("pricePaise", Math.round(num(e.target.value) * 100))}
        />
      </fieldset>
      {!disabled && (
        <Button type="submit" loading={busy} className="self-start">
          {submitLabel}
        </Button>
      )}
    </form>
  );
}
