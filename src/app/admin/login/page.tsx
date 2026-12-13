import type { Metadata } from "next";
import { DuncLogo } from "@/components/DuncLogo";
import { GoogleButton } from "@/components/admin/GoogleButton";
import { adminBase } from "@/lib/admin/auth";

export const metadata: Metadata = { title: "Sign in" };

// The only public page of the portal. Signed-in admins are sent past it by
// src/proxy.ts; anyone else who signs in is signed out again with a 404.
export default async function LoginPage() {
  const base = await adminBase();
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="card p-6 sm:p-8">
          <DuncLogo className="h-7 w-auto" />
          <h1 className="mt-6 text-xl font-semibold tracking-tight">Sign in</h1>
          <p className="mt-1 text-sm text-muted">Use your Google account to continue.</p>
          <div className="mt-6">
            <GoogleButton base={base} />
          </div>
        </div>
      </div>
    </main>
  );
}
