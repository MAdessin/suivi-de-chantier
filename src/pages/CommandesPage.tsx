import React, { useEffect, useRef, useState } from 'react';
import { CalendarCheck2, FileText, Pencil, Plus, Trash2, Truck, Upload, X } from 'lucide-react';
import {
  createCommande,
  deleteCommande,
  listCommandes,
  saveCommandeFromBon,
  updateCommande,
} from '../api/client';
import { CommandeDetailDrawer } from '../components/CommandeDetailDrawer';
import { FournisseursManagerList } from '../components/FournisseursManagerList';
import { FournisseursManagerModal } from '../components/FournisseursManagerModal';
import { MODES_COMMANDE, normalizeCommandeMode } from '../lib/domain';
import type { NavTab } from '../components/Layout';
import { useToast } from '../components/ToastProvider';
import type { AppConfig, Chantier, Commande } from '../types';

interface CommandesPageProps {
  config: AppConfig;
  chantiers: Chantier[];
  onOpenNewBon: () => void;
  onEditBon: (cmd: Commande) => void;
  onNavigate?: (tab: NavTab, targetId?: number) => void;
  onRefreshCounts: () => void;
  onFournisseursChange: (nextFournisseurs: string[], commandesChanged?: boolean) => void;
}

export function CommandesPage({
  config,
  chantiers,
  onOpenNewBon,
  onEditBon,
  onNavigate,
  onRefreshCounts,
  onFournisseursChange,
}: CommandesPageProps) {
  const { notify } = useToast();
  const defaultFournisseur = () =>
    config.fournisseurs.includes('Installux') ? 'Installux' : config.fournisseurs[0] || '';
  const [commandes, setCommandes] = useState<Commande[]>([]);
  const [dest, setDest] = useState('Toutes');
  const [fournisseur, setFournisseur] = useState('Tous');
  const [statut, setStatut] = useState('Tous');
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [fournisseursModalOpen, setFournisseursModalOpen] = useState(false);
  const [showQuickFournisseursManager, setShowQuickFournisseursManager] = useState(false);
  const [selectedCommande, setSelectedCommande] = useState<Commande | null>(null);
  const [form, setForm] = useState({
    chantier_id: '',
    article: '',
    fournisseur: defaultFournisseur(),
    destination: 'Fab',
    date_livraison: '',
    statut_livraison: 'En attente',
  });
  const jsonUploadRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    setCommandes(
      await listCommandes({
        destination: dest,
        fournisseur,
        statut_livraison: statut,
        q: query,
      })
    );
  };

  useEffect(() => {
    load();
  }, [dest, fournisseur, statut, query]);

  useEffect(() => {
    if (fournisseur !== 'Tous' && !config.fournisseurs.includes(fournisseur)) {
      setFournisseur('Tous');
    }
  }, [config.fournisseurs, fournisseur]);

  const closeCreatingModal = () => {
    setCreating(false);
    setShowQuickFournisseursManager(false);
  };

  const openCreatingModal = () => {
    setShowQuickFournisseursManager(false);
    setForm((prev) => ({
      ...prev,
      fournisseur:
        prev.fournisseur && config.fournisseurs.includes(prev.fournisseur)
          ? prev.fournisseur
          : defaultFournisseur(),
    }));
    setCreating(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.article.trim()) return;
    await createCommande({
      ...form,
      chantier_id: form.chantier_id ? Number(form.chantier_id) : null,
      date_livraison: form.date_livraison || null,
    });
    closeCreatingModal();
    setForm({
      chantier_id: '',
      article: '',
      fournisseur: defaultFournisseur(),
      destination: 'Fab',
      date_livraison: '',
      statut_livraison: 'En attente',
    });
    await load();
    onRefreshCounts();
    notify('Commande enregistrée');
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const bon = JSON.parse(await file.text());
      await saveCommandeFromBon({ bon, chantier_id: null, destination: 'Fab' });
      await load();
      onRefreshCounts();
      notify('Bon JSON importé');
    } catch (err: any) {
      notify(`Import impossible : ${err.message}`, 'error');
    } finally {
      e.target.value = '';
    }
  };

  const updateStatut = async (id: number, statut_livraison: string) => {
    await updateCommande(id, { statut_livraison });
    await load();
    onRefreshCounts();
  };

  const removeCmd = async (id: number) => {
    if (!confirm('Supprimer cette commande ?')) return;
    await deleteCommande(id);
    await load();
    onRefreshCounts();
    notify('Commande supprimée', 'info');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Commandes fournisseurs</h1>
          <p className="page-subtitle">
            Suivi Fab / Pose, règle Installux (« Départ ») et liaison directe aux bons de commande
          </p>
        </div>
        <div className="header-actions">
          {onNavigate && (
            <button type="button" className="btn" onClick={() => onNavigate('chronologie')}>
              <CalendarCheck2 size={15} /> Chronologie
            </button>
          )}
          <input ref={jsonUploadRef} type="file" accept=".json,application/json" hidden onChange={handleImportJsonFile} />
          <button type="button" className="btn" onClick={() => jsonUploadRef.current?.click()}>
            <Upload size={15} /> Importer .json
          </button>
          <button type="button" className="btn" onClick={openCreatingModal}>
            <Plus size={15} /> Commande rapide
          </button>
          <button type="button" className="btn btn-primary" onClick={onOpenNewBon}>
            <FileText size={15} /> Nouveau bon
          </button>
        </div>
      </div>

      <div className="filters-bar">
        <input
          className="input search-input"
          placeholder="Rechercher article, chantier, fournisseur…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select className="select" value={dest} onChange={(e) => setDest(e.target.value)}>
          <option value="Toutes">Fab + Pose</option>
          {config.destinationsCommande.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <select className="select" value={fournisseur} onChange={(e) => setFournisseur(e.target.value)}>
          <option value="Tous">Tous fournisseurs</option>
          {config.fournisseurs.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setFournisseursModalOpen(true)}
          title="Ajouter, renommer ou supprimer des fournisseurs"
        >
          <Truck size={14} /> Fournisseurs ({config.fournisseurs.length})
        </button>
        <select className="select" value={statut} onChange={(e) => setStatut(e.target.value)}>
          <option value="Tous">Tous statuts</option>
          {config.statutsLivraison.map((s) => (
            <option key={s} value={s}>
              {s === 'En attente'
                ? 'En attente / À venir'
                : s === 'Livré'
                  ? 'Livré / Départ effectué'
                  : s}
            </option>
          ))}
        </select>
      </div>

      <div className="panel desktop-table">
        <div className="table-wrap">
          <table className="data-table compact">
            <thead>
              <tr>
                <th>Chantier</th>
                <th>Article</th>
                <th>Fournisseur</th>
                <th>Pour</th>
                <th>Date / État</th>
                <th>Statut</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {commandes.length === 0 ? (
                <tr>
                  <td colSpan={7} className="empty-state">Aucune commande correspondante.</td>
                </tr>
              ) : (
                commandes.map((c) => (
                  <tr key={c.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {c.chantier_numero && <span className="num-badge" style={{ marginRight: 6 }}>{c.chantier_numero}</span>}
                      <span className="text-muted text-sm truncate-inline" style={{ maxWidth: 125 }} title={c.chantier_designation || ''}>
                        {c.chantier_designation || '—'}
                      </span>
                    </td>
                    <td style={{ fontWeight: 600, maxWidth: 170 }}>{c.article}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{c.meta.fournisseur || '—'}</td>
                    <td>
                      <span className={`badge ${c.destination === 'Fab' ? 'blue' : c.destination === 'Pose' ? 'red' : 'green'}`}>
                        {c.destination}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                        <input
                          type="date"
                          className="input"
                          style={{ width: 126, minHeight: 26, padding: '1px 5px', fontSize: 12 }}
                          value={c.date_livraison || ''}
                          onChange={async (e) => {
                            await updateCommande(c.id, { date_livraison: e.target.value || null });
                            await load();
                            onRefreshCounts();
                          }}
                        />
                        <span className={`badge ${c.meta.tone}`}>{c.meta.label}</span>
                      </div>
                    </td>
                    <td>
                      <select
                        className="select"
                        style={{ width: 122, minHeight: 28, padding: '2px 5px', fontSize: 12.5 }}
                        value={normalizeCommandeMode(c.statut_livraison)}
                        onChange={(e) => updateStatut(c.id, e.target.value)}
                      >
                        {MODES_COMMANDE.map((m) => (
                          <option key={m.value} value={m.value}>{m.shortLabel}</option>
                        ))}
                      </select>
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <div className="flex-row" style={{ justifyContent: 'flex-end', gap: 4 }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => setSelectedCommande(c)}
                          title="Modifier la commande"
                          aria-label={`Modifier ${c.article}`}
                        >
                          <Pencil size={14} />
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => onEditBon(c)}>
                          <FileText size={14} /> {c.has_bon ? 'Bon' : 'Créer bon'}
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeCmd(c.id)} aria-label="Supprimer">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mobile-cards">
        {commandes.length === 0 ? (
          <div className="panel"><div className="empty-state">Aucune commande correspondante.</div></div>
        ) : (
          commandes.map((c) => (
            <div key={c.id} className="panel mobile-card">
              <div className="flex-between">
                <div className="flex-row" style={{ gap: 6 }}>
                  {c.chantier_numero && <span className="num-badge">{c.chantier_numero}</span>}
                  <span className={`badge ${c.destination === 'Fab' ? 'blue' : c.destination === 'Pose' ? 'red' : 'green'}`}>
                    {c.destination}
                  </span>
                </div>
                <span className={`badge ${c.meta.tone}`}>{c.meta.label}</span>
              </div>
              <div>
                <div style={{ fontWeight: 700 }}>{c.article}</div>
                <div className="text-muted text-sm">{c.meta.fournisseur || 'Fournisseur N/C'} · {c.chantier_designation || 'Sans chantier'}</div>
              </div>
              <div className="flex-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                <div className="flex-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <input
                    type="date"
                    className="input"
                    style={{ width: 136, minHeight: 34, padding: '2px 6px', fontSize: 12.5 }}
                    value={c.date_livraison || ''}
                    onChange={async (e) => {
                      await updateCommande(c.id, { date_livraison: e.target.value || null });
                      await load();
                      onRefreshCounts();
                    }}
                  />
                  <select
                    className="select"
                    style={{ maxWidth: 135, minHeight: 34 }}
                    value={normalizeCommandeMode(c.statut_livraison)}
                    onChange={(e) => updateStatut(c.id, e.target.value)}
                  >
                    {MODES_COMMANDE.map((m) => (
                      <option key={m.value} value={m.value}>{m.shortLabel}</option>
                    ))}
                  </select>
                </div>
                <div className="flex-row" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setSelectedCommande(c)}
                    title="Modifier la commande"
                    aria-label={`Modifier ${c.article}`}
                  >
                    <Pencil size={14} />
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => onEditBon(c)}>
                    <FileText size={14} /> {c.has_bon ? 'Bon' : 'Créer bon'}
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {creating && (
        <div className="modal-backdrop" onClick={closeCreatingModal}>
          <form className="modal-box" onClick={(e) => e.stopPropagation()} onSubmit={handleCreate}>
            <div className="modal-head">
              <h2>Commande rapide</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={closeCreatingModal}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label className="field">
                <span className="field-label">Chantier actif</span>
                <select className="select" value={form.chantier_id} onChange={(e) => setForm({ ...form, chantier_id: e.target.value })}>
                  <option value="">— Sans chantier —</option>
                  {chantiers.map((ch) => (
                    <option key={ch.id} value={ch.id}>{ch.numero ? `${ch.numero} · ` : ''}{ch.designation}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">Article *</span>
                <input className="input" required placeholder="Ex. : Alu, Vitrage porte, BSO…" value={form.article} onChange={(e) => setForm({ ...form, article: e.target.value })} />
              </label>
              <div className="grid-2">
                <div className="field">
                  <div className="flex-between" style={{ gap: 6 }}>
                    <span className="field-label">Fournisseur</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '2px 6px', minHeight: 24, fontSize: 12 }}
                      onClick={() => setShowQuickFournisseursManager((v) => !v)}
                    >
                      <Truck size={12} /> {showQuickFournisseursManager ? 'Masquer' : 'Gérer'}
                    </button>
                  </div>
                  <select className="select" value={form.fournisseur} onChange={(e) => setForm({ ...form, fournisseur: e.target.value })}>
                    <option value="">— À renseigner —</option>
                    {config.fournisseurs.map((f) => <option key={f} value={f}>{f}</option>)}
                    {form.fournisseur && !config.fournisseurs.includes(form.fournisseur) && (
                      <option value={form.fournisseur}>{form.fournisseur}</option>
                    )}
                  </select>
                </div>
                <label className="field">
                  <span className="field-label">Pour :</span>
                  <select className="select" value={form.destination} onChange={(e) => setForm({ ...form, destination: e.target.value })}>
                    {config.destinationsCommande.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </label>
              </div>
              {showQuickFournisseursManager && (
                <div className="panel" style={{ padding: 10 }}>
                  <FournisseursManagerList
                    compact
                    fournisseurs={config.fournisseurs}
                    onFournisseursChange={(nextFournisseurs, commandesChanged) => {
                      onFournisseursChange(nextFournisseurs, commandesChanged);
                      if (commandesChanged) {
                        load();
                        onRefreshCounts();
                      }
                    }}
                    onFournisseurAdded={(name) => setForm((prev) => ({ ...prev, fournisseur: name }))}
                    onFournisseurRenamed={(oldName, newName) =>
                      setForm((prev) =>
                        prev.fournisseur === oldName ? { ...prev, fournisseur: newName } : prev
                      )
                    }
                    onFournisseurDeleted={(name) =>
                      setForm((prev) =>
                        prev.fournisseur === name ? { ...prev, fournisseur: '' } : prev
                      )
                    }
                  />
                </div>
              )}
              <div className="grid-2">
                <label className="field">
                  <span className="field-label">Date livraison / départ</span>
                  <input className="input" type="date" value={form.date_livraison} onChange={(e) => setForm({ ...form, date_livraison: e.target.value })} />
                </label>
                <label className="field">
                  <span className="field-label">Suivi</span>
                  <select className="select" value={form.statut_livraison} onChange={(e) => setForm({ ...form, statut_livraison: e.target.value })}>
                    {MODES_COMMANDE.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                  </select>
                </label>
              </div>
              <div className="text-muted text-sm">
                Astuce : la commande passe automatiquement au vert dès la date de livraison atteinte (et affiche « Départ » pour Installux).
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={closeCreatingModal}>Annuler</button>
              <button type="submit" className="btn btn-primary">Ajouter</button>
            </div>
          </form>
        </div>
      )}

      <FournisseursManagerModal
        open={fournisseursModalOpen}
        fournisseurs={config.fournisseurs}
        onClose={() => setFournisseursModalOpen(false)}
        onFournisseursChange={(nextFournisseurs, commandesChanged) => {
          onFournisseursChange(nextFournisseurs, commandesChanged);
          if (commandesChanged) {
            load();
            onRefreshCounts();
          }
        }}
        onFournisseurRenamed={(oldName, newName) =>
          setForm((prev) =>
            prev.fournisseur === oldName ? { ...prev, fournisseur: newName } : prev
          )
        }
        onFournisseurDeleted={(name, cleared) => {
          if (cleared) {
            setForm((prev) => (prev.fournisseur === name ? { ...prev, fournisseur: '' } : prev));
          }
        }}
      />

      <CommandeDetailDrawer
        commande={selectedCommande}
        config={config}
        chantiers={chantiers}
        onClose={() => setSelectedCommande(null)}
        onUpdated={() => {
          load();
          onRefreshCounts();
        }}
        onEditBon={onEditBon}
        onNavigateChantier={(chId) => onNavigate?.('chantiers', chId)}
        onFournisseursChange={(nextFournisseurs, commandesChanged) => {
          onFournisseursChange(nextFournisseurs, commandesChanged);
          if (commandesChanged) {
            load();
            onRefreshCounts();
          }
        }}
      />
    </div>
  );
}
