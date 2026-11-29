import { create } from "zustand";
import type { Friend, FriendRequest } from "@/types";

interface FriendsState {
  friends: Friend[];
  setFriends: (friends: Friend[]) => void;
  addFriendLocal: (friend: Friend) => void;
  removeFriendLocal: (id: string) => void;
  friendRequests: FriendRequest[];
  setFriendRequests: (reqs: FriendRequest[]) => void;
}

export const useFriendsStore = create<FriendsState>((set) => ({
  friends: [],
  setFriends: (friends) => set({ friends }),
  addFriendLocal: (friend) =>
    set((state) => {
      const exists = state.friends.some((f) => f.id === friend.id);
      if (exists) return state;
      return {
        friends: [...state.friends, friend].sort((a, b) => a.name.localeCompare(b.name)),
      };
    }),
  removeFriendLocal: (id) =>
    set((state) => ({
      friends: state.friends.filter((f) => f.id !== id),
    })),
  friendRequests: [],
  setFriendRequests: (friendRequests) => set({ friendRequests }),
}));
