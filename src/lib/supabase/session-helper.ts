export interface ClientAuthSessionInfo {
  hasSessionApi: boolean;
  userId: string | null;
  email: string | null;
}

interface AuthCapableClientLike {
  auth?: {
    getSession?: () => Promise<{
      data: {
        session: {
          user?: { id?: string; email?: string | null } | null;
        } | null;
      };
      error?: unknown;
    }>;
  };
}

/**
 * Safely checks whether a Supabase browser client has an active authenticated
 * session without firing unauthenticated network requests against protected tables.
 */
export async function getAuthenticatedUserFromClient(
  client: unknown
): Promise<ClientAuthSessionInfo> {
  if (!client || typeof client !== "object") {
    return { hasSessionApi: false, userId: null, email: null };
  }

  const candidate = client as AuthCapableClientLike;
  if (!candidate.auth || typeof candidate.auth.getSession !== "function") {
    return { hasSessionApi: false, userId: null, email: null };
  }

  try {
    const { data, error } = await candidate.auth.getSession();
    if (error || !data?.session?.user?.id) {
      return { hasSessionApi: true, userId: null, email: null };
    }
    return {
      hasSessionApi: true,
      userId: data.session.user.id,
      email: data.session.user.email ?? null,
    };
  } catch {
    return { hasSessionApi: true, userId: null, email: null };
  }
}
