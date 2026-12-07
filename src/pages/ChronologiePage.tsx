import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ArrowRight,
  CalendarCheck2,
  CalendarClock,
  FileText,
  Sparkles,
} from 'lucide-react';
import {
  formatDateFr,
  listChantiers,
  updateChantier,
  updateCommande,
} from '../api/client';
import {
  computeChantierReadiness,
  computeWeekLabel,
  formatShortDateFr,
  getChantierChronoDate,
  getCommandeChronoDate,
  todayIso,
  type ChantierReadiness,
  type LotReadiness,
} from '../lib/domain';
import { useToast } from '../components/ToastProvider';
import type { AppConfig, Chantier, Commande } from '../types';

interface ChronologiePageProps {
  config: AppConfig;
  onEditBon: (cmd: Commande) => void;
  onNavigateChantier: (chantierId: number) => void;
  onRefreshCounts: () => void;
}

type ChronoViewMode = 'date-chantier' | 'chantier';
type QuickFilter = 'Tous' | 'suggestions' | 'pending' | 'green' | 'tbd';

interface EnrichedChantier {
  chantier: Chantier;
  readiness: ChantierReadiness;
  allCommandes: Commande[];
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

function formatLongDateFr(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function getDateBadge(dateKey: string, today: string): { label: string; tone: string } {
  if (dateKey === '__TBD__') return { label: 'À déterminer', tone: 'amber' };
  if (dateKey === today) return { label: "Aujourd'hui", tone: 'blue' };
  if (dateKey < today) return { label: 'Passé / Échu', tone: 'neutral' };
  return { label: 'À venir', tone: 'green' };
}

export function ChronologiePage({
  config,
  onEditBon,
  onNavigateChantier,
  onRefreshCounts,
}: ChronologiePageProps) {
  const { notify } = useToast();
  const [chantiers, setChantiers] = useState<Chantier[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<ChronoViewMode>('date-chantier');
  const [query, setQuery] = useState('');
  const [etatFilter, setEtatFilter] = useState('Tous');
  const [destFilter, setDestFilter] = useState<'Toutes' | 'Fab' | 'Pose'>('Toutes');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('Tous');
  const [sortAsc, setSortAsc] = useState(false);
  const today = useMemo(() => todayIso(), []);

  const load = async (): Promise<Chantier[]> => {
    setLoading(true);
    try {
      const data = await listChantiers({ archive: 'Actif' });
      setChantiers(data);
      return data;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const enrichedList = useMemo<EnrichedChantier[]>(() => {
    return chantiers.map((ch) => {
      const fab = (ch.commandes_fab || []).filter((c) => c.statut_livraison !== 'Annulé');
      const pose = (ch.commandes_pose || []).filter((c) => c.statut_livraison !== 'Annulé');
      const allCommandes = [...fab, ...pose];
      return {
        chantier: ch,
        readiness: computeChantierReadiness(ch),
        allCommandes,
      };
    });
  }, [chantiers]);

  const kpis = useMemo(() => {
    let suggestions = 0;
    let fabGreen = 0;
    let poseGreen = 0;
    let sansDate = 0;
    for (const item of enrichedList) {
      if (item.readiness.suggestedEtat) suggestions++;
      if (item.readiness.fab.allGreen) fabGreen++;
      if (item.readiness.pose.allGreen) poseGreen++;
      sansDate += item.allCommandes.filter(
        (c) => !c.meta.isLivree && !c.date_livraison
      ).length;
    }
    return { suggestions, fabGreen, poseGreen, sansDate };
  }, [enrichedList]);

  const matchesSearch = (ch: Chantier, cmds: Commande[]): boolean => {
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    if (
      ch.numero.toLowerCase().includes(q) ||
      ch.designation.toLowerCase().includes(q) ||
      ch.etat.toLowerCase().includes(q)
    ) {
      return true;
    }
    return cmds.some(
      (c) =>
        c.article.toLowerCase().includes(q) ||
        c.meta.fournisseur.toLowerCase().includes(q)
    );
  };

  const filteredChantiers = useMemo(() => {
    return enrichedList
      .map((item) => {
        const destCommandes = item.allCommandes.filter((c) => {
          if (destFilter === 'Fab') return c.destination === 'Fab';
          if (destFilter === 'Pose') return c.destination === 'Pose' || c.destination === 'Fourniture Seul';
          return true;
        });
        return { ...item, destCommandes };
      })
      .filter(({ chantier, readiness, destCommandes }) => {
        if (destCommandes.length === 0) return false;
        if (etatFilter !== 'Tous' && chantier.etat !== etatFilter) return false;
        if (quickFilter === 'suggestions' && !readiness.suggestedEtat) return false;
        if (quickFilter === 'pending') {
          const hasPending = destCommandes.some((c) => !c.meta.isLivree);
          if (!hasPending) return false;
        }
        if (quickFilter === 'tbd') {
          const hasTbd = destCommandes.some(
            (c) => !c.meta.isLivree && !c.date_livraison
          );
          if (!hasTbd) return false;
        }
        if (quickFilter === 'green') {
          const relevantAllGreen =
            destFilter === 'Fab'
              ? readiness.fab.allGreen
              : destFilter === 'Pose'
                ? readiness.pose.allGreen
                : readiness.fab.allGreen || readiness.pose.allGreen;
          if (!relevantAllGreen) return false;
        }
        return matchesSearch(chantier, destCommandes);
      });
  }, [enrichedList, etatFilter, destFilter, quickFilter, query]);

  const dateGroups = useMemo(() => {
    const byDate = new Map<
      string,
      Array<{ chantier: Chantier; readiness: ChantierReadiness; commandes: Commande[] }>
    >();

    for (const { chantier, readiness, destCommandes } of filteredChantiers) {
      const visibleCommandes =
        quickFilter === 'tbd'
          ? destCommandes.filter((cmd) => !cmd.meta.isLivree && !cmd.date_livraison)
          : destCommandes;
      if (visibleCommandes.length === 0) continue;

      const dateKey =
        quickFilter === 'tbd'
          ? '__TBD__'
          : getChantierChronoDate(readiness, destFilter) || '__TBD__';

      const sortedCommandes = [...visibleCommandes].sort((a, b) => {
        const da = getCommandeChronoDate(a) || '9999-12-31';
        const db = getCommandeChronoDate(b) || '9999-12-31';
        return sortAsc ? da.localeCompare(db) : db.localeCompare(da);
      });

      if (!byDate.has(dateKey)) byDate.set(dateKey, []);
      byDate.get(dateKey)!.push({ chantier, readiness, commandes: sortedCommandes });
    }

    const sortedKeys = Array.from(byDate.keys()).sort((a, b) => {
      if (a === '__TBD__' && b === '__TBD__') return 0;
      if (a === '__TBD__') return -1;
      if (b === '__TBD__') return 1;
      return sortAsc ? a.localeCompare(b) : b.localeCompare(a);
    });

    return sortedKeys.map((dateKey) => {
      const chantierBlocks = byDate.get(dateKey)!.sort((a, b) =>
        (b.chantier.sort_key || '').localeCompare(a.chantier.sort_key || '') ||
        a.chantier.numero.localeCompare(b.chantier.numero)
      );
      const totalCmds = chantierBlocks.reduce((acc, blk) => acc + blk.commandes.length, 0);
      return { dateKey, chantierBlocks, totalCmds };
    });
  }, [filteredChantiers, destFilter, sortAsc, quickFilter]);

  const sortedChantierCards = useMemo(() => {
    return [...filteredChantiers].sort((a, b) => {
      const da = getChantierChronoDate(a.readiness, destFilter);
      const db = getChantierChronoDate(b.readiness, destFilter);
      if (!da && !db) {
        return (
          (b.chantier.sort_key || '').localeCompare(a.chantier.sort_key || '') ||
          a.chantier.numero.localeCompare(b.chantier.numero)
        );
      }
      if (!da) return -1;
      if (!db) return 1;
      return sortAsc ? da.localeCompare(db) : db.localeCompare(da);
    });
  }, [filteredChantiers, destFilter, sortAsc]);

  const handleChangeChantierEtat = async (ch: Chantier, nextEtat: string) => {
    if (ch.etat === nextEtat) return;
    const prev = chantiers;
    setChantiers((list) => list.map((item) => (item.id === ch.id ? { ...item, etat: nextEtat } : item)));
    try {
      await updateChantier(ch.id, { etat: nextEtat });
      onRefreshCounts();
      notify(`${ch.numero ? `${ch.numero} · ` : ''}${ch.designation} → ${nextEtat}`);
    } catch (err: any) {
      setChantiers(prev);
      notify(err.message || 'Impossible de modifier le statut', 'error');
    }
  };

  const handleInlineDateChange = async (cmd: Commande, nextDate: string, ch: Chantier) => {
    const val = nextDate || null;
    try {
      await updateCommande(cmd.id, { date_livraison: val });
      const fresh = await load();
      onRefreshCounts();

      const updatedCh = fresh.find((item) => item.id === ch.id);
      if (updatedCh) {
        const nextReadiness = computeChantierReadiness(updatedCh);
        if (cmd.destination === 'Fab' && nextReadiness.fab.allGreen) {
          notify(
            `Lot Fab tout au vert (${formatDateFr(nextReadiness.fab.greenDate)}) pour ${ch.numero || ch.designation}`
          );
          return;
        }
        if (cmd.destination !== 'Fab' && nextReadiness.pose.allGreen) {
          notify(
            `Lot Pose tout au vert (${formatDateFr(nextReadiness.pose.greenDate)}) pour ${ch.numero || ch.designation}`
          );
          return;
        }
      }
      notify(val ? `Date mise à jour (${formatDateFr(val)})` : 'Date retirée');
    } catch (err: any) {
      notify(err.message || 'Erreur lors de la mise à jour de la date', 'error');
    }
  };

  const renderLotBadge = (label: string, lot: LotReadiness) => {
    if (lot.totalCount === 0) return null;
    if (lot.allGreen) {
      return (
        <span className="badge green">
          ✓ {label} au vert{lot.greenDate ? ` · ${formatDateFr(lot.greenDate)}` : ''}
        </span>
      );
    }
    const tone = lot.missingDateCount > 0 ? 'amber' : 'blue';
    const suffix = lot.expectedGreenDate
      ? ` · prévu ${formatDateFr(lot.expectedGreenDate)}`
      : lot.missingDateCount > 0
        ? ` · ${lot.missingDateCount} à dater`
        : '';
    return (
      <span className={`badge ${tone}`}>
        {label} {lot.receivedCount}/{lot.totalCount}
        {suffix}
      </span>
    );
  };

  const renderChantierHeader = (ch: Chantier, readiness: ChantierReadiness) => (
    <div className="chrono-chantier-head">
      <div className="flex-row" style={{ flexWrap: 'wrap', gap: 8, minWidth: 0 }}>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ padding: '2px 6px', fontWeight: 700, fontSize: 14, textAlign: 'left' }}
          onClick={() => onNavigateChantier(ch.id)}
          title="Ouvrir la fiche complète du chantier"
        >
          {ch.numero && <span className="num-badge">{ch.numero}</span>}
          <span>{ch.designation}</span>
        </button>
        {renderLotBadge('Fab', readiness.fab)}
        {renderLotBadge('Pose', readiness.pose)}
      </div>

      <div className="flex-row" style={{ flexWrap: 'wrap', gap: 6 }}>
        {readiness.suggestedEtat && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            title={readiness.suggestedReason || undefined}
            onClick={() => handleChangeChantierEtat(ch, readiness.suggestedEtat!)}
          >
            <Sparkles size={13} />
            <ArrowRight size={13} />
            {readiness.suggestedEtat}
          </button>
        )}
        <select
          className="select"
          style={{ width: 175, minHeight: 30, padding: '2px 8px', fontSize: 12.5, fontWeight: 600 }}
          value={ch.etat}
          onChange={(e) => handleChangeChantierEtat(ch, e.target.value)}
          aria-label={`Statut du chantier ${ch.designation}`}
        >
          {config.etatsChantier.map((et) => (
            <option key={et} value={et}>{et}</option>
          ))}
        </select>
      </div>
    </div>
  );

  const renderCommandeRow = (c: Commande, ch: Chantier) => (
    <div key={c.id} className="chrono-cmd-row">
      <div className="flex-row" style={{ flexWrap: 'wrap', gap: 8, minWidth: 0, flex: 1 }}>
        <span className={`badge ${c.destination === 'Fab' ? 'blue' : c.destination === 'Pose' ? 'red' : 'green'}`}>
          {c.destination}
        </span>
        <strong style={{ fontSize: 13 }}>{c.article}</strong>
        <span className="text-muted text-sm">· {c.meta.fournisseur || 'Fournisseur N/C'}</span>
      </div>
      <div className="flex-row" style={{ flexWrap: 'wrap', gap: 6 }}>
        <input
          type="date"
          className="input"
          style={{ width: 130, minHeight: 28, padding: '2px 6px', fontSize: 12 }}
          value={c.date_livraison || ''}
          onChange={(e) => handleInlineDateChange(c, e.target.value, ch)}
          aria-label={`Date pour ${c.article}`}
        />
        <span className={`badge ${c.meta.tone}`}>{c.meta.label}</span>
        <button type="button" className="btn btn-sm" onClick={() => onEditBon(c)}>
          <FileText size={13} /> {c.has_bon ? 'Bon' : 'Éditer'}
        </button>
      </div>
    </div>
  );

  const renderLotSection = (title: string, lot: LotReadiness, cmds: Commande[], ch: Chantier) => {
    const sorted = [...cmds].sort((a, b) => {
      const da = getCommandeChronoDate(a) || '9999-12-31';
      const db = getCommandeChronoDate(b) || '9999-12-31';
      return sortAsc ? da.localeCompare(db) : db.localeCompare(da);
    });

    return (
      <div className="chrono-lot-box">
        <div className="chrono-lot-head">
          <div className="flex-row" style={{ gap: 6 }}>
            <strong>{title}</strong>
            <span className="nav-count">{lot.receivedCount}/{lot.totalCount}</span>
          </div>
          {lot.totalCount === 0 ? (
            <span className="text-muted text-sm">Aucune commande</span>
          ) : lot.allGreen ? (
            <span className="badge green">
              ✓ Tout au vert{lot.greenDate ? ` le ${formatDateFr(lot.greenDate)}` : ''}
            </span>
          ) : lot.expectedGreenDate ? (
            <span className="badge blue">Complet prévu le {formatDateFr(lot.expectedGreenDate)}</span>
          ) : (
            <span className="badge amber">
              {lot.missingDateCount} date(s) à déterminer
            </span>
          )}
        </div>
        {sorted.length > 0 && (
          <div className="chrono-cmd-list">
            {sorted.map((c) => renderCommandeRow(c, ch))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="flex-row" style={{ gap: 10 }}>
            <CalendarCheck2 size={22} />
            Chronologie &amp; Statuts chantiers
          </h1>
          <p className="page-subtitle">
            Chaque chantier affiché une seule fois à sa dernière date · passage au vert Fab / Pose et mise à jour du statut
          </p>
        </div>
        <div className="header-actions">
          <div className="tabs">
            <button
              type="button"
              className={`tab-btn ${viewMode === 'date-chantier' ? 'active' : ''}`}
              onClick={() => setViewMode('date-chantier')}
            >
              Par date → chantier
            </button>
            <button
              type="button"
              className={`tab-btn ${viewMode === 'chantier' ? 'active' : ''}`}
              onClick={() => setViewMode('chantier')}
            >
              Par chantier
            </button>
          </div>
        </div>
      </div>

      {/* KPI bandeau */}
      <div className="kpi-strip">
        <button
          type="button"
          className="kpi-tile clickable"
          onClick={() => setQuickFilter((cur) => (cur === 'suggestions' ? 'Tous' : 'suggestions'))}
        >
          <span className="kpi-value">{kpis.suggestions}</span>
          <span className="kpi-label">À faire évoluer</span>
        </button>
        <button
          type="button"
          className="kpi-tile clickable"
          onClick={() => {
            setDestFilter('Fab');
            setQuickFilter('green');
          }}
        >
          <span className="kpi-value">{kpis.fabGreen}</span>
          <span className="kpi-label">Fab tout au vert</span>
        </button>
        <button
          type="button"
          className="kpi-tile clickable"
          onClick={() => {
            setDestFilter('Pose');
            setQuickFilter('green');
          }}
        >
          <span className="kpi-value">{kpis.poseGreen}</span>
          <span className="kpi-label">Pose tout au vert</span>
        </button>
        <button
          type="button"
          className="kpi-tile clickable"
          onClick={() => setQuickFilter((cur) => (cur === 'tbd' ? 'Tous' : 'tbd'))}
        >
          <span className="kpi-value">{kpis.sansDate}</span>
          <span className="kpi-label flex-row" style={{ gap: 4 }}>
            <CalendarClock size={13} /> Dates à déterminer
          </span>
        </button>
      </div>

      {/* Filtres */}
      <div className="filters-bar">
        <input
          className="input search-input"
          placeholder="Rechercher N° chantier, désignation, article, fournisseur…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select className="select" value={etatFilter} onChange={(e) => setEtatFilter(e.target.value)}>
          <option value="Tous">Tous les états</option>
          {config.etatsChantier.map((e) => (
            <option key={e} value={e}>{e}</option>
          ))}
        </select>
        <select
          className="select"
          value={destFilter}
          onChange={(e) => setDestFilter(e.target.value as 'Toutes' | 'Fab' | 'Pose')}
        >
          <option value="Toutes">Fab + Pose</option>
          <option value="Fab">Fab</option>
          <option value="Pose">Pose</option>
        </select>
        <select
          className="select"
          value={quickFilter}
          onChange={(e) => setQuickFilter(e.target.value as QuickFilter)}
        >
          <option value="Tous">Tous les chantiers</option>
          <option value="tbd">Dates à déterminer</option>
          <option value="suggestions">À faire évoluer</option>
          <option value="pending">Avec commandes en attente</option>
          <option value="green">Tout au vert (Fab ou Pose)</option>
        </select>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setSortAsc((v) => !v)}
          title="Inverser l'ordre chronologique"
        >
          <ArrowDownUp size={14} />
          {sortAsc ? '↑ Chronologique' : '↓ Récent d’abord'}
        </button>
      </div>

      {loading ? (
        <div className="panel"><div className="empty-state">Chargement de la chronologie…</div></div>
      ) : filteredChantiers.length === 0 ? (
        <div className="panel">
          <div className="empty-state">Aucun chantier / commande correspondant aux filtres.</div>
        </div>
      ) : viewMode === 'date-chantier' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {dateGroups.map(({ dateKey, chantierBlocks, totalCmds }) => {
            const badge = getDateBadge(dateKey, today);
            return (
              <section key={dateKey} className="chrono-date-group">
                <div className="chrono-date-head">
                  <div className="flex-row" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <strong style={{ textTransform: 'capitalize', fontSize: 15 }}>
                      {dateKey === '__TBD__' ? 'Dates à déterminer' : formatLongDateFr(dateKey)}
                    </strong>
                    {dateKey !== '__TBD__' && (
                      <span className="badge neutral">{computeWeekLabel(dateKey)}</span>
                    )}
                    <span className={`badge ${badge.tone}`}>{badge.label}</span>
                  </div>
                  <span className="text-muted text-sm tabular">
                    {chantierBlocks.length} chantier(s) · {totalCmds} commande(s)
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {chantierBlocks.map(({ chantier, readiness, commandes }) => {
                    const fabCmds = commandes.filter((c) => c.destination === 'Fab');
                    const poseCmds = commandes.filter((c) => c.destination !== 'Fab');
                    return (
                      <div key={`${dateKey}-${chantier.id}`} className="chrono-chantier-card">
                        {renderChantierHeader(chantier, readiness)}
                        {destFilter === 'Toutes' ? (
                          <div className="grid-2">
                            {renderLotSection('Fabrication (Fab)', readiness.fab, fabCmds, chantier)}
                            {renderLotSection('Pose / Fourniture', readiness.pose, poseCmds, chantier)}
                          </div>
                        ) : destFilter === 'Fab' ? (
                          renderLotSection('Fabrication (Fab)', readiness.fab, fabCmds, chantier)
                        ) : (
                          renderLotSection('Pose / Fourniture', readiness.pose, poseCmds, chantier)
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {sortedChantierCards.map(({ chantier, readiness }) => {
            const fabCmds = (chantier.commandes_fab || []).filter((c) => c.statut_livraison !== 'Annulé');
            const poseCmds = (chantier.commandes_pose || []).filter((c) => c.statut_livraison !== 'Annulé');
            const chronoDate = getChantierChronoDate(readiness, destFilter);
            return (
              <div key={chantier.id} className="chrono-chantier-card">
                <div className="flex-between" style={{ flexWrap: 'wrap', gap: 8, marginBottom: 4 }}>
                  <div className="flex-row" style={{ gap: 6 }}>
                    <span className={`badge ${ETAT_TONE[chantier.etat] || 'neutral'}`}>{chantier.etat}</span>
                    <span className="text-muted text-sm">
                      {chronoDate
                        ? `Dernière date : ${formatShortDateFr(chronoDate)} (${formatDateFr(chronoDate)})`
                        : 'Dates à déterminer'}
                    </span>
                  </div>
                </div>
                {renderChantierHeader(chantier, readiness)}
                <div className="grid-2" style={{ marginTop: 10 }}>
                  {renderLotSection('Fabrication (Fab)', readiness.fab, fabCmds, chantier)}
                  {renderLotSection('Pose / Fourniture', readiness.pose, poseCmds, chantier)}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
