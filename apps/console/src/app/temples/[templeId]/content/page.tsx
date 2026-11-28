"use client";

import { useParams } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ContentEditor } from "@/components/content-editor";

export default function TempleContentPage() {
  const { templeId } = useParams<{ templeId: string }>();
  return (
    <AppShell>
      <ContentEditor mode="temple" templeId={templeId} />
    </AppShell>
  );
}
