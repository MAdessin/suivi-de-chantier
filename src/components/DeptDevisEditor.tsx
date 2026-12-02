import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  HardHat,
  Mail,
  Pencil,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  addDeptLigne,
  convertDeptToChantier,
  deleteDeptChantier,
  deleteDeptLigne,
  downloadBcAssets,
  formatEuro,
  getDeptChantier,
  listBpu,
  reorderDeptLignes,
  updateDeptChantier,
  updateDeptLigne,
} from '../api/client';
import {
  computeDevisLigne,
  formatPhoneFr,
  getDevisLineCustomNote,
  getMarcheCodeFromNom,
  isDevisTextLine,
  normalizeSearchText,
  phoneHref,
} from '../lib/domain';
import { printDeptDevis } from '../lib/printDeptDevis';
import { BatimentFormModal } from './BatimentFormModal';
import { ContactFormModal } from './ContactFormModal';
import { SearchableCombobox } from './SearchableCombobox';
import { useToast } from './ToastProvider';
import type {
  AppConfig,
  Batiment,
  BpuArticle,
  Chantier,
  Commune,
  DeptChantier,
  Entite,
  Marche,
} from '../types';

interface DeptDevisEditorProps {
  chantierId: number;
  config: AppConfig;
  batiments: Batiment[];
  communes: Commune[];
  marches: Marche[];
  chantiers: Chantier[];
  onClose: () => void;
  onNavigateChantier: (chantierId: number) => void;
  onBatimentSaved: (batiment: Batiment) => void;
  onCommunesChanged: (communes: Commune[]) => void;
  onUpdated: () => void;
}

type NewLineMode = 'bpu' | 'texte' | 'hors_bpu';

function scoreBpuArticle(article: BpuArticle, rawQuery: string): number {
  const q = normalizeSearchText(rawQuery);
  if (!q) return 0;
  const num = normalizeSearchText(article.numero_bpu);
  const type = normalizeSearchText(article.type);
  const des = normalizeSearchText(article.designation);
  let score = 0;
  if (num === q) score += 200;
  else if (num.startsWith(q)) score += 140;
  else if (num.includes(q)) score += 100;
  if (type.startsWith(q)) score += 50;
  else if (type.includes(q)) score += 30;
  if (des.startsWith(q)) score += 20;
  return score;
}

type AutoGrowTextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
};

function resizeTextarea(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = 'auto';
  const borderOffset = el.offsetHeight - el.clientHeight;
  el.style.height = `${el.scrollHeight + borderOffset}px`;
}

