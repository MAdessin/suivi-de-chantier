import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  CalendarPlus,
  FileText,
  GripVertical,
  Layers,
  PackagePlus,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  Receipt,
  Sparkles,
  Trash2,
  Truck,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  createChantier,
  createCommande,
  createTache,
  deleteAttachment,
  deleteChantier,
  deletePlanning,
  downloadBcAssets,
  formatDateFr,
  formatEuro,
  getChantierDetail,
  getSignedUrl,
  listChantiers,
  updateChantier,
  updateCommande,
  updatePlanning,
  updateTache,
  uploadAttachment,
} from '../api/client';
import { BureauRdvDetailModal } from '../components/BureauRdvDetailModal';
import { EquipeManagerModal } from '../components/EquipeManagerModal';
import { FournisseursManagerModal } from '../components/FournisseursManagerModal';
import { TerrainPlanningModal } from '../components/TerrainPlanningModal';
import { getPosteBadgeClass, JALONS_CHANTIER } from '../lib/domain';
import { printTachesList } from '../lib/printTaches';
import { useToast } from '../components/ToastProvider';
import type { AppConfig, Chantier, ChantierDetail, Commande, PieceJointe, PlanningItem } from '../types';

interface ChantiersPageProps {
  mode: 'actifs' | 'archives';
  config: AppConfig;
  allChantiers: Chantier[];
  initialEtatFilter?: string;
  initialSelectedId?: number | null;
  onClearInitialSelected?: () => void;
  onOpenBonForChantier: (chantierId: number, editing?: Commande) => void;
  onOpenTache: (tacheId: number) => void;
  onRefreshCounts: () => void;
  onEquipeChange: (nextEquipe: string[], planningChanged?: boolean) => void;
  onFournisseursChange: (nextFournisseurs: string[], commandesChanged?: boolean) => void;
}

const ETAT_TONE: Record<string, string> = {
  'Devis accepté': 'amber',
  Dessin: 'purple',
  'Commandes passées': 'blue',
  'Prêt à Fabriquer': 'green',
  'Prêt à Poser': 'blue',
  'En pose': 'purple',
  'A facturer': 'red',
  Facturé: 'muted',
};

