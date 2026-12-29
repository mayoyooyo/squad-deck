import { Suspense } from "react";
import { ServersWorkspace } from "@/features/servers/ServersWorkspace";

export default function ServersPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-slate-500">
          Loading Server Deck...
        </div>
      }
    >
      <ServersWorkspace />
    </Suspense>
  );
}
