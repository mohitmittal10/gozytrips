"use client";

import { useEffect } from "react";
import { useLabStore } from "@/store/the-lab/labStore";

interface LabHeaderBridgeProps {
  onStateChange: (state: { isEditing: boolean; hasItineraryToolbar: boolean }) => void;
}

/**
 * Isolates useLabStore from Header so public routes like / never download
 * or initialize the itinerary editor store and its hashing logic.
 */
export default function LabHeaderBridge({ onStateChange }: LabHeaderBridgeProps) {
  const isEditing = useLabStore((state) => state.isEditing);
  const hasItineraryToolbar = useLabStore((state) => state.hasItineraryToolbar);

  useEffect(() => {
    onStateChange({ isEditing, hasItineraryToolbar });
  }, [isEditing, hasItineraryToolbar, onStateChange]);

  return null;
}