export function ChantiersPage({
  mode,
  config,
  allChantiers,
  initialEtatFilter = 'Tous',
  initialSelectedId = null,
  onClearInitialSelected,
  onOpenBonForChantier,
  onOpenTache,
  onRefreshCounts,
  onEquipeChange,
  onFournisseursChange,
}: ChantiersPageProps) {
  const { notify } = useToast();
  const defaultFournisseur = () =>
    config.fournisseurs.includes('Installux') ? 'Installux' : config.fournisseurs[0] || '';
  const [chantiers, setChantiers] = useState<Chantier[]>([]);
  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [etatFilter, setEtatFilter] = useState(initialEtatFilter);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<ChantierDetail | null>(null);
  const [pjUrls, setPjUrls] = useState<Record<number, string>>({});
  const [drawerTab, setDrawerTab] = useState<'commandes' | 'planning' | 'taches' | 'dessins' | 'docs'>('commandes');
  const [creating, setCreating] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [printingTaches, setPrintingTaches] = useState(false);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOverEtat, setDragOverEtat] = useState<string | null>(null);
  const justDraggedRef = useRef(false);
  const [newForm, setNewForm] = useState({
    numero: '',
    designation: '',
    etat: 'Devis accepté',
    montant_marche: '',
    fourniture_seul: false,
    commentaire: '',
    createDessinTask: true,
  });

  const [quickCmd, setQuickCmd] = useState({ article: '', fournisseur: defaultFournisseur(), destination: 'Fab', date_livraison: '' });
  const [quickTask, setQuickTask] = useState({ titre: '', type: 'Bureau', date_limite: '' });
  const [fournisseursModalOpen, setFournisseursModalOpen] = useState(false);
  const [terrainModal, setTerrainModal] = useState<{
    open: boolean;
    item: PlanningItem | null;
    defaultPoste: 'Fabrication' | 'Pose';
    defaultChantier: { id: number; numero?: string | null; designation: string } | null;
  }>({
    open: false,
    item: null,
    defaultPoste: 'Pose',
    defaultChantier: null,
  });
  const [equipeModalOpen, setEquipeModalOpen] = useState(false);
  const [selectedBureauRdv, setSelectedBureauRdv] = useState<PlanningItem | null>(null);

  useEffect(() => {
    setEtatFilter(initialEtatFilter);
  }, [initialEtatFilter, mode]);

  const load = async () => {
    const data = await listChantiers({
      archive: mode === 'archives' ? 'Archivé' : 'Actif',
      etat: etatFilter,
      excludeEtats: mode === 'actifs' && etatFilter === 'Tous' ? ['Dessin'] : undefined,
      q: query,
    });
    setChantiers(data);
  };

  const loadDetail = async (id: number) => {
    const detail = await getChantierDetail(id);
    setSelected(detail);
    const urls: Record<number, string> = {};
    await Promise.all(
      detail.pieces_jointes.map(async (p) => {
        try {
          urls[p.id] = await getSignedUrl('attachments', p.storage_path);
        } catch {
          // ignore
        }
      })
    );
    setPjUrls(urls);
  };

  useEffect(() => {
    load();
  }, [mode, etatFilter, query]);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !terrainModal.open && !equipeModalOpen && !fournisseursModalOpen && !selectedBureauRdv) {
        setSelected(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, terrainModal.open, equipeModalOpen, fournisseursModalOpen, selectedBureauRdv]);

  useEffect(() => {
    if (initialSelectedId) {
      loadDetail(initialSelectedId);
      onClearInitialSelected?.();
    }
  }, [initialSelectedId]);

  const handleCreateChantier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newForm.designation.trim()) return;
    const { createDessinTask, ...chantierPayload } = newForm;
    const created = await createChantier({
      ...chantierPayload,
      statut_archive: 'Actif',
      montant_marche: chantierPayload.montant_marche ? Number(chantierPayload.montant_marche) : null,
    });
    let createdTask = false;
    if (chantierPayload.etat === 'Dessin' && createDessinTask) {
      await createTache({
        chantier_id: created.id,
        titre: 'Faire les dessins',
        type: 'Bureau',
        statut: 'À commencer',
      });
      createdTask = true;
    }
    setCreating(false);
    setNewForm({
      numero: '',
      designation: '',
      etat: 'Devis accepté',
      montant_marche: '',
      fourniture_seul: false,
      commentaire: '',
      createDessinTask: true,
    });
    await load();
    onRefreshCounts();
    loadDetail(created.id);
    notify(
      createdTask
        ? 'Chantier créé en Dessin + tâche « Faire les dessins » ajoutée'
        : 'Chantier créé'
    );
  };

  const updateSelectedField = async (patch: Partial<Chantier>) => {
    if (!selected) return;
    await updateChantier(selected.id, patch);
    await Promise.all([load(), loadDetail(selected.id)]);
    onRefreshCounts();
  };

  const handleDropOnEtat = async (e: React.DragEvent, targetEtat: string) => {
    e.preventDefault();
    const rawId = draggingId ?? Number(e.dataTransfer.getData('text/plain'));
    setDraggingId(null);
    setDragOverEtat(null);
    if (!rawId) return;

    const ch = chantiers.find((c) => c.id === rawId);
    if (!ch || ch.etat === targetEtat) return;

    const prev = chantiers;
    setChantiers((list) => list.map((item) => (item.id === ch.id ? { ...item, etat: targetEtat } : item)));

    try {
      await updateChantier(ch.id, { etat: targetEtat });
      if (selected?.id === ch.id) {
        await loadDetail(ch.id);
      }
      onRefreshCounts();
      if (etatFilter !== 'Tous') {
        await load();
      }
      notify(`${ch.numero ? `${ch.numero} · ` : ''}${ch.designation} → ${targetEtat}`);
    } catch (err: any) {
      setChantiers(prev);
      notify(err.message || 'Impossible de déplacer le chantier', 'error');
    }
  };

  const toggleArchiveSelected = async () => {
    if (!selected) return;
    const nextArchive = selected.statut_archive === 'Archivé' ? 'Actif' : 'Archivé';
    await updateChantier(selected.id, { statut_archive: nextArchive });
    setSelected(null);
    await load();
    onRefreshCounts();
    notify(nextArchive === 'Archivé' ? 'Chantier déplacé vers les Archives' : 'Chantier restauré dans les Actifs');
  };

  const handleQuickCmd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !quickCmd.article.trim()) return;
    await createCommande({
      chantier_id: selected.id,
      ...quickCmd,
      date_livraison: quickCmd.date_livraison || null,
    });
    setQuickCmd({ article: '', fournisseur: defaultFournisseur(), destination: 'Fab', date_livraison: '' });
    await Promise.all([load(), loadDetail(selected.id)]);
    onRefreshCounts();
    notify('Commande ajoutée');
  };

  const handleQuickTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !quickTask.titre.trim()) return;
    await createTache({
      chantier_id: selected.id,
      ...quickTask,
      date_limite: quickTask.date_limite || null,
    });
    setQuickTask({ titre: '', type: 'Bureau', date_limite: '' });
    await Promise.all([load(), loadDetail(selected.id)]);
    onRefreshCounts();
    notify('Tâche ajoutée');
  };

  const handlePrintChantierTaches = async () => {
    if (!selected || selected.taches.length === 0) return;
    setPrintingTaches(true);
    try {
      const assets = await downloadBcAssets().catch(() => null);
      printTachesList({
        taches: selected.taches,
        title: 'Tâches du chantier',
        subtitle: `${selected.numero ? `${selected.numero} · ` : ''}${selected.designation}`,
        hideChantierColumn: true,
        logoBase64: assets?.logo || null,
      });
    } catch (err: any) {
      notify(err?.message || 'Impossible de préparer l’impression', 'error');
    } finally {
      setPrintingTaches(false);
    }
  };

  const refreshPlanningViews = async () => {
    await load();
    if (selected) {
      await loadDetail(selected.id);
    }
  };

  const openCreateTerrain = (
    poste: 'Fabrication' | 'Pose',
    ch: { id: number; numero?: string | null; designation: string }
  ) => {
    setTerrainModal({
      open: true,
      item: null,
      defaultPoste: poste,
      defaultChantier: ch,
    });
  };

  const openEditTerrain = (
    item: PlanningItem,
    ch?: { id: number; numero?: string | null; designation: string } | null
  ) => {
    setTerrainModal({
      open: true,
      item,
      defaultPoste: item.poste === 'Fabrication' ? 'Fabrication' : 'Pose',
      defaultChantier: ch || null,
    });
  };

  const handleDeletePlanningItem = async (item: PlanningItem) => {
    if (!confirm('Supprimer ce créneau ?')) return;
    await deletePlanning(item.id);
    await refreshPlanningViews();
    notify('Créneau supprimé', 'info');
  };

  const handleUploadDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selected) return;
    setUploadingDoc(true);
    try {
      await uploadAttachment('chantier', selected.id, file);
      await loadDetail(selected.id);
      notify('Document ajouté au chantier');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setUploadingDoc(false);
      e.target.value = '';
    }
  };

  const handleDeleteDoc = async (pj: PieceJointe) => {
    if (!selected || !confirm(`Supprimer "${pj.nom_fichier}" ?`)) return;
    await deleteAttachment(pj);
    await loadDetail(selected.id);
    notify('Document supprimé', 'info');
  };

  const deleteSelectedChantier = async () => {
    if (!selected) return;
    if (!confirm(`Supprimer définitivement le chantier "${selected.designation}" ?`)) return;
    await deleteChantier(selected.id);
    setSelected(null);
    await load();
    onRefreshCounts();
    notify('Chantier supprimé', 'info');
  };

  // Suggestion douce basée sur l'état et les commandes
  const suggestion = useMemo(() => {
    if (!selected) return null;
    const cmdsFab = selected.commandes.filter((c) => c.destination === 'Fab' && c.statut_livraison !== 'Annulé');
    const cmdsPose = selected.commandes.filter((c) => c.destination === 'Pose' && c.statut_livraison !== 'Annulé');
    const allFabRecu = cmdsFab.length > 0 && cmdsFab.every((c) => c.meta.isLivree);
    const allPoseRecu = cmdsPose.length > 0 && cmdsPose.every((c) => c.meta.isLivree);

    if (selected.etat === 'Commandes passées' && allFabRecu) {
      return {
        text: 'Toutes les commandes Fabrication sont reçues.',
        actionLabel: 'Passer en « Prêt à Fabriquer »',
        patch: { etat: 'Prêt à Fabriquer' },
      };
    }
    if (selected.etat === 'Prêt à Fabriquer' && allPoseRecu) {
      return {
        text: 'Toutes les commandes Pose sont prêtes.',
        actionLabel: 'Passer en « Prêt à Poser »',
        patch: { etat: 'Prêt à Poser' },
      };
    }
    if (selected.statut_archive === 'Actif' && selected.etat === 'Facturé') {
      return {
        text: 'Ce chantier est facturé.',
        actionLabel: 'Archiver le chantier',
        patch: { statut_archive: 'Archivé' as const },
      };
    }
    return null;
  }, [selected]);

  const currentStepIdx = selected ? config.etatsChantier.indexOf(selected.etat) : -1;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{mode === 'archives' ? 'Archives Chantiers' : 'Chantiers'}</h1>
          <p className="page-subtitle">
            {mode === 'archives'
              ? 'Chantiers archivés (Statut 2 = Archivé) · Restauration possible en 1 clic'
              : 'Chantiers actifs classés du plus récent au plus ancien (formule N° Chantier)'}
          </p>
        </div>
        <div className="header-actions">
          {mode === 'actifs' && (
            <>
              <div className="tabs">
                <button
                  type="button"
                  className={`tab-btn ${viewMode === 'table' ? 'active' : ''}`}
                  onClick={() => setViewMode('table')}
                >
                  Tableau
                </button>
                <button
                  type="button"
                  className={`tab-btn ${viewMode === 'kanban' ? 'active' : ''}`}
                  onClick={() => setViewMode('kanban')}
                >
                  Pipeline
                </button>
              </div>
              <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
                <Plus size={16} /> Nouveau chantier
              </button>
            </>
          )}
        </div>
      </div>

      <div className="filters-bar">
        <input
          className="input search-input"
          placeholder="Rechercher par N°, désignation ou commentaire…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select className="select" value={etatFilter} onChange={(e) => setEtatFilter(e.target.value)}>
          <option value="Tous">{mode === 'actifs' ? 'Tous les états (hors Dessin)' : 'Tous les états'}</option>
          {config.etatsChantier.map((e) => (
            <option key={e} value={e}>{e}</option>
          ))}
        </select>
        <span className="text-muted text-sm tabular">{chantiers.length} chantier(s)</span>
      </div>

      {viewMode === 'table' || mode === 'archives' ? (
        <>
          <div className="panel desktop-table">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>N°</th>
                    <th>Désignation</th>
                    <th>État</th>
                    <th>Commandes Fab</th>
                    <th>Commandes Pose</th>
                    <th>Planning</th>
                    <th style={{ textAlign: 'right' }}>Montant</th>
                  </tr>
                </thead>
                <tbody>
                  {chantiers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="empty-state">Aucun chantier trouvé.</td>
                    </tr>
                  ) : (
                    chantiers.map((ch) => (
                      <tr key={ch.id} className="clickable" onClick={() => loadDetail(ch.id)}>
                        <td>
                          {ch.numero ? <span className="num-badge">{ch.numero}</span> : <span className="text-muted">—</span>}
                        </td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{ch.designation}</div>
                          <div className="flex-row text-muted text-sm">
                            {ch.fourniture_seul && <span>Fourniture seule</span>}
                            {(ch.taches_ouvertes || 0) > 0 && <span>· {ch.taches_ouvertes} tâche(s)</span>}
                          </div>
                        </td>
                        <td>
                          <span className={`badge ${ETAT_TONE[ch.etat] || 'neutral'}`}>{ch.etat}</span>
                        </td>
                        <td>
                          <div className="cmd-stack">
                            {(ch.commandes_fab || []).map((c) => (
                              <span key={c.id} className={`cmd-pill ${c.meta.tone}`}>
                                <strong>{c.article}</strong> · {c.meta.fournisseur} · {c.meta.label}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td>
                          <div className="cmd-stack">
                            {(ch.commandes_pose || []).map((c) => (
                              <span key={c.id} className={`cmd-pill ${c.meta.tone}`}>
                                <strong>{c.article}</strong> · {c.meta.fournisseur} · {c.meta.label}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="text-sm" onClick={(e) => e.stopPropagation()}>
                          <div className="planning-cell-list">
                            {(ch.planning || []).map((p) => {
                              const isBureau = p.poste === 'Bureau';
                              const shortLabel = isBureau
                                ? 'Bureau'
                                : p.poste === 'Fabrication'
                                  ? 'Fab'
                                  : 'Pose';
                              const badgeTone = isBureau
                                ? 'amber'
                                : p.poste === 'Fabrication'
                                  ? 'purple'
                                  : 'blue';
                              const tooltip = isBureau
                                ? p.nom
                                : `${p.poste}${p.equipe.length ? ` · ${p.equipe.join(', ')}` : ''}`;
                              return (
                                <button
                                  key={p.id}
                                  type="button"
                                  className="planning-pill-btn tabular"
                                  title={tooltip}
                                  onClick={() =>
                                    isBureau ? setSelectedBureauRdv(p) : openEditTerrain(p, ch)
                                  }
                                >
                                  <span className={`badge ${badgeTone}`}>{shortLabel}</span>
                                  <span>{formatDateFr(p.date_debut)}</span>
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm planning-cell-add"
                              title="Planifier un créneau Fab/Pose"
                              aria-label={`Planifier un créneau pour ${ch.designation}`}
                              onClick={() => openCreateTerrain('Pose', ch)}
                            >
                              <Plus size={12} />
                            </button>
                          </div>
                        </td>
                        <td style={{ textAlign: 'right' }} className="tabular">
                          {formatEuro(ch.montant_marche)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Vue cartes mobiles */}
          <div className="mobile-cards">
            {chantiers.length === 0 ? (
              <div className="panel"><div className="empty-state">Aucun chantier trouvé.</div></div>
            ) : (
              chantiers.map((ch) => (
                <div key={ch.id} className="panel mobile-card" onClick={() => loadDetail(ch.id)}>
                  <div className="flex-between">
                    <div className="flex-row" style={{ gap: 6 }}>
                      {ch.numero ? <span className="num-badge">{ch.numero}</span> : <span className="badge amber">Sans N°</span>}
                      <span className={`badge ${ETAT_TONE[ch.etat] || 'neutral'}`}>{ch.etat}</span>
                    </div>
                    <span className="tabular text-sm" style={{ fontWeight: 700 }}>{formatEuro(ch.montant_marche)}</span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{ch.designation}</div>
                  <div className="flex-row text-sm text-muted" style={{ flexWrap: 'wrap' }}>
                    {(ch.commandes_fab?.filter((x) => x.statut_livraison !== 'Annulé').length || 0) > 0 && (
                      <span className="badge">
                        Fab {ch.commandes_fab?.filter((x) => x.statut_livraison !== 'Annulé' && x.meta.isLivree).length}/
                        {ch.commandes_fab?.filter((x) => x.statut_livraison !== 'Annulé').length}
                      </span>
                    )}
                    {(ch.commandes_pose?.filter((x) => x.statut_livraison !== 'Annulé').length || 0) > 0 && (
                      <span className="badge">
                        Pose {ch.commandes_pose?.filter((x) => x.statut_livraison !== 'Annulé' && x.meta.isLivree).length}/
                        {ch.commandes_pose?.filter((x) => x.statut_livraison !== 'Annulé').length}
                      </span>
                    )}
                    {(ch.taches_ouvertes || 0) > 0 && <span className="badge amber">{ch.taches_ouvertes} tâche(s)</span>}
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      ) : (
        <div className="kanban-board">
          {config.etatsChantier
            .filter((etat) => (etatFilter === 'Dessin' ? etat === 'Dessin' : etat !== 'Dessin'))
            .map((etat) => {
            const cols = chantiers.filter((c) => c.etat === etat);
            const isOver = dragOverEtat === etat && draggingId !== null;
            return (
              <div
                key={etat}
                className={`kanban-col ${isOver ? 'is-drag-over' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverEtat !== etat) setDragOverEtat(etat);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setDragOverEtat((cur) => (cur === etat ? null : cur));
                  }
                }}
                onDrop={(e) => handleDropOnEtat(e, etat)}
              >
                <div className="kanban-col-head">
                  <span>{etat}</span>
                  <span className="nav-count">{cols.length}</span>
                </div>
                {isOver && (
                  <div className="kanban-drop-hint">
                    Déposer ici pour passer en « {etat} »
                  </div>
                )}
                {cols.map((ch) => (
                    <div
                      key={ch.id}
                      draggable
                      className={`kanban-card ${draggingId === ch.id ? 'is-dragging' : ''}`}
                      onDragStart={(e) => {
                        justDraggedRef.current = true;
                        setDraggingId(ch.id);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', String(ch.id));
                      }}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOverEtat(null);
                        window.setTimeout(() => {
                          justDraggedRef.current = false;
                        }, 120);
                      }}
                      onClick={() => {
                        if (!justDraggedRef.current) loadDetail(ch.id);
                      }}
                    >
                      <div className="flex-between">
                        <div className="flex-row" style={{ gap: 5 }}>
                          <GripVertical size={14} className="kanban-grip" aria-hidden="true" />
                          {ch.numero ? <span className="num-badge">{ch.numero}</span> : <span className="badge amber">Sans N°</span>}
                        </div>
                        <span className="tabular text-sm text-muted">{formatEuro(ch.montant_marche)}</span>
                      </div>
                      <div style={{ fontWeight: 600 }}>{ch.designation}</div>
                      <div className="flex-row text-sm text-muted" style={{ flexWrap: 'wrap' }}>
                        {(ch.commandes_fab?.filter((x) => x.statut_livraison !== 'Annulé').length || 0) > 0 && (
                          <span className="badge">
                            Fab: {ch.commandes_fab?.filter((x) => x.statut_livraison !== 'Annulé' && x.meta.isLivree).length}/
                            {ch.commandes_fab?.filter((x) => x.statut_livraison !== 'Annulé').length}
                          </span>
                        )}
                        {(ch.commandes_pose?.filter((x) => x.statut_livraison !== 'Annulé').length || 0) > 0 && (
                          <span className="badge">
                            Pose: {ch.commandes_pose?.filter((x) => x.statut_livraison !== 'Annulé' && x.meta.isLivree).length}/
                            {ch.commandes_pose?.filter((x) => x.statut_livraison !== 'Annulé').length}
                          </span>
                        )}
                      </div>
                    </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal création chantier */}
      {creating && (
        <div className="modal-backdrop" onClick={() => setCreating(false)}>
          <form className="modal-box" onClick={(e) => e.stopPropagation()} onSubmit={handleCreateChantier}>
            <div className="modal-head">
              <h2>Nouveau chantier</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCreating(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="grid-2">
                <label className="field">
                  <span className="field-label">N° Chantier (ex. B4826)</span>
                  <input className="input" value={newForm.numero} onChange={(e) => setNewForm({ ...newForm, numero: e.target.value })} />
                </label>
                <label className="field">
                  <span className="field-label">État initial</span>
                  <select className="select" value={newForm.etat} onChange={(e) => setNewForm({ ...newForm, etat: e.target.value })}>
                    {config.etatsChantier.map((e) => (
                      <option key={e} value={e}>{e}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="field">
                <span className="field-label">Désignation *</span>
                <input className="input" required value={newForm.designation} onChange={(e) => setNewForm({ ...newForm, designation: e.target.value })} />
              </label>
              <div className="grid-2">
                <label className="field">
                  <span className="field-label">Montant du marché (€ HT)</span>
                  <input className="input" type="number" step="0.01" value={newForm.montant_marche} onChange={(e) => setNewForm({ ...newForm, montant_marche: e.target.value })} />
                </label>
                <label className="flex-row text-sm" style={{ alignSelf: 'end', paddingBottom: 8 }}>
                  <input type="checkbox" checked={newForm.fourniture_seul} onChange={(e) => setNewForm({ ...newForm, fourniture_seul: e.target.checked })} />
                  Fourniture seule
                </label>
              </div>
              {newForm.etat === 'Dessin' && (
                <div className="panel" style={{ padding: 10 }}>
                  <label className="flex-row text-sm" style={{ fontWeight: 600, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={newForm.createDessinTask}
                      onChange={(e) => setNewForm({ ...newForm, createDessinTask: e.target.checked })}
                    />
                    Créer automatiquement la tâche « Faire les dessins » (type Bureau)
                  </label>
                  <div className="text-muted text-sm" style={{ marginTop: 4 }}>
                    Le chantier sera suivi depuis Tâches et masqué de la liste Chantiers ainsi que de « À compléter ».
                  </div>
                </div>
              )}
              <label className="field">
                <span className="field-label">Commentaire</span>
                <textarea className="textarea" value={newForm.commentaire} onChange={(e) => setNewForm({ ...newForm, commentaire: e.target.value })} />
              </label>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setCreating(false)}>Annuler</button>
              <button type="submit" className="btn btn-primary">Créer le chantier</button>
            </div>
          </form>
        </div>
      )}

      {/* Tiroir Fiche Chantier 360° */}
      {selected && (
        <div className="drawer-backdrop" onClick={() => setSelected(null)}>
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Détail chantier">
            <div className="drawer-head">
              <div>
                <div className="flex-row" style={{ marginBottom: 4, flexWrap: 'wrap' }}>
                  {selected.numero && <span className="num-badge">{selected.numero}</span>}
                  <span className={`badge ${ETAT_TONE[selected.etat] || 'neutral'}`}>{selected.etat}</span>
                  <span className={`badge ${selected.statut_archive === 'Archivé' ? 'muted' : 'green'}`}>
                    {selected.statut_archive}
                  </span>
                </div>
                <h2 style={{ margin: 0, fontSize: 18 }}>{selected.designation}</h2>
              </div>
              <div className="flex-row">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={toggleArchiveSelected}
                  title={selected.statut_archive === 'Archivé' ? 'Restaurer' : 'Archiver'}
                >
                  {selected.statut_archive === 'Archivé' ? <ArchiveRestore size={14} /> : <Archive size={14} />}
                  {selected.statut_archive === 'Archivé' ? 'Restaurer' : 'Archiver'}
                </button>
                <button type="button" className="btn btn-danger btn-sm" onClick={deleteSelectedChantier} title="Supprimer">
                  <Trash2 size={14} />
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelected(null)} aria-label="Fermer">
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="drawer-body">
              {/* Barre de progression visuelle */}
              <div className="stage-stepper">
                {config.etatsChantier.map((et, idx) => {
                  const stateClass =
                    idx < currentStepIdx ? 'done' : idx === currentStepIdx ? 'current' : '';
                  return (
                    <button
                      key={et}
                      type="button"
                      className={`stage-step ${stateClass}`}
                      onClick={() => updateSelectedField({ etat: et })}
                    >
                      {et}
                    </button>
                  );
                })}
              </div>

              {/* Suggestion métier douce */}
              {suggestion && (
                <div className="suggestion-banner">
                  <div className="flex-row">
                    <Sparkles size={15} />
                    <span>{suggestion.text}</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={async () => {
                      await updateSelectedField(suggestion.patch);
                      if (suggestion.patch.statut_archive === 'Archivé') setSelected(null);
                      notify('Chantier mis à jour');
                    }}
                  >
                    {suggestion.actionLabel}
                  </button>
                </div>
              )}

              {/* Actions rapides */}
              <div className="flex-row" style={{ flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpenBonForChantier(selected.id)}>
                  <FileText size={14} /> + Bon de commande
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setDrawerTab('planning');
                    openCreateTerrain('Fabrication', selected);
                  }}
                >
                  <CalendarPlus size={14} /> + Planning Fab
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setDrawerTab('planning');
                    openCreateTerrain('Pose', selected);
                  }}
                >
                  <CalendarPlus size={14} /> + Planning Pose
                </button>
                {selected.etat !== 'A facturer' && selected.etat !== 'Facturé' && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => updateSelectedField({ etat: 'A facturer', date_facturation: new Date().toISOString().slice(0, 10) })}
                  >
                    <Receipt size={14} /> À facturer
                  </button>
                )}
              </div>

              {/* Propriétés & Jalons */}
              <div className="panel" style={{ padding: 14 }}>
                <div className="grid-3">
                  <label className="field">
                    <span className="field-label">N° Chantier</span>
                    <input
                      className="input"
                      defaultValue={selected.numero}
                      key={`num-${selected.id}-${selected.numero}`}
                      onBlur={(e) => e.target.value !== selected.numero && updateSelectedField({ numero: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">État</span>
                    <select className="select" value={selected.etat} onChange={(e) => updateSelectedField({ etat: e.target.value })}>
                      {config.etatsChantier.map((e) => <option key={e} value={e}>{e}</option>)}
                    </select>
                  </label>
                  <label className="field">
                    <span className="field-label">Montant marché (€)</span>
                    <input
                      className="input tabular"
                      type="number"
                      step="0.01"
                      defaultValue={selected.montant_marche ?? ''}
                      key={`mnt-${selected.id}-${selected.montant_marche}`}
                      onBlur={(e) => {
                        const val = e.target.value === '' ? null : Number(e.target.value);
                        if (val !== selected.montant_marche) updateSelectedField({ montant_marche: val });
                      }}
                    />
                  </label>
                </div>
                <div className="grid-2" style={{ marginTop: 10 }}>
                  <label className="field">
                    <span className="field-label">Désignation</span>
                    <input
                      className="input"
                      defaultValue={selected.designation}
                      key={`des-${selected.id}-${selected.designation}`}
                      onBlur={(e) => e.target.value.trim() && e.target.value !== selected.designation && updateSelectedField({ designation: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">Date facturation</span>
                    <input
                      className="input"
                      type="date"
                      value={selected.date_facturation || ''}
                      onChange={(e) => updateSelectedField({ date_facturation: e.target.value || null })}
                    />
                  </label>
                </div>
                <label className="field" style={{ marginTop: 10 }}>
                  <span className="field-label">Commentaire</span>
                  <textarea
                    className="textarea"
                    rows={2}
                    defaultValue={selected.commentaire}
                    key={`com-${selected.id}`}
                    onBlur={(e) => e.target.value !== selected.commentaire && updateSelectedField({ commentaire: e.target.value })}
                  />
                </label>

                <div style={{ marginTop: 12 }}>
                  <div className="field-label" style={{ marginBottom: 6 }}>Jalons du projet</div>
                  <div className="jalons-grid">
                    {JALONS_CHANTIER.map((j) => {
                      const checked = Boolean(selected.jalons_json?.[j.key]);
                      return (
                        <label key={j.key} className="badge" style={{ cursor: 'pointer', justifyContent: 'flex-start', padding: '5px 9px' }}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              updateSelectedField({
                                jalons_json: { ...(selected.jalons_json || {}), [j.key]: !checked },
                              })
                            }
                          />
                          {j.label}
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Onglets liés */}
              <div className="tabs" style={{ flexWrap: 'wrap' }}>
                <button type="button" className={`tab-btn ${drawerTab === 'commandes' ? 'active' : ''}`} onClick={() => setDrawerTab('commandes')}>
                  Commandes ({selected.commandes.length})
                </button>
                <button type="button" className={`tab-btn ${drawerTab === 'planning' ? 'active' : ''}`} onClick={() => setDrawerTab('planning')}>
                  Planning ({selected.planning.length})
                </button>
                <button type="button" className={`tab-btn ${drawerTab === 'taches' ? 'active' : ''}`} onClick={() => setDrawerTab('taches')}>
                  Tâches ({selected.taches.length})
                </button>
                <button type="button" className={`tab-btn ${drawerTab === 'dessins' ? 'active' : ''}`} onClick={() => setDrawerTab('dessins')}>
                  Dessins ({selected.dessins.length})
                </button>
                <button type="button" className={`tab-btn ${drawerTab === 'docs' ? 'active' : ''}`} onClick={() => setDrawerTab('docs')}>
                  Docs ({selected.pieces_jointes.length})
                </button>
              </div>

              {drawerTab === 'commandes' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <form className="panel" style={{ padding: 10 }} onSubmit={handleQuickCmd}>
                    <div className="grid-3">
                      <input
                        className="input"
                        placeholder="Article (ex. Alu, Vitrage…)"
                        value={quickCmd.article}
                        onChange={(e) => setQuickCmd({ ...quickCmd, article: e.target.value })}
                      />
                      <select
                        className="select"
                        value={quickCmd.fournisseur}
                        onChange={(e) => setQuickCmd({ ...quickCmd, fournisseur: e.target.value })}
                      >
                        <option value="">— Fournisseur —</option>
                        {config.fournisseurs.map((f) => <option key={f} value={f}>{f}</option>)}
                        {quickCmd.fournisseur && !config.fournisseurs.includes(quickCmd.fournisseur) && (
                          <option value={quickCmd.fournisseur}>{quickCmd.fournisseur}</option>
                        )}
                      </select>
                      <select
                        className="select"
                        value={quickCmd.destination}
                        onChange={(e) => setQuickCmd({ ...quickCmd, destination: e.target.value })}
                      >
                        {config.destinationsCommande.map((d) => <option key={d} value={d}>{d}</option>)}
                      </select>
                    </div>
                    <div className="flex-between" style={{ marginTop: 8, flexWrap: 'wrap', gap: 6 }}>
                      <input
                        className="input"
                        type="date"
                        style={{ maxWidth: 170 }}
                        value={quickCmd.date_livraison}
                        onChange={(e) => setQuickCmd({ ...quickCmd, date_livraison: e.target.value })}
                      />
                      <div className="flex-row" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => setFournisseursModalOpen(true)}
                          title="Ajouter, renommer ou supprimer des fournisseurs"
                        >
                          <Truck size={14} /> Gérer les fournisseurs
                        </button>
                        <button type="submit" className="btn btn-sm">
                          <PackagePlus size={14} /> Ajout rapide
                        </button>
                      </div>
                    </div>
                  </form>

                  {selected.commandes.map((c) => (
                    <div key={c.id} className="panel" style={{ padding: 10 }}>
                      <div className="flex-between">
                        <div>
                          <strong>{c.article}</strong>{' '}
                          <span className="text-muted text-sm">
                            · {c.fournisseur} · {c.destination}
                            {c.created_at ? ` · Créée le ${formatDateFr(c.created_at)}` : ''}
                          </span>
                        </div>
                        <span className={`badge ${c.meta.tone}`}>{c.meta.label}</span>
                      </div>
                      <div className="flex-row" style={{ marginTop: 8, flexWrap: 'wrap' }}>
                        <input
                          type="date"
                          className="input"
                          style={{ width: 136, minHeight: 28, padding: '2px 6px', fontSize: 12 }}
                          value={c.date_livraison || ''}
                          aria-label={`Date pour ${c.article}`}
                          onChange={async (e) => {
                            await updateCommande(c.id, { date_livraison: e.target.value || null });
                            await Promise.all([load(), loadDetail(selected.id)]);
                            onRefreshCounts();
                          }}
                        />
                        <button type="button" className="btn btn-sm" onClick={() => onOpenBonForChantier(selected.id, c)}>
                          <FileText size={13} /> {c.has_bon ? 'Ouvrir le bon' : 'Créer bon'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {drawerTab === 'planning' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div className="flex-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <div className="flex-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => openCreateTerrain('Fabrication', selected)}
                      >
                        <Plus size={14} /> Créneau Fab
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => openCreateTerrain('Pose', selected)}
                      >
                        <Plus size={14} /> Créneau Pose
                      </button>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setEquipeModalOpen(true)}
                    >
                      <Users size={14} /> Gérer l’équipe
                    </button>
                  </div>

                  {selected.planning.length === 0 ? (
                    <div className="empty-state">Aucun créneau planifié.</div>
                  ) : (
                    selected.planning.map((p) => {
                      const isBureau = p.poste === 'Bureau';
                      return (
                        <div
                          key={p.id}
                          className="panel planning-card-clickable clickable"
                          style={{ padding: 10 }}
                          onClick={() =>
                            isBureau ? setSelectedBureauRdv(p) : openEditTerrain(p, selected)
                          }
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              if (isBureau) {
                                setSelectedBureauRdv(p);
                              } else {
                                openEditTerrain(p, selected);
                              }
                            }
                          }}
                        >
                          <div className="flex-between" style={{ gap: 8 }}>
                            <div>
                              <span className={`badge ${getPosteBadgeClass(p.poste)}`} style={{ marginRight: 6 }}>
                                {p.poste}
                              </span>
                              <strong className="tabular">
                                {formatDateFr(p.date_debut)}
                                {p.date_fin && p.date_fin !== p.date_debut ? ` → ${formatDateFr(p.date_fin)}` : ''}
                              </strong>
                              {isBureau && p.bureauMeta?.horaireLabel && (
                                <span className="badge neutral" style={{ marginLeft: 6 }}>
                                  {p.bureauMeta.horaireLabel}
                                </span>
                              )}
                              <span className="text-muted text-sm"> ({p.semaine_label})</span>
                            </div>
                            {!isBureau && (
                              <div className="flex-row" style={{ gap: 6 }} onClick={(e) => e.stopPropagation()}>
                                <label className="flex-row text-sm" style={{ cursor: 'pointer' }}>
                                  <input
                                    type="checkbox"
                                    checked={p.prevenu}
                                    onChange={async () => {
                                      await updatePlanning(p.id, { prevenu: !p.prevenu });
                                      await refreshPlanningViews();
                                    }}
                                  />
                                  Prévenu
                                </label>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => openEditTerrain(p, selected)}
                                  title="Modifier ce créneau"
                                  aria-label={`Modifier ${p.nom}`}
                                >
                                  <Pencil size={13} />
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => handleDeletePlanningItem(p)}
                                  title="Supprimer ce créneau"
                                  aria-label={`Supprimer ${p.nom}`}
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            )}
                          </div>
                          {isBureau ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4 }}>
                              <div className="text-sm" style={{ fontWeight: 600 }}>{p.nom}</div>
                              {p.bureauMeta?.lieu && (
                                <div className="text-muted text-sm">{p.bureauMeta.lieu}</div>
                              )}
                              {p.bureauMeta?.notes && (
                                <div className="bureau-notes-preview is-compact">{p.bureauMeta.notes}</div>
                              )}
                              {p.bureauMeta && p.bureauMeta.piecesJointes.length > 0 && (
                                <div className="text-muted text-sm">
                                  PJ : {p.bureauMeta.piecesJointes.join(', ')}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
                              {p.nom && (
                                <div className="text-sm" style={{ fontWeight: 600 }}>
                                  {p.nom}
                                </div>
                              )}
                              <div className="flex-row" style={{ flexWrap: 'wrap', gap: 4 }}>
                                {p.equipe.length > 0 ? (
                                  p.equipe.map((m) => (
                                    <span key={m} className="badge">
                                      {m}
                                    </span>
                                  ))
                                ) : (
                                  <span className="text-muted text-sm">Équipe non assignée</span>
                                )}
                              </div>
                              {p.commentaire?.trim() && (
                                <div className="text-muted text-sm" style={{ whiteSpace: 'pre-line' }}>
                                  {p.commentaire}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {drawerTab === 'taches' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <form className="panel" style={{ padding: 10 }} onSubmit={handleQuickTask}>
                    <div className="grid-3">
                      <input
                        className="input"
                        placeholder="Nouvelle tâche…"
                        value={quickTask.titre}
                        onChange={(e) => setQuickTask({ ...quickTask, titre: e.target.value })}
                      />
                      <select
                        className="select"
                        value={quickTask.type}
                        onChange={(e) => setQuickTask({ ...quickTask, type: e.target.value })}
                      >
                        {config.typesTache.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                      <input
                        className="input"
                        type="date"
                        value={quickTask.date_limite}
                        onChange={(e) => setQuickTask({ ...quickTask, date_limite: e.target.value })}
                      />
                    </div>
                    <div className="flex-between" style={{ marginTop: 8 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={handlePrintChantierTaches}
                        disabled={printingTaches || selected.taches.length === 0}
                        title="Imprimer les tâches du chantier en A4 portrait"
                      >
                        <Printer size={14} /> {printingTaches ? 'Préparation…' : 'Imprimer A4'}
                      </button>
                      <button type="submit" className="btn btn-sm">+ Ajouter la tâche</button>
                    </div>
                  </form>

                  {selected.taches.map((t) => (
                    <div
                      key={t.id}
                      className="panel"
                      style={{ padding: 10, cursor: 'pointer' }}
                      onClick={() => onOpenTache(t.id)}
                    >
                      <div className="flex-between">
                        <div>
                          <div className="flex-row" style={{ gap: 6 }}>
                            <strong>{t.titre}</strong>
                            {t.contenu_md && <span className="badge blue"><FileText size={11} /> Page</span>}
                          </div>
                          <div className="text-muted text-sm">
                            {t.type || 'Général'}
                            {t.created_at ? ` · Créée le ${formatDateFr(t.created_at)}` : ''}
                            {' · '}Échéance {formatDateFr(t.date_limite)}
                          </div>
                        </div>
                        <select
                          className="select"
                          style={{ width: 140, minHeight: 30, padding: '2px 8px' }}
                          value={t.statut}
                          onClick={(e) => e.stopPropagation()}
                          onChange={async (e) => {
                            const updated = await updateTache(t.id, { statut: e.target.value });
                            if (updated.chantier_auto_archived) {
                              const desig = selected.designation;
                              setSelected(null);
                              await load();
                              onRefreshCounts();
                              notify(`Tâche terminée · Chantier « ${desig} » archivé automatiquement`);
                            } else {
                              await Promise.all([load(), loadDetail(selected.id)]);
                              onRefreshCounts();
                            }
                          }}
                        >
                          {config.statutsTache.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {drawerTab === 'dessins' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {selected.dessins.length === 0 ? (
                    <div className="empty-state">Aucun dossier dessin relié à ce chantier.</div>
                  ) : (
                    selected.dessins.map((d) => (
                      <div key={d.id} className="panel" style={{ padding: 12 }}>
                        <div className="flex-between">
                          <strong><Layers size={14} style={{ marginRight: 5 }} /> {d.chantier}</strong>
                          {d.annee && <span className="badge muted">{d.annee}</span>}
                        </div>
                        <div className="flex-row" style={{ flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                          {d.gammes.map((x) => <span key={x} className="badge blue">{x}</span>)}
                          {d.supports.map((x) => <span key={x} className="badge">{x}</span>)}
                          {d.types_pose.map((x) => <span key={x} className="badge purple">{x}</span>)}
                        </div>
                        {d.dossier && <div className="text-muted text-sm" style={{ marginTop: 6 }}>{d.dossier}</div>}
                      </div>
                    ))
                  )}
                </div>
              )}

              {drawerTab === 'docs' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div className="flex-between">
                    <span className="text-muted text-sm">Photos de chantier, plans PDF, PV de réception</span>
                    <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                      <Upload size={14} /> {uploadingDoc ? 'Envoi…' : 'Ajouter un fichier'}
                      <input type="file" hidden onChange={handleUploadDoc} />
                    </label>
                  </div>
                  {selected.pieces_jointes.length === 0 ? (
                    <div className="empty-state">Aucun document pour ce chantier.</div>
                  ) : (
                    <div className="attachments-grid">
                      {selected.pieces_jointes.map((pj) => (
                        <div key={pj.id} className="attachment-card">
                          {pj.mime_type.startsWith('image/') && pjUrls[pj.id] ? (
                            <a href={pjUrls[pj.id]} target="_blank" rel="noreferrer">
                              <img src={pjUrls[pj.id]} alt={pj.nom_fichier} className="attachment-thumb" />
                            </a>
                          ) : (
                            <div className="attachment-icon"><Paperclip size={20} /></div>
                          )}
                          <div className="attachment-meta">
                            <a href={pjUrls[pj.id] || '#'} target="_blank" rel="noreferrer" className="truncate-inline">
                              {pj.nom_fichier}
                            </a>
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleDeleteDoc(pj)}>
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      <TerrainPlanningModal
        open={terrainModal.open}
        item={terrainModal.item}
        defaultPoste={terrainModal.defaultPoste}
        defaultChantierId={terrainModal.defaultChantier?.id ?? null}
        extraChantier={terrainModal.defaultChantier}
        chantiers={allChantiers.length > 0 ? allChantiers : chantiers}
        equipe={config.equipe}
        onClose={() => setTerrainModal((prev) => ({ ...prev, open: false, item: null }))}
        onSaved={refreshPlanningViews}
        onEquipeChange={(nextEquipe, planningChanged) => {
          onEquipeChange(nextEquipe, planningChanged);
          if (planningChanged) refreshPlanningViews();
        }}
      />

      <EquipeManagerModal
        open={equipeModalOpen}
        equipe={config.equipe}
        onClose={() => setEquipeModalOpen(false)}
        onEquipeChange={(nextEquipe, planningChanged) => {
          onEquipeChange(nextEquipe, planningChanged);
          if (planningChanged) refreshPlanningViews();
        }}
      />

      <FournisseursManagerModal
        open={fournisseursModalOpen}
        fournisseurs={config.fournisseurs}
        onClose={() => setFournisseursModalOpen(false)}
        onFournisseursChange={(nextFournisseurs, commandesChanged) => {
          onFournisseursChange(nextFournisseurs, commandesChanged);
          if (commandesChanged) {
            load();
            if (selected) loadDetail(selected.id);
          }
        }}
        onFournisseurAdded={(name) => setQuickCmd((prev) => ({ ...prev, fournisseur: name }))}
        onFournisseurRenamed={(oldName, newName) =>
          setQuickCmd((prev) =>
            prev.fournisseur === oldName ? { ...prev, fournisseur: newName } : prev
          )
        }
        onFournisseurDeleted={(name, cleared) => {
          if (cleared) {
            setQuickCmd((prev) => (prev.fournisseur === name ? { ...prev, fournisseur: '' } : prev));
          }
        }}
      />

      <BureauRdvDetailModal
        item={selectedBureauRdv}
        chantiers={allChantiers.length > 0 ? allChantiers : chantiers}
        onClose={() => setSelectedBureauRdv(null)}
        onUpdated={refreshPlanningViews}
      />
    </div>
  );
}
