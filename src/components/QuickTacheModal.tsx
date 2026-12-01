import React, { useEffect, useState } from 'react';
import { Calendar, Plus, X } from 'lucide-react';
import { createTache } from '../api/client';
import { useToast } from './ToastProvider';
import type { AppConfig, Chantier } from '../types';

interface QuickTacheModalProps {
  open: boolean;
  onClose: () => void;
  config: AppConfig;
  chantiers: Chantier[];
  onCreated: () => void;
}

function isoOffsetDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function QuickTacheModal({
  open,
  onClose,
  config,
  chantiers,
  onCreated,
}: QuickTacheModalProps) {
  const { notify } = useToast();
  const [titre, setTitre] = useState('');
  const [type, setType] = useState('Prises de côte');
  const [chantierId, setChantierId] = useState('');
  const [dateLimite, setDateLimite] = useState('');
  const [priorite, setPriorite] = useState('Normale');
  const [commentaire, setCommentaire] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitre('');
    setType(config.typesTache.includes('Prises de côte') ? 'Prises de côte' : config.typesTache[0] || '');
    setChantierId('');
    setDateLimite('');
    setPriorite('Normale');
    setCommentaire('');
  }, [open, config.typesTache]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titre.trim() || saving) return;
    setSaving(true);
    try {
      await createTache({
        titre: titre.trim(),
        type,
        chantier_id: chantierId ? Number(chantierId) : null,
        date_limite: dateLimite || null,
        priorite,
        commentaire: commentaire.trim(),
      });
      notify('Tâche terrain enregistrée');
      onCreated();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erreur lors de la création de la tâche';
      notify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-box"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Saisie rapide tâche terrain"
      >
        <div className="modal-head">
          <h2>Nouvelle tâche terrain</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Fermer">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label className="field">
              <span className="field-label">Intitulé de la tâche *</span>
              <input
                autoFocus
                required
                className="input"
                placeholder="Ex. Relevé seuil PMR, contrôle vitrage, appeler poseur…"
                value={titre}
                onChange={(e) => setTitre(e.target.value)}
              />
            </label>

            <div className="field">
              <span className="field-label">Type d’intervention</span>
              <div className="chip-group">
                {config.typesTache.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`chip-btn ${type === t ? 'active' : ''}`}
                    onClick={() => setType(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid-2">
              <label className="field">
                <span className="field-label">Chantier lié</span>
                <select
                  className="select"
                  value={chantierId}
                  onChange={(e) => setChantierId(e.target.value)}
                >
                  <option value="">Sans chantier</option>
                  {chantiers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.numero ? `${c.numero} · ` : ''}{c.designation}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span className="field-label">Priorité</span>
                <select
                  className="select"
                  value={priorite}
                  onChange={(e) => setPriorite(e.target.value)}
                >
                  {config.prioritesTache.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="field">
              <span className="field-label">Échéance</span>
              <div className="quick-date-row">
                <input
                  className="input"
                  type="date"
                  value={dateLimite}
                  onChange={(e) => setDateLimite(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setDateLimite(isoOffsetDays(0))}
                >
                  <Calendar size={13} /> Aujourd’hui
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setDateLimite(isoOffsetDays(1))}
                >
                  Demain
                </button>
                {dateLimite && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setDateLimite('')}
                  >
                    Effacer
                  </button>
                )}
              </div>
            </div>

            <label className="field">
              <span className="field-label">Note rapide terrain (optionnel)</span>
              <textarea
                className="textarea"
                rows={2}
                placeholder="Cote, contact sur place, matériel manquant…"
                value={commentaire}
                onChange={(e) => setCommentaire(e.target.value)}
              />
            </label>
          </div>

          <div className="modal-foot">
            <button type="button" className="btn" onClick={onClose}>
              Annuler
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving || !titre.trim()}>
              <Plus size={15} />
              {saving ? 'Enregistrement…' : 'Enregistrer la tâche'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
