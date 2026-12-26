"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, Pencil, Loader2, CheckCircle2, X, RefreshCw, Clock, Check } from "lucide-react";
import { useFriendsStore } from "@/lib/stores/friends-store";
import { useUiStore } from "@/lib/stores/ui-store";
import { useAuthStore } from "@/lib/stores/auth-store";
import { getAuthHeaders } from "@/lib/utils";
import type { Friend, FriendRequest } from "@/types";

const BENTO_CARD = "rounded-card border border-border-subtle bg-bg-card p-5 md:p-6 shadow-subtle";
const LABEL_MONO = "font-mono text-[10px] font-semibold tracking-[0.06em] text-text-secondary uppercase";
const BTN_PRIMARY = "cursor-pointer rounded-full border border-text-primary bg-text-primary px-4 py-2 text-[13px] font-semibold text-bg-primary transition-transform duration-100 ease-out hover:opacity-90 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-200 dark:bg-zinc-200 dark:text-zinc-950";
const INPUT_CLASS = "w-full rounded-xl border border-border-subtle bg-bg-card px-3 py-2 text-base md:text-[13px] text-text-primary outline-none transition-all duration-200 focus:border-border-hover focus:shadow-focus";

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
  const { friends, setFriends, addFriendLocal, updateFriendLocal, removeFriendLocal, friendRequests, setFriendRequests } = useFriendsStore();

  const [friendName, setFriendName] = useState("");
  const [friendEmail, setFriendEmail] = useState("");
  const [isAddingFriend, setIsAddingFriend] = useState(false);
  const [friendError, setFriendError] = useState("");
  const [editingFriendId, setEditingFriendId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [busyReqId, setBusyReqId] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const getHeaders = () => getAuthHeaders(user?.idToken);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      try {
        const [friendsRes, reqsRes] = await Promise.all([
          fetch("/api/friends", { headers: getAuthHeaders(user?.idToken) }),
          fetch("/api/friends/requests", { headers: getAuthHeaders(user?.idToken) }),
        ]);
        if (friendsRes.ok) {
          const data = await friendsRes.json();
          if (Array.isArray(data)) setFriends(data);
        }
        if (reqsRes.ok) {
          const reqData = await reqsRes.json();
          if (Array.isArray(reqData.friendRequests)) setFriendRequests(reqData.friendRequests);
        }
      } catch {}
    })();
  }, [user, setFriends, setFriendRequests]);

  const { connectedFriends, pendingFriends, localFriends } = useMemo(() => {
    const connected: Friend[] = [];
    const pending: Friend[] = [];
    const local: Friend[] = [];

    for (const f of friends) {
      if (f.isContinuumUser) {
        if (f.connectionStatus === "connected") {
          connected.push(f);
        } else {
          pending.push(f);
        }
      } else {
        local.push(f);
      }
    }
    return { connectedFriends: connected, pendingFriends: pending, localFriends: local };
  }, [friends]);

  const handleFriendRequest = async (reqItem: FriendRequest, action: "accept" | "dismiss") => {
    setBusyReqId(reqItem.id);
    try {
      const res = await fetch("/api/friends/requests", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ requestId: reqItem.id, action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to process request.");
      setFriendRequests(friendRequests.filter((r) => r.id !== reqItem.id));
      if (action === "accept" && data.friend) addFriendLocal(data.friend);
    } catch {} finally {
      setBusyReqId(null);
    }
  };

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

  const handleSyncContinuum = async () => {
    setIsSyncing(true);
    setSyncMessage(null);
    try {
      const res = await fetch("/api/friends/sync", {
        method: "POST",
        headers: getHeaders(),
      });
      const data = await res.json();
      if (res.ok) {
        if (Array.isArray(data.friends)) setFriends(data.friends);
        setSyncMessage(
          data.newlyLinkedCount > 0
            ? `Linked ${data.newlyLinkedCount} newly joined Continuum friend(s) and synced ${data.syncedSplitsCount} open split(s).`
            : "All friends are up to date."
        );
      }
    } catch {} finally {
      setIsSyncing(false);
    }
  };

  const startEditFriend = (friend: Friend) => {
    setEditingFriendId(friend.id);
    setEditName(friend.name);
    setEditEmail(friend.email || "");
    setEditError(null);
  };

  const handleSaveEditFriend = async (e: React.FormEvent, friendId: string) => {
    e.preventDefault();
    if (!editName.trim()) {
      setEditError("Name cannot be empty.");
      return;
    }
    setIsSavingEdit(true);
    setEditError(null);
    try {
      const res = await fetch(`/api/friends/${friendId}`, {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify({
          name: editName.trim(),
          email: editEmail.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update friend.");
      updateFriendLocal(friendId, {
        name: editName.trim(),
        email: editEmail.trim().toLowerCase() || null,
        ...(typeof data.isContinuumUser === "boolean" ? { isContinuumUser: data.isContinuumUser } : {}),
      });
      setEditingFriendId(null);
    } catch (err: any) {
      setEditError(err?.message || "Failed to update friend.");
    } finally {
      setIsSavingEdit(false);
    }
  };

  const renderFriendGroup = (
    groupTitle: string,
    items: Friend[],
    badge: React.ReactNode
  ) => {
    if (items.length === 0) return null;
    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between border-b border-border-subtle pb-1.5">
          <span className={LABEL_MONO}>{groupTitle}</span>
          <span className="font-mono text-[10px] text-text-muted">{items.length}</span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {items.map((friend) => {
            const initial = (friend.name.trim()[0] || "F").toUpperCase();
            const isEditing = editingFriendId === friend.id;
            if (isEditing) {
              return (
                <form
                  key={friend.id}
                  onSubmit={(e) => handleSaveEditFriend(e, friend.id)}
                  className="flex flex-col gap-2 rounded-lg border border-border-hover bg-bg-surface-subtle p-3"
                >
                  <div className="flex flex-col gap-1.5">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="Friend's name"
                      className={`${INPUT_CLASS} !py-1.5 !text-xs`}
                      required
                    />
                    <input
                      type="email"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      placeholder="Email (optional)"
                      className={`${INPUT_CLASS} !py-1.5 !text-xs`}
                    />
                  </div>
                  {editError && <p className="text-[11px] text-rose-600 dark:text-rose-400">{editError}</p>}
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingFriendId(null)}
                      className="cursor-pointer rounded-button border border-border-subtle bg-bg-card px-2.5 py-1 text-[11px] font-medium text-text-secondary hover:text-text-primary"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingEdit}
                      className="cursor-pointer inline-flex items-center gap-1 rounded-button border border-text-primary bg-text-primary px-2.5 py-1 text-[11px] font-semibold text-bg-primary hover:opacity-90 disabled:opacity-50 dark:border-zinc-200 dark:bg-zinc-200 dark:text-zinc-950"
                    >
                      {isSavingEdit ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                      Save
                    </button>
                  </div>
                </form>
              );
            }
            return (
              <div
                key={friend.id}
                className="flex items-center justify-between gap-2.5 rounded-lg border border-border-subtle bg-bg-surface-subtle/50 px-3 py-2.5 transition-colors hover:border-border-hover hover:bg-bg-surface-subtle"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  {friend.photoURL ? (
                    <img
                      src={friend.photoURL}
                      alt={friend.name}
                      referrerPolicy="no-referrer"
                      className="h-7 w-7 shrink-0 rounded-full border border-border-subtle object-cover" decoding="async" loading="lazy" />
                  ) : (
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border-subtle bg-bg-secondary font-mono text-[11px] font-semibold text-text-primary">
                      {initial}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[13px] font-medium text-text-primary">{friend.name}</span>
                      {badge}
                    </div>
                    {friend.email ? (
                      <p className="truncate text-[11px] text-text-muted">{friend.email}</p>
                    ) : (
                      <p className="text-[11px] text-text-muted">No email</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditFriend(friend)}
                    className="rounded p-1 text-text-muted transition-colors hover:bg-bg-secondary hover:text-text-primary cursor-pointer"
                    title="Edit friend"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteFriend(friend.id, friend.name)}
                    className="rounded p-1 text-text-muted transition-colors hover:bg-bg-secondary hover:text-red-500 cursor-pointer"
                    title="Remove friend"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const addFormCard = (
    <div className={compact ? "" : BENTO_CARD}>
      <span className={`${LABEL_MONO} mb-3.5 block`}>Add Friend</span>
      <form onSubmit={handleAddFriend} className="flex flex-col gap-[9px]">
        <input
          type="text"
          placeholder="Friend's name"
          value={friendName}
          onChange={(e) => setFriendName(e.target.value)}
          className={INPUT_CLASS}
          required
        />
        <input
          type="email"
          placeholder="Email (optional, for Continuum sync)"
          value={friendEmail}
          onChange={(e) => setFriendEmail(e.target.value)}
          className={INPUT_CLASS}
        />
        {friendError && <p className="text-xs text-red-500">{friendError}</p>}
        <button
          type="submit"
          disabled={isAddingFriend}
          className={`${BTN_PRIMARY} mt-0.5 inline-flex w-full items-center justify-center gap-1.5`}
        >
          {isAddingFriend ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
          Add Friend
        </button>
      </form>
    </div>
  );

  const requestsCard = friendRequests.length > 0 && (
    <div className={compact ? "mt-4" : BENTO_CARD}>
      <div className="mb-3.5 flex items-center justify-between">
        <span className={LABEL_MONO}>Friend Requests</span>
        <span className="rounded bg-bg-secondary px-2 py-0.5 font-mono text-[10px] font-semibold text-text-primary border border-border-subtle">
          {friendRequests.length}
        </span>
      </div>
      <div className="flex flex-col gap-2">
        {friendRequests.map((reqItem) => (
          <div
            key={reqItem.id}
            className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-bg-primary/40 px-3 py-2"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2">
              {reqItem.fromPhotoURL ? (
                <img
                  src={reqItem.fromPhotoURL}
                  alt={reqItem.fromName || reqItem.fromEmail}
                  referrerPolicy="no-referrer"
                  className="h-7 w-7 shrink-0 rounded-full border border-border-subtle object-cover" decoding="async" loading="lazy" />
              ) : (
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border-subtle bg-bg-secondary font-mono text-[11px] font-semibold text-text-primary">
                  {((reqItem.fromName || reqItem.fromEmail)[0] || "F").toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-text-primary">
                  {reqItem.fromName || reqItem.fromEmail}
                </p>
                <p className="truncate text-[11px] text-text-muted">{reqItem.fromEmail}</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => handleFriendRequest(reqItem, "accept")}
                disabled={busyReqId === reqItem.id}
                className={`${BTN_PRIMARY} !py-1 !px-2.5 !text-[11px] inline-flex items-center gap-1`}
              >
                {busyReqId === reqItem.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}
                Accept
              </button>
              <button
                onClick={() => handleFriendRequest(reqItem, "dismiss")}
                disabled={busyReqId === reqItem.id}
                className="cursor-pointer rounded-md border border-border-subtle p-1 text-text-muted hover:text-text-primary"
                title="Dismiss"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const friendsListCard = (
    <div className={compact ? "mt-4" : BENTO_CARD}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={LABEL_MONO}>{title}</span>
          <span className="font-mono text-[10px] text-text-muted">({friends.length})</span>
        </div>
        {friends.some((f) => f.email && !f.isContinuumUser) && (
          <button
            type="button"
            onClick={handleSyncContinuum}
            disabled={isSyncing}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-transparent px-2.5 py-1 text-[11px] font-medium text-text-secondary hover:text-text-primary disabled:opacity-50"
            title="Check if any non-Continuum friends have joined and sync open splits"
          >
            <RefreshCw className={`h-3 w-3 ${isSyncing ? "animate-spin" : ""}`} />
            Sync Continuum
          </button>
        )}
      </div>

      {syncMessage && (
        <div className="mb-3 flex items-center justify-between rounded-lg border border-border-subtle bg-bg-secondary px-3 py-2 text-xs text-text-primary">
          <span>{syncMessage}</span>
          <button onClick={() => setSyncMessage(null)} className="ml-2 text-text-muted hover:text-text-primary cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {friends.length === 0 ? (
        <p className="py-6 text-center text-xs text-text-muted">
          Add friends to reuse them across Split Logs and Family Plan Subscriptions.
        </p>
      ) : (
        <div className="flex flex-col gap-5">
          {renderFriendGroup(
            "Connected on Continuum",
            connectedFriends,
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-2.5 w-2.5" /> Connected
            </span>
          )}
          {renderFriendGroup(
            "Pending Acceptance",
            pendingFriends,
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-amber-600 dark:text-amber-400">
              <Clock className="h-2.5 w-2.5" /> Pending
            </span>
          )}
          {renderFriendGroup(
            "Non-Continuum (Local)",
            localFriends,
            <span className="inline-flex shrink-0 items-center rounded bg-bg-secondary px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-text-secondary border border-border-subtle">
              Local
            </span>
          )}
        </div>
      )}
    </div>
  );

  if (compact) {
    return (
      <div>
        {addFormCard}
        {requestsCard}
        {friendsListCard}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
      <div className="flex flex-col gap-5 lg:col-span-4">
        {addFormCard}
        {requestsCard}
      </div>
      <div className="lg:col-span-8">
        {friendsListCard}
      </div>
    </div>
  );
};
