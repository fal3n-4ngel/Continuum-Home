"use client";

import React from "react";
import { Users, Sparkles } from "lucide-react";
import { useFriendsStore } from "@/lib/stores/friends-store";
import type { Friend } from "@/types";

interface FriendPickerProps {
  label?: string;
  isSelected: (friend: Friend) => boolean;
  onToggle: (friend: Friend) => void;
  requireEmail?: boolean;
  headerAction?: React.ReactNode;
  className?: string;
}

export const FriendPicker: React.FC<FriendPickerProps> = ({
  label = "Friends",
  isSelected,
  onToggle,
  requireEmail = false,
  headerAction,
  className = "",
}) => {
  const { friends } = useFriendsStore();
  const visibleFriends = requireEmail ? friends.filter((f) => Boolean(f.email)) : friends;

  if (visibleFriends.length === 0) return null;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-text-muted">
          <Users size={11} /> {label}
        </span>
        {headerAction}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {visibleFriends.map((friend) => {
          const active = isSelected(friend);
          return (
            <button
              key={friend.id}
              type="button"
              onClick={() => onToggle(friend)}
              title={friend.email || friend.name}
              className={`cursor-pointer inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${
                active
                  ? "border-text-primary bg-text-primary text-bg-primary font-medium"
                  : "border-border-subtle bg-bg-card text-text-secondary hover:text-text-primary"
              }`}
            >
              <span>{friend.name}</span>
              {friend.isContinuumUser && (
                <Sparkles
                  size={10}
                  className={active ? "text-bg-primary/80" : "text-indigo-400"}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
