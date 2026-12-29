"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

export type FamilyRole = "head" | "member";

export interface ClientUser {
  id: string;
  username: string;
  displayName: string;
  role: "host" | "member";
  familyId: string | null;
  familyName: string | null;
  familyRole: FamilyRole | null;
  familyInviteCode: string | null;
  familyGroupId: string | null;
  steamId: string | null;
  steamDisplayName: string | null;
  steamAvatarUrl: string | null;
  steamIsPrimary: boolean;
  steamVerified: boolean;
  steamVisibilityState: number | null;
  ownedGameCount: number;
}

interface AuthContextValue {
  user: ClientUser | null;
  authenticated: boolean;
  isAdmin: boolean;
  hasUsers: boolean;
  adminPinConfigured: boolean;
  loading: boolean;
  refreshAuth: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  authenticated: false,
  isAdmin: false,
  hasUsers: true,
  adminPinConfigured: false,
  loading: true,
  refreshAuth: async () => {},
  logout: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ClientUser | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [hasUsers, setHasUsers] = useState(true);
  const [adminPinConfigured, setAdminPinConfigured] = useState(false);
  const [loading, setLoading] = useState(true);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setUser(data.user ?? null);
      setAuthenticated(Boolean(data.authenticated));
      setIsAdmin(Boolean(data.isAdmin));
      setHasUsers(Boolean(data.hasUsers));
      setAdminPinConfigured(Boolean(data.adminPinConfigured));
    } catch {
      // ignore network error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      await refreshAuth();
    }
  }, [refreshAuth]);

  return (
    <AuthContext.Provider
      value={{
        user,
        authenticated,
        isAdmin,
        hasUsers,
        adminPinConfigured,
        loading,
        refreshAuth,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
