import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import {
  login as apiLogin, signup as apiSignup, demoLogin as apiDemo, getMe,
  errorMessage, TOKEN_KEY, USER_KEY,
} from '../services/api';

const AuthContext = createContext(null);

function readStoredUser() {
  try {
    if (!localStorage.getItem(TOKEN_KEY)) return null;
    return JSON.parse(localStorage.getItem(USER_KEY)) || null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);

  const save = useCallback(({ token, user: u }) => {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(u));
    setUser(u);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setUser(null);
  }, []);

  // Confirm a stored session is still valid (the API layer signs out on 401)
  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return;
    getMe()
      .then(({ user: u }) => { localStorage.setItem(USER_KEY, JSON.stringify(u)); setUser(u); })
      .catch(() => {});
  }, []);

  const run = useCallback(async (call, fallback) => {
    try {
      save(await call());
      return { success: true };
    } catch (e) {
      return { success: false, message: errorMessage(e, fallback), fields: e?.response?.data?.fields || {} };
    }
  }, [save]);

  const login     = useCallback((email, password) => run(() => apiLogin(email, password), 'Sign-in failed.'), [run]);
  const signup    = useCallback((name, email, password) => run(() => apiSignup(name, email, password), 'Could not create your account.'), [run]);
  const demoLogin = useCallback(() => run(() => apiDemo(), 'The demo account is unavailable.'), [run]);

  return (
    <AuthContext.Provider value={{ user, login, signup, demoLogin, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
