import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  FileText,
  HardHat,
  Package,
  Truck,
  Wrench,
} from 'lucide-react';
import {
  formatDateFr,
  formatEuro,
  getDashboardData,
  updateCommande,
  updatePlanning,
  updateTache,
} from '../api/client';
import { CommandeDetailDrawer } from '../components/CommandeDetailDrawer';
import type { NavTab } from '../components/Layout';
import type { AppConfig, Chantier, Commande, DashboardData } from '../types';

interface DashboardPageProps {
  config: AppConfig;
  chantiers: Chantier[];
  etatsChantier: string[];
  onNavigate: (tab: NavTab, targetId?: number) => void;
  onFilterChantierEtat: (etat: string) => void;
  onEditBon: (cmd: Commande) => void;
  onRefreshCounts: () => void;
}

export function DashboardPage({
  config,
  chantiers,
  etatsChantier,
  onNavigate,
  onFilterChantierEtat,
  onEditBon,
  onRefreshCounts,
}: DashboardPageProps) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedCommande, setSelectedCommande] = useState<Commande | null>(null);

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

  const markCommandeRecue = async (id: number) => {
    await updateCommande(id, { statut_livraison: 'Reçu' });
    await load();
    onRefreshCounts();
  };

  const markTacheDone = async (id: number) => {
    await updateTache(id, { statut: 'Terminé' });
    await load();
    onRefreshCounts();
  };

  const togglePrevenu = async (id: number, current: boolean) => {
    await updatePlanning(id, { prevenu: !current });
    await load();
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
      </div>

      <div className="kpi-strip">
        {etatsChantier
          .filter((e) => e !== 'Facturé' || (countByEtat.get(e) || 0) > 0)
          .map((etat) => (
            <button
              key={etat}
              type="button"
              className="kpi-tile clickable"
              onClick={() => onFilterChantierEtat(etat)}
            >
              <span className="kpi-value">{countByEtat.get(etat) || 0}</span>
              <span className="kpi-label">{etat}</span>
            </button>
          ))}
        <button
          type="button"
          className="kpi-tile clickable"
          onClick={() => onNavigate('dept-chantiers')}
        >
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
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {data.chantiersPretAFabriquer.length === 0 ? (
              <div className="empty-state">Aucun chantier prêt à fabriquer.</div>
            ) : (
              data.chantiersPretAFabriquer.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  className="nav-item"
                  style={{ border: '1px solid var(--line)' }}
                  onClick={() => onNavigate('chantiers', ch.id)}
                >
                  <span className="nav-item-left" style={{ minWidth: 0 }}>
                    {ch.numero ? <span className="num-badge">{ch.numero}</span> : <span className="badge amber">Sans N°</span>}
                    <span className="truncate-inline" style={{ maxWidth: 260 }} title={ch.designation}>
                      {ch.designation}
                    </span>
                  </span>
                  <span className="tabular text-muted text-sm">{formatEuro(ch.montant_marche)}</span>
                </button>
              ))
            )}
          </div>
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
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {data.chantiersPretAPoser.length === 0 ? (
              <div className="empty-state">Aucun chantier prêt à poser.</div>
            ) : (
              data.chantiersPretAPoser.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  className="nav-item"
                  style={{ border: '1px solid var(--line)' }}
                  onClick={() => onNavigate('chantiers', ch.id)}
                >
                  <span className="nav-item-left" style={{ minWidth: 0 }}>
                    {ch.numero ? <span className="num-badge">{ch.numero}</span> : <span className="badge amber">Sans N°</span>}
                    <span className="truncate-inline" style={{ maxWidth: 260 }} title={ch.designation}>
                      {ch.designation}
                    </span>
                  </span>
                  <span className="tabular text-muted text-sm">{formatEuro(ch.montant_marche)}</span>
                </button>
              ))
            )}
          </div>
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
                      className="clickable"
                      onClick={() => onNavigate('taches', t.id)}
                    >
                      <td style={{ width: 34 }} onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          title="Marquer terminé"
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
                        <div className="text-muted text-sm">
                          {t.chantier_numero ? `${t.chantier_numero} · ` : ''}
                          {t.chantier_designation || 'Sans chantier'}
                        </div>
                      </td>
                      <td>{t.type && <span className="badge">{t.type}</span>}</td>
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
              <div className="empty-state">Aucune livraison en attente sous 14 jours.</div>
            ) : (
              <table className="data-table">
                <tbody>
                  {data.livraisonsProches.slice(0, 10).map((c) => (
                    <tr key={c.id} className="clickable" onClick={() => setSelectedCommande(c)}>
                      <td>
                        <div className="flex-row">
                          {c.chantier_numero && <span className="num-badge">{c.chantier_numero}</span>}
                          <strong>{c.article}</strong>
                        </div>
                        <div className="text-muted text-sm">
                          {c.fournisseur || 'Fournisseur N/C'} · {c.destination}
                        </div>
                      </td>
                      <td>
                        <span className={`badge ${c.meta.tone}`}>{c.meta.label}</span>
                      </td>
                      <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => markCommandeRecue(c.id)}
                        >
                          Reçu
                        </button>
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
          <div className="panel-head">
            <h2>
              <AlertTriangle size={16} />
              À compléter ({totalACompleter})
            </h2>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {totalACompleter === 0 ? (
              <div className="empty-state">Toutes les fiches actives sont complètes.</div>
            ) : (
              <>
                {data.aCompleter.chantiers.length > 0 && (
                  <div>
                    <div className="field-label" style={{ marginBottom: 6 }}>
                      Chantiers sans N° ou sans montant ({data.aCompleter.chantiers.length})
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {data.aCompleter.chantiers.slice(0, 6).map((ch) => (
                        <button
                          key={ch.id}
                          type="button"
                          className="nav-item"
                          style={{ border: '1px solid var(--line)' }}
                          onClick={() => onNavigate('chantiers', ch.id)}
                        >
                          <span className="nav-item-left">
                            {ch.numero ? <span className="num-badge">{ch.numero}</span> : <span className="badge amber">Sans N°</span>}
                            <span>{ch.designation}</span>
                          </span>
                          <span className="text-muted text-sm">
                            {ch.montant_marche === null ? 'Montant manquant' : formatEuro(ch.montant_marche)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {data.aCompleter.commandes.length > 0 && (
                  <div>
                    <div className="field-label" style={{ marginBottom: 6 }}>
                      Commandes sans date ou fournisseur ({data.aCompleter.commandes.length})
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {data.aCompleter.commandes.map((cmd) => (
                        <button
                          key={cmd.id}
                          type="button"
                          className="nav-item"
                          style={{ border: '1px solid var(--line)' }}
                          onClick={() => setSelectedCommande(cmd)}
                        >
                          <span className="nav-item-left" style={{ minWidth: 0 }}>
                            <Package size={14} />
                            <span className="truncate-inline" style={{ maxWidth: 260 }}>
                              {cmd.chantier_numero ? `${cmd.chantier_numero} · ` : ''}{cmd.article}
                            </span>
                          </span>
                          <span className="flex-row" style={{ gap: 4, flexShrink: 0 }}>
                            {!cmd.fournisseur && <span className="badge amber">Fournisseur ?</span>}
                            {!cmd.date_livraison && <span className="badge amber">Date à déterminer</span>}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {data.aCompleter.planning.length > 0 && (
                  <div>
                    <div className="field-label" style={{ marginBottom: 6 }}>
                      Planning à confirmer / équipe à prévenir ({data.aCompleter.planning.length})
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {data.aCompleter.planning.slice(0, 6).map((p) => (
                        <div
                          key={p.id}
                          className="flex-between"
                          style={{ padding: '6px 10px', border: '1px solid var(--line)', borderRadius: 6 }}
                        >
                          <div>
                            <strong>{p.nom}</strong>{' '}
                            <span className="text-muted text-sm">· {p.poste} ({formatDateFr(p.date_debut)})</span>
                          </div>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => togglePrevenu(p.id, p.prevenu)}
                          >
                            {p.prevenu ? 'Prévenu' : 'Marquer prévenu'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        {/* Planning à venir */}
        <section className="panel">
          <div className="panel-head">
            <h2>
              <CalendarDays size={16} />
              Planning à venir ({data.planningSemaine.length})
            </h2>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('planning')}>
              Planning complet
            </button>
          </div>
          <div className="table-wrap">
            {data.planningSemaine.length === 0 ? (
              <div className="empty-state">Aucun créneau planifié à venir.</div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Chantier</th>
                    <th>Poste</th>
                    <th>Dates</th>
                    <th>Équipe</th>
                    <th>Prévenu</th>
                  </tr>
                </thead>
                <tbody>
                  {data.planningSemaine.slice(0, 8).map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{p.nom}</div>
                        <div className="text-muted text-sm">{p.semaine_label}</div>
                      </td>
                      <td>
                        <span className={`badge ${p.poste === 'Fabrication' ? 'purple' : 'blue'}`}>{p.poste}</span>
                      </td>
                      <td className="tabular text-sm">
                        {formatDateFr(p.date_debut)}
                        {p.date_fin && p.date_fin !== p.date_debut ? ` → ${formatDateFr(p.date_fin)}` : ''}
                      </td>
                      <td className="text-sm">{p.equipe.join(', ') || '—'}</td>
                      <td>
                        <input
                          type="checkbox"
                          checked={p.prevenu}
                          onChange={() => togglePrevenu(p.id, p.prevenu)}
                          aria-label={`Prévenu pour ${p.nom}`}
                        />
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
      />
    </div>
  );
}
