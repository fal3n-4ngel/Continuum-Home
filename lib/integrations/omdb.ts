import { getAuthHeaders } from "@/lib/utils";
import { useAuthStore } from "@/lib/stores/auth-store";

export const fetchOMDbPoster = async (imdbId: string | null | undefined): Promise<string | null> => {
  if (!imdbId) return null;
  try {
    const idToken = useAuthStore.getState().user?.idToken;
    const res = await fetch(`/api/omdb?i=${encodeURIComponent(imdbId)}`, {
      headers: getAuthHeaders(idToken),
    });
    if (res.ok) {
      const data = await res.json();
      return data.Poster && data.Poster !== "N/A" ? data.Poster : null;
    }
  } catch (err) {
    console.error("OMDb poster error:", err);
  }
  return null;
};
