"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogIn } from "lucide-react";
import { api, setSession } from "../lib/api";
import { Button, Field, Panel, StateMessage } from "../components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@demo.com");
  const [password, setPassword] = useState("Admin@123");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await api<{ accessToken: string; user: any }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password })
      });
      setSession(response.accessToken, response.user);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha no login.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#e7eef1] p-4">
      <Panel className="w-full max-w-md">
        <h1 className="text-2xl font-semibold">Open Finance Tests</h1>
        <p className="mt-1 text-sm text-slate-600">Gestão, execução e validação de testes FVP.</p>
        <form onSubmit={submit} className="mt-6 grid gap-4">
          <Field label="E-mail"><input value={email} onChange={(e) => setEmail(e.target.value)} type="email" required /></Field>
          <Field label="Senha"><input value={password} onChange={(e) => setPassword(e.target.value)} type="password" required /></Field>
          {error ? <StateMessage type="error">{error}</StateMessage> : null}
          <Button disabled={loading}><LogIn className="h-4 w-4" />Entrar</Button>
        </form>
      </Panel>
    </main>
  );
}
