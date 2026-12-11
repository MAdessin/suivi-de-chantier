import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  HardHat,
  MapPin,
  Package,
  Paperclip,
  Pencil,
  Plus,
  Trash2,
  Truck,
  Users,
  Wrench,
} from 'lucide-react';
import {
  deletePlanning,
  formatDateFr,
  formatEuro,
  getDashboardData,
  updatePlanning,
  updateTache,
} from '../api/client';
import { BureauRdvDetailModal } from '../components/BureauRdvDetailModal';
import { CommandeDetailDrawer } from '../components/CommandeDetailDrawer';
import { EquipeManagerModal } from '../components/EquipeManagerModal';
import type { NavTab } from '../components/Layout';
import { TerrainPlanningModal } from '../components/TerrainPlanningModal';
import { useToast } from '../components/ToastProvider';
import { getCalendarCategoryTone, getPosteBadgeClass } from '../lib/domain';
import type { AppConfig, Chantier, Commande, DashboardData, PlanningItem } from '../types';

interface DashboardPageProps {
  config: AppConfig;
  chantiers: Chantier[];
  etatsChantier: string[];
  onNavigate: (tab: NavTab, targetId?: number) => void;
  onFilterChantierEtat: (etat: string) => void;
  onEditBon: (cmd: Commande) => void;
  onOpenNewTache?: () => void;
  onOpenPlanningBureau?: () => void;
  onRefreshCounts: () => void;
  onEquipeChange: (nextEquipe: string[], planningChanged?: boolean) => void;
  onFournisseursChange: (nextFournisseurs: string[], commandesChanged?: boolean) => void;
}

const ETAT_CODES: Record<string, string> = {
  'Devis accepté': '01',
  Dessin: '02',
  'Commandes passées': '03',
  'Prêt à Fabriquer': '04',
  'Prêt à Poser': '05',
  'En pose': '06',
  'A facturer': '07',
  Facturé: '08',
};

