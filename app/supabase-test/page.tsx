
"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function SupabaseTest() {
  const [status, setStatus] = useState("Checking connection...");

  useEffect(() => {
    async function testConnection() {
      try {
        const supabase = createClient();

        const { error } = await supabase.auth.getSession();

        if (error) throw error;

        setStatus("Supabase connection successful!");
      } catch (error) {
        console.error(error);
        setStatus(
          error instanceof Error
            ? error.message
            : "Connection failed."
        );
      }
    }

    testConnection();
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
      <div className="w-full max-w-lg rounded-xl bg-white p-8 shadow">
        <h1 className="text-2xl font-bold">Autodigix</h1>
        <p className="mt-2 text-slate-500">
          Supabase Connection Test
        </p>
        <div className="mt-6 rounded-lg bg-slate-50 p-4">
          {status}
        </div>
      </div>
    </main>
  );
}
