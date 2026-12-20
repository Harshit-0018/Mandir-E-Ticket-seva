"use client";
import { useParams } from "next/navigation";
import { DemoGate } from "@/components/demo-gate";
export default function QueuePage() {
  const { templeId } = useParams<{ templeId: string }>();
  return <DemoGate templeId={templeId} />;
}
