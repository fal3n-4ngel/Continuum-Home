"use client";

import React, { useEffect, useState } from "react";
import { Users, Plus, Trash2, Loader2, Sparkles } from "lucide-react";
import { useFriendsStore } from "@/lib/stores/friends-store";
import { useUiStore } from "@/lib/stores/ui-store";
import { useAuthStore } from "@/lib/stores/auth-store";
import { getAuthHeaders } from "@/lib/utils";

const BENTO_CARD = "rounded-card border border-border-subtle bg-bg-card p-6 shadow-subtle";
const LABEL_MONO = "font-mono text-[10px] font-semibold tracking-[0.06em] text-text-secondary uppercase";
const BTN_PRIMARY = "cursor-pointer rounded-full border border-text-primary bg-text-primary px-4 py-2 text-[13px] font-semibold text-bg-primary transition-transform duration-100 ease-out hover:opacity-90 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-200 dark:bg-zinc-200 dark:text-zinc-950";
const INPUT_CLASS = "rounded-lg border border-border-subtle bg-bg-card px-3 py-2 text-[13px] text-text-primary outline-none transition-all duration-200 focus:border-border-hover focus:shadow-focus";

interface FriendsDirectoryProps {
  title?: string;
  compact?: boolean;
}

export const FriendsDirectory: React.FC<FriendsDirectoryProps> = ({
  title = "Friends",
  compact = false,
}) => {
  const { user } = useAuthStore();
  const { triggerConfirm } = useUiStore();
  const { friends, setFriends, addFriendLocal, removeFriendLocal } = useFriendsStore();

  const [friendName, setFriendName] = useState("");
  const [friendEmail, setFriendEmail] = useState("");
  const [isAddingFriend, setIsAddingFriend] = useState(false);
  const [friendError, setFriendError] = useState("");

  const getHeaders = () => getAuthHeaders(user?.idToken);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const res = await fetch("/api/friends", { headers: getAuthHeaders(user?.idToken) });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) setFriends(data);
        }
      } catch {}
    })();
  }, [user, setFriends]);

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!friendName.trim()) {
      setFriendError("Please enter a friend's name.");
      return;
    }
    setIsAddingFriend(true);
    setFriendError("");
    try {
      const res = await fetch("/api/friends", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          name: friendName.trim(),
          email: friendEmail.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to add friend.");
      }
      addFriendLocal(data);
      setFriendName("");
      setFriendEmail("");
    } catch (err: any) {
      setFriendError(err?.message || "Failed to add friend.");
    } finally {
      setIsAddingFriend(false);
    }
  };

  const handleDeleteFriend = (id: string, name: string) => {
    triggerConfirm(
      "Remove Friend",
      `Remove ${name} from your friends list? Existing split logs and family plans will remain intact.`,
      async () => {
        const prev = friends;
        removeFriendLocal(id);
        try {
          const res = await fetch(`/api/friends/${id}`, {
            method: "DELETE",
            headers: getHeaders(),
          });
          if (!res.ok) throw new Error();
        } catch {
          setFriends(prev);
        }
      },
      true,
      "Remove"
    );
  };

  return (
    <div className={compact ? "" : BENTO_CARD}>
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-text-secondary" />
          <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
        </div>
        <span className={LABEL_MONO}>{friends.length} saved</span>
      </div>

      <form onSubmit={handleAddFriend} className="mb-4 flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          placeholder="Friend's name"
          value={friendName}
          onChange={(e) => setFriendName(e.target.value)}
          className={`${INPUT_CLASS} flex-1`}
          required
        />
        <input
          type="email"
          placeholder="Email (optional, for Continuum sync)"
          value={friendEmail}
          onChange={(e) => setFriendEmail(e.target.value)}
          className={`${INPUT_CLASS} flex-1`}
        />
        <button
          type="submit"
          disabled={isAddingFriend}
          className={`${BTN_PRIMARY} inline-flex items-center justify-center gap-1.5`}
        >
          {isAddingFriend ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
          Add Friend
        </button>
      </form>

      {friendError && <p className="mb-3 text-xs text-red-500">{friendError}</p>}

      {friends.length === 0 ? (
        <p className="py-4 text-center text-xs text-text-muted">
          Add friends once to reuse them across Split Logs and Family Plan Subscriptions.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {friends.map((friend) => (
            <div
              key={friend.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-bg-primary/40 px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-medium text-text-primary">{friend.name}</span>
                  {friend.isContinuumUser && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-medium text-indigo-400">
                      <Sparkles className="h-2.5 w-2.5" /> Continuum
                    </span>
                  )}
                </div>
                {friend.email && (
                  <p className="truncate text-[11px] text-text-muted">{friend.email}</p>
                )}
              </div>
              <button
                onClick={() => handleDeleteFriend(friend.id, friend.name)}
                className="rounded p-1 text-text-muted transition-colors hover:bg-bg-secondary hover:text-red-500 cursor-pointer"
                title="Remove friend"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
