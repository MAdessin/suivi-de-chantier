import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Briefcase,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Plus,
  Search,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { createPlanning, deletePlanning, formatDateFr, listPlanning, updatePlanning } from '../api/client';
import { useToast } from '../components/ToastProvider';
import {
  formatPlanningBureauCommentaire,
  getCalendarCategoryTone,
  getPosteBadgeClass,
  matchesSearchTokens,
  sortPlanningItemsForDay,
  todayIso,
} from '../lib/domain';
import type { AppConfig, Chantier, PlanningItem } from '../types';

interface PlanningPageProps {
  config: AppConfig;
  chantiers: Chantier[];
}

type PlanningSection = 'terrain' | 'bureau' | 'all';

function parseSectionParam(raw: string | null): PlanningSection {
  if (raw === 'terrain' || raw === 'bureau' || raw === 'all') return raw;
  return 'all';
}

function getMonday(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function PlanningPage({ config, chantiers }: PlanningPageProps) {
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const section = parseSectionParam(searchParams.get('section'));

  const [allItems, setAllItems] = useState<PlanningItem[]>([]);
  const [viewMode, setViewMode] = useState<'week' | 'list'>('week');
  const [weekMonday, setWeekMonday] = useState<Date>(() => getMonday(new Date()));
  const [terrainPoste, setTerrainPoste] = useState<'Tous' | 'Fabrication' | 'Pose'>('Tous');
  const [personne, setPersonne] = useState('Tous');
  const [bureauQuery, setBureauQuery] = useState('');
  const [selectedItem, setSelectedItem] = useState<PlanningItem | null>(null);
  const [linkChantierId, setLinkChantierId] = useState<string>('');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    chantier_id: '',
    nom: '',
    poste: 'Pose' as 'Fabrication' | 'Pose' | 'Bureau',
    date_debut: '',
    date_fin: '',
    equipe: [] as string[],
    prevenu: false,
    all_day: false,
    heure_debut: '09:00',
    heure_fin: '10:00',
    lieu: '',
    notes: '',
  });

  const today = todayIso();

  const load = async () => {
    setAllItems(await listPlanning());
  };

  useEffect(() => {
    load();
  }, []);

  const setSection = (next: PlanningSection) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'all') {
      params.delete('section');
    } else {
      params.set('section', next);
    }
    setSearchParams(params, { replace: true });
  };

  const openCreateModal = () => {
    setForm({
      chantier_id: '',
      nom: '',
      poste: section === 'bureau' ? 'Bureau' : 'Pose',
      date_debut: '',
      date_fin: '',
      equipe: [],
      prevenu: false,
      all_day: false,
      heure_debut: '09:00',
      heure_fin: '10:00',
      lieu: '',
      notes: '',
    });
    setCreating(true);
  };

  const openDetailModal = (item: PlanningItem) => {
    setSelectedItem(item);
    setLinkChantierId(item.chantier_id ? String(item.chantier_id) : '');
  };

  const counts = useMemo(() => {
    let terrain = 0;
    let bureau = 0;
    let hasOutlook = false;
    for (const item of allItems) {
      if (item.poste === 'Bureau') {
        bureau += 1;
        if (item.bureauMeta?.isOutlook) hasOutlook = true;
      } else {
        terrain += 1;
      }
    }
    return { terrain, bureau, all: allItems.length, hasOutlook };
  }, [allItems]);

  const items = useMemo(() => {
    return allItems.filter((item) => {
      const isBureau = item.poste === 'Bureau';
      if (section === 'terrain' && isBureau) return false;
      if (section === 'bureau' && !isBureau) return false;

      if (section === 'terrain' && terrainPoste !== 'Tous' && item.poste !== terrainPoste) {
        return false;
      }

      if ((section === 'terrain' || section === 'all') && personne !== 'Tous') {
        if (isBureau) {
          if (section === 'terrain') return false;
          return false;
        }
        if (!item.equipe.includes(personne)) return false;
      }

      if (section === 'bureau' && bureauQuery.trim()) {
        const meta = item.bureauMeta;
        const haystack = [
          item.nom,
          item.chantier_numero,
          item.chantier_designation,
          meta?.lieu,
          meta?.organisateur,
          meta?.categories.join(' '),
          meta?.notes,
        ]
          .filter(Boolean)
          .join(' ');
        if (!matchesSearchTokens(haystack, bureauQuery)) return false;
      }

      return true;
    });
  }, [allItems, section, terrainPoste, personne, bureauQuery]);

  const grouped = useMemo(() => {
    const map = new Map<string, PlanningItem[]>();
    for (const item of items) {
      const key = item.semaine_label || 'Sans date';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    }
    return Array.from(map.entries());
  }, [items]);

  const weekMeta = useMemo(() => {
    const friday = new Date(weekMonday);
    friday.setDate(weekMonday.getDate() + 4);
    const saturday = new Date(weekMonday);
    saturday.setDate(weekMonday.getDate() + 5);
    const sunday = new Date(weekMonday);
    sunday.setDate(weekMonday.getDate() + 6);

    const dUtc = new Date(`${toIsoDate(weekMonday)}T00:00:00Z`);
    const dayNum = dUtc.getUTCDay() || 7;
    dUtc.setUTCDate(dUtc.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(dUtc.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil(((dUtc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);

    const fmtStart = weekMonday.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
    const fmtEnd = friday.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
    return {
      label: `Semaine ${weekNo} · ${fmtStart} – ${fmtEnd}`,
      satIso: toIsoDate(saturday),
      sunIso: toIsoDate(sunday),
    };
  }, [weekMonday]);

  const weekDays = useMemo(() => {
    return Array.from({ length: 5 }, (_, i) => {
      const d = new Date(weekMonday);
      d.setDate(weekMonday.getDate() + i);
      const iso = toIsoDate(d);
      const label = d.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: 'short' });
      const dayItems = items
        .filter((it) => {
          if (!it.date_debut) return false;
          const end = it.date_fin || it.date_debut;
          return it.date_debut <= iso && end >= iso;
        })
        .sort(sortPlanningItemsForDay);
      return { iso, label, items: dayItems };
    });
  }, [weekMonday, items]);

  const weekendItems = useMemo(() => {
    return items
      .filter((it) => {
        if (!it.date_debut) return false;
        const end = it.date_fin || it.date_debut;
        const touchesSat = it.date_debut <= weekMeta.satIso && end >= weekMeta.satIso;
        const touchesSun = it.date_debut <= weekMeta.sunIso && end >= weekMeta.sunIso;
        return touchesSat || touchesSun;
      })
      .sort(sortPlanningItemsForDay);
  }, [items, weekMeta]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const isBureau = form.poste === 'Bureau';
    await createPlanning({
      chantier_id: form.chantier_id ? Number(form.chantier_id) : null,
      nom: form.nom,
      poste: form.poste,
      date_debut: form.date_debut || null,
      date_fin: form.date_fin || form.date_debut || null,
      equipe: isBureau ? [] : form.equipe,
      prevenu: isBureau ? true : form.prevenu,
      commentaire: isBureau
        ? formatPlanningBureauCommentaire({
            allDay: form.all_day,
            heureDebut: form.heure_debut,
            heureFin: form.heure_fin,
            lieu: form.lieu,
            notes: form.notes,
          })
        : form.notes,
    });
    setCreating(false);
    await load();
    notify(isBureau ? 'Rendez-vous Bureau enregistré' : 'Créneau planifié');
  };

  const handleSaveLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    const nextChantierId = linkChantierId ? Number(linkChantierId) : null;
    const updated = await updatePlanning(selectedItem.id, { chantier_id: nextChantierId });
    setSelectedItem(updated);
    await load();
    notify('Lien chantier mis à jour');
  };

  const shiftWeek = (deltaDays: number) => {
    const next = new Date(weekMonday);
    next.setDate(next.getDate() + deltaDays);
    setWeekMonday(next);
  };

  const renderWeekCard = (r: PlanningItem) => {
    if (r.poste === 'Bureau') {
      const meta = r.bureauMeta;
      return (
        <div
          key={r.id}
          className="week-card week-card-bureau clickable"
          onClick={() => openDetailModal(r)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openDetailModal(r);
            }
          }}
        >
          <div className="flex-between" style={{ gap: 6 }}>
            <span className="bureau-time">
              <Clock size={12} />
              {meta?.horaireLabel || 'Bureau'}
            </span>
            <span className="flex-row" style={{ gap: 4 }}>
              <span className="badge amber">Bureau</span>
              {meta?.isOutlook && <span className="badge neutral">Outlook</span>}
            </span>
          </div>
          <div style={{ fontWeight: 700, fontSize: 13 }}>
            {r.chantier_numero && (
              <span className="num-badge" style={{ marginRight: 5 }}>
                {r.chantier_numero}
              </span>
            )}
            {r.nom}
          </div>
          {meta?.lieu && (
            <div className="bureau-meta-line text-muted text-sm">
              <MapPin size={12} />
              <span>{meta.lieu}</span>
            </div>
          )}
          {meta && meta.categories.length > 0 && (
            <div className="flex-row" style={{ flexWrap: 'wrap', gap: 4 }}>
              {meta.categories.map((cat) => (
                <span key={cat} className={`badge ${getCalendarCategoryTone(cat)}`}>
                  {cat}
                </span>
              ))}
            </div>
          )}
          {meta?.organisateur && (
            <div className="bureau-meta-line text-muted text-sm" title={`Organisateur : ${meta.organisateur}`}>
              <User size={11} />
              <span>{meta.organisateur}</span>
            </div>
          )}
        </div>
      );
    }

    return (
      <div key={r.id} className="week-card">
        <div className="flex-between">
          <span className={`badge ${getPosteBadgeClass(r.poste)}`}>{r.poste}</span>
          <label className="flex-row text-sm" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={r.prevenu}
              onChange={async () => {
                await updatePlanning(r.id, { prevenu: !r.prevenu });
                await load();
              }}
            />
            Prévenu
          </label>
        </div>
        <div style={{ fontWeight: 700, fontSize: 13 }}>
          {r.chantier_numero && (
            <span className="num-badge" style={{ marginRight: 5 }}>
              {r.chantier_numero}
            </span>
          )}
          {r.nom}
        </div>
        <div className="flex-row" style={{ flexWrap: 'wrap', gap: 4 }}>
          {r.equipe.map((m) => (
            <span key={m} className="badge">
              {m}
            </span>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Planning · Atelier, Pose &amp; Bureau</h1>
          <p className="page-subtitle">
            Affectations Fabrication/Pose et rendez-vous Bureau synchronisés Outlook
          </p>
        </div>
        <div className="header-actions">
          <div className="tabs">
            <button
              type="button"
              className={`tab-btn ${section === 'terrain' ? 'active' : ''}`}
              onClick={() => setSection('terrain')}
            >
              Fabrication &amp; Pose ({counts.terrain})
            </button>
            <button
              type="button"
              className={`tab-btn ${section === 'bureau' ? 'active' : ''}`}
              onClick={() => setSection('bureau')}
            >
              Bureau (RDV) ({counts.bureau})
            </button>
            <button
              type="button"
              className={`tab-btn ${section === 'all' ? 'active' : ''}`}
              onClick={() => setSection('all')}
            >
              Tout ({counts.all})
            </button>
          </div>
          <div className="tabs">
            <button
              type="button"
              className={`tab-btn ${viewMode === 'week' ? 'active' : ''}`}
              onClick={() => setViewMode('week')}
            >
              Semaine
            </button>
            <button
              type="button"
              className={`tab-btn ${viewMode === 'list' ? 'active' : ''}`}
              onClick={() => setViewMode('list')}
            >
              Liste
            </button>
          </div>
          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={16} /> {section === 'bureau' ? 'Nouveau RDV' : 'Nouveau créneau'}
          </button>
        </div>
      </div>

      <div className="filters-bar">
        {section === 'terrain' && (
          <select
            className="select"
            value={terrainPoste}
            onChange={(e) => setTerrainPoste(e.target.value as 'Tous' | 'Fabrication' | 'Pose')}
          >
            <option value="Tous">Fabrication + Pose</option>
            <option value="Fabrication">Fabrication</option>
            <option value="Pose">Pose</option>
          </select>
        )}

        {(section === 'terrain' || section === 'all') && (
          <select className="select" value={personne} onChange={(e) => setPersonne(e.target.value)}>
            <option value="Tous">Toute l’équipe</option>
            {config.equipe.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        )}

        {section === 'bureau' && (
          <>
            <div className="search-field" style={{ minWidth: 240 }}>
              <Search size={14} className="text-muted" />
              <input
                className="input"
                placeholder="Rechercher objet, lieu, catégorie…"
                value={bureauQuery}
                onChange={(e) => setBureauQuery(e.target.value)}
              />
            </div>
            {counts.hasOutlook && (
              <span className="badge green">
                <Briefcase size={12} /> Synchronisé Outlook
              </span>
            )}
          </>
        )}

        {viewMode === 'week' && (
          <div className="flex-row" style={{ marginLeft: 'auto', flexWrap: 'wrap', gap: 6 }}>
            <button type="button" className="btn btn-sm" onClick={() => shiftWeek(-7)} aria-label="Semaine précédente">
              <ChevronLeft size={14} />
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setWeekMonday(getMonday(new Date()))}>
              Aujourd’hui
            </button>
            <button type="button" className="btn btn-sm" onClick={() => shiftWeek(7)} aria-label="Semaine suivante">
              <ChevronRight size={14} />
            </button>
            <span className="text-sm tabular" style={{ fontWeight: 600 }}>
              {weekMeta.label}
            </span>
          </div>
        )}
        <span className="text-muted text-sm tabular" style={viewMode === 'list' ? { marginLeft: 'auto' } : undefined}>
          {items.length} élément(s)
        </span>
      </div>

      {viewMode === 'week' ? (
        <>
          <div className="week-grid">
            {weekDays.map((day) => (
              <div key={day.iso} className={`panel week-col ${day.iso === today ? 'is-today' : ''}`}>
                <div className="panel-head">
                  <strong style={{ textTransform: 'capitalize' }}>{day.label}</strong>
                  <span className="nav-count">{day.items.length}</span>
                </div>
                <div className="week-col-body">
                  {day.items.length === 0 ? (
                    <div className="text-muted text-sm">Libre</div>
                  ) : (
                    day.items.map((r) => renderWeekCard(r))
                  )}
                </div>
              </div>
            ))}
          </div>

          {weekendItems.length > 0 && (
            <section className="panel week-weekend-row" style={{ marginTop: 12 }}>
              <div className="panel-head">
                <h2>
                  <CalendarDays size={15} />
                  Week-end ({formatDateFr(weekMeta.satIso)} – {formatDateFr(weekMeta.sunIso)})
                </h2>
                <span className="nav-count">{weekendItems.length}</span>
              </div>
              <div className="week-weekend-grid">{weekendItems.map((r) => renderWeekCard(r))}</div>
            </section>
          )}
        </>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {grouped.length === 0 ? (
            <div className="panel">
              <div className="empty-state">Aucun élément planifié.</div>
            </div>
          ) : (
            grouped.map(([week, rows]) => (
              <section key={week} className="panel">
                <div className="panel-head">
                  <h2>{week}</h2>
                  <span className="nav-count">{rows.length}</span>
                </div>
                <div className="table-wrap">
                  {section === 'bureau' ? (
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Date &amp; Horaire</th>
                          <th>Rendez-vous</th>
                          <th>Lieu</th>
                          <th>Catégories &amp; Organisateur</th>
                          <th>Chantier</th>
                          <th style={{ textAlign: 'right' }}></th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => {
                          const meta = r.bureauMeta;
                          return (
                            <tr key={r.id} className="clickable" onClick={() => openDetailModal(r)}>
                              <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                                <div>
                                  {formatDateFr(r.date_debut)}
                                  {r.date_fin && r.date_fin !== r.date_debut ? ` → ${formatDateFr(r.date_fin)}` : ''}
                                </div>
                                {meta?.horaireLabel && (
                                  <div className="text-muted text-sm">{meta.horaireLabel}</div>
                                )}
                              </td>
                              <td>
                                <div className="flex-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                                  <strong>{r.nom}</strong>
                                  {meta?.isOutlook && <span className="badge neutral">Outlook</span>}
                                </div>
                              </td>
                              <td className="text-sm">{meta?.lieu || <span className="text-muted">—</span>}</td>
                              <td>
                                <div className="flex-row" style={{ flexWrap: 'wrap', gap: 4 }}>
                                  {meta?.categories.map((cat) => (
                                    <span key={cat} className={`badge ${getCalendarCategoryTone(cat)}`}>
                                      {cat}
                                    </span>
                                  ))}
                                  {meta?.organisateur && (
                                    <span className="text-muted text-sm">{meta.organisateur}</span>
                                  )}
                                </div>
                              </td>
                              <td>
                                {r.chantier_numero ? (
                                  <span className="num-badge">{r.chantier_numero}</span>
                                ) : r.chantier_designation ? (
                                  <span className="text-sm">{r.chantier_designation}</span>
                                ) : (
                                  <span className="text-muted">—</span>
                                )}
                              </td>
                              <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                                {!meta?.isOutlook && (
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    onClick={async () => {
                                      if (!confirm('Supprimer ce rendez-vous ?')) return;
                                      await deletePlanning(r.id);
                                      await load();
                                      notify('Rendez-vous supprimé', 'info');
                                    }}
                                    aria-label="Supprimer"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  ) : (
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Chantier / Intitulé</th>
                          <th>Poste</th>
                          <th>Dates</th>
                          <th>Équipe / Lieu</th>
                          <th>Prévenu</th>
                          <th style={{ textAlign: 'right' }}></th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => {
                          const isBureau = r.poste === 'Bureau';
                          const meta = r.bureauMeta;
                          return (
                            <tr
                              key={r.id}
                              className={isBureau ? 'clickable' : undefined}
                              onClick={isBureau ? () => openDetailModal(r) : undefined}
                            >
                              <td>
                                {r.chantier_numero && (
                                  <span className="num-badge" style={{ marginRight: 6 }}>
                                    {r.chantier_numero}
                                  </span>
                                )}
                                <strong>{r.nom}</strong>
                                {isBureau && meta?.horaireLabel && (
                                  <span className="badge neutral" style={{ marginLeft: 8 }}>
                                    {meta.horaireLabel}
                                  </span>
                                )}
                              </td>
                              <td>
                                <span className={`badge ${getPosteBadgeClass(r.poste)}`}>{r.poste}</span>
                              </td>
                              <td className="tabular">
                                {formatDateFr(r.date_debut)}
                                {r.date_fin && r.date_fin !== r.date_debut ? ` → ${formatDateFr(r.date_fin)}` : ''}
                              </td>
                              <td>
                                {isBureau ? (
                                  <div className="flex-row" style={{ flexWrap: 'wrap', gap: 4 }}>
                                    {meta?.lieu && <span className="text-sm">{meta.lieu}</span>}
                                    {meta?.categories.map((cat) => (
                                      <span key={cat} className={`badge ${getCalendarCategoryTone(cat)}`}>
                                        {cat}
                                      </span>
                                    ))}
                                    {!meta?.lieu && (!meta || meta.categories.length === 0) && (
                                      <span className="text-muted">—</span>
                                    )}
                                  </div>
                                ) : (
                                  <div className="flex-row" style={{ flexWrap: 'wrap' }}>
                                    {r.equipe.length ? (
                                      r.equipe.map((m) => (
                                        <span key={m} className="badge">
                                          {m}
                                        </span>
                                      ))
                                    ) : (
                                      <span className="text-muted">—</span>
                                    )}
                                  </div>
                                )}
                              </td>
                              <td onClick={(e) => e.stopPropagation()}>
                                {isBureau ? (
                                  <span className="badge neutral">{meta?.isOutlook ? 'Outlook' : 'RDV'}</span>
                                ) : (
                                  <label className="flex-row text-sm" style={{ cursor: 'pointer' }}>
                                    <input
                                      type="checkbox"
                                      checked={r.prevenu}
                                      onChange={async () => {
                                        await updatePlanning(r.id, { prevenu: !r.prevenu });
                                        await load();
                                      }}
                                    />
                                    {r.prevenu ? 'Oui' : 'Non'}
                                  </label>
                                )}
                              </td>
                              <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                                {(!isBureau || !meta?.isOutlook) && (
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    onClick={async () => {
                                      if (!confirm('Supprimer ce créneau ?')) return;
                                      await deletePlanning(r.id);
                                      await load();
                                      notify('Créneau supprimé', 'info');
                                    }}
                                    aria-label="Supprimer"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </section>
            ))
          )}
        </div>
      )}

      {creating && (
        <div className="modal-backdrop" onClick={() => setCreating(false)}>
          <form className="modal-box" onClick={(e) => e.stopPropagation()} onSubmit={handleCreate}>
            <div className="modal-head">
              <h2>{form.poste === 'Bureau' ? 'Planifier un rendez-vous Bureau' : 'Planifier un créneau'}</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCreating(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label className="field">
                <span className="field-label">Chantier lié</span>
                <select
                  className="select"
                  value={form.chantier_id}
                  onChange={(e) => setForm({ ...form, chantier_id: e.target.value })}
                >
                  <option value="">— Libre —</option>
                  {chantiers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.numero ? `${c.numero} · ` : ''}
                      {c.designation}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid-2">
                <label className="field">
                  <span className="field-label">Intitulé (auto si chantier sélectionné)</span>
                  <input
                    className="input"
                    value={form.nom}
                    onChange={(e) => setForm({ ...form, nom: e.target.value })}
                    required={form.poste === 'Bureau' && !form.chantier_id}
                  />
                </label>
                <label className="field">
                  <span className="field-label">Poste</span>
                  <select
                    className="select"
                    value={form.poste}
                    onChange={(e) =>
                      setForm({ ...form, poste: e.target.value as 'Fabrication' | 'Pose' | 'Bureau' })
                    }
                  >
                    <option value="Pose">Pose</option>
                    <option value="Fabrication">Fabrication</option>
                    <option value="Bureau">Bureau (RDV)</option>
                  </select>
                </label>
              </div>
              <div className="grid-2">
                <label className="field">
                  <span className="field-label">Date début</span>
                  <input
                    className="input"
                    type="date"
                    value={form.date_debut}
                    onChange={(e) => setForm({ ...form, date_debut: e.target.value })}
                    required={form.poste === 'Bureau'}
                  />
                </label>
                <label className="field">
                  <span className="field-label">Date fin</span>
                  <input
                    className="input"
                    type="date"
                    value={form.date_fin}
                    onChange={(e) => setForm({ ...form, date_fin: e.target.value })}
                  />
                </label>
              </div>

              {form.poste === 'Bureau' ? (
                <>
                  <label className="flex-row text-sm">
                    <input
                      type="checkbox"
                      checked={form.all_day}
                      onChange={(e) => setForm({ ...form, all_day: e.target.checked })}
                    />
                    Journée entière
                  </label>
                  {!form.all_day && (
                    <div className="grid-2">
                      <label className="field">
                        <span className="field-label">Heure début</span>
                        <input
                          className="input"
                          type="time"
                          value={form.heure_debut}
                          onChange={(e) => setForm({ ...form, heure_debut: e.target.value })}
                        />
                      </label>
                      <label className="field">
                        <span className="field-label">Heure fin</span>
                        <input
                          className="input"
                          type="time"
                          value={form.heure_fin}
                          onChange={(e) => setForm({ ...form, heure_fin: e.target.value })}
                        />
                      </label>
                    </div>
                  )}
                  <label className="field">
                    <span className="field-label">Lieu</span>
                    <input
                      className="input"
                      placeholder="Adresse ou salle…"
                      value={form.lieu}
                      onChange={(e) => setForm({ ...form, lieu: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">Notes</span>
                    <textarea
                      className="input"
                      rows={3}
                      value={form.notes}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    />
                  </label>
                </>
              ) : (
                <>
                  <div className="field">
                    <span className="field-label">Équipe</span>
                    <div className="flex-row" style={{ flexWrap: 'wrap' }}>
                      {config.equipe.map((p) => {
                        const checked = form.equipe.includes(p);
                        return (
                          <label key={p} className="badge" style={{ cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setForm({
                                  ...form,
                                  equipe: checked
                                    ? form.equipe.filter((x) => x !== p)
                                    : [...form.equipe, p],
                                })
                              }
                            />
                            {p}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                  <label className="flex-row text-sm">
                    <input
                      type="checkbox"
                      checked={form.prevenu}
                      onChange={(e) => setForm({ ...form, prevenu: e.target.checked })}
                    />
                    Équipe prévenue
                  </label>
                </>
              )}
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setCreating(false)}>
                Annuler
              </button>
              <button type="submit" className="btn btn-primary">
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}

      {selectedItem && (
        <div className="modal-backdrop" onClick={() => setSelectedItem(null)}>
          <form className="modal-box" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveLink}>
            <div className="modal-head">
              <div className="flex-row" style={{ gap: 8 }}>
                <span className="badge amber">Bureau</span>
                {selectedItem.bureauMeta?.isOutlook && <span className="badge neutral">Synchronisé Outlook</span>}
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelectedItem(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>{selectedItem.nom}</h2>

              <div className="flex-row" style={{ flexWrap: 'wrap', gap: 10 }}>
                <span className="badge neutral tabular">
                  <CalendarDays size={12} />
                  {formatDateFr(selectedItem.date_debut)}
                  {selectedItem.date_fin && selectedItem.date_fin !== selectedItem.date_debut
                    ? ` → ${formatDateFr(selectedItem.date_fin)}`
                    : ''}
                </span>
                {selectedItem.bureauMeta?.horaireLabel && (
                  <span className="badge amber tabular">
                    <Clock size={12} />
                    {selectedItem.bureauMeta.horaireLabel}
                  </span>
                )}
              </div>

              {selectedItem.bureauMeta?.lieu && (
                <div className="bureau-meta-line text-sm">
                  <MapPin size={14} />
                  <span>{selectedItem.bureauMeta.lieu}</span>
                </div>
              )}

              {selectedItem.bureauMeta?.organisateur && (
                <div className="bureau-meta-line text-sm text-muted">
                  <User size={14} />
                  <span>Organisateur : {selectedItem.bureauMeta.organisateur}</span>
                </div>
              )}

              {selectedItem.bureauMeta && selectedItem.bureauMeta.categories.length > 0 && (
                <div className="flex-row" style={{ flexWrap: 'wrap', gap: 6 }}>
                  {selectedItem.bureauMeta.categories.map((cat) => (
                    <span key={cat} className={`badge ${getCalendarCategoryTone(cat)}`}>
                      {cat}
                    </span>
                  ))}
                </div>
              )}

              {selectedItem.bureauMeta?.notes && (
                <div className="panel" style={{ padding: 10, whiteSpace: 'pre-wrap', fontSize: 13 }}>
                  {selectedItem.bureauMeta.notes}
                </div>
              )}

              <label className="field">
                <span className="field-label">Rattacher à un chantier (préservé lors des syncs Outlook)</span>
                <select
                  className="select"
                  value={linkChantierId}
                  onChange={(e) => setLinkChantierId(e.target.value)}
                >
                  <option value="">— Aucun chantier lié —</option>
                  {chantiers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.numero ? `${c.numero} · ` : ''}
                      {c.designation}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="modal-foot">
              {!selectedItem.bureauMeta?.isOutlook && (
                <button
                  type="button"
                  className="btn"
                  style={{ marginRight: 'auto' }}
                  onClick={async () => {
                    if (!confirm('Supprimer ce rendez-vous ?')) return;
                    await deletePlanning(selectedItem.id);
                    setSelectedItem(null);
                    await load();
                    notify('Rendez-vous supprimé', 'info');
                  }}
                >
                  <Trash2 size={14} /> Supprimer
                </button>
              )}
              <button type="button" className="btn" onClick={() => setSelectedItem(null)}>
                Fermer
              </button>
              <button type="submit" className="btn btn-primary">
                Enregistrer le lien
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
