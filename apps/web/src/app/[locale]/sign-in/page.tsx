import type { SignInOptions } from "@mds/contracts";
import { SignInForm } from "@/components/sign-in-form";
import { SERVER_API_URL } from "@/lib/api";

/** Whether "Continue with Google" is set up on the server (ADR-045); hidden when unknown. */
async function googleAvailable(): Promise<boolean> {
  try {
    const res = await fetch(`${SERVER_API_URL}/v1/sign-in/options`, {
      next: { revalidate: 300 },
      headers: { accept: "application/json" },
    });
    return res.ok && ((await res.json()) as SignInOptions).google === true;
  } catch {
    return false;
  }
}

export default async function SignInPage() {
  return <SignInForm google={await googleAvailable()} />;
}
