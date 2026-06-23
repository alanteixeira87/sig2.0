"use client";

import { useEffect, useState } from "react";
import { Shell } from "../../components/shell";
import { Button, Empty, Panel, StateMessage } from "../../components/ui";
import { api } from "../../lib/api";

export default function NotificationsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [error, setError] = useState("");

  const load = () => api<any[]>("/notifications").then(setItems).catch((err) => setError(err.message));
  useEffect(() => { load(); }, []);

  async function markRead(id: string) {
    await api(`/notifications/${id}/read`, { method: "PATCH" }).then(load).catch((err) => setError(err.message));
  }

  return (
    <Shell>
      <div className="grid gap-5">
        <h1 className="text-xl font-semibold">Mensagens</h1>
        {error ? <StateMessage type="error">{error}</StateMessage> : null}
        <Panel>
          {items.length === 0 ? <Empty>Nenhuma mensagem encontrada.</Empty> : (
            <div className="grid gap-3">
              {items.map((item) => (
                <div key={item.id} className={`border border-line p-3 text-sm ${item.readAt ? "bg-white" : "bg-cyan-50"}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="font-semibold">{item.title}</div>
                      <div className="mt-1 text-slate-700">{item.message}</div>
                      <div className="mt-2 text-xs text-slate-500">{new Date(item.createdAt).toLocaleString("pt-BR")}</div>
                    </div>
                    {!item.readAt ? <Button type="button" variant="quiet" onClick={() => markRead(item.id)}>Marcar como lida</Button> : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </Shell>
  );
}
