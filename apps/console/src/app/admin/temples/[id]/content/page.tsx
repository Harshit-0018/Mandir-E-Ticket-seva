"use client";

import { useParams } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ContentEditor } from "@/components/content-editor";

export default function PlatformTempleContentPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <AppShell>
      <ContentEditor mode="platform" templeId={id} />
    </AppShell>
  );
}
