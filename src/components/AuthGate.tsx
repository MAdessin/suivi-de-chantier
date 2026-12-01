import React, { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Lock } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface AuthGateProps {
  children: (session: Session) => React.ReactNode;
}

export function AuthGate({ children }: AuthGateProps) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setLoading(false);
    });
    return () => subscription.unsubscribe();
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const { error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authErr) throw authErr;
    } catch (err: any) {
      setError(err?.message || 'Identifiants invalides.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <div className="auth-card-head">
            <div className="brand">
              MODERN<span className="alu-tag">ALU</span>
            </div>
            <span className="auth-meta">ACCÈS PRIVÉ</span>
          </div>
          <div className="empty-state">Connexion à l’espace Modern’Alu…</div>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="auth-screen">
        <form className="auth-card" onSubmit={handleLogin}>
          <div className="auth-card-head">
            <div>
              <div className="brand">
                MODERN<span className="alu-tag">ALU</span>
              </div>
              <div className="auth-sub">Suivi de chantier · Bureau &amp; Terrain</div>
            </div>
            <span className="auth-meta">ACCÈS PRIVÉ</span>
          </div>

          <div className="auth-card-body">
            {error && (
              <div className="auth-error is-conflict" role="alert">
                {error}
              </div>
            )}

            <label className="field">
              <span className="field-label">Adresse e-mail professionnelle</span>
              <input
                className="input"
                type="email"
                required
                autoComplete="email"
                placeholder="prenom@modern-alu.fr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="field">
              <span className="field-label">Mot de passe</span>
              <input
                className="input"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <button type="submit" className="btn btn-primary" disabled={submitting} style={{ marginTop: 4 }}>
              <Lock size={15} />
              {submitting ? 'Connexion…' : 'Se connecter'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return <>{children(session)}</>;
}
