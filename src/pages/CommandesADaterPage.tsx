import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Check, CheckCircle2, FileText, Package, Trash2 } from 'lucide-react';
import {
  deleteCommande,
  formatDateFr,
  listCommandes,
  updateCommande,
} from '../api/client';
import { useToast } from '../components/ToastProvider';
import type { AppConfig, Commande } from '../types';

interface CommandesADaterPageProps {
  config: AppConfig;
  onOpenNewBon: () => void;
  onEditBon: (cmd: Commande) => void;
  onNavigateCommandes: () => void;
  onNavigateChantier: (chantierId: number) => void;
  onRefreshCounts: () => void;
}

type GroupMode = 'list' | 'fournisseur' | 'chantier';

export function CommandesADaterPage({
  config,
  onOpenNewBon,
  onEditBon,
  onNavigateCommandes,
  onNavigateChantier,
  onRefreshCounts,
}: CommandesADaterPageProps) {
  const { notify } = useToast();
  const [commandes, setCommandes] = useState<Commande[]>([]);
  const [loading, setLoading] = useState(true);
  const [groupMode, setGroupMode] = useState<GroupMode>('list');
  const [dest, setDest] = useState('Toutes');
  const [fournisseur, setFournisseur] = useState('Tous');
  const [statut, setStatut] = useState('Tous');
  const [query, setQuery] = useState('');
  const [draftDates, setDraftDates] = useState<Record<number, string>>({});
  const [savingId, setSavingId] = useState<number | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await listCommandes({
        sansDateOnly: true,
        destination: dest,
        fournisseur,
        statut_livraison: statut,
        q: query,
      });
      setCommandes(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [dest, fournisseur, statut, query]);

  const commitDate = async (cmd: Commande) => {
    const val = draftDates[cmd.id];
    if (!val) return;
    setSavingId(cmd.id);
    try {
      await updateCommande(cmd.id, { date_livraison: val });
      setDraftDates((prev) => {
        const next = { ...prev };
        delete next[cmd.id];
        return next;
      });
      await load();
      onRefreshCounts();
      notify(`Date enregistrée (${formatDateFr(val)})`);
    } catch (err: any) {
      notify(err.message || "Erreur lors de l'enregistrement de la date", 'error');
    } finally {
      setSavingId(null);
    }
  };

  const handleFournisseurChange = async (cmd: Commande, nextFournisseur: string) => {
    await updateCommande(cmd.id, { fournisseur: nextFournisseur });
    await load();
    notify('Fournisseur mis à jour');
  };

  const handleStatutChange = async (cmd: Commande, nextStatut: string) => {
    await updateCommande(cmd.id, { statut_livraison: nextStatut });
    await load();
    onRefreshCounts();
    notify(`Statut mis à jour : ${nextStatut}`);
  };

  const removeCmd = async (id: number) => {
    if (!confirm('Supprimer cette commande ?')) return;
    await deleteCommande(id);
    await load();
    onRefreshCounts();
    notify('Commande supprimée', 'info');
  };

  const groupedSections = useMemo(() => {
    if (groupMode === 'list') {
      return [{ key: 'all', title: 'Toutes les commandes à dater', items: commandes, chantierId: null as number | null }];
    }

    const map = new Map<string, { key: string; title: string; items: Commande[]; chantierId: number | null }>();
    for (const c of commandes) {
      if (groupMode === 'fournisseur') {
        const key = c.meta.fournisseur || '__NON_RENSEIGNE__';
        const title = c.meta.fournisseur || 'Fournisseur non renseigné';
        if (!map.has(key)) map.set(key, { key, title, items: [], chantierId: null });
        map.get(key)!.items.push(c);
      } else {
        const key = c.chantier_id ? `ch-${c.chantier_id}` : '__SANS_CHANTIER__';
        const title = c.chantier_id
          ? `${c.chantier_numero ? `${c.chantier_numero} · ` : ''}${c.chantier_designation || 'Chantier'}`
          : 'Sans chantier associé';
        if (!map.has(key)) map.set(key, { key, title, items: [], chantierId: c.chantier_id });
        map.get(key)!.items.push(c);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.title.localeCompare(b.title, 'fr'));
  }, [commandes, groupMode]);

  const renderDateEditor = (c: Commande, compact = false) => {
    const val = draftDates[c.id] || '';
    const isSaving = savingId === c.id;
    return (
      <div className="date-validate-group">
        <input
          type="date"
          className="input"
          style={{ width: compact ? 140 : 136, minHeight: compact ? 34 : 30, padding: '2px 6px', fontSize: 12.5 }}
          value={val}
          onChange={(e) => setDraftDates((prev) => ({ ...prev, [c.id]: e.target.value }))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && val) {
              e.preventDefault();
              commitDate(c);
            }
          }}
          aria-label={`Date de livraison ou départ pour ${c.article}`}
        />
        <button
          type="button"
          className={`btn btn-sm ${val ? 'btn-primary' : ''}`}
          disabled={!val || isSaving}
          onClick={() => commitDate(c)}
          title="Valider la date"
        >
          <Check size={13} />
          {isSaving ? '…' : 'Valider'}
        </button>
      </div>
    );
  };

  const renderDesktopTable = (items: Commande[]) => (
    <div className="table-wrap">
      <table className="data-table compact">
        <thead>
          <tr>
            <th>Chantier</th>
            <th>Article</th>
            <th>Fournisseur</th>
            <th>Pour</th>
            <th>Commandé / Délai</th>
            <th>Date à déterminer</th>
            <th>Statut</th>
            <th style={{ textAlign: 'right' }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.map((c) => (
            <tr key={c.id}>
              <td style={{ whiteSpace: 'nowrap' }}>
                {c.chantier_id ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: '2px 6px', fontWeight: 600 }}
                    onClick={() => onNavigateChantier(c.chantier_id!)}
                    title="Ouvrir la fiche chantier"
                  >
                    {c.chantier_numero && <span className="num-badge">{c.chantier_numero}</span>}
                    <span className="truncate-inline" style={{ maxWidth: 140 }}>
                      {c.chantier_designation || 'Chantier'}
                    </span>
                  </button>
                ) : (
                  <span className="text-muted">—</span>
                )}
              </td>
              <td style={{ fontWeight: 600, maxWidth: 190 }}>{c.article}</td>
              <td>
                <select
                  className="select"
                  style={{ width: 132, minHeight: 30, padding: '2px 6px', fontSize: 12.5 }}
                  value={c.meta.fournisseur}
                  onChange={(e) => handleFournisseurChange(c, e.target.value)}
                  aria-label={`Fournisseur pour ${c.article}`}
                >
                  <option value="">— Fournisseur ? —</option>
                  {config.fournisseurs.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                  {c.meta.fournisseur && !config.fournisseurs.includes(c.meta.fournisseur) && (
                    <option value={c.meta.fournisseur}>{c.meta.fournisseur}</option>
                  )}
                </select>
              </td>
              <td>
                <span className={`badge ${c.destination === 'Fab' ? 'blue' : c.destination === 'Pose' ? 'red' : 'green'}`}>
                  {c.destination}
                </span>
              </td>
              <td className="text-sm">
                <div className="tabular">{c.date_commande ? formatDateFr(c.date_commande) : '—'}</div>
                {c.delai_texte && (
                  <div className="text-muted truncate-inline" style={{ maxWidth: 130 }} title={c.delai_texte}>
                    {c.delai_texte}
                  </div>
                )}
              </td>
              <td>{renderDateEditor(c)}</td>
              <td>
                <select
                  className="select"
                  style={{ width: 118, minHeight: 30, padding: '2px 5px', fontSize: 12.5 }}
                  value={c.statut_livraison}
                  onChange={(e) => handleStatutChange(c, e.target.value)}
                >
                  {config.statutsLivraison.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </td>
              <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                <div className="flex-row" style={{ justifyContent: 'flex-end', gap: 4 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    title="Marquer reçu"
                    onClick={() => handleStatutChange(c, 'Reçu')}
                  >
                    <CheckCircle2 size={14} /> Reçu
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => onEditBon(c)}>
                    <FileText size={14} /> {c.has_bon ? 'Bon' : 'Éditer'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => removeCmd(c.id)}
                    aria-label="Supprimer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="flex-row" style={{ gap: 10 }}>
            <CalendarClock size={22} />
            Commandes — Dates à déterminer
          </h1>
          <p className="page-subtitle">
            Commandes actives sans date de livraison / départ · saisissez la date et cliquez sur « Valider »
          </p>
        </div>
        <div className="header-actions">
          <div className="tabs">
            <button
              type="button"
              className={`tab-btn ${groupMode === 'list' ? 'active' : ''}`}
              onClick={() => setGroupMode('list')}
            >
              Liste
            </button>
            <button
              type="button"
              className={`tab-btn ${groupMode === 'fournisseur' ? 'active' : ''}`}
              onClick={() => setGroupMode('fournisseur')}
            >
              Par fournisseur
            </button>
            <button
              type="button"
              className={`tab-btn ${groupMode === 'chantier' ? 'active' : ''}`}
              onClick={() => setGroupMode('chantier')}
            >
              Par chantier
            </button>
          </div>
          <button type="button" className="btn" onClick={onNavigateCommandes}>
            <Package size={15} /> Toutes les commandes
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
          {config.destinationsCommande.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
        <select className="select" value={fournisseur} onChange={(e) => setFournisseur(e.target.value)}>
          <option value="Tous">Tous fournisseurs</option>
          {config.fournisseurs.map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </select>
        <select className="select" value={statut} onChange={(e) => setStatut(e.target.value)}>
          <option value="Tous">Statuts actifs</option>
          {config.statutsLivraison
            .filter((s) => s !== 'Reçu' && s !== 'Annulé')
            .map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
        </select>
        <span className="text-muted text-sm tabular">{commandes.length} commande(s) à dater</span>
      </div>

      {loading ? (
        <div className="panel"><div className="empty-state">Chargement des commandes sans date…</div></div>
      ) : commandes.length === 0 ? (
        <div className="panel">
          <div className="empty-state">
            Toutes les commandes actives ont une date de livraison / départ renseignée.
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {groupedSections.map((section) => (
            <div key={section.key}>
              {groupMode !== 'list' ? (
                <section className="panel desktop-table">
                  <div className="panel-head">
                    <h2>
                      {section.chantierId ? (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ fontSize: 15, fontWeight: 700, padding: '2px 6px' }}
                          onClick={() => onNavigateChantier(section.chantierId!)}
                        >
                          {section.title}
                        </button>
                      ) : (
                        section.title
                      )}
                    </h2>
                    <span className="nav-count">{section.items.length}</span>
                  </div>
                  {renderDesktopTable(section.items)}
                </section>
              ) : (
                <div className="panel desktop-table">{renderDesktopTable(section.items)}</div>
              )}

              <div className="mobile-cards">
                {groupMode !== 'list' && (
                  <div className="flex-between" style={{ padding: '4px 2px' }}>
                    <strong>{section.title}</strong>
                    <span className="nav-count">{section.items.length}</span>
                  </div>
                )}
                {section.items.map((c) => (
                  <div key={c.id} className="panel mobile-card">
                    <div className="flex-between">
                      <div className="flex-row" style={{ gap: 6 }}>
                        {c.chantier_numero && <span className="num-badge">{c.chantier_numero}</span>}
                        <span className={`badge ${c.destination === 'Fab' ? 'blue' : c.destination === 'Pose' ? 'red' : 'green'}`}>
                          {c.destination}
                        </span>
                      </div>
                      <span className="badge amber">À dater</span>
                    </div>
                    <div>
                      <div style={{ fontWeight: 700 }}>{c.article}</div>
                      <div className="text-muted text-sm">
                        {c.meta.fournisseur || 'Fournisseur ?'} · {c.chantier_designation || 'Sans chantier'}
                      </div>
                      {c.date_commande && (
                        <div className="text-muted text-sm">Commandé le {formatDateFr(c.date_commande)}</div>
                      )}
                    </div>
                    {renderDateEditor(c, true)}
                    <div className="flex-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                      <select
                        className="select"
                        style={{ maxWidth: 145, minHeight: 34 }}
                        value={c.statut_livraison}
                        onChange={(e) => handleStatutChange(c, e.target.value)}
                      >
                        {config.statutsLivraison.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                      <div className="flex-row" style={{ gap: 6 }}>
                        <button type="button" className="btn btn-sm" onClick={() => handleStatutChange(c, 'Reçu')}>
                          <CheckCircle2 size={14} /> Reçu
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => onEditBon(c)}>
                          <FileText size={14} /> {c.has_bon ? 'Bon' : 'Éditer'}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
