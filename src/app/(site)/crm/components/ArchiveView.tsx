import React from "react";
import { Archive, Compass } from "@/components/icons";
import { cn, getAvatarColor } from "@/lib/utils";
import { CRM_UI } from "../config/crm-ui";
import { CrmEmptyState } from "./CrmPrimitives";

interface ArchiveViewProps {
    archivedClients: any[];
    setSelectedClient: (client: any) => void;
}

export const ArchiveView = ({
    archivedClients,
    setSelectedClient,
}: ArchiveViewProps) => {
    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <p className="text-[11px] text-slate-600 dark:text-zinc-400 font-medium tabular-nums">
                    {archivedClients.length} completed trip{archivedClients.length !== 1 ? "s" : ""}
                </p>
            </div>

            {archivedClients.length === 0 ? (
                <CrmEmptyState
                    icon={<Archive className="w-9 h-9" />}
                    title="No completed trips yet."
                    description='When a trip is marked as "Completed", it will appear here.'
                />
            ) : (
                <div className="crm-archive-grid">
                    {archivedClients.map((client) => (
                        <div
                            key={client.id}
                            className={cn(
                                CRM_UI.surfaceCard,
                                "p-3 transition-all cursor-pointer group"
                            )}
                            onClick={() => setSelectedClient(client)}
                        >
                            <div className="flex items-center gap-2.5 mb-2 text-slate-900 dark:text-white min-w-0">
                                <div
                                    className={cn(
                                        "inline-flex w-7 h-7 rounded-full items-center justify-center text-[11px] font-bold text-slate-900 dark:text-white bg-gradient-to-br shrink-0",
                                        getAvatarColor(client.name)
                                    )}
                                >
                                    {client.name.charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate group-hover:text-primary transition-colors">
                                        {client.name}
                                    </p>
                                    <p className="text-[11px] text-slate-600 dark:text-zinc-400 truncate">
                                        {client.email || "No email"}
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-zinc-400 pt-1.5 border-t border-slate-200/60 dark:border-white/[0.06]">
                                <div className="flex items-center gap-1 min-w-0">
                                    <Compass className="w-3 h-3 text-primary shrink-0" />
                                    <span className="truncate font-medium">
                                        {client.latestDestination || "—"}
                                    </span>
                                </div>
                                <span className="ml-auto shrink-0 tabular-nums">
                                    {client.latestContact}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};
