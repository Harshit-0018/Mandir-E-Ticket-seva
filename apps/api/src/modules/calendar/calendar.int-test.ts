import { FestivalList } from "@mds/contracts";
import postgres from "postgres";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bootstrapPlatformAdmin } from "../../cli/bootstrap-admin.js";
import { seedRealTemples } from "../../cli/seed-temples.js";
import {
  flushDirectoryEvents,
  DATABASE_URL,
  type Harness,
  startHarness,
  uniqueEmail,
} from "../../test-support/harness.js";
import { FestivalService } from "./application/festival.service.js";
import { FESTIVAL_DATES } from "./domain/festival-data.js";

describe("festival calendar", () => {
  let h: Harness;
  let sql: postgres.Sql;
  beforeAll(async () => {
    h = await startHarness();
    sql = postgres(DATABASE_URL, { max: 2 });
    const email = uniqueEmail("cal");
    const { userId } = await bootstrapPlatformAdmin(DATABASE_URL, email);
    await seedRealTemples(h.app, { userId, email, name: "Cal", platformRoles: ["platform_admin" as const] });
    await flushDirectoryEvents(h);
  });
  afterAll(async () => {
    await sql.end();
    await h.close();
  });

  it("loads 2026–2028 idempotently, with a source and date basis on every date", async () => {
    const total = Object.values(FESTIVAL_DATES).flat().length;
    const svc = h.app.get(FestivalService);
    expect(await svc.load()).toBe(total);
    expect(await svc.load()).toBe(total);
    const [{ n }] = (await sql`select count(*)::int as n from festivals`) as unknown as [{ n: number }];
    expect(n).toBe(total);

    const api = request(h.app.getHttpServer());
    const res = await api.get("/v1/catalog/festivals?from=2027-01-01&to=2027-12-31").expect(200);
    expect(res.headers["cache-control"]).toContain("public");
    const year = FestivalList.parse(res.body);
    expect(year.items.length).toBe(FESTIVAL_DATES[2027].length);
    expect(year.items.map((f) => f.startsOn)).toEqual([...year.items.map((f) => f.startsOn)].sort());
    const diwali = year.items.find((f) => f.key === "diwali")!;
    expect(diwali).toMatchObject({ startsOn: "2027-10-29", dateBasis: "PANCHANG", busy: true });
    expect(diwali.source.url).toMatch(/^https:\/\/www\.drikpanchang\.com\/.+year=2027/);
    expect(diwali.dateNote).toMatch(/New Delhi/);
    expect(year.items.every((f) => f.source.url.startsWith("https://") && f.verifiedAt)).toBe(true);
    // No Vaikuntha Ekadashi falls in 2027 (it moves to 8 Jan 2028).
    expect(year.items.some((f) => f.key === "vaikuntha-ekadashi")).toBe(false);
  });

  it("links festivals to the temples where they matter, in English and Hindi", async () => {
    const api = request(h.app.getHttpServer());
    const kashi = FestivalList.parse(
      (
        await api
          .get("/v1/catalog/festivals?temple=kashi-vishwanath-temple-varanasi&from=2026-01-01&to=2026-12-31")
          .expect(200)
      ).body,
    );
    expect(kashi.items.map((f) => f.key)).toEqual(["maha-shivaratri", "kartik-purnima"]);
    expect(kashi.items[0]!.temples).toHaveLength(4); // the four Jyotirlinga shrines among our temples
    expect(
      kashi.items[0]!.temples.find((t) => t.slug === "kashi-vishwanath-temple-varanasi")!.note,
    ).toContain("Jyotirlinga");
    const hi = FestivalList.parse(
      (await api.get("/v1/catalog/festivals?locale=hi&from=2026-06-01&to=2026-06-30").expect(200)).body,
    );
    const amb = hi.items.find((f) => f.key === "ambubachi-mela")!;
    expect(amb).toMatchObject({
      name: "अम्बुबाची मेला",
      altName: "Ambubachi Mela",
      dateBasis: "ANNOUNCED",
      endsOn: "2026-06-26",
    });
    expect(amb.temples[0]!.note).toMatch(/[ऀ-ॿ]/);
    // Telugu (R4): names, descriptions, date notes and temple notes.
    const te = FestivalList.parse(
      (await api.get("/v1/catalog/festivals?locale=te&from=2026-06-01&to=2026-06-30").expect(200)).body,
    );
    const ambTe = te.items.find((f) => f.key === "ambubachi-mela")!;
    expect(ambTe).toMatchObject({ name: "అంబుబాచి మేళా", altName: "Ambubachi Mela" });
    expect(ambTe.description).toMatch(/[\u0C00-\u0C7F]/);
    expect(ambTe.dateNote).toMatch(/[\u0C00-\u0C7F]/);
    expect(ambTe.temples[0]!.note).toMatch(/[\u0C00-\u0C7F]/);
    await api.get("/v1/catalog/festivals?temple=Bad Slug").expect(400);
  });

  it("finds festivals by everyday names in English and Hindi", async () => {
    const svc = h.app.get(FestivalService);
    expect((await svc.findByName("when is deepavali in 2027?", "en")).map((f) => f.startsOn)).toContain(
      "2027-10-29",
    );
    expect((await svc.findByName("दिवाली कब है", "hi"))[0]!.key).toBe("diwali");
    expect((await svc.findByName("దీపావళి ఎప్పుడు", "te"))[0]!.name).toBe("దీపావళి");
    expect((await svc.findByName("navratri vaishno devi", "en")).map((f) => f.key)).toContain(
      "sharad-navratri",
    );
    expect(await svc.findByName("hello", "en")).toEqual([]);
  });

  it("keeps the calendar honest in the database", async () => {
    const base = (over: string) =>
      sql.unsafe(`insert into festivals (slug, key, name_en, name_hi, starts_on, ends_on, kind, description_en, description_hi, date_basis, source_title, source_url, verified_at)
        values ('x-${over}', 'x', 'X', 'X', '2026-01-02', ${over === "dates" ? "'2026-01-01'" : "'2026-01-02'"}, ${over === "kind" ? "'LOCAL'" : "'NATIONAL'"}, 'd', 'd',
        ${over === "basis" ? "'GUESS'" : "'PANCHANG'"}, 's', ${over === "source" ? "'http://x.in'" : "'https://x.in'"}, '2026-12-05')`);
    await expect(base("dates")).rejects.toThrow(/festivals_dates_ck/);
    await expect(base("kind")).rejects.toThrow(/festivals_kind_ck/);
    await expect(base("basis")).rejects.toThrow(/festivals_basis_ck/);
    await expect(base("source")).rejects.toThrow(/festivals_source_ck/);
  });
});
