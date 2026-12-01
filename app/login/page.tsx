
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const supabase = createClient();

      // Step 1: Authenticate admin
      const { data, error: loginError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (loginError) {
        throw loginError;
      }

      console.log("Logged-in user ID:", data.user.id);
      console.log("Logged-in email:", data.user.email);

      // Step 2: Verify admin profile
      const { data: admin, error: adminError } = await supabase
        .from("admin_profiles")
        .select("user_id, role")
        .eq("user_id", data.user.id)
        .maybeSingle();

      console.log("Admin profile:", admin);
      console.log("Admin query error:", adminError);

      if (adminError) {
        console.error("Admin verification failed:", adminError);
        throw new Error(
          `Admin database error: ${adminError.message}`
        );
      }

      if (!admin) {
        await supabase.auth.signOut();
        throw new Error("No matching admin profile found.");
      }

      if (admin.role !== "admin") {
        await supabase.auth.signOut();
        throw new Error("Admin role is invalid.");
      }

      // Step 3: Successful login
      console.log("Admin login successful!");

      router.replace("/");
      router.refresh();

    } catch (err) {
      console.error("Login error:", err);

      setError(
        err instanceof Error ? err.message : "Login failed."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
      <form
        onSubmit={handleLogin}
        className="w-full max-w-md space-y-5 rounded-2xl bg-white p-8 shadow-lg"
      >
        <div>
          <h1 className="text-3xl font-bold text-blue-700">
            AUTODIGIX
          </h1>

          <p className="mt-2 text-slate-500">
            WhatsApp Automation Admin Login
          </p>
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">
            Email Address
          </label>

          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border p-3"
            placeholder="Enter admin email"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">
            Password
          </label>

          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border p-3"
            placeholder="Enter password"
          />
        </div>

        {error && (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-blue-700 p-3 font-semibold text-white disabled:opacity-50"
        >
          {loading ? "Signing in..." : "Login"}
        </button>
      </form>
    </main>
  );
}
