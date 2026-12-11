"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import {
  User,
  requestOtp,
  verifyOtp,
  getMyProfile,
  updateUserName,
} from "../lib/api";

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  requestLoginCode: (email: string) => Promise<string>;
  submitOtpCode: (email: string, otp: string) => Promise<void>;
  updateName: (newName: string) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Initialize authentication from browser localStorage
  useEffect(() => {
    try {
      const storedToken = localStorage.getItem("bloop_token");
      const storedUser = localStorage.getItem("bloop_user");

      if (storedToken) {
        setToken(storedToken);
        if (storedUser) {
          try {
            setUser(JSON.parse(storedUser));
          } catch {
            // ignore JSON parse error
          }
        }
        // Asynchronously revalidate session with backend
        getMyProfile(storedToken)
          .then((freshUser) => {
            setUser(freshUser);
            localStorage.setItem("bloop_user", JSON.stringify(freshUser));
          })
          .catch(() => {
            // Token might be expired
            localStorage.removeItem("bloop_token");
            localStorage.removeItem("bloop_user");
            setToken(null);
            setUser(null);
          })
          .finally(() => {
            setIsLoading(false);
          });
      } else {
        setIsLoading(false);
      }
    } catch {
      setIsLoading(false);
    }
  }, []);

  const requestLoginCode = async (email: string): Promise<string> => {
    const res = await requestOtp(email);
    return res.message;
  };

  const submitOtpCode = async (email: string, otp: string): Promise<void> => {
    const res = await verifyOtp(email, otp);
    setToken(res.token);
    setUser(res.user);
    localStorage.setItem("bloop_token", res.token);
    localStorage.setItem("bloop_user", JSON.stringify(res.user));
  };

  const updateName = async (newName: string): Promise<void> => {
    if (!token) throw new Error("Not authenticated");
    const res = await updateUserName(token, newName);
    setUser(res.user);
    setToken(res.token);
    localStorage.setItem("bloop_token", res.token);
    localStorage.setItem("bloop_user", JSON.stringify(res.user));
  };

  const refreshUser = async (): Promise<void> => {
    if (!token) return;
    try {
      const freshUser = await getMyProfile(token);
      setUser(freshUser);
      localStorage.setItem("bloop_user", JSON.stringify(freshUser));
    } catch {
      // ignore
    }
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem("bloop_token");
    localStorage.removeItem("bloop_user");
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!token && !!user,
        isLoading,
        requestLoginCode,
        submitOtpCode,
        updateName,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
