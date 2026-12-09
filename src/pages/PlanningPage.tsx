import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Briefcase,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  User,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { createPlanning, deletePlanning, formatDateFr, listPlanning, updatePlanning } from '../api/client';
import { BureauRdvDetailModal } from '../components/BureauRdvDetailModal';
import { EquipeManagerModal } from '../components/EquipeManagerModal';
import { TerrainPlanningModal } from '../components/TerrainPlanningModal';
import { useToast } from '../components/ToastProvider';
import {
  formatPlanningBureauCommentaire,
  getCalendarCategoryTone,
  getPosteBadgeClass,
  matchesSearchTokens,
  sortPlanningItemsForDay,
  suggestChantierForBureauRdv,
  todayIso,
} from '../lib/domain';
import type { AppConfig, Chantier, PlanningItem } from '../types';

interface PlanningPageProps {
  config: AppConfig;
  chantiers: Chantier[];
  onNavigateChantier?: (chantierId: number) => void;
  onEquipeChange: (nextEquipe: string[], planningChanged?: boolean) => void;
}

type PlanningSection = 'terrain' | 'bureau' | 'all';
type PosteSelectValue = 'all' | 'terrain' | 'Fabrication' | 'Pose' | 'bureau';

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

function groupItemsByWeek(list: PlanningItem[]): [string, PlanningItem[]][] {
  const map = new Map<string, PlanningItem[]>();
  for (const item of list) {
    const key = item.semaine_label || 'Sans date';
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(item);
  }
  return Array.from(map.entries());
}