function AutoGrowTextarea({ textareaRef, onInput, ...rest }: AutoGrowTextareaProps) {
  const localRef = useRef<HTMLTextAreaElement | null>(null);

  const setRef = (el: HTMLTextAreaElement | null) => {
    localRef.current = el;
    if (textareaRef) {
      textareaRef.current = el;
    }
  };

  useLayoutEffect(() => {
    resizeTextarea(localRef.current);
  }, [rest.value, rest.defaultValue]);

  useEffect(() => {
    const onResize = () => resizeTextarea(localRef.current);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return (
    <textarea
      {...rest}
      ref={setRef}
      onInput={(e) => {
        resizeTextarea(e.currentTarget);
        onInput?.(e);
      }}
    />
  );
}

export function DeptDevisEditor({
  chantierId,
  config,
  batiments,
  communes,
  marches,
  chantiers,
  onClose,
  onNavigateChantier,
  onBatimentSaved,
  onCommunesChanged,
  onUpdated,
}: DeptDevisEditorProps) {
  const { notify } = useToast();
  const [dossier, setDossier] = useState<DeptChantier | null>(null);
  const [bpuList, setBpuList] = useState<BpuArticle[]>([]);
  const [manualMarcheFallback, setManualMarcheFallback] = useState<'Tous' | 'BC' | 'D'>('Tous');
  const [lineMode, setLineMode] = useState<NewLineMode>('bpu');
  const [newLine, setNewLine] = useState({
    nom: '',
    bpu_id: '',
    quantite: '1',
    tarif_pour_coef: '',
    coefficient: '',
  });
  const [editingBpuLineId, setEditingBpuLineId] = useState<number | null>(null);
  const [printing, setPrinting] = useState(false);

  const [batModal, setBatModal] = useState<{ open: boolean; initialNom: string }>({
    open: false,
    initialNom: '',
  });
  const [contactModal, setContactModal] = useState<{
    open: boolean;
    editing: Entite | null;
  }>({ open: false, editing: null });

  const bpuInputRef = useRef<HTMLInputElement | null>(null);
  const textInputRef = useRef<HTMLTextAreaElement | null>(null);

  const loadDossier = async () => {
    const dc = await getDeptChantier(chantierId);
    setDossier(dc);
  };

  useEffect(() => {
    loadDossier();
  }, [chantierId]);

  const autoMarcheCode = useMemo(
    () => getMarcheCodeFromNom(dossier?.marche_nom),
    [dossier?.marche_nom]
  );

  const effectiveMarcheCode = autoMarcheCode ?? manualMarcheFallback;

  useEffect(() => {
    if (!dossier) return;
    let cancelled = false;
    listBpu({ marche_code: effectiveMarcheCode }).then((bpu) => {
      if (cancelled) return;
      setBpuList(bpu);
      setNewLine((prev) => {
        if (!prev.bpu_id) return prev;
        const stillExists = bpu.some((b) => String(b.id) === String(prev.bpu_id));
        return stillExists ? prev : { ...prev, bpu_id: '' };
      });
    });
    return () => {
      cancelled = true;
    };
  }, [dossier?.id, effectiveMarcheCode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !batModal.open && !contactModal.open) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, batModal.open, contactModal.open]);

  const selectedBpu = useMemo(
    () => bpuList.find((b) => String(b.id) === String(newLine.bpu_id)) || null,
    [bpuList, newLine.bpu_id]
  );

  const newLinePreview = useMemo(() => {
    if (lineMode === 'texte') return null;
    if (lineMode === 'bpu') {
      if (!selectedBpu) return null;
      return computeDevisLigne(
        {
          quantite: Number(newLine.quantite) || 0,
          tarif_pour_coef: Number(newLine.tarif_pour_coef) || 0,
          coefficient: Number(newLine.coefficient) || 0,
        },
        selectedBpu
      );
    }
    return computeDevisLigne(
      {
        quantite: Number(newLine.quantite) || 0,
        tarif_pour_coef: Number(newLine.tarif_pour_coef) || 0,
        coefficient: Number(newLine.coefficient) || 1,
      },
      null
    );
  }, [lineMode, selectedBpu, newLine.quantite, newLine.tarif_pour_coef, newLine.coefficient]);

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

  const switchLineMode = (nextMode: NewLineMode) => {
    setLineMode(nextMode);
    if (nextMode === 'texte') {
      setNewLine({ nom: '', bpu_id: '', quantite: '0', tarif_pour_coef: '', coefficient: '' });
    } else if (nextMode === 'bpu') {
      setNewLine({ nom: '', bpu_id: '', quantite: '1', tarif_pour_coef: '', coefficient: '' });
    } else {
      setNewLine({ nom: '', bpu_id: '', quantite: '1', tarif_pour_coef: '', coefficient: '1' });
    }
  };

  const addLine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lineMode === 'texte') {
      if (!newLine.nom.trim()) return;
      const updated = await addDeptLigne(dossier.id, {
        nom: newLine.nom.trim(),
        bpu_id: null,
        quantite: 0,
        tarif_pour_coef: 0,
        coefficient: 0,
      });
      setDossier(updated);
      setNewLine({ nom: '', bpu_id: '', quantite: '0', tarif_pour_coef: '', coefficient: '' });
      onUpdated();
      setTimeout(() => textInputRef.current?.focus(), 20);
      return;
    }

    if (lineMode === 'bpu') {
      if (!selectedBpu) {
        notify('Sélectionnez un article BPU avant d’ajouter la ligne', 'error');
        return;
      }
      const updated = await addDeptLigne(dossier.id, {
        nom: newLine.nom.trim(),
        bpu_id: selectedBpu.id,
        quantite: Number(newLine.quantite) || 0,
        tarif_pour_coef: Number(newLine.tarif_pour_coef) || 0,
        coefficient: Number(newLine.coefficient) || 0,
      });
      setDossier(updated);
      setNewLine({ nom: '', bpu_id: '', quantite: '1', tarif_pour_coef: '', coefficient: '' });
      onUpdated();
      setTimeout(() => bpuInputRef.current?.focus(), 20);
      return;
    }

    if (!newLine.nom.trim()) {
      notify('Renseignez le libellé de la ligne hors-BPU', 'error');
      return;
    }
    const updated = await addDeptLigne(dossier.id, {
      nom: newLine.nom.trim(),
      bpu_id: null,
      quantite: Number(newLine.quantite) || 0,
      tarif_pour_coef: Number(newLine.tarif_pour_coef) || 0,
      coefficient: Number(newLine.coefficient) || 1,
    });
    setDossier(updated);
    setNewLine({ nom: '', bpu_id: '', quantite: '1', tarif_pour_coef: '', coefficient: '1' });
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

  const moveLine = async (index: number, direction: -1 | 1) => {
    const lines = dossier.lignes || [];
    const target = index + direction;
    if (target < 0 || target >= lines.length) return;
    const reordered = lines.slice();
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    const updated = await reorderDeptLignes(
      dossier.id,
      reordered.map((l) => l.id)
    );
    setDossier(updated);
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

  const handlePrint = async () => {
    setPrinting(true);
    try {
      const assets = await downloadBcAssets().catch(() => null);
      printDeptDevis(dossier, assets?.logo || null);
    } finally {
      setPrinting(false);
    }
  };

  const hasOverrideDiff =
    (dossier.vente_ma_override !== null && Math.abs(dossier.vente_ma_override - dossier.totaux.calcule_ma) > 0.05) ||
    (dossier.vente_roguet_override !== null && Math.abs(dossier.vente_roguet_override - dossier.totaux.calcule_roguet) > 0.05);

  const margePct =
    dossier.totaux.vente_roguet > 0
      ? ((dossier.totaux.marge_roguet / dossier.totaux.vente_roguet) * 100).toFixed(1)
      : '0.0';

  const currentBatiment = batiments.find((b) => b.id === dossier.batiment_id) || null;
  const bpuNeedsCoef = Boolean(selectedBpu && selectedBpu.tarif_ma === 0);

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div
        className="drawer-panel"
        style={{ width: 'min(1100px, 100vw)' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Fiche devis Département"
      >
        <div className="drawer-head">
          <div>
            <div className="flex-row" style={{ marginBottom: 4, flexWrap: 'wrap' }}>
              {dossier.marche_nom && (
                <span className={`badge ${autoMarcheCode === 'BC' ? 'blue' : autoMarcheCode === 'D' ? 'purple' : 'blue'}`}>
                  {dossier.marche_nom}
                </span>
              )}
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
            <button type="button" className="btn btn-sm" onClick={handlePrint} disabled={printing}>
              <Printer size={14} /> {printing ? 'Préparation…' : 'Imprimer A4'}
            </button>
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
                <div className="field">
                  <span className="field-label">Bâtiment (recherche clavier / ajout)</span>
                  <SearchableCombobox<Batiment>
                    items={batiments}
                    value={dossier.batiment_id}
                    onChange={(b) => updateDossier({ batiment_id: b ? b.id : null })}
                    getKey={(b) => b.id}
                    getLabel={(b) => (b.commune_nom ? `${b.nom} (${b.commune_nom})` : b.nom)}
                    getSearchText={(b) =>
                      `${b.nom} ${b.commune_nom || ''} ${b.code_postal || ''} ${b.adresse || ''} ${b.marche_nom || ''}`
                    }
                    placeholder="Taper collège, ville, CP…"
                    emptyText="Aucun bâtiment trouvé."
                    onCreateNew={(q) => setBatModal({ open: true, initialNom: q })}
                    createNewLabel={(q) => (q ? `Ajouter le bâtiment "${q}"` : 'Ajouter un nouveau bâtiment')}
                    renderOption={(b) => {
                      const code = getMarcheCodeFromNom(b.marche_nom);
                      return (
                        <div>
                          <div className="combobox-option-top">
                            <span style={{ fontWeight: 600 }}>{b.nom}</span>
                            {code ? (
                              <span className={`badge ${code === 'BC' ? 'blue' : 'purple'}`}>{code}</span>
                            ) : (
                              <span className="badge amber">Sans marché</span>
                            )}
                          </div>
                          <div className="combobox-option-sub">
                            {[b.commune_nom, b.code_postal, b.marche_nom].filter(Boolean).join(' · ') || 'Commune non renseignée'}
                          </div>
                        </div>
                      );
                    }}
                  />
                </div>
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
              <div className="flex-between" style={{ marginBottom: 8 }}>
                <span className="field-label">Interlocuteurs du bâtiment</span>
                {dossier.batiment_id && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setContactModal({ open: true, editing: null })}
                  >
                    <UserPlus size={12} /> Ajouter
                  </button>
                )}
              </div>
              {!dossier.interlocuteurs || dossier.interlocuteurs.length === 0 ? (
                <div className="text-muted text-sm">
                  {dossier.batiment_id
                    ? 'Aucun interlocuteur rattaché à ce bâtiment.'
                    : 'Sélectionnez un bâtiment pour afficher ses interlocuteurs.'}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {dossier.interlocuteurs.map((ent) => (
                    <div key={ent.id} className="flex-between" style={{ padding: '4px 0', borderBottom: '1px solid var(--line)' }}>
                      <div style={{ minWidth: 0 }}>
                        <strong>{ent.nom_complet}</strong>
                        {ent.fonction && <div className="text-muted text-sm">{ent.fonction}</div>}
                      </div>
                      <div className="flex-row text-sm" style={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        {ent.telephone && (
                          <a href={phoneHref(ent.telephone)} className="btn btn-sm" style={{ textDecoration: 'none', whiteSpace: 'nowrap' }}>
                            <Phone size={12} /> <span className="tabular">{formatPhoneFr(ent.telephone)}</span>
                          </a>
                        )}
                        {ent.email && (
                          <a href={`mailto:${ent.email}`} className="btn btn-sm" style={{ textDecoration: 'none' }} title={ent.email}>
                            <Mail size={12} />
                          </a>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          title="Modifier l'interlocuteur"
                          onClick={() => setContactModal({ open: true, editing: ent })}
                        >
                          <Pencil size={12} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <form
            className="panel"
            style={{ padding: 12, background: 'var(--surface-alt)', display: 'flex', flexDirection: 'column', gap: 10 }}
            onSubmit={addLine}
          >
            <div className="flex-between" style={{ flexWrap: 'wrap', gap: 10 }}>
              <div className="flex-row" style={{ flexWrap: 'wrap', gap: 10 }}>
                <div className="tabs" role="tablist" aria-label="Type de ligne de chiffrage">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={lineMode === 'bpu'}
                    className={`tab-btn ${lineMode === 'bpu' ? 'active' : ''}`}
                    onClick={() => switchLineMode('bpu')}
                  >
                    Ligne BPU
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={lineMode === 'texte'}
                    className={`tab-btn ${lineMode === 'texte' ? 'active' : ''}`}
                    onClick={() => switchLineMode('texte')}
                  >
                    Texte sans prix
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={lineMode === 'hors_bpu'}
                    className={`tab-btn ${lineMode === 'hors_bpu' ? 'active' : ''}`}
                    onClick={() => switchLineMode('hors_bpu')}
                  >
                    Hors-BPU (coef)
                  </button>
                </div>
              </div>

              <div className="flex-row" style={{ flexWrap: 'wrap', gap: 8 }}>
                {autoMarcheCode ? (
                  <span className={`badge ${autoMarcheCode === 'BC' ? 'blue' : 'purple'}`}>
                    BPU {autoMarcheCode} · {dossier.commune_nom} (auto) · {bpuList.length} articles
                  </span>
                ) : (
                  <div className="flex-row" style={{ gap: 6 }}>
                    <span className="badge amber">Ville sans marché</span>
                    <select
                      className="select"
                      style={{ width: 'auto', minHeight: 30, padding: '2px 8px', fontSize: 12.5 }}
                      value={manualMarcheFallback}
                      onChange={(e) => setManualMarcheFallback(e.target.value as 'Tous' | 'BC' | 'D')}
                      aria-label="Catalogue BPU manuel"
                    >
                      <option value="Tous">BPU BC + D ({bpuList.length})</option>
                      <option value="BC">BPU BC (Genevois-Est)</option>
                      <option value="D">BPU D (Arve)</option>
                    </select>
                  </div>
                )}
              </div>
            </div>

            {lineMode === 'texte' && (
              <div className="flex-row" style={{ gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <label className="field" style={{ flex: 1, minWidth: 260 }}>
                  <span className="field-label">Texte / paragraphe / titre de section (sans prix)</span>
                  <AutoGrowTextarea
                    textareaRef={textInputRef}
                    className="textarea devis-text-create"
                    rows={2}
                    placeholder="Ex. CLASSE 108 — Remplacement de 2 vitrages… (Entrée : retour à la ligne · Ctrl+Entrée : ajouter)"
                    value={newLine.nom}
                    onChange={(e) => setNewLine({ ...newLine, nom: e.target.value })}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && newLine.nom.trim()) {
                        e.preventDefault();
                        e.currentTarget.form?.requestSubmit();
                      }
                    }}
                  />
                </label>
                <button type="submit" className="btn btn-primary btn-sm" disabled={!newLine.nom.trim()}>
                  <Plus size={14} /> Ajouter texte
                </button>
              </div>
            )}

            {lineMode === 'bpu' && (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(280px, 1.4fr) 110px minmax(200px, 1fr)', gap: 10 }}>
                  <div className="field">
                    <span className="field-label">Article BPU * (taper N°, type ou mot-clé)</span>
                    <SearchableCombobox<BpuArticle>
                      inputRef={bpuInputRef}
                      items={bpuList}
                      value={newLine.bpu_id ? Number(newLine.bpu_id) : null}
                      onChange={(b) => setNewLine({ ...newLine, bpu_id: b ? String(b.id) : '' })}
                      getKey={(b) => b.id}
                      getLabel={(b) => `[${b.numero_bpu}] ${b.designation}`}
                      getSearchText={(b) => `${b.marche_code} ${b.numero_bpu} ${b.type} ${b.designation} ${b.unite}`}
                      scoreItem={scoreBpuArticle}
                      maxResults={80}
                      placeholder="Ex. 177, antipanique, vitrage 44.2, ferme porte…"
                      emptyText="Aucun article BPU correspondant."
                      renderOption={(b) => (
                        <div>
                          <div className="combobox-option-top">
                            <span className="flex-row" style={{ gap: 6 }}>
                              <span className={`badge ${b.marche_code === 'BC' ? 'blue' : 'purple'}`}>{b.marche_code}</span>
                              <span className="num-badge">{b.numero_bpu}</span>
                              {b.type && <span className="text-muted text-sm">{b.type}</span>}
                            </span>
                            <span className="tabular text-sm" style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                              {b.tarif_roguet > 0
                                ? `${formatEuro(b.tarif_roguet)} / ${b.unite}`
                                : 'Sur coef'}
                            </span>
                          </div>
                          <div className="combobox-option-sub" style={{ whiteSpace: 'normal', marginTop: 2, color: 'var(--ink)' }}>
                            {b.designation}
                          </div>
                          {b.tarif_ma > 0 && (
                            <div className="combobox-option-sub tabular">
                              MA : {formatEuro(b.tarif_ma)} · MA -3% : {formatEuro(b.tarif_ma_remise)}
                            </div>
                          )}
                        </div>
                      )}
                    />
                  </div>

                  <label className="field">
                    <span className="field-label">
                      Quantité {selectedBpu?.unite ? `(${selectedBpu.unite})` : ''}
                    </span>
                    <input
                      className="input tabular"
                      type="number"
                      step="0.01"
                      value={newLine.quantite}
                      onChange={(e) => setNewLine({ ...newLine, quantite: e.target.value })}
                    />
                  </label>

                  <label className="field">
                    <span className="field-label">Précision / libellé (optionnel)</span>
                    <input
                      className="input"
                      placeholder="Repère, dimension, précision… (optionnel)"
                      value={newLine.nom}
                      onChange={(e) => setNewLine({ ...newLine, nom: e.target.value })}
                    />
                  </label>
                </div>

                {bpuNeedsCoef && (
                  <div className="flex-row" style={{ gap: 10, flexWrap: 'wrap' }}>
                    <label className="field" style={{ width: 150 }}>
                      <span className="field-label">Base tarif (€)</span>
                      <input
                        className="input tabular"
                        type="number"
                        step="0.01"
                        placeholder="Ex. 730"
                        value={newLine.tarif_pour_coef}
                        onChange={(e) => setNewLine({ ...newLine, tarif_pour_coef: e.target.value })}
                      />
                    </label>
                    <label className="field" style={{ width: 120 }}>
                      <span className="field-label">Coefficient</span>
                      <input
                        className="input tabular"
                        type="number"
                        step="0.01"
                        placeholder="Ex. 0.40"
                        value={newLine.coefficient}
                        onChange={(e) => setNewLine({ ...newLine, coefficient: e.target.value })}
                      />
                    </label>
                    <span className="text-muted text-sm" style={{ alignSelf: 'end', paddingBottom: 8 }}>
                      Article BPU sans tarif fixe (calculé via Base × Coef).
                    </span>
                  </div>
                )}

                <div className="devis-preview-bar">
                  {selectedBpu && newLinePreview ? (
                    <div className="flex-row tabular text-sm" style={{ flexWrap: 'wrap', gap: 12 }}>
                      <span><span className="num-badge">{selectedBpu.numero_bpu}</span></span>
                      <span>PU Roguet : <strong>{formatEuro(selectedBpu.tarif_roguet)}</strong> / {selectedBpu.unite}</span>
                      <span>Total MA (-3%) : <strong>{formatEuro(newLinePreview.total_ma)}</strong></span>
                      <span>Total Roguet : <strong>{formatEuro(newLinePreview.total_roguet)}</strong></span>
                    </div>
                  ) : (
                    <span className="text-muted text-sm">
                      Tapez un N° BPU ou un mot-clé pour filtrer le bordereau {effectiveMarcheCode === 'Tous' ? 'BC + D' : effectiveMarcheCode}.
                    </span>
                  )}
                  <button type="submit" className="btn btn-primary btn-sm" disabled={!selectedBpu}>
                    <Plus size={14} /> Ajouter ligne BPU
                  </button>
                </div>
              </>
            )}

            {lineMode === 'hors_bpu' && (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 1.5fr) 95px 125px 95px', gap: 10 }}>
                  <label className="field">
                    <span className="field-label">Libellé hors-BPU *</span>
                    <input
                      className="input"
                      placeholder="Ex. Plus-value contrôle solaire…"
                      value={newLine.nom}
                      onChange={(e) => setNewLine({ ...newLine, nom: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">Quantité</span>
                    <input
                      className="input tabular"
                      type="number"
                      step="0.01"
                      value={newLine.quantite}
                      onChange={(e) => setNewLine({ ...newLine, quantite: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">Tarif base (€)</span>
                    <input
                      className="input tabular"
                      type="number"
                      step="0.01"
                      value={newLine.tarif_pour_coef}
                      onChange={(e) => setNewLine({ ...newLine, tarif_pour_coef: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">Coef</span>
                    <input
                      className="input tabular"
                      type="number"
                      step="0.01"
                      value={newLine.coefficient}
                      onChange={(e) => setNewLine({ ...newLine, coefficient: e.target.value })}
                    />
                  </label>
                </div>
                <div className="devis-preview-bar">
                  <div className="flex-row tabular text-sm" style={{ gap: 12 }}>
                    <span>Total MA (-3%) : <strong>{formatEuro(newLinePreview?.total_ma ?? 0)}</strong></span>
                    <span>Total Roguet : <strong>{formatEuro(newLinePreview?.total_roguet ?? 0)}</strong></span>
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={!newLine.nom.trim()}>
                    <Plus size={14} /> Ajouter hors-BPU
                  </button>
                </div>
              </>
            )}
          </form>

          <div className="panel">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: 52 }}>Ordre</th>
                    <th style={{ width: 150 }}>N° BPU</th>
                    <th>Article BPU / Désignation</th>
                    <th style={{ width: 122 }}>Qté</th>
                    <th style={{ width: 100 }}>Tarif Coef</th>
                    <th style={{ width: 78 }}>Coef</th>
                    <th style={{ textAlign: 'right' }}>Total MA</th>
                    <th style={{ textAlign: 'right' }}>Total Roguet</th>
                    <th style={{ width: 38 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {!dossier.lignes || dossier.lignes.length === 0 ? (
                    <tr><td colSpan={9} className="empty-state">Aucune ligne de devis.</td></tr>
                  ) : (
                    dossier.lignes.map((l, idx) => {
                      const isText = isDevisTextLine(l);
                      const showCoefInputs =
                        !l.bpu_id || !l.bpu_tarif_ma || l.tarif_pour_coef !== 0 || l.coefficient !== 0;
                      const isEditingBpu = editingBpuLineId === l.id;

                      if (isText) {
                        return (
                          <tr key={l.id} className="devis-text-row">
                            <td>
                              <div className="flex-row devis-text-actions" style={{ gap: 2 }}>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  style={{ padding: '2px 4px', minHeight: 24 }}
                                  disabled={idx === 0}
                                  onClick={() => moveLine(idx, -1)}
                                  title="Monter"
                                >
                                  <ChevronUp size={13} />
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  style={{ padding: '2px 4px', minHeight: 24 }}
                                  disabled={idx === (dossier.lignes?.length || 1) - 1}
                                  onClick={() => moveLine(idx, 1)}
                                  title="Descendre"
                                >
                                  <ChevronDown size={13} />
                                </button>
                              </div>
                            </td>
                            <td colSpan={7}>
                              <div className="devis-text-cell">
                                <span className="badge devis-text-badge">TEXTE</span>
                                <AutoGrowTextarea
                                  className="textarea devis-text-input"
                                  rows={1}
                                  defaultValue={l.nom}
                                  key={`lnom-${l.id}-${l.nom}`}
                                  onKeyDown={(e) => {
                                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                      e.preventDefault();
                                      e.currentTarget.blur();
                                    }
                                  }}
                                  onBlur={(e) => e.target.value !== l.nom && updateLine(l.id, { nom: e.target.value })}
                                />
                              </div>
                            </td>
                            <td>
                              <div className="devis-text-actions">
                                <button type="button" className="btn btn-ghost btn-sm" onClick={() => deleteLine(l.id)} aria-label="Supprimer la ligne">
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      }

                      return (
                        <tr key={l.id}>
                          <td>
                            <div className="flex-row" style={{ gap: 2 }}>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                style={{ padding: '2px 4px', minHeight: 24 }}
                                disabled={idx === 0}
                                onClick={() => moveLine(idx, -1)}
                                title="Monter"
                              >
                                <ChevronUp size={13} />
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                style={{ padding: '2px 4px', minHeight: 24 }}
                                disabled={idx === (dossier.lignes?.length || 1) - 1}
                                onClick={() => moveLine(idx, 1)}
                                title="Descendre"
                              >
                                <ChevronDown size={13} />
                              </button>
                            </div>
                          </td>
                          <td className="text-sm" style={{ width: 150 }}>
                            {isEditingBpu ? (
                              <div className="flex-row" style={{ gap: 4 }}>
                                <div style={{ flex: 1, minWidth: 110 }}>
                                  <SearchableCombobox<BpuArticle>
                                    compact
                                    autoFocus
                                    items={bpuList}
                                    value={l.bpu_id}
                                    onChange={(b) => {
                                      setEditingBpuLineId(null);
                                      if (b) {
                                        const wasPreviousOfficial =
                                          Boolean(l.bpu_designation) &&
                                          l.nom.trim() === l.bpu_designation!.trim();
                                        updateLine(l.id, {
                                          bpu_id: b.id,
                                          ...(wasPreviousOfficial ? { nom: '' } : {}),
                                        });
                                      } else if (l.bpu_id) {
                                        updateLine(l.id, {
                                          bpu_id: null,
                                          ...(!l.nom.trim() && l.bpu_designation
                                            ? { nom: l.bpu_designation }
                                            : {}),
                                        });
                                      }
                                    }}
                                    getKey={(b) => b.id}
                                    getLabel={(b) => `[${b.numero_bpu}] ${b.designation}`}
                                    getSearchText={(b) => `${b.marche_code} ${b.numero_bpu} ${b.type} ${b.designation}`}
                                    scoreItem={scoreBpuArticle}
                                    placeholder="Choisir BPU…"
                                  />
                                </div>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  style={{ padding: '2px 5px', minHeight: 28 }}
                                  onClick={() => setEditingBpuLineId(null)}
                                  title="Annuler"
                                >
                                  <X size={13} />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm devis-bpu-num-btn"
                                onClick={() => setEditingBpuLineId(l.id)}
                                title="Cliquer pour changer l'article BPU"
                              >
                                {l.numero_bpu ? (
                                  <span className="num-badge">{l.numero_bpu}</span>
                                ) : (
                                  <span className="text-muted text-sm">Hors-BPU</span>
                                )}
                              </button>
                            )}
                          </td>
                          <td>
                            {l.bpu_id ? (
                              (() => {
                                const customNote = getDevisLineCustomNote(l);
                                return (
                                  <div className="devis-bpu-desc-cell">
                                    <div className="devis-bpu-official">{l.bpu_designation || 'Article BPU'}</div>
                                    <input
                                      className="input devis-bpu-note-input"
                                      placeholder="Précision / libellé (optionnel)…"
                                      defaultValue={customNote}
                                      key={`lnom-${l.id}-${l.nom}-${l.bpu_id}`}
                                      onBlur={(e) => {
                                        if (e.target.value !== customNote) {
                                          updateLine(l.id, { nom: e.target.value });
                                        }
                                      }}
                                    />
                                  </div>
                                );
                              })()
                            ) : (
                              <input
                                className="input"
                                style={{ minHeight: 30, padding: '3px 6px', fontWeight: 500 }}
                                defaultValue={l.nom}
                                key={`lnom-${l.id}-${l.nom}`}
                                onBlur={(e) => e.target.value !== l.nom && updateLine(l.id, { nom: e.target.value })}
                              />
                            )}
                          </td>
                          <td>
                            <div className="devis-qty-cell">
                              <input
                                className="input tabular devis-num-input devis-qty-input"
                                type="number"
                                step="0.01"
                                inputMode="decimal"
                                defaultValue={l.quantite}
                                key={`lqu-${l.id}-${l.quantite}`}
                                onBlur={(e) => Number(e.target.value) !== l.quantite && updateLine(l.id, { quantite: Number(e.target.value) })}
                              />
                              {l.bpu_unite && <span className="text-muted text-sm devis-qty-unit">{l.bpu_unite}</span>}
                            </div>
                          </td>
                          <td>
                            {showCoefInputs ? (
                              <input
                                className="input tabular devis-num-input"
                                type="number"
                                step="0.01"
                                inputMode="decimal"
                                defaultValue={l.tarif_pour_coef || ''}
                                key={`ltc-${l.id}-${l.tarif_pour_coef}`}
                                onBlur={(e) => (Number(e.target.value) || 0) !== l.tarif_pour_coef && updateLine(l.id, { tarif_pour_coef: Number(e.target.value) || 0 })}
                              />
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                          <td>
                            {showCoefInputs ? (
                              <input
                                className="input tabular devis-num-input"
                                type="number"
                                step="0.01"
                                inputMode="decimal"
                                defaultValue={l.coefficient || ''}
                                key={`lcf-${l.id}-${l.coefficient}`}
                                onBlur={(e) => (Number(e.target.value) || 0) !== l.coefficient && updateLine(l.id, { coefficient: Number(e.target.value) || 0 })}
                              />
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                          <td style={{ textAlign: 'right' }} className="tabular">{formatEuro(l.total_ma)}</td>
                          <td style={{ textAlign: 'right' }} className="tabular"><strong>{formatEuro(l.total_roguet)}</strong></td>
                          <td>
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => deleteLine(l.id)} aria-label="Supprimer la ligne">
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <BatimentFormModal
        open={batModal.open}
        initialNom={batModal.initialNom}
        communes={communes}
        marches={marches}
        onClose={() => setBatModal({ open: false, initialNom: '' })}
        onCommunesChanged={onCommunesChanged}
        onSaved={(saved) => {
          onBatimentSaved(saved);
          updateDossier({ batiment_id: saved.id });
        }}
      />

      <ContactFormModal
        open={contactModal.open}
        initialEntite={contactModal.editing}
        fixedBatimentId={dossier.batiment_id}
        fixedBatimentNom={currentBatiment?.nom || dossier.batiment_nom}
        onClose={() => setContactModal({ open: false, editing: null })}
        onSaved={() => {
          loadDossier();
          onUpdated();
        }}
        onDeleted={() => {
          loadDossier();
          onUpdated();
        }}
      />
    </div>
  );
}
