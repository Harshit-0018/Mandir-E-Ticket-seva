import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

/** Unknown addresses render the translated not-found page inside the site layout. */
export default function Missing() {
  notFound();
}
