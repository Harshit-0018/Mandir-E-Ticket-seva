import type { PublicTempleProfile } from "@mds/contracts";
import { t } from "@/lib/i18n";
import { formatDate } from "@/lib/format";

type Doc = PublicTempleProfile["content"];
type Section = keyof NonNullable<Doc["provenance"]>;

/** "Source · Last verified" footer shown under every section of a temple profile. */
export function ProvenanceNote({ doc, section }: { doc: Doc; section: Section }) {
  const p = doc.provenance?.[section];
  if (!p) return null;
  const source = doc.sources.find((s) => s.key === p.sourceKey);
  if (!source) return null;
  return (
    <p className="mt-4 border-t border-border pt-3 text-xs text-text-muted">
      {t("temple.source", { source: source.title })} ·{" "}
      {t("temple.verified", { date: formatDate(p.verifiedAt) })}
    </p>
  );
}
