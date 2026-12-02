import React, { useEffect, useMemo, useState } from 'react';
import { Building2, Trash2, X } from 'lucide-react';
import { createEntite, deleteEntite, syncEntiteBatiments, updateEntite } from '../api/client';
import { formatPhoneFr } from '../lib/domain';
import { SearchableCombobox } from './SearchableCombobox';
import { useToast } from './ToastProvider';
import type { Batiment, Entite } from '../types';

interface ContactFormModalProps {
  open: boolean;
  initialEntite?: Entite | null;
  initialQuery?: string;
  fixedBatimentId?: number | null;
  fixedBatimentNom?: string | null;
  batiments?: Batiment[];
  onClose: () => void;
  onSaved: (entite: Entite) => void;
  onDeleted?: (entiteId: number) => void;
}

export function ContactFormModal({
  open,
  initialEntite = null,
  initialQuery = '',
  fixedBatimentId = null,
  fixedBatimentNom = null,
  batiments = [],
  onClose,
  onSaved,
  onDeleted,
}: ContactFormModalProps) {
  const { notify } = useToast();
  const [prenom, setPrenom] = useState('');
  const [nom, setNom] = useState('');
  const [fonction, setFonction] = useState('');
  const [telephone, setTelephone] = useState('');
  const [email, setEmail] = useState('');
  const [selectedBatimentIds, setSelectedBatimentIds] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialEntite) {
      setPrenom(initialEntite.prenom || '');
      setNom(initialEntite.nom || initialEntite.nom_complet || '');
      setFonction(initialEntite.fonction || '');
      setTelephone(formatPhoneFr(initialEntite.telephone));
      setEmail(initialEntite.email || '');
      setSelectedBatimentIds((initialEntite.batiments || []).map((b) => b.id));
    } else {
      const parts = initialQuery.trim().split(/\s+/).filter(Boolean);
      if (parts.length >= 2) {
        setPrenom(parts[0]);
        setNom(parts.slice(1).join(' '));
      } else {
        setPrenom('');
        setNom(parts[0] || '');
      }
      setFonction('');
      setTelephone('');
      setEmail('');
      setSelectedBatimentIds(fixedBatimentId ? [fixedBatimentId] : []);
    }
  }, [open, initialEntite, initialQuery, fixedBatimentId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  const linkedBatiments = useMemo(
    () =>
      selectedBatimentIds
        .map((id) => {
          const fromList = batiments.find((b) => b.id === id);
          if (fromList) return { id: fromList.id, nom: fromList.nom };
          const fromEnt = initialEntite?.batiments?.find((b) => b.id === id);
          return fromEnt || null;
        })
        .filter((b): b is { id: number; nom: string } => Boolean(b)),
    [selectedBatimentIds, batiments, initialEntite]
  );

  const availableBatiments = useMemo(
    () => batiments.filter((b) => !selectedBatimentIds.includes(b.id)),
    [batiments, selectedBatimentIds]
  );

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nom.trim() || saving) return;
    setSaving(true);
    try {
      let saved: Entite;
      if (initialEntite) {
        saved = await updateEntite(initialEntite.id, {
          prenom,
          nom,
          fonction,
          telephone,
          email,
        });
        if (!fixedBatimentId && batiments.length > 0) {
          await syncEntiteBatiments(saved.id, selectedBatimentIds);
          saved = {
            ...saved,
            batiments: linkedBatiments,
          };
        }
        notify('Interlocuteur mis à jour');
      } else {
        const batIds = fixedBatimentId ? [fixedBatimentId] : selectedBatimentIds;
        saved = await createEntite({
          prenom,
          nom,
          fonction,
          telephone,
          email,
          batiment_ids: batIds,
        });
        notify('Interlocuteur ajouté');
      }
      onSaved(saved);
      onClose();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Erreur enregistrement interlocuteur', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!initialEntite || !onDeleted) return;
    if (!confirm(`Supprimer définitivement le contact "${initialEntite.nom_complet}" ?`)) return;
    setSaving(true);
    try {
      await deleteEntite(initialEntite.id);
      notify('Contact supprimé', 'info');
      onDeleted(initialEntite.id);
      onClose();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Erreur suppression contact', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" style={{ zIndex: 115 }} onClick={onClose}>
      <form
        className="modal-box"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label={initialEntite ? 'Modifier un interlocuteur' : 'Nouvel interlocuteur'}
      >
        <div className="modal-head">
          <h2>{initialEntite ? 'Modifier l’interlocuteur' : 'Nouvel interlocuteur'}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Fermer">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {fixedBatimentId && fixedBatimentNom && (
            <div className="bpu-auto-pill">
              <Building2 size={14} />
              <span>Rattaché à : <strong>{fixedBatimentNom}</strong></span>
            </div>
          )}

          <div className="grid-2">
            <label className="field">
              <span className="field-label">Prénom</span>
              <input
                className="input"
                value={prenom}
                onChange={(e) => setPrenom(e.target.value)}
                placeholder="Ex. Olivier"
              />
            </label>
            <label className="field">
              <span className="field-label">Nom *</span>
              <input
                autoFocus
                required
                className="input"
                value={nom}
                onChange={(e) => setNom(e.target.value)}
                placeholder="Ex. MICHEL"
              />
            </label>
          </div>

          <label className="field">
            <span className="field-label">Fonction</span>
            <input
              className="input"
              value={fonction}
              onChange={(e) => setFonction(e.target.value)}
              placeholder="Ex. Chargé de Site, Gestionnaire, Agent de maintenance…"
            />
          </label>

          <div className="grid-2">
            <label className="field">
              <span className="field-label">Téléphone</span>
              <input
                className="input tabular"
                value={telephone}
                onChange={(e) => setTelephone(e.target.value)}
                onBlur={() => setTelephone((v) => formatPhoneFr(v))}
                placeholder="06 12 34 56 78"
              />
            </label>
            <label className="field">
              <span className="field-label">E-mail</span>
              <input
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="prenom.nom@…"
              />
            </label>
          </div>

          {!fixedBatimentId && batiments.length > 0 && (
            <div className="field">
              <span className="field-label">Bâtiments rattachés</span>
              {linkedBatiments.length > 0 && (
                <div className="flex-row" style={{ flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
                  {linkedBatiments.map((b) => (
                    <span key={b.id} className="chip-removable">
                      {b.nom}
                      <button
                        type="button"
                        aria-label={`Retirer ${b.nom}`}
                        onClick={() =>
                          setSelectedBatimentIds((ids) => ids.filter((id) => id !== b.id))
                        }
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <SearchableCombobox<Batiment>
                items={availableBatiments}
                value={null}
                onChange={(b) => {
                  if (b) {
                    setSelectedBatimentIds((ids) => (ids.includes(b.id) ? ids : [...ids, b.id]));
                  }
                }}
                getKey={(b) => b.id}
                getLabel={(b) => b.nom}
                getSearchText={(b) => `${b.nom} ${b.commune_nom || ''} ${b.code_postal || ''}`}
                placeholder="Rattacher à un bâtiment (taper pour rechercher)…"
                emptyText="Aucun bâtiment disponible."
                allowClear={false}
                renderOption={(b) => (
                  <div className="combobox-option-top">
                    <span style={{ fontWeight: 600 }}>{b.nom}</span>
                    {b.commune_nom && <span className="text-muted text-sm">{b.commune_nom}</span>}
                  </div>
                )}
              />
            </div>
          )}
        </div>

        <div className="modal-foot" style={{ justifyContent: initialEntite && onDeleted ? 'space-between' : 'flex-end' }}>
          {initialEntite && onDeleted && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={saving}
              onClick={handleDelete}
            >
              <Trash2 size={14} /> Supprimer
            </button>
          )}
          <div className="flex-row">
            <button type="button" className="btn" onClick={onClose}>
              Annuler
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving || !nom.trim()}>
              {initialEntite ? 'Enregistrer' : 'Ajouter'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
