/**
 * @fileOverview Hook for real-time two-way messaging between agents and clients.
 * Uses Supabase Realtime for live updates and a REST API for sending/fetching.
 */
import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
import { fetchJson, FetchHttpError } from "@/lib/fetch-json";

export interface ClientMessage {
  id: string;
  response_id: string;
  sender_role: "agent" | "client";
  sender_id: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export interface UseClientMessagesOptions {
  /** Whether GET should mark unread messages from the other party as read. Defaults to true. */
  markReadOnFetch?: boolean;
}

export function useClientMessages(
  responseId: string | null,
  role: "agent" | "client" = "client",
  options: UseClientMessagesOptions = {}
) {
  const { markReadOnFetch = true } = options;
  const [messages, setMessages] = useState<ClientMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const channelRef = useRef<ReturnType<ReturnType<typeof createClient>["channel"]> | null>(null);
  const fetchSeqRef = useRef(0);
  const mountedRef = useRef(true);
  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchMessages = useCallback(async (id: string) => {
    const seq = ++fetchSeqRef.current;

    setLoading(true);
    setError(null);
    try {
      const query = markReadOnFetch ? "" : "?markRead=0";
      const data = await fetchJson<{ messages?: ClientMessage[]; error?: string }>(
        `/api/messages/${id}${query}`
      );
      if (!mountedRef.current || fetchSeqRef.current !== seq) return;
      setMessages(data.messages || []);
    } catch (err: unknown) {
      if (!mountedRef.current || fetchSeqRef.current !== seq) return;
      const message =
        err instanceof FetchHttpError
          ? (err.body as { error?: string })?.error || err.message
          : err instanceof Error
            ? err.message
            : "Failed to load messages";
      setError(message);
    } finally {
      if (mountedRef.current && fetchSeqRef.current === seq) {
        setLoading(false);
      }
    }
  }, [markReadOnFetch]);

  // Initial load + Realtime subscription
  useEffect(() => {
    if (!responseId) {
      setMessages([]);
      return;
    }

    fetchMessages(responseId);

    // Use a role-scoped channel name to avoid collisions if both sides or listeners coexist
    const channel = supabase
      .channel(`client_messages:${responseId}:${role}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "client_messages",
          filter: `response_id=eq.${responseId}`,
        },
        (payload) => {
          const newMsg = payload.new as ClientMessage;
          setMessages((prev) => {
            if (prev.some((m) => m.id === newMsg.id)) return prev;
            return [...prev, newMsg];
          });
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "client_messages",
          filter: `response_id=eq.${responseId}`,
        },
        (payload) => {
          const updatedMsg = payload.new as ClientMessage;
          setMessages((prev) =>
            prev.map((m) => (m.id === updatedMsg.id ? updatedMsg : m))
          );
        }
      )
      .subscribe((status) => {
        if (process.env.NODE_ENV === "development") {
          console.log(`Realtime message subscription for response ${responseId}:`, status);
        }
      });

    channelRef.current = channel;

    return () => {
      fetchSeqRef.current += 1;
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [responseId, role, fetchMessages, supabase]);

  const sendMessage = useCallback(
    async (body: string): Promise<boolean> => {
      if (!responseId || !body.trim()) return false;
      setSending(true);
      setError(null);

      // Optimistic insert — give it a temp id
      const tempId = `temp-${Date.now()}`;
      const { data: { user } } = await supabase.auth.getUser();
      const optimistic: ClientMessage = {
        id: tempId,
        response_id: responseId,
        sender_role: role,
        sender_id: user?.id || "",
        body: body.trim(),
        is_read: false,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimistic]);

      try {
        const res = await fetch(`/api/messages/${responseId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body: body.trim() }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to send message");

        // Replace the optimistic message with the real one (or deduplicate if Realtime arrived first)
        setMessages((prev) => {
          const alreadyHasReal = prev.some((m) => m.id === data.message.id);
          if (alreadyHasReal) {
            return prev.filter((m) => m.id !== tempId);
          }
          return prev.map((m) => (m.id === tempId ? data.message : m));
        });
        return true;
      } catch (err: any) {
        // Roll back optimistic update
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setError(err.message);
        return false;
      } finally {
        setSending(false);
      }
    },
    [responseId, supabase, role]
  );

  const markAsRead = useCallback(async () => {
    if (!responseId) return;
    try {
      const res = await fetch(`/api/messages/${responseId}`, {
        method: "PATCH",
      });
      if (!res.ok) throw new Error("Failed to mark messages as read");
      setMessages((prev) =>
        prev.map((m) =>
          m.sender_role !== role ? { ...m, is_read: true } : m
        )
      );
    } catch (err) {
      console.error("Error marking messages as read:", err);
    }
  }, [responseId, role]);

  const unreadCount = useMemo(
    () => messages.filter((m) => !m.is_read && m.sender_role !== role).length,
    [messages, role]
  );

  return {
    messages,
    loading,
    sending,
    error,
    sendMessage,
    markAsRead,
    refetch: responseId ? () => fetchMessages(responseId) : () => {},
    unreadCount,
  };
}
