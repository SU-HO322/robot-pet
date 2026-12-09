import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiRequest, clearToken, getToken, setToken } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setTokenState] = useState(() => getToken());
  const [user, setUser] = useState(null);
  const [pet, setPet] = useState(null);
  const [careLogs, setCareLogs] = useState([]);
  const [chatHistory, setChatHistory] = useState([]);
  const [loadingSession, setLoadingSession] = useState(Boolean(getToken()));
  const [sessionError, setSessionError] = useState("");

  const logout = useCallback((reason = "") => {
    clearToken();
    setTokenState(null);
    setUser(null);
    setPet(null);
    setCareLogs([]);
    setChatHistory([]);
    if (reason) setSessionError(reason);
  }, []);

  const fetchPetState = useCallback(async () => {
    if (!getToken()) {
      setLoadingSession(false);
      return null;
    }
    try {
      const data = await apiRequest(
        "/api/pet",
        {},
        { onUnauthorized: () => logout("Your session expired. Please log in again.") }
      );
      setUser(data.user);
      setPet(data.pet);
      setCareLogs(data.care_logs || []);
      setChatHistory(data.chat_history || []);
      setSessionError("");
      return data;
    } catch (err) {
      if (err.status !== 401) {
        setSessionError(err.message || "Unable to sync pet telemetry.");
      }
      return null;
    } finally {
      setLoadingSession(false);
    }
  }, [logout]);

  useEffect(() => {
    if (token) {
      fetchPetState();
    } else {
      setLoadingSession(false);
    }
  }, [token, fetchPetState]);

  // Real-time decay telemetry poll every 30s while authenticated
  useEffect(() => {
    if (!token) return undefined;
    const timer = setInterval(() => {
      fetchPetState();
    }, 30000);
    return () => clearInterval(timer);
  }, [token, fetchPetState]);

  const authenticate = useCallback(async (endpoint, payload) => {
    const data = await apiRequest(endpoint, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setToken(data.token);
    setTokenState(data.token);
    setUser(data.user);
    setPet(data.pet);
    setSessionError("");
    return data;
  }, []);

  const performCare = useCallback(
    async (action) => {
      const data = await apiRequest(
        "/api/pet/care",
        {
          method: "POST",
          body: JSON.stringify({ action }),
        },
        { onUnauthorized: () => logout("Your session expired. Please log in again.") }
      );
      setPet(data.pet);
      setCareLogs(data.care_logs || []);
      return data;
    },
    [logout]
  );

  const interactWithPet = useCallback(
    async (interaction) => {
      const data = await apiRequest(
        "/api/pet/interact",
        {
          method: "POST",
          body: JSON.stringify({ interaction }),
        },
        { onUnauthorized: () => logout("Your session expired. Please log in again.") }
      );
      setPet(data.pet);
      return data;
    },
    [logout]
  );

  const renamePet = useCallback(
    async (name) => {
      const data = await apiRequest(
        "/api/pet/rename",
        {
          method: "POST",
          body: JSON.stringify({ name }),
        },
        { onUnauthorized: () => logout("Your session expired. Please log in again.") }
      );
      setPet(data.pet);
      return data;
    },
    [logout]
  );

  const sendChatMessage = useCallback(
    async (message) => {
      const data = await apiRequest(
        "/api/chat",
        {
          method: "POST",
          body: JSON.stringify({ message }),
        },
        { onUnauthorized: () => logout("Your session expired. Please log in again.") }
      );
      setPet(data.pet);
      setChatHistory(data.chat_history || []);
      return data;
    },
    [logout]
  );

  const value = {
    token,
    isAuthenticated: Boolean(token && user),
    user,
    pet,
    careLogs,
    chatHistory,
    loadingSession,
    sessionError,
    setSessionError,
    authenticate,
    fetchPetState,
    performCare,
    interactWithPet,
    renamePet,
    sendChatMessage,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
