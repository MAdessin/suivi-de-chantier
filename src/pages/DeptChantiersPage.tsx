import React, { useEffect, useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import {
  createDeptChantier,
  formatDateFr,
  formatEuro,
  listBatiments,
  listCommunes,
  listDeptChantiers,
  listMarches,
} from '../api/client';
import { BatimentFormModal } from '../components/BatimentFormModal';
import { DeptDevisEditor } from '../components/DeptDevisEditor';
import { SearchableCombobox } from '../components/SearchableCombobox';
import { useToast } from '../components/ToastProvider';
import { getMarcheCodeFromNom } from '../lib/domain';
import type { AppConfig, Batiment, Chantier, Commune, DeptChantier, Marche } from '../types';

interface DeptChantiersPageProps {
  config: AppConfig;
  chantiers: Chantier[];
  initialSelectedId?: number | null;
  onClearInitialSelected?: () => void;
  onNavigateChantier: (chantierId: number) => void;
  onRefreshCounts: () => void;
}

const STATUT_TONE: Record<string, string> = {
  Devis: 'amber',
  Accepté: 'blue',
  Facturé: 'green',
  Annulé: 'red',
  Archivé: 'muted',
};

export function DeptChantiersPage({
  config,
  chantiers,
  initialSelectedId = null,
  onClearInitialSelected,
  onNavigateChantier,
  onRefreshCounts,
}: DeptChantiersPageProps) {
  const { notify } = useToast();
  const [dossiers, setDossiers] = useState<DeptChantier[]>([]);
  const [marches, setMarches] = useState<Marche[]>([]);
  const [communes, setCommunes] = useState<Commune[]>([]);
  const [batiments, setBatiments] = useState<Batiment[]>([]);
  const [statut, setStatut] = useState('Tous');
  const [marcheId, setMarcheId] = useState('Tous');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ nom: '', batiment_id: '', statut: 'Devis', teinte: '' });
  const [batModal, setBatModal] = useState<{ open: boolean; initialNom: string }>({
    open: false,
    initialNom: '',
  });

  const load = async () => {
    setDossiers(await listDeptChantiers({ statut, marche_id: marcheId, q: query }));
  };

  useEffect(() => {
    Promise.all([listMarches(), listBatiments(), listCommunes()]).then(([m, b, c]) => {
      setMarches(m);
      setBatiments(b);
      setCommunes(c);
    });
  }, []);

  useEffect(() => {
    load();
  }, [statut, marcheId, query]);

  useEffect(() => {
    if (initialSelectedId) {
      setSelectedId(initialSelectedId);
      onClearInitialSelected?.();
    }
  }, [initialSelectedId]);

  const selectedFormBatiment = useMemo(
    () => batiments.find((b) => String(b.id) === String(form.batiment_id)) || null,
    [batiments, form.batiment_id]
  );

  const formAutoMarche = getMarcheCodeFromNom(selectedFormBatiment?.marche_nom);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nom.trim()) return;
    const created = await createDeptChantier({
      ...form,
      batiment_id: form.batiment_id ? Number(form.batiment_id) : null,
    });
    setCreating(false);
    setForm({ nom: '', batiment_id: '', statut: 'Devis', teinte: '' });
    await load();
    onRefreshCounts();
    setSelectedId(created.id);
    notify('Dossier Département créé');
  };

  const handleBatimentSaved = (saved: Batiment) => {
    setBatiments((prev) => {
      const exists = prev.some((b) => b.id === saved.id);
      const next = exists ? prev.map((b) => (b.id === saved.id ? saved : b)) : [...prev, saved];
      return next.sort((a, b) => a.nom.localeCompare(b.nom));
    });
  };

  const totalMa = dossiers.reduce((acc, d) => acc + (d.totaux.vente_ma || 0), 0);
  const totalRoguet = dossiers.reduce((acc, d) => acc + (d.totaux.vente_roguet || 0), 0);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Département — Dossiers &amp; Devis BPU</h1>
          <p className="page-subtitle">
            Marchés BC Genevois-Est &amp; D Arve · Chiffrage BPU temps réel MA / Roguet
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
          <Plus size={16} /> Nouveau dossier Dépt
        </button>
      </div>

      <div className="filters-bar">
        <input
          className="input search-input"
          placeholder="Rechercher dossier, collège, commune…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select className="select" value={marcheId} onChange={(e) => setMarcheId(e.target.value)}>
          <option value="Tous">Tous marchés</option>
          {marches.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
        </select>
        <select className="select" value={statut} onChange={(e) => setStatut(e.target.value)}>
          <option value="Tous">Tous statuts</option>
          {config.statutsDept.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <span className="text-muted text-sm tabular">
          {dossiers.length} dossier(s) · MA {formatEuro(totalMa)} · Roguet {formatEuro(totalRoguet)}
        </span>
      </div>

      <div className="panel desktop-table">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Dossier</th>
                <th>Bâtiment / Commune</th>
                <th>Marché</th>
                <th>Statut</th>
                <th>Lignes</th>
                <th style={{ textAlign: 'right' }}>Vente MA</th>
                <th style={{ textAlign: 'right' }}>Vente Roguet</th>
                <th style={{ textAlign: 'right' }}>Marge Roguet</th>
                <th>Facturé le</th>
              </tr>
            </thead>
            <tbody>
              {dossiers.length === 0 ? (
                <tr><td colSpan={9} className="empty-state">Aucun dossier Département.</td></tr>
              ) : (
                dossiers.map((d) => (
                  <tr key={d.id} className="clickable" onClick={() => setSelectedId(d.id)}>
                    <td style={{ fontWeight: 600 }}>
                      <div>{d.nom}</div>
                      {d.chantier_id && (
                        <span className="num-badge" style={{ marginTop: 3 }}>
                          {d.chantier_numero || `#${d.chantier_id}`}
                        </span>
                      )}
                    </td>
                    <td>
                      <div>{d.batiment_nom || '—'}</div>
                      {d.commune_nom && <div className="text-muted text-sm">{d.commune_nom}</div>}
                    </td>
                    <td>{d.marche_nom ? <span className="badge blue">{d.marche_nom}</span> : '—'}</td>
                    <td><span className={`badge ${STATUT_TONE[d.statut] || 'neutral'}`}>{d.statut}</span></td>
                    <td className="tabular text-muted">{d.nb_lignes || 0}</td>
                    <td style={{ textAlign: 'right' }} className="tabular">{formatEuro(d.totaux.vente_ma)}</td>
                    <td style={{ textAlign: 'right' }} className="tabular"><strong>{formatEuro(d.totaux.vente_roguet)}</strong></td>
                    <td style={{ textAlign: 'right' }} className="tabular">{formatEuro(d.totaux.marge_roguet)}</td>
                    <td className="tabular text-sm">{formatDateFr(d.date_facturation)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mobile-cards">
        {dossiers.length === 0 ? (
          <div className="panel"><div className="empty-state">Aucun dossier Département.</div></div>
        ) : (
          dossiers.map((d) => (
            <div key={d.id} className="panel mobile-card" onClick={() => setSelectedId(d.id)}>
              <div className="flex-between">
                <span className={`badge ${STATUT_TONE[d.statut] || 'neutral'}`}>{d.statut}</span>
                <strong className="tabular">{formatEuro(d.totaux.vente_roguet)}</strong>
              </div>
              <div style={{ fontWeight: 700 }}>{d.nom}</div>
              <div className="text-muted text-sm">{d.batiment_nom || '—'} {d.commune_nom ? `· ${d.commune_nom}` : ''}</div>
              <div className="flex-between text-sm text-muted tabular">
                <span>MA : {formatEuro(d.totaux.vente_ma)}</span>
                <span>Marge : {formatEuro(d.totaux.marge_roguet)}</span>
              </div>
            </div>
          ))
        )}
      </div>

      {creating && (
        <div className="modal-backdrop" onClick={() => setCreating(false)}>
          <form className="modal-box" onClick={(e) => e.stopPropagation()} onSubmit={handleCreate}>
            <div className="modal-head">
              <h2>Nouveau dossier Département</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCreating(false)}><X size={18} /></button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label className="field">
                <span className="field-label">Intitulé du dossier *</span>
                <input
                  autoFocus
                  className="input"
                  required
                  value={form.nom}
                  onChange={(e) => setForm({ ...form, nom: e.target.value })}
                  placeholder="Ex. Remplacement ferme-porte RDC, vitrage classe 104…"
                />
              </label>

              <div className="field">
                <span className="field-label">Bâtiment (taper pour rechercher ou ajouter)</span>
                <SearchableCombobox<Batiment>
                  items={batiments}
                  value={form.batiment_id ? Number(form.batiment_id) : null}
                  onChange={(b) => setForm({ ...form, batiment_id: b ? String(b.id) : '' })}
                  getKey={(b) => b.id}
                  getLabel={(b) => (b.commune_nom ? `${b.nom} (${b.commune_nom})` : b.nom)}
                  getSearchText={(b) =>
                    `${b.nom} ${b.commune_nom || ''} ${b.code_postal || ''} ${b.adresse || ''} ${b.marche_nom || ''}`
                  }
                  placeholder="Rechercher un collège, PMS, commune…"
                  emptyText="Aucun bâtiment trouvé."
                  onCreateNew={(q) => setBatModal({ open: true, initialNom: q })}
                  createNewLabel={(q) => (q ? `Ajouter le bâtiment "${q}"` : 'Ajouter un nouveau bâtiment')}
                  renderOption={(b) => {
                    const code = getMarcheCodeFromNom(b.marche_nom);
                    return (
                      <div>
                        <div className="combobox-option-top">
                          <span style={{ fontWeight: 600 }}>{b.nom}</span>
                          {code ? (
                            <span className={`badge ${code === 'BC' ? 'blue' : 'purple'}`}>{code}</span>
                          ) : (
                            <span className="badge amber">Sans marché</span>
                          )}
                        </div>
                        <div className="combobox-option-sub">
                          {[b.commune_nom, b.code_postal, b.marche_nom].filter(Boolean).join(' · ') || 'Commune non renseignée'}
                        </div>
                      </div>
                    );
                  }}
                />
              </div>

              {selectedFormBatiment && (
                <div className="bpu-auto-pill">
                  <span>Ville : <strong>{selectedFormBatiment.commune_nom || 'Non définie'}</strong></span>
                  {formAutoMarche ? (
                    <span className={`badge ${formAutoMarche === 'BC' ? 'blue' : 'purple'}`}>
                      BPU auto : {formAutoMarche} ({selectedFormBatiment.marche_nom})
                    </span>
                  ) : (
                    <span className="badge amber">Marché BPU non défini pour cette ville</span>
                  )}
                </div>
              )}

              <div className="grid-2">
                <label className="field">
                  <span className="field-label">Statut</span>
                  <select className="select" value={form.statut} onChange={(e) => setForm({ ...form, statut: e.target.value })}>
                    {config.statutsDept.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">Teinte</span>
                  <input className="input" value={form.teinte} onChange={(e) => setForm({ ...form, teinte: e.target.value })} />
                </label>
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setCreating(false)}>Annuler</button>
              <button type="submit" className="btn btn-primary">Créer et chiffrer</button>
            </div>
          </form>
        </div>
      )}

      <BatimentFormModal
        open={batModal.open}
        initialNom={batModal.initialNom}
        communes={communes}
        marches={marches}
        onClose={() => setBatModal({ open: false, initialNom: '' })}
        onCommunesChanged={setCommunes}
        onSaved={(saved) => {
          handleBatimentSaved(saved);
          setForm((prev) => ({ ...prev, batiment_id: String(saved.id) }));
        }}
      />

      {selectedId !== null && (
        <DeptDevisEditor
          chantierId={selectedId}
          config={config}
          batiments={batiments}
          communes={communes}
          marches={marches}
          chantiers={chantiers}
          onClose={() => setSelectedId(null)}
          onNavigateChantier={(chId) => {
            setSelectedId(null);
            onNavigateChantier(chId);
          }}
          onBatimentSaved={handleBatimentSaved}
          onCommunesChanged={setCommunes}
          onUpdated={() => {
            load();
            onRefreshCounts();
          }}
        />
      )}
    </div>
  );
}