export function DashboardPage({
  config,
  chantiers,
  etatsChantier,
  onNavigate,
  onFilterChantierEtat,
  onEditBon,
  onOpenNewTache,
  onOpenPlanningBureau,
  onRefreshCounts,
  onEquipeChange,
  onFournisseursChange,
}: DashboardPageProps) {
  const { notify } = useToast();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedCommande, setSelectedCommande] = useState<Commande | null>(null);
  const [selectedBureauRdv, setSelectedBureauRdv] = useState<PlanningItem | null>(null);
  const [terrainModal, setTerrainModal] = useState<{
    open: boolean;
    item: PlanningItem | null;
    defaultPoste: 'Fabrication' | 'Pose';
  }>({
    open: false,
    item: null,
    defaultPoste: 'Pose',
  });
  const [equipeModalOpen, setEquipeModalOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await getDashboardData();
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading || !data) {
    return <div className="empty-state">Chargement du cockpit…</div>;
  }

  const countByEtat = new Map(data.etatsCounts.map((e) => [e.etat, e.count]));

  const markTacheDone = async (id: number) => {
    const updated = await updateTache(id, { statut: 'Terminé' });
    if (updated.chantier_auto_archived) {
      const label = updated.chantier_designation || updated.chantier_numero || '';
      notify(`Tâche terminée · Chantier${label ? ` « ${label} »` : ''} archivé automatiquement`);
    }
    await load();
    onRefreshCounts();
  };

  const togglePrevenu = async (id: number, current: boolean) => {
    await updatePlanning(id, { prevenu: !current });
    await load();
  };

  const openCreateTerrain = (defaultPoste: 'Fabrication' | 'Pose' = 'Pose') => {
    setTerrainModal({ open: true, item: null, defaultPoste });
  };

  const openEditTerrain = (item: PlanningItem) => {
    setTerrainModal({
      open: true,
      item,
      defaultPoste: item.poste === 'Fabrication' ? 'Fabrication' : 'Pose',
    });
  };

  const handleDeletePlanningItem = async (item: PlanningItem) => {
    if (!confirm('Supprimer ce créneau ?')) return;
    await deletePlanning(item.id);
    await load();
    notify('Créneau supprimé', 'info');
  };

  const totalACompleter =
    data.aCompleter.chantiers.length +
    data.aCompleter.commandes.length +
    data.aCompleter.planning.length;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Cockpit Chantiers</h1>
          <p className="page-subtitle">
            Vue d’ensemble des chantiers actifs · {formatDateFr(data.today)}
          </p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onNavigate('chronologie')}
          >
            Chronologie
          </button>
          {onOpenNewTache && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onOpenNewTache}
            >
              <Plus size={14} /> Tâche terrain
            </button>
          )}
        </div>
      </div>

      <div className="kpi-strip">
        {etatsChantier
          .filter((e) => (e !== 'Facturé' && e !== 'Dessin') || (countByEtat.get(e) || 0) > 0)
          .map((etat) => {
            const count = countByEtat.get(etat) || 0;
            const isActiveFocus = etat === 'Prêt à Fabriquer' && count > 0;
            return (
              <button
                key={etat}
                type="button"
                className={`kpi-tile clickable ${isActiveFocus ? 'is-focus' : ''}`}
                onClick={() => onFilterChantierEtat(etat)}
              >
                <span className="kpi-code">{ETAT_CODES[etat] || '—'}</span>
                <span className="kpi-value">{count}</span>
                <span className="kpi-label">{etat}</span>
              </button>
            );
          })}
        <button
          type="button"
          className="kpi-tile clickable is-dept"
          onClick={() => onNavigate('dept-chantiers')}
        >
          <span className="kpi-code">BPU</span>
          <span className="kpi-value">{data.deptActifs}</span>
          <span className="kpi-label">Dépt en cours</span>
        </button>
      </div>

      <div className="cockpit-grid">
        {/* Prêt à Fabriquer */}
        <section className="panel">
          <div className="panel-head">
            <h2>
              <Wrench size={16} />
              Prêt à Fabriquer ({data.chantiersPretAFabriquer.length})
            </h2>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onFilterChantierEtat('Prêt à Fabriquer')}
            >
              Tout voir
            </button>
          </div>
          {data.chantiersPretAFabriquer.length === 0 ? (
            <div className="empty-state">Aucun chantier prêt à fabriquer.</div>
          ) : (
            <div className="sheet-list">
              {data.chantiersPretAFabriquer.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  className="sheet-row sheet-row-action"
                  onClick={() => onNavigate('chantiers', ch.id)}
                >
                  <span className="sheet-row-main">
                    {ch.numero ? <span className="num-badge">{ch.numero}</span> : <span className="badge amber">Sans N°</span>}
                    <span className="sheet-row-title" title={ch.designation}>
                      {ch.designation}
                    </span>
                  </span>
                  <span className="tabular text-muted text-sm">{formatEuro(ch.montant_marche)}</span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Prêt à Poser */}
        <section className="panel">
          <div className="panel-head">
            <h2>
              <HardHat size={16} />
              Prêt à Poser ({data.chantiersPretAPoser.length})
            </h2>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onFilterChantierEtat('Prêt à Poser')}
            >
              Tout voir
            </button>
          </div>
          {data.chantiersPretAPoser.length === 0 ? (
            <div className="empty-state">Aucun chantier prêt à poser.</div>
          ) : (
            <div className="sheet-list">
              {data.chantiersPretAPoser.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  className="sheet-row sheet-row-action"
                  onClick={() => onNavigate('chantiers', ch.id)}
                >
                  <span className="sheet-row-main">
                    {ch.numero ? <span className="num-badge">{ch.numero}</span> : <span className="badge amber">Sans N°</span>}
                    <span className="sheet-row-title" title={ch.designation}>
                      {ch.designation}
                    </span>
                  </span>
                  <span className="tabular text-muted text-sm">{formatEuro(ch.montant_marche)}</span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Tâches urgentes */}
        <section className="panel">
          <div className="panel-head">
            <h2>
              <ClipboardList size={16} />
              Tâches prioritaires ({data.tachesUrgentes.length})
            </h2>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('taches')}>
              Tout voir
            </button>
          </div>
          <div className="table-wrap">
            {data.tachesUrgentes.length === 0 ? (
              <div className="empty-state">Aucune tâche en cours.</div>
            ) : (
              <table className="data-table">
                <tbody>
                  {data.tachesUrgentes.slice(0, 10).map((t) => (
                    <tr
                      key={t.id}
                      className={`clickable ${t.en_retard ? 'is-conflict' : ''}`}
                      onClick={() => onNavigate('taches', t.id)}
                    >
                      <td style={{ width: 34 }} onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          title="Marquer terminé"
                          aria-label={`Marquer la tâche « ${t.titre} » comme terminée`}
                          onClick={() => markTacheDone(t.id)}
                        >
                          <CheckCircle2 size={15} />
                        </button>
                      </td>
                      <td>
                        <div className="flex-row" style={{ gap: 6 }}>
                          <span style={{ fontWeight: 600 }}>{t.titre}</span>
                          {t.contenu_md && <FileText size={13} className="text-muted" />}
                        </div>
                        <div className="flex-row text-muted text-sm" style={{ flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                          <span>
                            {t.chantier_numero ? `${t.chantier_numero} · ` : ''}
                            {t.chantier_designation || 'Sans chantier'}
                          </span>
                          {t.type && <span className="badge inline-show-sm">{t.type}</span>}
                        </div>
                      </td>
                      <td className="col-hide-sm">{t.type && <span className="badge">{t.type}</span>}</td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {t.date_limite ? (
                          <span className={`badge ${t.en_retard ? 'red' : 'neutral'}`}>
                            {t.en_retard && <AlertTriangle size={12} />}
                            {formatDateFr(t.date_limite)}
                          </span>
                        ) : (
                          <span className="text-muted text-sm">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Livraisons / Départs proches */}
        <section className="panel">
          <div className="panel-head">
            <h2>
              <Truck size={16} />
              Livraisons &amp; Départs proches ({data.livraisonsProches.length})
            </h2>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('commandes')}>
              Toutes
            </button>
          </div>
          <div className="table-wrap">
            {data.livraisonsProches.length === 0 ? (
              <div className="empty-state">Aucune livraison ou départ prévu sous 14 jours.</div>
            ) : (
              <table className="data-table">
                <tbody>
                  {data.livraisonsProches.slice(0, 10).map((c) => (
                    <tr
                      key={c.id}
                      className={`clickable ${c.meta.tone === 'red' ? 'is-conflict' : ''}`}
                      onClick={() => setSelectedCommande(c)}
                    >
                      <td>
                        <div className="flex-row">
                          {c.chantier_numero && <span className="num-badge">{c.chantier_numero}</span>}
                          <strong>{c.article}</strong>
                        </div>
                        <div className="text-muted text-sm">
                          {c.fournisseur || 'Fournisseur N/C'} · {c.destination}
                        </div>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <span className={`badge ${c.meta.tone}`}>{c.meta.label}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* À compléter */}
        <section className="panel">
          <div className="panel-head panel-head-hold">
            <h2>
              <AlertTriangle size={16} />
              À compléter ({totalACompleter})
            </h2>
          </div>
          {totalACompleter === 0 ? (
            <div className="empty-state">Toutes les fiches actives sont complètes.</div>
          ) : (
            <div className="sheet-list">
              {data.aCompleter.chantiers.length > 0 && (
                <>
                  <div className="panel-subhead">
                    Chantiers sans N° ou sans montant ({data.aCompleter.chantiers.length})
                  </div>
                  {data.aCompleter.chantiers.slice(0, 6).map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      className="sheet-row sheet-row-action is-hold"
                      onClick={() => onNavigate('chantiers', ch.id)}
                    >
                      <span className="sheet-row-main">
                        {ch.numero ? <span className="num-badge">{ch.numero}</span> : <span className="badge amber">Sans N°</span>}
                        <span className="sheet-row-title">{ch.designation}</span>
                      </span>
                      <span className="badge amber sheet-row-pill">
                        {ch.montant_marche === null ? 'Montant manquant' : formatEuro(ch.montant_marche)}
                      </span>
                    </button>
                  ))}
                </>
              )}

              {data.aCompleter.commandes.length > 0 && (
                <>
                  <div className="panel-subhead">
                    Commandes sans date ou fournisseur ({data.aCompleter.commandes.length})
                  </div>
                  {data.aCompleter.commandes.map((cmd) => (
                    <button
                      key={cmd.id}
                      type="button"
                      className="sheet-row sheet-row-action is-hold"
                      onClick={() => setSelectedCommande(cmd)}
                    >
                      <span className="sheet-row-main">
                        <Package size={14} style={{ flexShrink: 0 }} />
                        <span className="sheet-row-title">
                          {cmd.chantier_numero ? `${cmd.chantier_numero} · ` : ''}{cmd.article}
                        </span>
                      </span>
                      <span className="flex-row" style={{ gap: 4, flexShrink: 0 }}>
                        {!cmd.fournisseur && <span className="badge amber">Fournisseur ?</span>}
                        {!cmd.date_livraison && <span className="badge amber">Date à déterminer</span>}
                      </span>
                    </button>
                  ))}
                </>
              )}

              {data.aCompleter.planning.length > 0 && (
                <>
                  <div className="panel-subhead">
                    Planning à confirmer / équipe à prévenir ({data.aCompleter.planning.length})
                  </div>
                  {data.aCompleter.planning.slice(0, 6).map((p) => (
                    <div
                      key={p.id}
                      className="sheet-row sheet-row-action is-hold clickable"
                      onClick={() => openEditTerrain(p)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openEditTerrain(p);
                        }
                      }}
                    >
                      <div className="sheet-row-main" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
                        <div className="flex-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                          <span className={`badge ${getPosteBadgeClass(p.poste)}`}>{p.poste}</span>
                          <strong>{p.nom}</strong>
                        </div>
                        <div className="flex-row text-muted text-sm" style={{ gap: 6, flexWrap: 'wrap' }}>
                          <span>{p.date_debut ? formatDateFr(p.date_debut) : 'Date à définir'}</span>
                          <span>·</span>
                          {p.equipe.length > 0 ? (
                            p.equipe.map((m) => (
                              <span key={m} className="badge">
                                {m}
                              </span>
                            ))
                          ) : (
                            <span>Équipe non assignée</span>
                          )}
                        </div>
                      </div>
                      <div className="flex-row" style={{ gap: 4, flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="btn btn-sm sheet-row-pill"
                          onClick={() => togglePrevenu(p.id, p.prevenu)}
                        >
                          {p.prevenu ? 'Prévenu' : 'Marquer prévenu'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => openEditTerrain(p)}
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
                    </div>
                  ))}
                </>
              )}
            </div>
          )}
        </section>

        {/* Rendez-vous Bureau · Semaine */}
        <section className="panel">
          <div className="panel-head">
            <h2>
              <Briefcase size={16} />
              Rendez-vous Bureau · {data.semaineBureauLabel} ({data.rdvBureauSemaine.length})
            </h2>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => (onOpenPlanningBureau ? onOpenPlanningBureau() : onNavigate('planning'))}
            >
              Planning Bureau
            </button>
          </div>
          {data.rdvBureauSemaine.length === 0 ? (
            <div className="empty-state">Aucun rendez-vous Bureau cette semaine.</div>
          ) : (
            <div className="sheet-list">
              {data.rdvBureauSemaine.map((p) => {
                const meta = p.bureauMeta;
                const startDate = p.date_debut || '';
                const endDate = p.date_fin || startDate;
                const isToday = Boolean(startDate && startDate <= data.today && endDate >= data.today);
                const isPast = Boolean(endDate && endDate < data.today);
                const dayLabel = startDate
                  ? new Date(`${startDate}T00:00:00`).toLocaleDateString('fr-FR', {
                      weekday: 'short',
                      day: '2-digit',
                      month: 'short',
                    })
                  : 'Sans date';
                const rangeSuffix =
                  p.date_fin && p.date_fin !== p.date_debut ? ` → ${formatDateFr(p.date_fin)}` : '';

                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`sheet-row sheet-row-action cockpit-bureau-row ${isPast ? 'is-past' : ''}`}
                    onClick={() => setSelectedBureauRdv(p)}
                  >
                    <div className="sheet-row-main" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4, width: '100%' }}>
                      <div className="flex-row" style={{ flexWrap: 'wrap', gap: 6 }}>
                        <span className="bureau-time" style={{ textTransform: 'capitalize' }}>
                          {dayLabel}
                          {rangeSuffix}
                        </span>
                        {meta?.horaireLabel && (
                          <span className="badge amber">
                            <Clock size={11} />
                            {meta.horaireLabel}
                          </span>
                        )}
                        {isToday && <span className="badge accent-pill">Aujourd’hui</span>}
                        {meta?.categories.map((cat) => (
                          <span key={cat} className={`badge ${getCalendarCategoryTone(cat)}`}>
                            {cat}
                          </span>
                        ))}
                        {meta && meta.piecesJointes.length > 0 && (
                          <span className="badge neutral">
                            <Paperclip size={11} />
                            {meta.piecesJointes.length} PJ
                          </span>
                        )}
                      </div>
                      <div className="flex-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                        {p.chantier_numero && <span className="num-badge">{p.chantier_numero}</span>}
                        {!p.chantier_numero && p.chantier_designation && (
                          <span className="badge neutral">{p.chantier_designation}</span>
                        )}
                        <strong style={{ textAlign: 'left' }}>{p.nom}</strong>
                      </div>
                      {meta?.lieu && (
                        <div className="bureau-meta-line text-muted text-sm">
                          <MapPin size={12} style={{ flexShrink: 0, marginTop: 2 }} />
                          <span>{meta.lieu}</span>
                        </div>
                      )}
                      {meta?.notes && (
                        <div className="bureau-notes-preview is-compact" style={{ textAlign: 'left' }}>
                          {meta.notes}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Planning Fab & Pose à venir */}
        <section className="panel">
          <div className="panel-head">
            <h2>
              <CalendarDays size={16} />
              Planning Fab &amp; Pose à venir ({data.planningSemaine.length})
            </h2>
            <div className="flex-row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-sm" onClick={() => openCreateTerrain('Pose')}>
                <Plus size={14} /> Créneau
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setEquipeModalOpen(true)}>
                <Users size={14} /> Équipe
              </button>
              <button type="button" className="btn btn-sm" onClick={() => onNavigate('planning')}>
                Planning complet
              </button>
            </div>
          </div>
          <div className="table-wrap">
            {data.planningSemaine.length === 0 ? (
              <div className="empty-state">Aucun créneau Fab &amp; Pose planifié à venir.</div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Chantier</th>
                    <th className="col-hide-sm">Poste</th>
                    <th className="col-hide-sm">Dates</th>
                    <th className="col-hide-sm">Équipe</th>
                    <th style={{ textAlign: 'right' }}>Prévenu</th>
                    <th style={{ textAlign: 'right' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {data.planningSemaine.slice(0, 8).map((p) => (
                    <tr key={p.id} className="clickable" onClick={() => openEditTerrain(p)}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{p.nom}</div>
                        <div className="text-muted text-sm">{p.semaine_label}</div>
                        <div className="flex-row inline-show-sm" style={{ flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                          <span className={`badge ${getPosteBadgeClass(p.poste)}`}>{p.poste}</span>
                          <span className="tabular text-sm">
                            {formatDateFr(p.date_debut)}
                            {p.date_fin && p.date_fin !== p.date_debut ? ` → ${formatDateFr(p.date_fin)}` : ''}
                          </span>
                          {p.equipe.map((m) => (
                            <span key={m} className="badge">
                              {m}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="col-hide-sm">
                        <span className={`badge ${getPosteBadgeClass(p.poste)}`}>{p.poste}</span>
                      </td>
                      <td className="tabular text-sm col-hide-sm">
                        {formatDateFr(p.date_debut)}
                        {p.date_fin && p.date_fin !== p.date_debut ? ` → ${formatDateFr(p.date_fin)}` : ''}
                      </td>
                      <td className="text-sm col-hide-sm">
                        <div className="flex-row" style={{ flexWrap: 'wrap', gap: 4 }}>
                          {p.equipe.length > 0 ? (
                            p.equipe.map((m) => (
                              <span key={m} className="badge">
                                {m}
                              </span>
                            ))
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </div>
                      </td>
                      <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={p.prevenu}
                          onChange={() => togglePrevenu(p.id, p.prevenu)}
                          aria-label={`Prévenu pour ${p.nom}`}
                        />
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => openEditTerrain(p)}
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
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>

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
        onNavigateChantier={(chId) => onNavigate('chantiers', chId)}
        onFournisseursChange={(nextFournisseurs, commandesChanged) => {
          onFournisseursChange(nextFournisseurs, commandesChanged);
          if (commandesChanged) {
            load();
          }
        }}
      />

      <BureauRdvDetailModal
        item={selectedBureauRdv}
        chantiers={chantiers}
        onClose={() => setSelectedBureauRdv(null)}
        onUpdated={load}
        onOpenPlanningBureau={() => (onOpenPlanningBureau ? onOpenPlanningBureau() : onNavigate('planning'))}
        onNavigateChantier={(chId) => onNavigate('chantiers', chId)}
      />

      <TerrainPlanningModal
        open={terrainModal.open}
        item={terrainModal.item}
        defaultPoste={terrainModal.defaultPoste}
        chantiers={chantiers}
        equipe={config.equipe}
        onClose={() => setTerrainModal((prev) => ({ ...prev, open: false, item: null }))}
        onSaved={load}
        onEquipeChange={(nextEquipe, planningChanged) => {
          onEquipeChange(nextEquipe, planningChanged);
          if (planningChanged) load();
        }}
        onNavigateChantier={(chId) => onNavigate('chantiers', chId)}
      />

      <EquipeManagerModal
        open={equipeModalOpen}
        equipe={config.equipe}
        onClose={() => setEquipeModalOpen(false)}
        onEquipeChange={(nextEquipe, planningChanged) => {
          onEquipeChange(nextEquipe, planningChanged);
          if (planningChanged) load();
        }}
      />
    </div>
  );
}
