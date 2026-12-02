import React, { useEffect, useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { createBatiment, createCommune, updateBatiment, updateCommune } from '../api/client';
import { getMarcheCodeFromNom } from '../lib/domain';
import { SearchableCombobox } from './SearchableCombobox';
import { useToast } from './ToastProvider';
import type { Batiment, Commune, Marche } from '../types';

interface BatimentFormModalProps {
  open: boolean;
  initialBatiment?: Batiment | null;
  initialNom?: string;
  communes: Commune[];
  marches: Marche[];
  onClose: () => void;
  onSaved: (batiment: Batiment) => void;
  onCommunesChanged?: (communes: Commune[]) => void;
}

export function BatimentFormModal({
  open,
  initialBatiment = null,
  initialNom = '',
  communes,
  marches,
  onClose,
  onSaved,
  onCommunesChanged,
}: BatimentFormModalProps) {
  const { notify } = useToast();
  const [nom, setNom] = useState('');
  const [adresse, setAdresse] = useState('');
  const [codePostal, setCodePostal] = useState('');
  const [communeId, setCommuneId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const [newCityOpen, setNewCityOpen] = useState(false);
  const [newCityNom, setNewCityNom] = useState('');
  const [newCityMarcheId, setNewCityMarcheId] = useState<string>('');
  const [savingCity, setSavingCity] = useState(false);
  const [assignMarcheId, setAssignMarcheId] = useState<string>('');

  const assignableMarches = useMemo(
    () => marches.filter((m) => getMarcheCodeFromNom(m.nom) !== null),
    [marches]
  );

  useEffect(() => {
    if (!open) return;
    if (initialBatiment) {
      setNom(initialBatiment.nom);
      setAdresse(initialBatiment.adresse || '');
      setCodePostal(initialBatiment.code_postal ? String(initialBatiment.code_postal) : '');
      setCommuneId(initialBatiment.commune_id ?? null);
    } else {
      setNom(initialNom);
      setAdresse('');
      setCodePostal('');
      setCommuneId(null);
    }
    setNewCityOpen(false);
    setNewCityNom('');
    setNewCityMarcheId(assignableMarches[0] ? String(assignableMarches[0].id) : '');
    setAssignMarcheId('');
  }, [open, initialBatiment, initialNom, assignableMarches]);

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

  const selectedCommune = useMemo(
    () => communes.find((c) => c.id === communeId) || null,
    [communes, communeId]
  );

  if (!open) return null;

  const autoCode = getMarcheCodeFromNom(selectedCommune?.marche_nom);

  const handleCreateCity = async () => {
    if (!newCityNom.trim() || savingCity) return;
    setSavingCity(true);
    try {
      const created = await createCommune({
        nom: newCityNom.trim(),
        marche_id: newCityMarcheId ? Number(newCityMarcheId) : null,
      });
      const next = [...communes, created].sort((a, b) => a.nom.localeCompare(b.nom));
      onCommunesChanged?.(next);
      setCommuneId(created.id);
      setNewCityOpen(false);
      setNewCityNom('');
      notify(`Ville "${created.nom}" ajoutée`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Erreur création ville', 'error');
    } finally {
      setSavingCity(false);
    }
  };

  const handleAssignCityMarche = async (marcheIdStr: string) => {
    setAssignMarcheId(marcheIdStr);
    if (!selectedCommune || !marcheIdStr) return;
    try {
      const updated = await updateCommune(selectedCommune.id, { marche_id: Number(marcheIdStr) });
      const next = communes.map((c) => (c.id === updated.id ? updated : c));
      onCommunesChanged?.(next);
      notify(`Marché affecté à ${updated.nom}`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Erreur mise à jour ville', 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nom.trim() || saving) return;
    setSaving(true);
    try {
      const payload = {
        nom: nom.trim(),
        adresse: adresse.trim(),
        code_postal: codePostal.trim() ? Number(codePostal.trim()) : null,
        commune_id: communeId,
      };
      const saved = initialBatiment
        ? await updateBatiment(initialBatiment.id, payload)
        : await createBatiment(payload);
      notify(initialBatiment ? 'Bâtiment mis à jour' : 'Bâtiment créé');
      onSaved(saved);
      onClose();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Erreur enregistrement bâtiment', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" style={{ zIndex: 110 }} onClick={onClose}>
      <form
        className="modal-box"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label={initialBatiment ? 'Modifier le bâtiment' : 'Nouveau bâtiment'}
      >
        <div className="modal-head">
          <h2>{initialBatiment ? 'Modifier le bâtiment' : 'Nouveau bâtiment'}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Fermer">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label className="field">
            <span className="field-label">Nom du bâtiment *</span>
            <input
              autoFocus
              required
              className="input"
              placeholder="Ex. Collège Jean-Jacques Gallay, PMS Bonneville…"
              value={nom}
              onChange={(e) => setNom(e.target.value)}
            />
          </label>

          <div className="field">
            <span className="field-label">Ville / Commune (détermine le BPU BC ou D)</span>
            <SearchableCombobox<Commune>
              items={communes}
              value={communeId}
              onChange={(c) => {
                setCommuneId(c ? c.id : null);
                setAssignMarcheId('');
              }}
              getKey={(c) => c.id}
              getLabel={(c) => (c.marche_nom ? `${c.nom} (${c.marche_nom})` : c.nom)}
              getSearchText={(c) => `${c.nom} ${c.marche_nom || ''}`}
              placeholder="Taper le nom de la ville…"
              emptyText="Aucune commune trouvée."
              onCreateNew={(q) => {
                setNewCityNom(q);
                setNewCityOpen(true);
              }}
              createNewLabel={(q) => (q ? `Ajouter la ville "${q}"` : 'Ajouter une nouvelle ville')}
              renderOption={(c) => {
                const code = getMarcheCodeFromNom(c.marche_nom);
                return (
                  <div className="combobox-option-top">
                    <span style={{ fontWeight: 600 }}>{c.nom}</span>
                    {code ? (
                      <span className={`badge ${code === 'BC' ? 'blue' : 'purple'}`}>
                        {c.marche_nom}
                      </span>
                    ) : (
                      <span className="badge amber">Sans marché</span>
                    )}
                  </div>
                );
              }}
            />
          </div>

          {selectedCommune && (
            <div className="bpu-auto-pill">
              {autoCode ? (
                <>
                  <span>BPU automatique pour {selectedCommune.nom} :</span>
                  <span className={`badge ${autoCode === 'BC' ? 'blue' : 'purple'}`}>
                    {autoCode} · {selectedCommune.marche_nom}
                  </span>
                </>
              ) : (
                <div className="flex-between" style={{ width: '100%', gap: 8, flexWrap: 'wrap' }}>
                  <span className="text-sm" style={{ color: 'var(--tone-amber-fg)' }}>
                    La commune <strong>{selectedCommune.nom}</strong> n’a pas encore de marché BPU :
                  </span>
                  <select
                    className="select"
                    style={{ width: 'auto', minHeight: 30, padding: '2px 8px' }}
                    value={assignMarcheId}
                    onChange={(e) => handleAssignCityMarche(e.target.value)}
                  >
                    <option value="">— Affecter BC ou D —</option>
                    {assignableMarches.map((m) => (
                      <option key={m.id} value={m.id}>{m.nom}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {newCityOpen && (
            <div className="panel" style={{ padding: 10, background: 'var(--z10)' }}>
              <div className="flex-between" style={{ marginBottom: 8 }}>
                <strong className="text-sm">Nouvelle commune</strong>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setNewCityOpen(false)}
                >
                  <X size={14} />
                </button>
              </div>
              <div className="grid-2">
                <label className="field">
                  <span className="field-label">Nom de la ville *</span>
                  <input
                    className="input"
                    value={newCityNom}
                    onChange={(e) => setNewCityNom(e.target.value)}
                    placeholder="Ex. Annemasse"
                  />
                </label>
                <label className="field">
                  <span className="field-label">Marché BPU</span>
                  <select
                    className="select"
                    value={newCityMarcheId}
                    onChange={(e) => setNewCityMarcheId(e.target.value)}
                  >
                    <option value="">— Aucun —</option>
                    {assignableMarches.map((m) => (
                      <option key={m.id} value={m.id}>{m.nom}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!newCityNom.trim() || savingCity}
                  onClick={handleCreateCity}
                >
                  <Plus size={14} /> Enregistrer la ville
                </button>
              </div>
            </div>
          )}

          <div className="grid-2">
            <label className="field">
              <span className="field-label">Adresse</span>
              <input
                className="input"
                placeholder="Rue, avenue…"
                value={adresse}
                onChange={(e) => setAdresse(e.target.value)}
              />
            </label>
            <label className="field">
              <span className="field-label">Code postal</span>
              <input
                className="input tabular"
                type="number"
                placeholder="74…"
                value={codePostal}
                onChange={(e) => setCodePostal(e.target.value)}
              />
            </label>
          </div>
        </div>

        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving || !nom.trim()}>
            {initialBatiment ? 'Enregistrer' : 'Ajouter le bâtiment'}
          </button>
        </div>
      </form>
    </div>
  );
}
