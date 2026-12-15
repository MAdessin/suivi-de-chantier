import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileText, Plus, Printer, Trash2 } from 'lucide-react';
import { createTache, deleteTache, downloadBcAssets, formatDateFr, listTaches, updateTache } from '../api/client';
import { TacheDetailDrawer } from '../components/TacheDetailDrawer';
import { useToast } from '../components/ToastProvider';
import { printTachesList } from '../lib/printTaches';
import type { AppConfig, Chantier, Tache } from '../types';

interface TachesPageProps {
  config: AppConfig;
  chantiers: Chantier[];
  initialSelectedId?: number | null;
  onClearInitialSelected?: () => void;
  onNavigateChantier: (chantierId: number) => void;
  onRefreshCounts: () => void;
}

export function TachesPage({
  config,
  chantiers,
  initialSelectedId = null,
  onClearInitialSelected,
  onNavigateChantier,
  onRefreshCounts,
}: TachesPageProps) {
  const { notify } = useToast();
  const [taches, setTaches] = useState<Tache[]>([]);
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');
  const [statut, setStatut] = useState('Tous');
  const [type, setType] = useState('Tous');
  const [query, setQuery] = useState('');
  const [showDone, setShowDone] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const [quick, setQuick] = useState({ titre: '', type: 'Bureau', chantier_id: '', date_limite: '' });
  const [printingList, setPrintingList] = useState(false);

  const load = async () => {
    const data = await listTaches({
      statut,
      type,
      q: query,
      includeTerminees: showDone || statut === 'Terminé',
    });
    setTaches(data);
  };

  useEffect(() => {
    load();
  }, [statut, type, query, showDone]);

  useEffect(() => {
    if (initialSelectedId) {
      setSelectedTaskId(initialSelectedId);
      onClearInitialSelected?.();
    }
  }, [initialSelectedId]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quick.titre.trim()) return;
    const created = await createTache({
      titre: quick.titre.trim(),
      type: quick.type,
      chantier_id: quick.chantier_id ? Number(quick.chantier_id) : null,
      date_limite: quick.date_limite || null,
    });
    setQuick({ titre: '', type: 'Bureau', chantier_id: '', date_limite: '' });
    await load();
    onRefreshCounts();
    setSelectedTaskId(created.id);
    notify('Tâche créée');
  };

  const updateStatus = async (id: number, nextStatut: string) => {
    const updated = await updateTache(id, { statut: nextStatut });
    if (updated.chantier_auto_archived) {
      const label = updated.chantier_designation || updated.chantier_numero || '';
      notify(`Tâche terminée · Chantier${label ? ` « ${label} »` : ''} archivé automatiquement`);
    }
    await load();
    onRefreshCounts();
  };

  const removeTask = async (id: number) => {
    if (!confirm('Supprimer cette tâche ?')) return;
    await deleteTache(id);
    await load();
    onRefreshCounts();
    notify('Tâche supprimée', 'info');
  };

  const handlePrintList = async () => {
    setPrintingList(true);
    try {
      const filtersSummary: string[] = [];
      if (statut !== 'Tous') {
        filtersSummary.push(`Statut : ${statut}`);
      } else {
        filtersSummary.push(showDone ? 'Tous statuts (terminées incluses)' : 'Statuts actifs');
      }
      if (type !== 'Tous') filtersSummary.push(`Type : ${type}`);
      if (query.trim()) filtersSummary.push(`Recherche : "${query.trim()}"`);

      const assets = await downloadBcAssets().catch(() => null);
      printTachesList({
        taches,
        filtersSummary,
        logoBase64: assets?.logo || null,
      });
    } catch (err: any) {
      notify(err?.message || 'Impossible de préparer l’impression', 'error');
    } finally {
      setPrintingList(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Liste des tâches</h1>
          <p className="page-subtitle">
            Cliquez sur une tâche pour ouvrir sa page complète (notes, calculs, checklists, photos)
          </p>
        </div>
        <div className="flex-row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={handlePrintList}
            disabled={printingList || taches.length === 0}
            title="Imprimer la liste affichée en A4 portrait"
          >
            <Printer size={14} /> {printingList ? 'Préparation…' : 'Imprimer A4'}
          </button>
          <div className="tabs">
            <button type="button" className={`tab-btn ${viewMode === 'list' ? 'active' : ''}`} onClick={() => setViewMode('list')}>
              Liste
            </button>
            <button type="button" className={`tab-btn ${viewMode === 'kanban' ? 'active' : ''}`} onClick={() => setViewMode('kanban')}>
              Kanban
            </button>
          </div>
        </div>
      </div>

      {/* Ajout rapide */}
      <form className="filters-bar quick-add-bar" onSubmit={handleAdd}>
        <input
          className="input search-input"
          placeholder="Ajouter une tâche rapide…"
          value={quick.titre}
          onChange={(e) => setQuick({ ...quick, titre: e.target.value })}
        />
        <select className="select" value={quick.type} onChange={(e) => setQuick({ ...quick, type: e.target.value })}>
          <option value="">Type libre</option>
          {config.typesTache.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <select className="select" value={quick.chantier_id} onChange={(e) => setQuick({ ...quick, chantier_id: e.target.value })}>
          <option value="">Sans chantier</option>
          {chantiers.map((c) => (
            <option key={c.id} value={c.id}>{c.numero ? `${c.numero} · ` : ''}{c.designation}</option>
          ))}
        </select>
        <input
          className="input"
          type="date"
          value={quick.date_limite}
          onChange={(e) => setQuick({ ...quick, date_limite: e.target.value })}
        />
        <button type="submit" className="btn btn-primary">
          <Plus size={15} /> Ajouter
        </button>
      </form>

      {/* Filtres */}
      <div className="filters-bar">
        <input
          className="input search-input"
          placeholder="Filtrer par titre, note ou contenu de page…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select className="select" value={statut} onChange={(e) => setStatut(e.target.value)}>
          <option value="Tous">Statuts actifs</option>
          {config.statutsTache.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select className="select" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="Tous">Tous types</option>
          {config.typesTache.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <label className="flex-row text-sm" style={{ cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={showDone}
            onChange={(e) => setShowDone(e.target.checked)}
          />
          Afficher terminées
        </label>
      </div>

      {viewMode === 'list' ? (
        <>
          <div className="panel desktop-table">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: 42 }}></th>
                    <th>Tâche</th>
                    <th>Chantier</th>
                    <th>Type</th>
                    <th>Échéance</th>
                    <th>Statut</th>
                    <th style={{ width: 42 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {taches.length === 0 ? (
                    <tr><td colSpan={7} className="empty-state">Aucune tâche active.</td></tr>
                  ) : (
                    taches.map((t) => (
                      <tr
                        key={t.id}
                        className={`clickable ${t.en_retard ? 'is-conflict' : ''}`}
                        style={{ opacity: t.statut === 'Terminé' ? 0.6 : 1 }}
                        onClick={() => setSelectedTaskId(t.id)}
                      >
                        <td onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => updateStatus(t.id, t.statut === 'Terminé' ? 'À commencer' : 'Terminé')}
                            title="Basculer terminé"
                            aria-label={t.statut === 'Terminé' ? `Rouvrir la tâche « ${t.titre} »` : `Marquer la tâche « ${t.titre} » comme terminée`}
                          >
                            <CheckCircle2 size={16} />
                          </button>
                        </td>
                        <td>
                          <div className="flex-row" style={{ gap: 6 }}>
                            <span style={{ fontWeight: 600, textDecoration: t.statut === 'Terminé' ? 'line-through' : 'none' }}>
                              {t.titre}
                            </span>
                            {t.contenu_md && (
                              <span className="badge blue" title="Contenu de page disponible">
                                <FileText size={11} /> Page
                              </span>
                            )}
                          </div>
                          {t.commentaire && <div className="text-muted text-sm">{t.commentaire}</div>}
                        </td>
                        <td>
                          {t.chantier_numero && <span className="num-badge" style={{ marginRight: 6 }}>{t.chantier_numero}</span>}
                          <span className="text-muted text-sm">{t.chantier_designation || '—'}</span>
                        </td>
                        <td>{t.type ? <span className="badge">{t.type}</span> : '—'}</td>
                        <td>
                          {t.date_limite ? (
                            <span className={`badge ${t.en_retard ? 'red' : 'neutral'}`}>
                              {t.en_retard && <AlertTriangle size={12} />}
                              {formatDateFr(t.date_limite)}
                            </span>
                          ) : '—'}
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <select
                            className="select"
                            style={{ width: 145, minHeight: 30, padding: '2px 6px' }}
                            value={t.statut}
                            onChange={(e) => updateStatus(t.id, e.target.value)}
                          >
                            {config.statutsTache.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeTask(t.id)} aria-label="Supprimer">
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mobile-cards">
            {taches.length === 0 ? (
              <div className="panel"><div className="empty-state">Aucune tâche active.</div></div>
            ) : (
              taches.map((t) => (
                <div
                  key={t.id}
                  role="button"
                  tabIndex={0}
                  className={`panel mobile-card ${t.en_retard ? 'is-conflict' : ''}`}
                  onClick={() => setSelectedTaskId(t.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedTaskId(t.id);
                    }
                  }}
                >
                  <div className="flex-between">
                    <div className="flex-row" style={{ flexWrap: 'wrap' }}>
                      {t.chantier_numero && <span className="num-badge">{t.chantier_numero}</span>}
                      {t.type && <span className="badge">{t.type}</span>}
                      {t.contenu_md && <span className="badge blue"><FileText size={11} /> Page</span>}
                    </div>
                    {t.date_limite && (
                      <span className={`badge ${t.en_retard ? 'red' : 'neutral'}`}>{formatDateFr(t.date_limite)}</span>
                    )}
                  </div>
                  <div style={{ fontWeight: 700, textDecoration: t.statut === 'Terminé' ? 'line-through' : 'none' }}>
                    {t.titre}
                  </div>
                  {t.chantier_designation && <div className="text-muted text-sm">{t.chantier_designation}</div>}
                  <div className="flex-between" onClick={(e) => e.stopPropagation()}>
                    <select
                      className="select"
                      style={{ maxWidth: 165, minHeight: 40 }}
                      value={t.statut}
                      aria-label={`Statut de la tâche « ${t.titre} »`}
                      onChange={(e) => updateStatus(t.id, e.target.value)}
                    >
                      {config.statutsTache.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ minHeight: 40 }}
                      onClick={() => updateStatus(t.id, t.statut === 'Terminé' ? 'À commencer' : 'Terminé')}
                    >
                      <CheckCircle2 size={14} /> {t.statut === 'Terminé' ? 'Rouvrir' : 'Terminer'}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      ) : (
        <div className="kanban-board">
          {config.statutsTache.map((s) => {
            const cols = taches.filter((t) => t.statut === s);
            return (
              <div key={s} className="kanban-col">
                <div className="kanban-col-head">
                  <span>{s}</span>
                  <span className="nav-count">{cols.length}</span>
                </div>
                {cols.map((t) => (
                  <div
                    key={t.id}
                    className={`kanban-card ${t.en_retard ? 'is-conflict' : ''}`}
                    onClick={() => setSelectedTaskId(t.id)}
                  >
                    <div className="flex-between">
                      <div className="flex-row" style={{ gap: 4 }}>
                        {t.type ? <span className="badge">{t.type}</span> : null}
                        {t.contenu_md ? <span className="badge blue"><FileText size={10} /></span> : null}
                      </div>
                      {t.date_limite && (
                        <span className={`badge ${t.en_retard ? 'red' : 'neutral'}`}>{formatDateFr(t.date_limite)}</span>
                      )}
                    </div>
                    <div style={{ fontWeight: 600 }}>{t.titre}</div>
                    {t.chantier_designation && (
                      <div className="text-muted text-sm">{t.chantier_numero} {t.chantier_designation}</div>
                    )}
                    <select
                      className="select"
                      style={{ minHeight: 28, padding: '2px 6px', fontSize: 12 }}
                      value={t.statut}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => updateStatus(t.id, e.target.value)}
                    >
                      {config.statutsTache.map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      <TacheDetailDrawer
        tacheId={selectedTaskId}
        config={config}
        chantiers={chantiers}
        onClose={() => setSelectedTaskId(null)}
        onUpdated={() => {
          load();
          onRefreshCounts();
        }}
        onNavigateChantier={onNavigateChantier}
      />
    </div>
  );
}
