import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, HardHat, Mail, Phone, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import {
  addDeptLigne,
  convertDeptToChantier,
  deleteDeptChantier,
  deleteDeptLigne,
  formatEuro,
  getDeptChantier,
  listBpu,
  updateDeptChantier,
  updateDeptLigne,
} from '../api/client';
import { useToast } from './ToastProvider';
import type { AppConfig, Batiment, BpuArticle, Chantier, DeptChantier } from '../types';

interface DeptDevisEditorProps {
  chantierId: number;
  config: AppConfig;
  batiments: Batiment[];
  chantiers: Chantier[];
  onClose: () => void;
  onNavigateChantier: (chantierId: number) => void;
  onUpdated: () => void;
}

export function DeptDevisEditor({
  chantierId,
  config,
  batiments,
  chantiers,
  onClose,
  onNavigateChantier,
  onUpdated,
}: DeptDevisEditorProps) {
  const { notify } = useToast();
  const [dossier, setDossier] = useState<DeptChantier | null>(null);
  const [bpuList, setBpuList] = useState<BpuArticle[]>([]);
  const [bpuSearch, setBpuSearch] = useState('');
  const [newLine, setNewLine] = useState({
    nom: '',
    bpu_id: '',
    quantite: '1',
    tarif_pour_coef: '',
    coefficient: '',
  });

  const load = async () => {
    const dc = await getDeptChantier(chantierId);
    setDossier(dc);
    const marcheCode = dc.marche_nom?.includes('Arve')
      ? 'D'
      : dc.marche_nom?.includes('Genevois')
        ? 'BC'
        : 'Tous';
    const bpu = await listBpu({ marche_code: marcheCode });
    setBpuList(bpu);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    load();
  }, [chantierId]);

  const filteredBpu = useMemo(() => {
    const q = bpuSearch.trim().toLowerCase();
    if (!q) return bpuList.slice(0, 80);
    return bpuList
      .filter(
        (b) =>
          b.numero_bpu.toLowerCase().includes(q) ||
          b.designation.toLowerCase().includes(q) ||
          b.type.toLowerCase().includes(q)
      )
      .slice(0, 80);
  }, [bpuList, bpuSearch]);

  if (!dossier) {
    return (
      <div className="drawer-backdrop" onClick={onClose}>
        <div className="drawer-panel" style={{ width: 'min(980px, 100vw)' }} onClick={(e) => e.stopPropagation()}>
          <div className="empty-state">Chargement du dossier Département…</div>
        </div>
      </div>
    );
  }

  const updateDossier = async (patch: Record<string, unknown>) => {
    const updated = await updateDeptChantier(dossier.id, patch);
    setDossier(updated);
    onUpdated();
  };

  const addLine = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated = await addDeptLigne(dossier.id, {
      nom: newLine.nom,
      bpu_id: newLine.bpu_id ? Number(newLine.bpu_id) : null,
      quantite: Number(newLine.quantite) || 0,
      tarif_pour_coef: Number(newLine.tarif_pour_coef) || 0,
      coefficient: Number(newLine.coefficient) || 0,
    });
    setDossier(updated);
    setNewLine({ nom: '', bpu_id: '', quantite: '1', tarif_pour_coef: '', coefficient: '' });
    onUpdated();
  };

  const updateLine = async (lineId: number, patch: Record<string, unknown>) => {
    const updated = await updateDeptLigne(dossier.id, lineId, patch);
    setDossier(updated);
    onUpdated();
  };

  const deleteLine = async (lineId: number) => {
    const updated = await deleteDeptLigne(dossier.id, lineId);
    setDossier(updated);
    onUpdated();
  };

  const deleteDossier = async () => {
    if (!confirm(`Supprimer le dossier "${dossier.nom}" ?`)) return;
    await deleteDeptChantier(dossier.id);
    onUpdated();
    onClose();
    notify('Dossier Département supprimé', 'info');
  };

  const handleConvert = async () => {
    const { chantier, dept } = await convertDeptToChantier(dossier);
    setDossier(dept);
    onUpdated();
    notify(`Chantier créé (#${chantier.id})`);
  };

  const hasOverrideDiff =
    (dossier.vente_ma_override !== null && Math.abs(dossier.vente_ma_override - dossier.totaux.calcule_ma) > 0.05) ||
    (dossier.vente_roguet_override !== null && Math.abs(dossier.vente_roguet_override - dossier.totaux.calcule_roguet) > 0.05);

  const margePct =
    dossier.totaux.vente_roguet > 0
      ? ((dossier.totaux.marge_roguet / dossier.totaux.vente_roguet) * 100).toFixed(1)
      : '0.0';

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div
        className="drawer-panel"
        style={{ width: 'min(1060px, 100vw)' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Fiche devis Département"
      >
        <div className="drawer-head">
          <div>
            <div className="flex-row" style={{ marginBottom: 4, flexWrap: 'wrap' }}>
              {dossier.marche_nom && <span className="badge blue">{dossier.marche_nom}</span>}
              <span className="badge">{dossier.statut}</span>
            </div>
            <h2 style={{ margin: 0, fontSize: 18 }}>{dossier.nom}</h2>
            {dossier.batiment_nom && (
              <div className="text-muted text-sm">
                {dossier.batiment_nom} — {dossier.batiment_adresse} {dossier.batiment_cp || ''} {dossier.commune_nom || ''}
              </div>
            )}
          </div>
          <div className="flex-row">
            {dossier.chantier_id ? (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onNavigateChantier(dossier.chantier_id!)}
              >
                <ExternalLink size={14} /> Voir chantier {dossier.chantier_numero || ''}
              </button>
            ) : (
              <button type="button" className="btn btn-primary btn-sm" onClick={handleConvert}>
                <HardHat size={14} /> Créer chantier Pôle A
              </button>
            )}
            <button type="button" className="btn btn-danger btn-sm" onClick={deleteDossier}>
              <Trash2 size={14} />
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Fermer">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="drawer-body">
          <div className="kpi-strip">
            <div className="kpi-tile">
              <span className="kpi-value">{formatEuro(dossier.totaux.vente_ma)}</span>
              <span className="kpi-label">Vente MA (HT)</span>
            </div>
            <div className="kpi-tile">
              <span className="kpi-value">{formatEuro(dossier.totaux.vente_roguet)}</span>
              <span className="kpi-label">Vente Roguet (HT)</span>
            </div>
            <div className="kpi-tile">
              <span className="kpi-value">{formatEuro(dossier.totaux.marge_roguet)}</span>
              <span className="kpi-label">Marge Roguet ({margePct} %)</span>
            </div>
          </div>

          {hasOverrideDiff && (
            <div
              className="panel"
              style={{
                padding: '10px 14px',
                background: 'var(--tone-amber-bg)',
                borderColor: 'var(--tone-amber-border)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <div className="text-sm" style={{ color: 'var(--tone-amber-fg)' }}>
                Montant historique figé (MA {formatEuro(dossier.vente_ma_override)} · Roguet {formatEuro(dossier.vente_roguet_override)}), différent du calcul actuel (MA {formatEuro(dossier.totaux.calcule_ma)} · Roguet {formatEuro(dossier.totaux.calcule_roguet)}).
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => updateDossier({ vente_ma_override: null, vente_roguet_override: null })}
              >
                <RefreshCw size={13} /> Aligner sur le calcul
              </button>
            </div>
          )}

          <div className="grid-2">
            <div className="panel" style={{ padding: 12 }}>
              <div className="grid-2">
                <label className="field">
                  <span className="field-label">Statut</span>
                  <select className="select" value={dossier.statut} onChange={(e) => updateDossier({ statut: e.target.value })}>
                    {config.statutsDept.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">Bâtiment</span>
                  <select
                    className="select"
                    value={dossier.batiment_id || ''}
                    onChange={(e) => updateDossier({ batiment_id: e.target.value ? Number(e.target.value) : null })}
                  >
                    <option value="">— Aucun —</option>
                    {batiments.map((b) => <option key={b.id} value={b.id}>{b.nom}</option>)}
                  </select>
                </label>
              </div>
              <div className="grid-2" style={{ marginTop: 8 }}>
                <label className="field">
                  <span className="field-label">Teinte</span>
                  <input
                    className="input"
                    defaultValue={dossier.teinte}
                    key={`teinte-${dossier.id}-${dossier.teinte}`}
                    onBlur={(e) => e.target.value !== dossier.teinte && updateDossier({ teinte: e.target.value })}
                  />
                </label>
                <label className="field">
                  <span className="field-label">Date facturation</span>
                  <input
                    className="input"
                    type="date"
                    value={dossier.date_facturation || ''}
                    onChange={(e) => updateDossier({ date_facturation: e.target.value || null })}
                  />
                </label>
              </div>
              <label className="field" style={{ marginTop: 8 }}>
                <span className="field-label">Chantier Pôle A relié</span>
                <select
                  className="select"
                  value={dossier.chantier_id || ''}
                  onChange={(e) => updateDossier({ chantier_id: e.target.value ? Number(e.target.value) : null })}
                >
                  <option value="">— Non relié —</option>
                  {chantiers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.numero ? `${c.numero} · ` : ''}{c.designation}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="panel" style={{ padding: 12 }}>
              <div className="field-label" style={{ marginBottom: 6 }}>Interlocuteurs du bâtiment</div>
              {!dossier.interlocuteurs || dossier.interlocuteurs.length === 0 ? (
                <div className="text-muted text-sm">Aucun interlocuteur rattaché.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {dossier.interlocuteurs.map((ent) => (
                    <div key={ent.id} className="flex-between" style={{ padding: '4px 0', borderBottom: '1px solid var(--line)' }}>
                      <div>
                        <strong>{ent.nom_complet}</strong>
                        {ent.fonction && <div className="text-muted text-sm">{ent.fonction}</div>}
                      </div>
                      <div className="flex-row text-sm">
                        {ent.telephone && (
                          <a href={`tel:${ent.telephone}`} className="btn btn-sm" style={{ textDecoration: 'none' }}>
                            <Phone size={12} /> {ent.telephone}
                          </a>
                        )}
                        {ent.email && (
                          <a href={`mailto:${ent.email}`} className="btn btn-sm" style={{ textDecoration: 'none' }}>
                            <Mail size={12} />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <form className="panel" style={{ padding: 12, background: 'var(--surface-alt)' }} onSubmit={addLine}>
            <div className="flex-between" style={{ marginBottom: 8, flexWrap: 'wrap' }}>
              <strong className="text-sm">Ajouter une ligne au devis BPU</strong>
              <input
                className="input"
                style={{ maxWidth: 280, minHeight: 30, padding: '3px 8px' }}
                placeholder="Filtrer les articles BPU (N°, libellé)…"
                value={bpuSearch}
                onChange={(e) => setBpuSearch(e.target.value)}
              />
            </div>
            <div className="grid-2">
              <input
                className="input"
                placeholder="Libellé / titre / commentaire de la ligne…"
                value={newLine.nom}
                onChange={(e) => setNewLine({ ...newLine, nom: e.target.value })}
              />
              <select
                className="select"
                value={newLine.bpu_id}
                onChange={(e) => setNewLine({ ...newLine, bpu_id: e.target.value })}
              >
                <option value="">— Sans BPU (titre ou hors-BPU avec coef) —</option>
                {filteredBpu.map((b) => (
                  <option key={b.id} value={b.id}>
                    [{b.marche_code} {b.numero_bpu}] {b.designation.slice(0, 68)} ({formatEuro(b.tarif_roguet)}/{b.unite})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex-between" style={{ marginTop: 8, gap: 10, flexWrap: 'wrap' }}>
              <div className="flex-row" style={{ flex: 1, flexWrap: 'wrap' }}>
                <label className="field" style={{ width: 95 }}>
                  <span className="field-label">Quantité</span>
                  <input className="input tabular" type="number" step="0.01" value={newLine.quantite} onChange={(e) => setNewLine({ ...newLine, quantite: e.target.value })} />
                </label>
                <label className="field" style={{ width: 130 }}>
                  <span className="field-label">Tarif hors-BPU (€)</span>
                  <input className="input tabular" type="number" step="0.01" value={newLine.tarif_pour_coef} onChange={(e) => setNewLine({ ...newLine, tarif_pour_coef: e.target.value })} />
                </label>
                <label className="field" style={{ width: 100 }}>
                  <span className="field-label">Coef</span>
                  <input className="input tabular" type="number" step="0.01" value={newLine.coefficient} onChange={(e) => setNewLine({ ...newLine, coefficient: e.target.value })} />
                </label>
              </div>
              <button type="submit" className="btn btn-primary btn-sm" style={{ alignSelf: 'end' }}>
                <Plus size={14} /> Ajouter ligne
              </button>
            </div>
          </form>

          <div className="panel">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Ligne / Désignation</th>
                    <th>Article BPU</th>
                    <th style={{ width: 85 }}>Qté</th>
                    <th style={{ width: 95 }}>Tarif Coef</th>
                    <th style={{ width: 75 }}>Coef</th>
                    <th style={{ textAlign: 'right' }}>Total MA</th>
                    <th style={{ textAlign: 'right' }}>Total Roguet</th>
                    <th style={{ width: 38 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {!dossier.lignes || dossier.lignes.length === 0 ? (
                    <tr><td colSpan={8} className="empty-state">Aucune ligne de devis.</td></tr>
                  ) : (
                    dossier.lignes.map((l) => (
                      <tr key={l.id}>
                        <td>
                          <input
                            className="input"
                            style={{ minHeight: 30, padding: '3px 6px', fontWeight: !l.bpu_id && l.quantite === 0 ? 700 : 500 }}
                            defaultValue={l.nom}
                            key={`lnom-${l.id}-${l.nom}`}
                            onBlur={(e) => e.target.value !== l.nom && updateLine(l.id, { nom: e.target.value })}
                          />
                        </td>
                        <td className="text-sm">
                          {l.numero_bpu ? (
                            <div>
                              <span className="num-badge">{l.numero_bpu}</span>
                              <div className="text-muted text-sm" style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {l.bpu_designation}
                              </div>
                            </div>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                        <td>
                          <input
                            className="input tabular"
                            type="number"
                            step="0.01"
                            style={{ minHeight: 30, padding: '3px 6px' }}
                            defaultValue={l.quantite}
                            key={`lqu-${l.id}-${l.quantite}`}
                            onBlur={(e) => Number(e.target.value) !== l.quantite && updateLine(l.id, { quantite: Number(e.target.value) })}
                          />
                        </td>
                        <td>
                          <input
                            className="input tabular"
                            type="number"
                            step="0.01"
                            style={{ minHeight: 30, padding: '3px 6px' }}
                            defaultValue={l.tarif_pour_coef || ''}
                            key={`ltc-${l.id}-${l.tarif_pour_coef}`}
                            onBlur={(e) => (Number(e.target.value) || 0) !== l.tarif_pour_coef && updateLine(l.id, { tarif_pour_coef: Number(e.target.value) || 0 })}
                          />
                        </td>
                        <td>
                          <input
                            className="input tabular"
                            type="number"
                            step="0.01"
                            style={{ minHeight: 30, padding: '3px 6px' }}
                            defaultValue={l.coefficient || ''}
                            key={`lcf-${l.id}-${l.coefficient}`}
                            onBlur={(e) => (Number(e.target.value) || 0) !== l.coefficient && updateLine(l.id, { coefficient: Number(e.target.value) || 0 })}
                          />
                        </td>
                        <td style={{ textAlign: 'right' }} className="tabular">{formatEuro(l.total_ma)}</td>
                        <td style={{ textAlign: 'right' }} className="tabular"><strong>{formatEuro(l.total_roguet)}</strong></td>
                        <td>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => deleteLine(l.id)} aria-label="Supprimer la ligne">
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
        </div>
      </div>
    </div>
  );
}
