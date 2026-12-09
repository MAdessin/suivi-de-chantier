import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Plus, Trash2, Users, X } from 'lucide-react';
import {
  addEquipeMember,
  createPlanning,
  deletePlanning,
  updatePlanning,
} from '../api/client';
import type { Chantier, PlanningItem } from '../types';
import { EquipeManagerList } from './EquipeManagerList';
import { useToast } from './ToastProvider';

interface TerrainPlanningModalProps {
  open: boolean;
  item: PlanningItem | null;
  defaultPoste?: 'Fabrication' | 'Pose';
  defaultChantierId?: number | null;
  defaultDateDebut?: string;
  defaultDateFin?: string;
  extraChantier?: { id: number; numero?: string | null; designation: string } | null;
  chantiers: Chantier[];
  equipe: string[];
  onClose: () => void;
  onSaved: () => Promise<void> | void;
  onEquipeChange: (nextEquipe: string[], planningChanged?: boolean) => void;
  onNavigateChantier?: (chantierId: number) => void;
}

export function TerrainPlanningModal({
  open,
  item,
  defaultPoste = 'Pose',
  defaultChantierId = null,
  defaultDateDebut = '',
  defaultDateFin = '',
  extraChantier = null,
  chantiers,
  equipe,
  onClose,
  onSaved,
  onEquipeChange,
  onNavigateChantier,
}: TerrainPlanningModalProps) {
  const { notify } = useToast();
  const isEditing = Boolean(item);

  const [chantierId, setChantierId] = useState('');
  const [nom, setNom] = useState('');
  const [poste, setPoste] = useState<'Fabrication' | 'Pose'>(defaultPoste);
  const [dateDebut, setDateDebut] = useState('');
  const [dateFin, setDateFin] = useState('');
  const [selectedEquipe, setSelectedEquipe] = useState<string[]>([]);
  const [prevenu, setPrevenu] = useState(false);
  const [commentaire, setCommentaire] = useState('');
  const [quickPerson, setQuickPerson] = useState('');
  const [showEquipeManager, setShowEquipeManager] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (item) {
      setChantierId(item.chantier_id ? String(item.chantier_id) : '');
      setNom(item.nom || '');
      setPoste(item.poste === 'Fabrication' ? 'Fabrication' : 'Pose');
      setDateDebut(item.date_debut || '');
      setDateFin(item.date_fin || item.date_debut || '');
      setSelectedEquipe(Array.isArray(item.equipe) ? item.equipe : []);
      setPrevenu(Boolean(item.prevenu));
      setCommentaire(item.commentaire || '');
    } else {
      setChantierId(defaultChantierId ? String(defaultChantierId) : '');
      setNom('');
      setPoste(defaultPoste);
      setDateDebut(defaultDateDebut);
      setDateFin(defaultDateFin || defaultDateDebut);
      setSelectedEquipe([]);
      setPrevenu(false);
      setCommentaire('');
    }
    setQuickPerson('');
    setShowEquipeManager(false);
    setSaving(false);
  }, [open, item, defaultPoste, defaultChantierId, defaultDateDebut, defaultDateFin]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const chantierOptions = useMemo(() => {
    const map = new Map<number, { id: number; numero: string; designation: string }>();
    for (const c of chantiers) {
      map.set(c.id, { id: c.id, numero: c.numero, designation: c.designation });
    }
    if (extraChantier && !map.has(extraChantier.id)) {
      map.set(extraChantier.id, {
        id: extraChantier.id,
        numero: extraChantier.numero || '',
        designation: extraChantier.designation,
      });
    }
    if (item?.chantier_id && !map.has(item.chantier_id)) {
      map.set(item.chantier_id, {
        id: item.chantier_id,
        numero: item.chantier_numero || '',
        designation: item.chantier_designation || `Chantier #${item.chantier_id}`,
      });
    }
    return Array.from(map.values());
  }, [chantiers, extraChantier, item]);

  const extraSelectedMembers = useMemo(
    () => selectedEquipe.filter((m) => !equipe.includes(m)),
    [selectedEquipe, equipe]
  );

  if (!open) return null;

  const toggleMember = (member: string) => {
    setSelectedEquipe((prev) =>
      prev.includes(member) ? prev.filter((x) => x !== member) : [...prev, member]
    );
  };

  const handleQuickAddPerson = async () => {
    const clean = quickPerson.trim();
    if (!clean || saving) return;
    setSaving(true);
    try {
      const nextEquipe = await addEquipeMember(equipe, clean);
      setQuickPerson('');
      setSelectedEquipe((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
      onEquipeChange(nextEquipe, false);
      notify(`« ${clean} » ajouté(e) et sélectionné(e)`);
    } catch (err: any) {
      notify(err?.message || "Impossible d'ajouter cette personne", 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const nextChantierId = chantierId ? Number(chantierId) : null;
      const cleanDateDebut = dateDebut || null;
      const cleanDateFin = dateFin || dateDebut || null;

      let resolvedNom = nom.trim();
      if (!resolvedNom && nextChantierId) {
        const found = chantierOptions.find((c) => c.id === nextChantierId);
        if (found) {
          resolvedNom = found.numero ? `${found.numero} - ${found.designation}` : found.designation;
        }
      }

      if (item) {
        await updatePlanning(item.id, {
          chantier_id: nextChantierId,
          nom: resolvedNom || 'Intervention',
          poste,
          date_debut: cleanDateDebut,
          date_fin: cleanDateFin,
          equipe: selectedEquipe,
          prevenu,
          commentaire,
        });
        await onSaved();
        onClose();
        notify('Créneau mis à jour');
      } else {
        await createPlanning({
          chantier_id: nextChantierId,
          nom: resolvedNom,
          poste,
          date_debut: cleanDateDebut,
          date_fin: cleanDateFin,
          equipe: selectedEquipe,
          prevenu,
          commentaire,
        });
        await onSaved();
        onClose();
        notify('Créneau planifié');
      }
    } catch (err: any) {
      notify(err?.message || "Impossible d'enregistrer le créneau", 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!item || saving) return;
    if (!confirm('Supprimer ce créneau ?')) return;
    setSaving(true);
    try {
      await deletePlanning(item.id);
      await onSaved();
      onClose();
      notify('Créneau supprimé', 'info');
    } catch (err: any) {
      notify(err?.message || 'Impossible de supprimer le créneau', 'error');
    } finally {
      setSaving(false);
    }
  };

  const numericChantierId = chantierId ? Number(chantierId) : null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className="modal-box"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        role="dialog"
        aria-label={isEditing ? 'Modifier le créneau Fab/Pose' : 'Planifier un créneau Fab/Pose'}
      >
        <div className="modal-head">
          <h2>{isEditing ? 'Modifier le créneau Fab / Pose' : 'Planifier un créneau Fab / Pose'}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Fermer">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="flex-between" style={{ gap: 10, flexWrap: 'wrap' }}>
            <div className="field" style={{ flex: 1, minWidth: 200 }}>
              <span className="field-label">Poste</span>
              <div className="tabs">
                <button
                  type="button"
                  className={`tab-btn ${poste === 'Fabrication' ? 'active' : ''}`}
                  onClick={() => setPoste('Fabrication')}
                >
                  Fabrication
                </button>
                <button
                  type="button"
                  className={`tab-btn ${poste === 'Pose' ? 'active' : ''}`}
                  onClick={() => setPoste('Pose')}
                >
                  Pose
                </button>
              </div>
            </div>

            {numericChantierId && onNavigateChantier && (
              <button
                type="button"
                className="btn btn-sm"
                style={{ alignSelf: 'flex-end' }}
                onClick={() => {
                  onClose();
                  onNavigateChantier(numericChantierId);
                }}
              >
                <ExternalLink size={13} /> Ouvrir le chantier
              </button>
            )}
          </div>

          <label className="field">
            <span className="field-label">Chantier lié</span>
            <select
              className="select"
              value={chantierId}
              onChange={(e) => setChantierId(e.target.value)}
            >
              <option value="">— Libre (sans chantier) —</option>
              {chantierOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.numero ? `${c.numero} · ` : ''}
                  {c.designation}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="field-label">Intitulé (auto si chantier sélectionné)</span>
            <input
              className="input"
              placeholder="Ex. B4226 - Pose menuiseries"
              value={nom}
              onChange={(e) => setNom(e.target.value)}
            />
          </label>

          <div className="grid-2">
            <label className="field">
              <span className="field-label">Date début</span>
              <input
                className="input"
                type="date"
                value={dateDebut}
                onChange={(e) => {
                  const next = e.target.value;
                  setDateDebut(next);
                  if (next && (!dateFin || dateFin < next)) {
                    setDateFin(next);
                  }
                }}
              />
            </label>
            <label className="field">
              <span className="field-label">Date fin</span>
              <input
                className="input"
                type="date"
                value={dateFin}
                onChange={(e) => setDateFin(e.target.value)}
              />
            </label>
          </div>

          <div className="field">
            <div className="flex-between" style={{ gap: 8, marginBottom: 4 }}>
              <span className="field-label">
                Équipe ({selectedEquipe.length} sélectionné{selectedEquipe.length > 1 ? 's' : ''})
              </span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setShowEquipeManager((v) => !v)}
              >
                <Users size={13} /> {showEquipeManager ? 'Masquer gestion équipe' : 'Gérer l’équipe'}
              </button>
            </div>

            <div className="equipe-picker-grid">
              {equipe.map((member) => {
                const checked = selectedEquipe.includes(member);
                return (
                  <label
                    key={member}
                    className={`equipe-chip ${checked ? 'is-selected' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleMember(member)}
                    />
                    <span>{member}</span>
                  </label>
                );
              })}
              {extraSelectedMembers.map((member) => (
                <label
                  key={`extra-${member}`}
                  className="equipe-chip is-selected is-orphan"
                  title="Personne absente de la liste d'équipe actuelle — cliquer pour retirer"
                >
                  <input
                    type="checkbox"
                    checked
                    onChange={() => toggleMember(member)}
                  />
                  <span>{member} (hors liste)</span>
                </label>
              ))}
            </div>

            <div className="equipe-inline-add" style={{ marginTop: 8 }}>
              <input
                className="input"
                placeholder="+ Ajouter une personne à l'équipe…"
                value={quickPerson}
                disabled={saving}
                onChange={(e) => setQuickPerson(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.stopPropagation();
                    handleQuickAddPerson();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    setQuickPerson('');
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-sm"
                disabled={saving || !quickPerson.trim()}
                onClick={handleQuickAddPerson}
              >
                <Plus size={14} /> Ajouter
              </button>
            </div>

            {showEquipeManager && (
              <div className="panel" style={{ padding: 10, marginTop: 8 }}>
                <EquipeManagerList
                  compact
                  equipe={equipe}
                  onEquipeChange={onEquipeChange}
                  onMemberAdded={(added) =>
                    setSelectedEquipe((prev) => (prev.includes(added) ? prev : [...prev, added]))
                  }
                  onMemberRenamed={(oldName, newName) =>
                    setSelectedEquipe((prev) =>
                      prev.map((m) => (m === oldName ? newName : m))
                    )
                  }
                  onMemberDeleted={(deletedName, removedFromPlanning) => {
                    if (removedFromPlanning) {
                      setSelectedEquipe((prev) => prev.filter((m) => m !== deletedName));
                    }
                  }}
                />
              </div>
            )}
          </div>

          <label className="flex-row text-sm" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={prevenu}
              onChange={(e) => setPrevenu(e.target.checked)}
            />
            Équipe prévenue
          </label>

          <label className="field">
            <span className="field-label">Commentaire / Notes</span>
            <textarea
              className="textarea"
              rows={2}
              placeholder="Précisions atelier, matériel, accès chantier…"
              value={commentaire}
              onChange={(e) => setCommentaire(e.target.value)}
            />
          </label>
        </div>

        <div className="modal-foot">
          {isEditing && (
            <button
              type="button"
              className="btn btn-danger"
              style={{ marginRight: 'auto' }}
              disabled={saving}
              onClick={handleDelete}
            >
              <Trash2 size={14} /> Supprimer
            </button>
          )}
          <button type="button" className="btn" disabled={saving} onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </div>
      </form>
    </div>
  );
}
