import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Trash2, X } from 'lucide-react';
import { createPlanning, deletePlanning, formatDateFr, listPlanning, updatePlanning } from '../api/client';
import { useToast } from '../components/ToastProvider';
import type { AppConfig, Chantier, PlanningItem } from '../types';

interface PlanningPageProps {
  config: AppConfig;
  chantiers: Chantier[];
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
  const [items, setItems] = useState<PlanningItem[]>([]);
  const [viewMode, setViewMode] = useState<'week' | 'list'>('week');
  const [weekMonday, setWeekMonday] = useState<Date>(() => getMonday(new Date()));
  const [poste, setPoste] = useState('Tous');
  const [personne, setPersonne] = useState('Tous');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    chantier_id: '',
    nom: '',
    poste: 'Pose',
    date_debut: '',
    date_fin: '',
    equipe: [] as string[],
    prevenu: false,
  });

  const load = async () => {
    setItems(await listPlanning({ poste, personne }));
  };

  useEffect(() => {
    load();
  }, [poste, personne]);

  const grouped = useMemo(() => {
    const map = new Map<string, PlanningItem[]>();
    for (const item of items) {
      const key = item.semaine_label || 'Sans date';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    }
    return Array.from(map.entries());
  }, [items]);

  const weekDays = useMemo(() => {
    return Array.from({ length: 5 }, (_, i) => {
      const d = new Date(weekMonday);
      d.setDate(weekMonday.getDate() + i);
      const iso = toIsoDate(d);
      const label = d.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: 'short' });
      const dayItems = items.filter((it) => {
        if (!it.date_debut) return false;
        const end = it.date_fin || it.date_debut;
        return it.date_debut <= iso && end >= iso;
      });
      return { iso, label, items: dayItems };
    });
  }, [weekMonday, items]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await createPlanning({
      ...form,
      chantier_id: form.chantier_id ? Number(form.chantier_id) : null,
      date_debut: form.date_debut || null,
      date_fin: form.date_fin || form.date_debut || null,
    });
    setCreating(false);
    setForm({ chantier_id: '', nom: '', poste: 'Pose', date_debut: '', date_fin: '', equipe: [], prevenu: false });
    await load();
    notify('Créneau planifié');
  };

  const shiftWeek = (deltaDays: number) => {
    const next = new Date(weekMonday);
    next.setDate(next.getDate() + deltaDays);
    setWeekMonday(next);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Planning Fabrication &amp; Pose</h1>
          <p className="page-subtitle">Affectations hebdomadaires de l’équipe et suivi des confirmations</p>
        </div>
        <div className="header-actions">
          <div className="tabs">
            <button type="button" className={`tab-btn ${viewMode === 'week' ? 'active' : ''}`} onClick={() => setViewMode('week')}>
              Semaine
            </button>
            <button type="button" className={`tab-btn ${viewMode === 'list' ? 'active' : ''}`} onClick={() => setViewMode('list')}>
              Liste
            </button>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
            <Plus size={16} /> Nouveau créneau
          </button>
        </div>
      </div>

      <div className="filters-bar">
        <select className="select" value={poste} onChange={(e) => setPoste(e.target.value)}>
          <option value="Tous">Fabrication + Pose</option>
          <option value="Fabrication">Fabrication</option>
          <option value="Pose">Pose</option>
        </select>
        <select className="select" value={personne} onChange={(e) => setPersonne(e.target.value)}>
          <option value="Tous">Toute l’équipe</option>
          {config.equipe.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        {viewMode === 'week' && (
          <div className="flex-row" style={{ marginLeft: 'auto', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm" onClick={() => shiftWeek(-7)}><ChevronLeft size={14} /></button>
            <button type="button" className="btn btn-sm" onClick={() => setWeekMonday(getMonday(new Date()))}>Aujourd’hui</button>
            <button type="button" className="btn btn-sm" onClick={() => shiftWeek(7)}><ChevronRight size={14} /></button>
          </div>
        )}
        <span className="text-muted text-sm tabular">{items.length} créneau(x)</span>
      </div>

      {viewMode === 'week' ? (
        <div className="week-grid">
          {weekDays.map((day) => (
            <div key={day.iso} className="panel week-col">
              <div className="panel-head">
                <strong style={{ textTransform: 'capitalize' }}>{day.label}</strong>
                <span className="nav-count">{day.items.length}</span>
              </div>
              <div className="week-col-body">
                {day.items.length === 0 ? (
                  <div className="text-muted text-sm">Libre</div>
                ) : (
                  day.items.map((r) => (
                    <div key={r.id} className="week-card">
                      <div className="flex-between">
                        <span className={`badge ${r.poste === 'Fabrication' ? 'purple' : 'blue'}`}>{r.poste}</span>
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
                        {r.chantier_numero && <span className="num-badge" style={{ marginRight: 5 }}>{r.chantier_numero}</span>}
                        {r.nom}
                      </div>
                      <div className="flex-row" style={{ flexWrap: 'wrap', gap: 4 }}>
                        {r.equipe.map((m) => <span key={m} className="badge">{m}</span>)}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {grouped.length === 0 ? (
            <div className="panel"><div className="empty-state">Aucun créneau planifié.</div></div>
          ) : (
            grouped.map(([week, rows]) => (
              <section key={week} className="panel">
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
                        <tr key={r.id}>
                          <td>
                            {r.chantier_numero && <span className="num-badge" style={{ marginRight: 6 }}>{r.chantier_numero}</span>}
                            <strong>{r.nom}</strong>
                          </td>
                          <td>
                            <span className={`badge ${r.poste === 'Fabrication' ? 'purple' : 'blue'}`}>{r.poste}</span>
                          </td>
                          <td className="tabular">
                            {formatDateFr(r.date_debut)}
                            {r.date_fin && r.date_fin !== r.date_debut ? ` → ${formatDateFr(r.date_fin)}` : ''}
                          </td>
                          <td>
                            <div className="flex-row" style={{ flexWrap: 'wrap' }}>
                              {r.equipe.length ? r.equipe.map((m) => <span key={m} className="badge">{m}</span>) : <span className="text-muted">—</span>}
                            </div>
                          </td>
                          <td>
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
                          <td style={{ textAlign: 'right' }}>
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
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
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
              <h2>Planifier un créneau</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCreating(false)}><X size={18} /></button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label className="field">
                <span className="field-label">Chantier lié</span>
                <select className="select" value={form.chantier_id} onChange={(e) => setForm({ ...form, chantier_id: e.target.value })}>
                  <option value="">— Libre —</option>
                  {chantiers.map((c) => (
                    <option key={c.id} value={c.id}>{c.numero ? `${c.numero} · ` : ''}{c.designation}</option>
                  ))}
                </select>
              </label>
              <div className="grid-2">
                <label className="field">
                  <span className="field-label">Intitulé (auto si chantier sélectionné)</span>
                  <input className="input" value={form.nom} onChange={(e) => setForm({ ...form, nom: e.target.value })} />
                </label>
                <label className="field">
                  <span className="field-label">Poste</span>
                  <select className="select" value={form.poste} onChange={(e) => setForm({ ...form, poste: e.target.value })}>
                    <option value="Pose">Pose</option>
                    <option value="Fabrication">Fabrication</option>
                  </select>
                </label>
              </div>
              <div className="grid-2">
                <label className="field">
                  <span className="field-label">Date début</span>
                  <input className="input" type="date" value={form.date_debut} onChange={(e) => setForm({ ...form, date_debut: e.target.value })} />
                </label>
                <label className="field">
                  <span className="field-label">Date fin</span>
                  <input className="input" type="date" value={form.date_fin} onChange={(e) => setForm({ ...form, date_fin: e.target.value })} />
                </label>
              </div>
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
                              equipe: checked ? form.equipe.filter((x) => x !== p) : [...form.equipe, p],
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
                <input type="checkbox" checked={form.prevenu} onChange={(e) => setForm({ ...form, prevenu: e.target.checked })} />
                Équipe prévenue
              </label>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setCreating(false)}>Annuler</button>
              <button type="submit" className="btn btn-primary">Enregistrer</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
