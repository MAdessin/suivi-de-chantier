import React, { useEffect, useMemo, useState } from 'react';
import { Mail, Pencil, Phone, Plus, Save, Trash2, UserPlus, X } from 'lucide-react';
import {
  createCommune,
  deleteBatiment,
  linkBatimentEntite,
  unlinkBatimentEntite,
  updateBatiment,
  updateCommune,
} from '../api/client';
import { formatPhoneFr, getMarcheCodeFromNom, phoneHref } from '../lib/domain';
import { ContactFormModal } from './ContactFormModal';
import { SearchableCombobox } from './SearchableCombobox';
import { useToast } from './ToastProvider';
import type { Batiment, Commune, Entite, Marche } from '../types';

interface BatimentDetailDrawerProps {
  batiment: Batiment;
  communes: Commune[];
  marches: Marche[];
  allEntites: Entite[];
  onClose: () => void;
  onUpdated: () => Promise<void> | void;
  onCommunesChanged: (communes: Commune[]) => void;
}

export function BatimentDetailDrawer({
  batiment,
  communes,
  marches,
  allEntites,
  onClose,
  onUpdated,
  onCommunesChanged,
}: BatimentDetailDrawerProps) {
  const { notify } = useToast();
  const [nom, setNom] = useState(batiment.nom);
  const [adresse, setAdresse] = useState(batiment.adresse || '');
  const [codePostal, setCodePostal] = useState(batiment.code_postal ? String(batiment.code_postal) : '');
  const [communeId, setCommuneId] = useState<number | null>(batiment.commune_id ?? null);
  const [saving, setSaving] = useState(false);

  const [newCityOpen, setNewCityOpen] = useState(false);
  const [newCityNom, setNewCityNom] = useState('');
  const [newCityMarcheId, setNewCityMarcheId] = useState('');
  const [savingCity, setSavingCity] = useState(false);

  const [contactModal, setContactModal] = useState<{
    open: boolean;
    editing: Entite | null;
    initialQuery: string;
  }>({ open: false, editing: null, initialQuery: '' });

  useEffect(() => {
    setNom(batiment.nom);
    setAdresse(batiment.adresse || '');
    setCodePostal(batiment.code_postal ? String(batiment.code_postal) : '');
    setCommuneId(batiment.commune_id ?? null);
    setNewCityOpen(false);
  }, [batiment]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !contactModal.open) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, contactModal.open]);

  const assignableMarches = useMemo(
    () => marches.filter((m) => getMarcheCodeFromNom(m.nom) !== null),
    [marches]
  );

  const selectedCommune = useMemo(
    () => communes.find((c) => c.id === communeId) || null,
    [communes, communeId]
  );

  const attachedIds = useMemo(
    () => new Set((batiment.entites || []).map((e) => e.id)),
    [batiment.entites]
  );

  const unattachedEntites = useMemo(
    () => allEntites.filter((e) => !attachedIds.has(e.id)),
    [allEntites, attachedIds]
  );

  const dirty =
    nom.trim() !== batiment.nom ||
    adresse.trim() !== (batiment.adresse || '').trim() ||
    codePostal.trim() !== (batiment.code_postal ? String(batiment.code_postal) : '') ||
    communeId !== (batiment.commune_id ?? null);

  const autoCode = getMarcheCodeFromNom(selectedCommune?.marche_nom);

  const handleSaveBatiment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nom.trim() || saving) return;
    setSaving(true);
    try {
      await updateBatiment(batiment.id, {
        nom: nom.trim(),
        adresse: adresse.trim(),
        code_postal: codePostal.trim() ? Number(codePostal.trim()) : null,
        commune_id: communeId,
      });
      await onUpdated();
      notify('Bâtiment enregistré');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Erreur mise à jour bâtiment', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBatiment = async () => {
    if (!confirm(`Supprimer le bâtiment "${batiment.nom}" ?`)) return;
    try {
      await deleteBatiment(batiment.id);
      await onUpdated();
      notify('Bâtiment supprimé', 'info');
      onClose();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Erreur suppression bâtiment', 'error');
    }
  };

  const handleCreateCity = async () => {
    if (!newCityNom.trim() || savingCity) return;
    setSavingCity(true);
    try {
      const created = await createCommune({
        nom: newCityNom.trim(),
        marche_id: newCityMarcheId ? Number(newCityMarcheId) : null,
      });
      const next = [...communes, created].sort((a, b) => a.nom.localeCompare(b.nom));
      onCommunesChanged(next);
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

  const handleAssignMarche = async (marcheIdStr: string) => {
    if (!selectedCommune || !marcheIdStr) return;
    try {
      const updated = await updateCommune(selectedCommune.id, { marche_id: Number(marcheIdStr) });
      onCommunesChanged(communes.map((c) => (c.id === updated.id ? updated : c)));
      await onUpdated();
      notify(`Marché affecté à ${updated.nom}`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Erreur mise à jour ville', 'error');
    }
  };

  const handleLinkExisting = async (entite: Entite | null) => {
    if (!entite) return;
    try {
      await linkBatimentEntite(batiment.id, entite.id);
      await onUpdated();
      notify(`${entite.nom_complet} rattaché au bâtiment`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Erreur rattachement interlocuteur', 'error');
    }
  };

  const handleUnlink = async (entite: Entite) => {
    try {
      await unlinkBatimentEntite(batiment.id, entite.id);
      await onUpdated();
      notify(`${entite.nom_complet} retiré du bâtiment`, 'info');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Erreur retrait interlocuteur', 'error');
    }
  };

  const headerCode = getMarcheCodeFromNom(batiment.marche_nom);

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div
        className="drawer-panel"
        style={{ width: 'min(780px, 100vw)' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`Fiche bâtiment ${batiment.nom}`}
      >
        <div className="drawer-head">
          <div>
            <div className="flex-row" style={{ marginBottom: 4, flexWrap: 'wrap' }}>
              {batiment.marche_nom ? (
                <span className={`badge ${headerCode === 'BC' ? 'blue' : headerCode === 'D' ? 'purple' : ''}`}>
                  {batiment.marche_nom}
                </span>
              ) : (
                <span className="badge amber">Sans marché</span>
              )}
              {batiment.commune_nom && <span className="badge">{batiment.commune_nom}</span>}
            </div>
            <h2 style={{ margin: 0, fontSize: 18 }}>{batiment.nom}</h2>
          </div>
          <div className="flex-row">
            <button type="button" className="btn btn-danger btn-sm" onClick={handleDeleteBatiment} aria-label="Supprimer le bâtiment">
              <Trash2 size={14} />
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Fermer">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="drawer-body">
          <form className="panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }} onSubmit={handleSaveBatiment}>
            <div className="flex-between">
              <span className="field-label">Informations du bâtiment</span>
              <button type="submit" className="btn btn-primary btn-sm" disabled={!dirty || saving || !nom.trim()}>
                <Save size={13} /> Enregistrer
              </button>
            </div>

            <label className="field">
              <span className="field-label">Nom *</span>
              <input className="input" required value={nom} onChange={(e) => setNom(e.target.value)} />
            </label>

            <div className="grid-2">
              <label className="field">
                <span className="field-label">Adresse</span>
                <input className="input" value={adresse} onChange={(e) => setAdresse(e.target.value)} />
              </label>
              <label className="field">
                <span className="field-label">Code postal</span>
                <input className="input tabular" type="number" value={codePostal} onChange={(e) => setCodePostal(e.target.value)} />
              </label>
            </div>

            <div className="field">
              <span className="field-label">Commune (détermine le BPU BC ou D)</span>
              <SearchableCombobox<Commune>
                items={communes}
                value={communeId}
                onChange={(c) => setCommuneId(c ? c.id : null)}
                getKey={(c) => c.id}
                getLabel={(c) => (c.marche_nom ? `${c.nom} (${c.marche_nom})` : c.nom)}
                getSearchText={(c) => `${c.nom} ${c.marche_nom || ''}`}
                placeholder="Rechercher une commune…"
                onCreateNew={(q) => {
                  setNewCityNom(q);
                  setNewCityMarcheId(assignableMarches[0] ? String(assignableMarches[0].id) : '');
                  setNewCityOpen(true);
                }}
                createNewLabel={(q) => (q ? `Ajouter la ville "${q}"` : 'Ajouter une nouvelle ville')}
                renderOption={(c) => {
                  const code = getMarcheCodeFromNom(c.marche_nom);
                  return (
                    <div className="combobox-option-top">
                      <span style={{ fontWeight: 600 }}>{c.nom}</span>
                      {code ? (
                        <span className={`badge ${code === 'BC' ? 'blue' : 'purple'}`}>{c.marche_nom}</span>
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
                    <span>BPU appliqué pour {selectedCommune.nom} :</span>
                    <span className={`badge ${autoCode === 'BC' ? 'blue' : 'purple'}`}>
                      {autoCode} · {selectedCommune.marche_nom}
                    </span>
                  </>
                ) : (
                  <div className="flex-between" style={{ width: '100%', gap: 8, flexWrap: 'wrap' }}>
                    <span className="text-sm" style={{ color: 'var(--tone-amber-fg)' }}>
                      Commune sans marché BPU :
                    </span>
                    <select
                      className="select"
                      style={{ width: 'auto', minHeight: 30, padding: '2px 8px' }}
                      value=""
                      onChange={(e) => handleAssignMarche(e.target.value)}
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
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNewCityOpen(false)}>
                    <X size={14} />
                  </button>
                </div>
                <div className="grid-2">
                  <input
                    className="input"
                    value={newCityNom}
                    onChange={(e) => setNewCityNom(e.target.value)}
                    placeholder="Nom de la ville *"
                  />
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
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={!newCityNom.trim() || savingCity}
                    onClick={handleCreateCity}
                  >
                    <Plus size={14} /> Ajouter la ville
                  </button>
                </div>
              </div>
            )}
          </form>

          <div className="panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="flex-between" style={{ flexWrap: 'wrap', gap: 8 }}>
              <span className="field-label">
                Interlocuteurs du bâtiment ({(batiment.entites || []).length})
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setContactModal({ open: true, editing: null, initialQuery: '' })}
              >
                <UserPlus size={13} /> Nouvel interlocuteur
              </button>
            </div>

            <div className="field">
              <SearchableCombobox<Entite>
                items={unattachedEntites}
                value={null}
                onChange={handleLinkExisting}
                getKey={(ent) => ent.id}
                getLabel={(ent) => ent.nom_complet}
                getSearchText={(ent) =>
                  `${ent.nom_complet} ${ent.fonction} ${formatPhoneFr(ent.telephone)} ${(ent.telephone || '').replace(/\s+/g, '')} ${ent.email}`
                }
                placeholder="Rattacher un contact existant (taper nom, fonction, tél)…"
                emptyText="Aucun autre contact à rattacher."
                allowClear={false}
                onCreateNew={(q) => setContactModal({ open: true, editing: null, initialQuery: q })}
                createNewLabel={(q) =>
                  q ? `Créer un nouvel interlocuteur "${q}"` : 'Créer un nouvel interlocuteur'
                }
                renderOption={(ent) => (
                  <div>
                    <div className="combobox-option-top">
                      <span style={{ fontWeight: 600 }}>{ent.nom_complet}</span>
                      {ent.fonction && <span className="badge">{ent.fonction}</span>}
                    </div>
                    {(ent.telephone || ent.email) && (
                      <div className="combobox-option-sub">
                        {[formatPhoneFr(ent.telephone), ent.email].filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </div>
                )}
              />
            </div>

            {!batiment.entites || batiment.entites.length === 0 ? (
              <div className="empty-state" style={{ padding: '14px 10px' }}>
                Aucun interlocuteur rattaché à ce bâtiment.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {batiment.entites.map((ent) => (
                  <div key={ent.id} className="contact-card-row">
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="flex-row" style={{ flexWrap: 'wrap', gap: 6 }}>
                        <strong>{ent.nom_complet}</strong>
                        {ent.fonction && <span className="badge">{ent.fonction}</span>}
                      </div>
                      <div className="flex-row text-sm" style={{ flexWrap: 'wrap', gap: 10, marginTop: 4 }}>
                        {ent.telephone && (
                          <a href={phoneHref(ent.telephone)} className="phone-link">
                            <Phone size={12} /> <span className="tabular">{formatPhoneFr(ent.telephone)}</span>
                          </a>
                        )}
                        {ent.email && (
                          <a href={`mailto:${ent.email}`} className="flex-row" style={{ gap: 4 }}>
                            <Mail size={12} /> <span>{ent.email}</span>
                          </a>
                        )}
                        {!ent.telephone && !ent.email && (
                          <span className="text-muted">Sans téléphone ni e-mail</span>
                        )}
                      </div>
                    </div>

                    <div className="flex-row" style={{ gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setContactModal({ open: true, editing: ent, initialQuery: '' })}
                        title="Modifier l'interlocuteur"
                      >
                        <Pencil size={13} /> Modifier
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleUnlink(ent)}
                        title="Retirer de ce bâtiment"
                        aria-label={`Retirer ${ent.nom_complet}`}
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <ContactFormModal
        open={contactModal.open}
        initialEntite={contactModal.editing}
        initialQuery={contactModal.initialQuery}
        fixedBatimentId={batiment.id}
        fixedBatimentNom={batiment.nom}
        onClose={() => setContactModal({ open: false, editing: null, initialQuery: '' })}
        onSaved={() => {
          onUpdated();
        }}
        onDeleted={async () => {
          await onUpdated();
        }}
      />
    </div>
  );
}