export function PlanningPage({
  config,
  chantiers,
  onNavigateChantier,
  onEquipeChange,
}: PlanningPageProps) {
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const section = parseSectionParam(searchParams.get('section'));

  const [allItems, setAllItems] = useState<PlanningItem[]>([]);
  const [viewMode, setViewMode] = useState<'week' | 'list'>('week');
  const [weekMonday, setWeekMonday] = useState<Date>(() => getMonday(new Date()));
  const [terrainPoste, setTerrainPoste] = useState<'Tous' | 'Fabrication' | 'Pose'>('Tous');
  const [personne, setPersonne] = useState('Tous');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItem, setSelectedItem] = useState<PlanningItem | null>(null);
  const [equipeModalOpen, setEquipeModalOpen] = useState(false);
  const [terrainModal, setTerrainModal] = useState<{
    open: boolean;
    item: PlanningItem | null;
    defaultPoste: 'Fabrication' | 'Pose';
    defaultDateDebut?: string;
    defaultDateFin?: string;
  }>({
    open: false,
    item: null,
    defaultPoste: 'Pose',
  });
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

  useEffect(() => {
    if (personne !== 'Tous' && !config.equipe.includes(personne)) {
      setPersonne('Tous');
    }
  }, [config.equipe, personne]);

  const setSection = (next: PlanningSection) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'all') {
      params.delete('section');
    } else {
      params.set('section', next);
    }
    setSearchParams(params, { replace: true });
  };

  const posteSelectValue: PosteSelectValue = useMemo(() => {
    if (section === 'bureau') return 'bureau';
    if (section === 'all') return 'all';
    if (terrainPoste === 'Fabrication') return 'Fabrication';
    if (terrainPoste === 'Pose') return 'Pose';
    return 'terrain';
  }, [section, terrainPoste]);

  const handlePosteSelectChange = (value: PosteSelectValue) => {
    if (value === 'bureau') {
      setSection('bureau');
      return;
    }
    if (value === 'all') {
      setTerrainPoste('Tous');
      setSection('all');
      return;
    }
    if (value === 'terrain') {
      setTerrainPoste('Tous');
      setSection('terrain');
      return;
    }
    setTerrainPoste(value);
    setSection('terrain');
  };

  const openCreateTerrain = (
    defaultPoste: 'Fabrication' | 'Pose' = terrainPoste === 'Fabrication' ? 'Fabrication' : 'Pose',
    defaultDate = ''
  ) => {
    setTerrainModal({
      open: true,
      item: null,
      defaultPoste,
      defaultDateDebut: defaultDate,
      defaultDateFin: defaultDate,
    });
  };

  const openEditTerrain = (item: PlanningItem) => {
    setTerrainModal({
      open: true,
      item,
      defaultPoste: item.poste === 'Fabrication' ? 'Fabrication' : 'Pose',
    });
  };

  const openCreateModal = (defaultPoste?: 'Fabrication' | 'Pose' | 'Bureau') => {
    const poste = defaultPoste || (section === 'bureau' ? 'Bureau' : 'Pose');
    if (poste !== 'Bureau') {
      openCreateTerrain(poste);
      return;
    }
    setForm({
      chantier_id: '',
      nom: '',
      poste: 'Bureau',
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

  const suggestedChantier = useMemo(() => {
    if (!creating || form.poste !== 'Bureau' || form.chantier_id) return null;
    return suggestChantierForBureauRdv(chantiers, {
      nom: form.nom,
      lieu: form.lieu,
      notes: form.notes,
    });
  }, [creating, form.poste, form.chantier_id, form.nom, form.lieu, form.notes, chantiers]);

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
        if (isBureau) return false;
        if (!item.equipe.includes(personne)) return false;
      }

      if (searchQuery.trim()) {
        const meta = item.bureauMeta;
        const haystack = [
          item.nom,
          item.poste,
          item.chantier_numero,
          item.chantier_designation,
          item.equipe.join(' '),
          meta?.lieu,
          meta?.organisateur,
          meta?.categories.join(' '),
          meta?.piecesJointes.join(' '),
          meta?.notes,
        ]
          .filter(Boolean)
          .join(' ');
        if (!matchesSearchTokens(haystack, searchQuery)) return false;
      }

      return true;
    });
  }, [allItems, section, terrainPoste, personne, searchQuery]);

  const terrainItems = useMemo(() => items.filter((it) => it.poste !== 'Bureau'), [items]);
  const bureauItems = useMemo(() => items.filter((it) => it.poste === 'Bureau'), [items]);

  const terrainGrouped = useMemo(() => groupItemsByWeek(terrainItems), [terrainItems]);
  const bureauGrouped = useMemo(() => groupItemsByWeek(bureauItems), [bureauItems]);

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
      monIso: toIsoDate(weekMonday),
      friIso: toIsoDate(friday),
      satIso: toIsoDate(saturday),
      sunIso: toIsoDate(sunday),
    };
  }, [weekMonday]);

  const buildWeekDays = (list: PlanningItem[]) =>
    Array.from({ length: 5 }, (_, i) => {
      const d = new Date(weekMonday);
      d.setDate(weekMonday.getDate() + i);
      const iso = toIsoDate(d);
      const label = d.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: 'short' });
      const dayItems = list
        .filter((it) => {
          if (!it.date_debut) return false;
          const end = it.date_fin || it.date_debut;
          return it.date_debut <= iso && end >= iso;
        })
        .sort(sortPlanningItemsForDay);
      return { iso, label, items: dayItems };
    });

  const terrainWeekDays = useMemo(() => buildWeekDays(terrainItems), [weekMonday, terrainItems]);
  const bureauWeekDays = useMemo(() => buildWeekDays(bureauItems), [weekMonday, bureauItems]);

  const bureauWeekendItems = useMemo(() => {
    return bureauItems
      .filter((it) => {
        if (!it.date_debut) return false;
        const end = it.date_fin || it.date_debut;
        const touchesSat = it.date_debut <= weekMeta.satIso && end >= weekMeta.satIso;
        const touchesSun = it.date_debut <= weekMeta.sunIso && end >= weekMeta.sunIso;
        return touchesSat || touchesSun;
      })
      .sort(sortPlanningItemsForDay);
  }, [bureauItems, weekMeta]);

  const terrainWeekCount = useMemo(
    () =>
      terrainItems.filter((it) => {
        if (!it.date_debut) return false;
        const end = it.date_fin || it.date_debut;
        return it.date_debut <= weekMeta.friIso && end >= weekMeta.monIso;
      }).length,
    [terrainItems, weekMeta]
  );

  const bureauWeekCount = useMemo(
    () =>
      bureauItems.filter((it) => {
        if (!it.date_debut) return false;
        const end = it.date_fin || it.date_debut;
        return it.date_debut <= weekMeta.sunIso && end >= weekMeta.monIso;
      }).length,
    [bureauItems, weekMeta]
  );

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

  const shiftWeek = (deltaDays: number) => {
    const next = new Date(weekMonday);
    next.setDate(next.getDate() + deltaDays);
    setWeekMonday(next);
  };

  const renderChantierBadge = (r: PlanningItem) => {
    if (!r.chantier_id) return null;
    const label = r.chantier_numero || r.chantier_designation || `Chantier #${r.chantier_id}`;
    return (
      <button
        type="button"
        className="num-badge clickable"
        style={{ marginRight: 5 }}
        title={r.chantier_designation ? `${label} · ${r.chantier_designation}` : label}
        onClick={(e) => {
          e.stopPropagation();
          onNavigateChantier?.(r.chantier_id!);
        }}
      >
        {label}
      </button>
    );
  };

  const renderBureauCard = (r: PlanningItem) => {
    const meta = r.bureauMeta;
    return (
      <div
        key={r.id}
        className="week-card week-card-bureau clickable"
        onClick={() => setSelectedItem(r)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setSelectedItem(r);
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
          {renderChantierBadge(r)}
          {r.nom}
        </div>
        {meta?.lieu && (
          <div className="bureau-meta-line text-muted text-sm">
            <MapPin size={12} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{meta.lieu}</span>
          </div>
        )}
        {meta?.notes && <div className="bureau-notes-preview">{meta.notes}</div>}
        {meta && (meta.categories.length > 0 || meta.piecesJointes.length > 0) && (
          <div className="flex-row" style={{ flexWrap: 'wrap', gap: 4 }}>
            {meta.categories.map((cat) => (
              <span key={cat} className={`badge ${getCalendarCategoryTone(cat)}`}>
                {cat}
              </span>
            ))}
            {meta.piecesJointes.length > 0 && (
              <span className="badge neutral" title={meta.piecesJointes.join(', ')}>
                <Paperclip size={11} />
                {meta.piecesJointes.length} PJ
              </span>
            )}
          </div>
        )}
        {meta?.organisateur && (
          <div className="bureau-meta-line text-muted text-sm" title={`Organisateur : ${meta.organisateur}`}>
            <User size={11} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{meta.organisateur}</span>
          </div>
        )}
      </div>
    );
  };

  const handleDeleteTerrain = async (r: PlanningItem) => {
    if (!confirm('Supprimer ce créneau ?')) return;
    await deletePlanning(r.id);
    await load();
    notify('Créneau supprimé', 'info');
  };

  const renderTerrainCard = (r: PlanningItem) => (
    <div
      key={r.id}
      className="week-card week-card-terrain clickable"
      onClick={() => openEditTerrain(r)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openEditTerrain(r);
        }
      }}
    >
      <div className="flex-between" style={{ gap: 6 }}>
        <span className={`badge ${getPosteBadgeClass(r.poste)}`}>{r.poste}</span>
        <div className="flex-row" style={{ gap: 4 }} onClick={(e) => e.stopPropagation()}>
          <label className="flex-row text-sm" style={{ cursor: 'pointer', marginRight: 2 }}>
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
          <button
            type="button"
            className="btn btn-ghost btn-sm week-card-action"
            onClick={() => openEditTerrain(r)}
            title="Modifier ce créneau"
            aria-label={`Modifier ${r.nom}`}
          >
            <Pencil size={13} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm week-card-action"
            onClick={() => handleDeleteTerrain(r)}
            title="Supprimer ce créneau"
            aria-label={`Supprimer ${r.nom}`}
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>
      <div style={{ fontWeight: 700, fontSize: 13 }}>
        {renderChantierBadge(r)}
        {r.nom}
      </div>
      {r.date_debut && r.date_fin && r.date_fin !== r.date_debut && (
        <div className="text-muted text-sm tabular">
          {formatDateFr(r.date_debut)} → {formatDateFr(r.date_fin)}
        </div>
      )}
      <div className="flex-row" style={{ flexWrap: 'wrap', gap: 4 }}>
        {r.equipe.length > 0 ? (
          r.equipe.map((m) => (
            <span key={m} className="badge">
              {m}
            </span>
          ))
        ) : (
          <span className="text-muted text-sm">Équipe non assignée</span>
        )}
      </div>
      {r.commentaire?.trim() && (
        <div className="text-muted text-sm" style={{ whiteSpace: 'pre-line' }}>
          {r.commentaire}
        </div>
      )}
    </div>
  );

  const showTerrain = section === 'terrain' || section === 'all';
  const showBureau = section === 'bureau' || section === 'all';

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Planning · Atelier, Pose &amp; Bureau</h1>
          <p className="page-subtitle">
            Planning Fabrication/Pose séparé des rendez-vous Bureau synchronisés Outlook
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
              Les deux ({counts.all})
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
          <button type="button" className="btn btn-primary" onClick={() => openCreateModal()}>
            <Plus size={16} /> {section === 'bureau' ? 'Nouveau RDV' : 'Nouveau créneau'}
          </button>
        </div>
      </div>

      <div className="filters-bar">
        <select
          className="select"
          aria-label="Filtrer par poste"
          value={posteSelectValue}
          onChange={(e) => handlePosteSelectChange(e.target.value as PosteSelectValue)}
        >
          <option value="all">Tous les postes (séparés)</option>
          <option value="terrain">Fabrication + Pose</option>
          <option value="Fabrication">Fabrication</option>
          <option value="Pose">Pose</option>
          <option value="bureau">Bureau (RDV)</option>
        </select>

        {showTerrain && (
          <>
            <select className="select" value={personne} onChange={(e) => setPersonne(e.target.value)}>
              <option value="Tous">Toute l’équipe</option>
              {config.equipe.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setEquipeModalOpen(true)}
              title="Ajouter, renommer ou supprimer des personnes de l'équipe"
            >
              <Users size={14} /> Équipe ({config.equipe.length})
            </button>
          </>
        )}

        {showBureau && (
          <div className="search-field" style={{ minWidth: 220 }}>
            <Search size={14} className="text-muted" />
            <input
              className="input"
              placeholder="Rechercher objet, lieu, chantier…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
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
        <div>
          {showTerrain && (
            <section className="planning-section-block">
              <div className="planning-section-head">
                <div className="flex-row" style={{ gap: 8 }}>
                  <Wrench size={16} />
                  <h2 className="planning-section-title">Fabrication &amp; Pose</h2>
                  <span className="nav-count">{terrainWeekCount} cette semaine</span>
                </div>
                <button type="button" className="btn btn-sm" onClick={() => openCreateModal('Pose')}>
                  <Plus size={14} /> Créneau Fab/Pose
                </button>
              </div>
              <div className="week-grid">
                {terrainWeekDays.map((day) => (
                  <div key={day.iso} className={`panel week-col ${day.iso === today ? 'is-today' : ''}`}>
                    <div className="panel-head">
                      <strong style={{ textTransform: 'capitalize' }}>{day.label}</strong>
                      <div className="flex-row" style={{ gap: 4 }}>
                        <span className="nav-count">{day.items.length}</span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm week-card-action"
                          onClick={() =>
                            openCreateTerrain(
                              terrainPoste === 'Fabrication' ? 'Fabrication' : 'Pose',
                              day.iso
                            )
                          }
                          title={`Ajouter un créneau le ${day.label}`}
                          aria-label={`Ajouter un créneau le ${day.label}`}
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                    </div>
                    <div className="week-col-body">
                      {day.items.length === 0 ? (
                        <div className="text-muted text-sm">Libre</div>
                      ) : (
                        day.items.map((r) => renderTerrainCard(r))
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {showBureau && (
            <section className="planning-section-block">
              <div className="planning-section-head is-bureau">
                <div className="flex-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <Briefcase size={16} />
                  <h2 className="planning-section-title">Bureau · Rendez-vous</h2>
                  <span className="nav-count">{bureauWeekCount} cette semaine</span>
                  {counts.hasOutlook && <span className="badge green">Synchronisé Outlook</span>}
                </div>
                <button type="button" className="btn btn-sm" onClick={() => openCreateModal('Bureau')}>
                  <Plus size={14} /> RDV Bureau
                </button>
              </div>
              <div className="week-grid">
                {bureauWeekDays.map((day) => (
                  <div key={day.iso} className={`panel week-col ${day.iso === today ? 'is-today' : ''}`}>
                    <div className="panel-head">
                      <strong style={{ textTransform: 'capitalize' }}>{day.label}</strong>
                      <div className="flex-row" style={{ gap: 4 }}>
                        <span className="nav-count">{day.items.length}</span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm week-card-action"
                          onClick={() =>
                            openCreateTerrain(
                              terrainPoste === 'Fabrication' ? 'Fabrication' : 'Pose',
                              day.iso
                            )
                          }
                          title={`Ajouter un créneau le ${day.label}`}
                          aria-label={`Ajouter un créneau le ${day.label}`}
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                    </div>
                    <div className="week-col-body">
                      {day.items.length === 0 ? (
                        <div className="text-muted text-sm">Aucun RDV</div>
                      ) : (
                        day.items.map((r) => renderBureauCard(r))
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {bureauWeekendItems.length > 0 && (
                <section className="panel week-weekend-row">
                  <div className="panel-head">
                    <h2>
                      <CalendarDays size={15} />
                      Week-end Bureau ({formatDateFr(weekMeta.satIso)} – {formatDateFr(weekMeta.sunIso)})
                    </h2>
                    <span className="nav-count">{bureauWeekendItems.length}</span>
                  </div>
                  <div className="week-weekend-grid">{bureauWeekendItems.map((r) => renderBureauCard(r))}</div>
                </section>
              )}
            </section>
          )}
        </div>
      ) : (
        <div>
          {showTerrain && (
            <section className="planning-section-block">
              <div className="planning-section-head">
                <div className="flex-row" style={{ gap: 8 }}>
                  <Wrench size={16} />
                  <h2 className="planning-section-title">Fabrication &amp; Pose</h2>
                  <span className="nav-count">{terrainItems.length} créneau(x)</span>
                </div>
                <button type="button" className="btn btn-sm" onClick={() => openCreateModal('Pose')}>
                  <Plus size={14} /> Créneau Fab/Pose
                </button>
              </div>
              {terrainGrouped.length === 0 ? (
                <div className="panel">
                  <div className="empty-state">Aucun créneau Fabrication / Pose planifié.</div>
                </div>
              ) : (
                terrainGrouped.map(([week, rows]) => (
                  <section key={`terrain-${week}`} className="panel">
                    <div className="panel-head">
                      <h2>{week}</h2>
                      <span className="nav-count">{rows.length}</span>
                    </div>
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Chantier / Intitulé</th>
                            <th>Poste</th>
                            <th>Dates</th>
                            <th>Équipe</th>
                            <th>Prévenu</th>
                            <th style={{ textAlign: 'right' }}></th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((r) => (
                            <tr key={r.id} className="clickable" onClick={() => openEditTerrain(r)}>
                              <td>
                                <div>
                                  {renderChantierBadge(r)}
                                  <strong>{r.nom}</strong>
                                </div>
                                {r.commentaire?.trim() && (
                                  <div className="text-muted text-sm" style={{ marginTop: 2 }}>
                                    {r.commentaire}
                                  </div>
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
                              </td>
                              <td onClick={(e) => e.stopPropagation()}>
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
                              </td>
                              <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => openEditTerrain(r)}
                                  aria-label="Modifier"
                                  title="Modifier ce créneau"
                                >
                                  <Pencil size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => handleDeleteTerrain(r)}
                                  aria-label="Supprimer"
                                  title="Supprimer ce créneau"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                ))
              )}
            </section>
          )}

          {showBureau && (
            <section className="planning-section-block">
              <div className="planning-section-head is-bureau">
                <div className="flex-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <Briefcase size={16} />
                  <h2 className="planning-section-title">Bureau · Rendez-vous</h2>
                  <span className="nav-count">{bureauItems.length} RDV</span>
                  {counts.hasOutlook && <span className="badge green">Synchronisé Outlook</span>}
                </div>
                <button type="button" className="btn btn-sm" onClick={() => openCreateModal('Bureau')}>
                  <Plus size={14} /> RDV Bureau
                </button>
              </div>
              {bureauGrouped.length === 0 ? (
                <div className="panel">
                  <div className="empty-state">Aucun rendez-vous Bureau planifié.</div>
                </div>
              ) : (
                bureauGrouped.map(([week, rows]) => (
                  <section key={`bureau-${week}`} className="panel">
                    <div className="panel-head">
                      <h2>{week}</h2>
                      <span className="nav-count">{rows.length}</span>
                    </div>
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Date &amp; Horaire</th>
                            <th>Rendez-vous &amp; Description</th>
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
                              <tr key={r.id} className="clickable" onClick={() => setSelectedItem(r)}>
                                <td className="tabular" style={{ whiteSpace: 'nowrap', verticalAlign: 'top' }}>
                                  <div>
                                    {formatDateFr(r.date_debut)}
                                    {r.date_fin && r.date_fin !== r.date_debut ? ` → ${formatDateFr(r.date_fin)}` : ''}
                                  </div>
                                  {meta?.horaireLabel && (
                                    <div className="badge amber" style={{ marginTop: 4 }}>
                                      <Clock size={11} />
                                      {meta.horaireLabel}
                                    </div>
                                  )}
                                </td>
                                <td style={{ maxWidth: 420 }}>
                                  <div className="flex-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                                    <strong>{r.nom}</strong>
                                    {meta?.isOutlook && <span className="badge neutral">Outlook</span>}
                                    {meta && meta.piecesJointes.length > 0 && (
                                      <span className="badge neutral" title={meta.piecesJointes.join(', ')}>
                                        <Paperclip size={11} />
                                        {meta.piecesJointes.length} PJ
                                      </span>
                                    )}
                                  </div>
                                  {meta?.notes && (
                                    <div className="bureau-notes-preview" style={{ marginTop: 6 }}>
                                      {meta.notes}
                                    </div>
                                  )}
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
                                <td onClick={(e) => e.stopPropagation()}>
                                  {r.chantier_id ? (
                                    <button
                                      type="button"
                                      className="num-badge clickable"
                                      onClick={() => onNavigateChantier?.(r.chantier_id!)}
                                      title={r.chantier_designation || undefined}
                                    >
                                      {r.chantier_numero || r.chantier_designation || `#${r.chantier_id}`}
                                    </button>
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
                    </div>
                  </section>
                ))
              )}
            </section>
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

              {suggestedChantier && (
                <button
                  type="button"
                  className="chantier-suggest-pill"
                  onClick={() => setForm({ ...form, chantier_id: String(suggestedChantier.id) })}
                >
                  <Sparkles size={13} />
                  Chantier détecté : {suggestedChantier.numero ? `${suggestedChantier.numero} · ` : ''}
                  {suggestedChantier.designation} — Associer
                </button>
              )}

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
                    <span className="field-label">Notes / Description</span>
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

      <BureauRdvDetailModal
        item={selectedItem}
        chantiers={chantiers}
        onClose={() => setSelectedItem(null)}
        onUpdated={load}
        onNavigateChantier={onNavigateChantier}
      />

      <TerrainPlanningModal
        open={terrainModal.open}
        item={terrainModal.item}
        defaultPoste={terrainModal.defaultPoste}
        defaultDateDebut={terrainModal.defaultDateDebut}
        defaultDateFin={terrainModal.defaultDateFin}
        chantiers={chantiers}
        equipe={config.equipe}
        onClose={() => setTerrainModal((prev) => ({ ...prev, open: false, item: null }))}
        onSaved={load}
        onEquipeChange={(nextEquipe, planningChanged) => {
          onEquipeChange(nextEquipe, planningChanged);
          if (planningChanged) load();
        }}
        onNavigateChantier={onNavigateChantier}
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
