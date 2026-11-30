import React, { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Edit3,
  ExternalLink,
  FileImage,
  FilterX,
  Layers,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  createDessin,
  deleteDessin,
  getSignedUrl,
  listDessins,
  updateDessin,
  uploadDessinApercu,
} from '../api/client';
import { useToast } from '../components/ToastProvider';
import type { Chantier, Dessin } from '../types';

interface DessinsPageProps {
  chantiers: Chantier[];
  onNavigateChantier: (chantierId: number) => void;
}

const emptyForm = {
  chantier_id: '',
  chantier: '',
  dossier: '',
  annee: String(new Date().getFullYear()),
  gammes: '',
  supports: '',
  environnements: '',
  types_pose: '',
  occultations: '',
  notes: '',
};

export function DessinsPage({ chantiers, onNavigateChantier }: DessinsPageProps) {
  const { notify } = useToast();
  const [dessins, setDessins] = useState<Dessin[]>([]);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [query, setQuery] = useState('');
  const [gamme, setGamme] = useState('Toutes');
  const [support, setSupport] = useState('Tous');
  const [environnement, setEnvironnement] = useState('Tous');
  const [typePose, setTypePose] = useState('Tous');
  const [occultation, setOccultation] = useState('Toutes');
  const [annee, setAnnee] = useState('Toutes');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Dessin | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [apercuFile, setApercuFile] = useState<File | null>(null);
  const [previewUrls, setPreviewUrls] = useState<Record<number, string>>({});
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const list = await listDessins();
    setDessins(list);
    const urls: Record<number, string> = {};
    await Promise.all(
      list
        .filter((d) => d.apercu_path)
        .map(async (d) => {
          try {
            urls[d.id] = await getSignedUrl('attachments', d.apercu_path!);
          } catch {
            // ignore
          }
        })
    );
    setPreviewUrls(urls);
  };

  useEffect(() => {
    load();
  }, []);

  const facets = useMemo(() => {
    const gammes = new Set<string>();
    const supports = new Set<string>();
    const environnements = new Set<string>();
    const typesPose = new Set<string>();
    const occultations = new Set<string>();
    const annees = new Set<number>();

    for (const d of dessins) {
      d.gammes.forEach((x) => gammes.add(x));
      d.supports.forEach((x) => supports.add(x));
      d.environnements.forEach((x) => environnements.add(x));
      d.types_pose.forEach((x) => typesPose.add(x));
      d.occultations.forEach((x) => occultations.add(x));
      if (d.annee) annees.add(d.annee);
    }
    return {
      gammes: Array.from(gammes).sort(),
      supports: Array.from(supports).sort(),
      environnements: Array.from(environnements).sort(),
      typesPose: Array.from(typesPose).sort(),
      occultations: Array.from(occultations).sort(),
      annees: Array.from(annees).sort((a, b) => b - a),
    };
  }, [dessins]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dessins.filter((d) => {
      if (gamme !== 'Toutes' && !d.gammes.includes(gamme)) return false;
      if (support !== 'Tous' && !d.supports.includes(support)) return false;
      if (environnement !== 'Tous' && !d.environnements.includes(environnement)) return false;
      if (typePose !== 'Tous' && !d.types_pose.includes(typePose)) return false;
      if (occultation !== 'Toutes' && !d.occultations.includes(occultation)) return false;
      if (annee !== 'Toutes' && String(d.annee) !== annee) return false;
      if (!q) return true;
      return (
        d.chantier.toLowerCase().includes(q) ||
        d.dossier.toLowerCase().includes(q) ||
        d.notes.toLowerCase().includes(q) ||
        d.gammes.some((x) => x.toLowerCase().includes(q)) ||
        d.supports.some((x) => x.toLowerCase().includes(q)) ||
        d.environnements.some((x) => x.toLowerCase().includes(q)) ||
        d.types_pose.some((x) => x.toLowerCase().includes(q)) ||
        d.occultations.some((x) => x.toLowerCase().includes(q))
      );
    });
  }, [dessins, query, gamme, support, environnement, typePose, occultation, annee]);

  const hasFilters =
    query.trim() !== '' ||
    gamme !== 'Toutes' ||
    support !== 'Tous' ||
    environnement !== 'Tous' ||
    typePose !== 'Tous' ||
    occultation !== 'Toutes' ||
    annee !== 'Toutes';

  const resetFilters = () => {
    setQuery('');
    setGamme('Toutes');
    setSupport('Tous');
    setEnvironnement('Tous');
    setTypePose('Tous');
    setOccultation('Toutes');
    setAnnee('Toutes');
  };

  const copyDossier = async (dossier: string) => {
    if (!dossier) return;
    try {
      await navigator.clipboard.writeText(dossier);
      notify('Chemin du dossier copié');
    } catch {
      notify('Impossible de copier automatiquement', 'error');
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setApercuFile(null);
    setModalOpen(true);
  };

  const openEdit = (d: Dessin) => {
    setEditing(d);
    setForm({
      chantier_id: d.chantier_id ? String(d.chantier_id) : '',
      chantier: d.chantier,
      dossier: d.dossier,
      annee: d.annee ? String(d.annee) : '',
      gammes: d.gammes.join(', '),
      supports: d.supports.join(', '),
      environnements: d.environnements.join(', '),
      types_pose: d.types_pose.join(', '),
      occultations: d.occultations.join(', '),
      notes: d.notes || '',
    });
    setApercuFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.chantier.trim()) return;
    setSaving(true);
    const splitCsv = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
    const payload = {
      chantier_id: form.chantier_id ? Number(form.chantier_id) : null,
      chantier: form.chantier.trim(),
      dossier: form.dossier.trim(),
      annee: form.annee ? Number(form.annee) : null,
      gammes: splitCsv(form.gammes),
      supports: splitCsv(form.supports),
      environnements: splitCsv(form.environnements),
      types_pose: splitCsv(form.types_pose),
      occultations: splitCsv(form.occultations),
      notes: form.notes,
    };

    try {
      let saved: Dessin;
      if (editing) {
        saved = await updateDessin(editing.id, payload);
      } else {
        saved = await createDessin(payload);
      }
      if (apercuFile) {
        await uploadDessinApercu(saved.id, apercuFile);
      }
      setModalOpen(false);
      await load();
      notify(editing ? 'Fiche dessin mise à jour' : 'Fiche dessin ajoutée');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (d: Dessin) => {
    if (!confirm(`Supprimer le dossier dessin "${d.chantier}" ?`)) return;
    await deleteDessin(d.id);
    await load();
    notify('Fiche dessin supprimée', 'info');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Bibliothèque Dessins</h1>
          <p className="page-subtitle">
            Base de coupes et plans déjà réalisés · Filtrage multicritères pour réutilisation rapide
          </p>
        </div>
        <div className="header-actions">
          <div className="tabs">
            <button
              type="button"
              className={`tab-btn ${viewMode === 'cards' ? 'active' : ''}`}
              onClick={() => setViewMode('cards')}
            >
              Cartes
            </button>
            <button
              type="button"
              className={`tab-btn ${viewMode === 'table' ? 'active' : ''}`}
              onClick={() => setViewMode('table')}
            >
              Tableau
            </button>
          </div>
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} /> Ajouter un dessin
          </button>
        </div>
      </div>

      {/* Barre de filtres 6 critères */}
      <div className="panel" style={{ padding: 12, marginBottom: 16 }}>
        <div className="dessin-filters-grid">
          <input
            className="input"
            placeholder="Rechercher chantier, chemin N:\, notes…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select className="select" value={gamme} onChange={(e) => setGamme(e.target.value)}>
            <option value="Toutes">Gamme : Toutes</option>
            {facets.gammes.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
          <select className="select" value={support} onChange={(e) => setSupport(e.target.value)}>
            <option value="Tous">Support : Tous</option>
            {facets.supports.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
          <select className="select" value={environnement} onChange={(e) => setEnvironnement(e.target.value)}>
            <option value="Tous">Environnement : Tous</option>
            {facets.environnements.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
          <select className="select" value={typePose} onChange={(e) => setTypePose(e.target.value)}>
            <option value="Tous">Type de pose : Tous</option>
            {facets.typesPose.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
          <select className="select" value={occultation} onChange={(e) => setOccultation(e.target.value)}>
            <option value="Toutes">Occultations : Toutes</option>
            {facets.occultations.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
          <select className="select" value={annee} onChange={(e) => setAnnee(e.target.value)}>
            <option value="Toutes">Année : Toutes</option>
            {facets.annees.map((x) => <option key={x} value={String(x)}>{x}</option>)}
          </select>
          <div className="flex-between">
            <span className="text-muted text-sm tabular">
              {filtered.length} / {dessins.length} dossier(s)
            </span>
            {hasFilters && (
              <button type="button" className="btn btn-sm" onClick={resetFilters}>
                <FilterX size={14} /> Réinitialiser
              </button>
            )}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="panel">
          <div className="empty-state">
            Aucun dessin ne correspond à ces critères.
          </div>
        </div>
      ) : viewMode === 'cards' ? (
        <div className="dessins-grid">
          {filtered.map((d) => (
            <article key={d.id} className="panel dessin-card">
              <div className="dessin-card-head">
                <div>
                  <div className="flex-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                    <h3 style={{ margin: 0, fontSize: 15 }}>{d.chantier}</h3>
                    {d.annee && <span className="badge muted">{d.annee}</span>}
                  </div>
                  {d.chantier_id && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '2px 0', marginTop: 2 }}
                      onClick={() => onNavigateChantier(d.chantier_id!)}
                    >
                      <ExternalLink size={12} /> {d.chantier_numero} {d.chantier_designation}
                    </button>
                  )}
                </div>
                <div className="flex-row" style={{ gap: 4 }}>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(d)} title="Modifier">
                    <Edit3 size={14} />
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleDelete(d)} title="Supprimer">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              {previewUrls[d.id] && (
                <a href={previewUrls[d.id]} target="_blank" rel="noreferrer" className="dessin-preview-wrap">
                  {d.apercu_path?.toLowerCase().endsWith('.pdf') ? (
                    <div className="flex-row text-sm" style={{ padding: 12 }}>
                      <FileImage size={18} /> Ouvrir le plan PDF
                    </div>
                  ) : (
                    <img src={previewUrls[d.id]} alt={d.chantier} className="dessin-preview-img" loading="lazy" />
                  )}
                </a>
              )}

              <div className="dessin-facets">
                {d.gammes.length > 0 && (
                  <div className="dessin-facet-row">
                    <span className="dessin-facet-label">Gamme</span>
                    <div className="flex-row" style={{ flexWrap: 'wrap', gap: 4 }}>
                      {d.gammes.map((x) => <span key={x} className="badge blue">{x}</span>)}
                    </div>
                  </div>
                )}
                {d.supports.length > 0 && (
                  <div className="dessin-facet-row">
                    <span className="dessin-facet-label">Support</span>
                    <div className="flex-row" style={{ flexWrap: 'wrap', gap: 4 }}>
                      {d.supports.map((x) => <span key={x} className="badge">{x}</span>)}
                    </div>
                  </div>
                )}
                {d.environnements.length > 0 && (
                  <div className="dessin-facet-row">
                    <span className="dessin-facet-label">Env.</span>
                    <div className="flex-row" style={{ flexWrap: 'wrap', gap: 4 }}>
                      {d.environnements.map((x) => <span key={x} className="badge amber">{x}</span>)}
                    </div>
                  </div>
                )}
                {d.types_pose.length > 0 && (
                  <div className="dessin-facet-row">
                    <span className="dessin-facet-label">Pose</span>
                    <div className="flex-row" style={{ flexWrap: 'wrap', gap: 4 }}>
                      {d.types_pose.map((x) => <span key={x} className="badge purple">{x}</span>)}
                    </div>
                  </div>
                )}
                {d.occultations.length > 0 && (
                  <div className="dessin-facet-row">
                    <span className="dessin-facet-label">Occult.</span>
                    <div className="flex-row" style={{ flexWrap: 'wrap', gap: 4 }}>
                      {d.occultations.map((x) => <span key={x} className="badge green">{x}</span>)}
                    </div>
                  </div>
                )}
              </div>

              {d.notes && <div className="text-muted text-sm">{d.notes}</div>}

              {d.dossier && (
                <div className="dessin-dossier-bar">
                  <code className="truncate-inline" style={{ maxWidth: 'calc(100% - 86px)' }} title={d.dossier}>
                    {d.dossier}
                  </code>
                  <button type="button" className="btn btn-sm" onClick={() => copyDossier(d.dossier)}>
                    <Copy size={13} /> Copier
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="panel">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Chantier</th>
                  <th>Année</th>
                  <th>Gammes</th>
                  <th>Support</th>
                  <th>Environnement</th>
                  <th>Type de pose</th>
                  <th>Occultations</th>
                  <th>Dossier</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((d) => (
                  <tr key={d.id}>
                    <td style={{ fontWeight: 600 }}>{d.chantier}</td>
                    <td className="tabular">{d.annee || '—'}</td>
                    <td>{d.gammes.map((x) => <span key={x} className="badge blue" style={{ margin: 2 }}>{x}</span>)}</td>
                    <td>{d.supports.map((x) => <span key={x} className="badge" style={{ margin: 2 }}>{x}</span>)}</td>
                    <td>{d.environnements.map((x) => <span key={x} className="badge amber" style={{ margin: 2 }}>{x}</span>)}</td>
                    <td>{d.types_pose.map((x) => <span key={x} className="badge purple" style={{ margin: 2 }}>{x}</span>)}</td>
                    <td>{d.occultations.map((x) => <span key={x} className="badge green" style={{ margin: 2 }}>{x}</span>)}</td>
                    <td className="text-muted text-sm">
                      {d.dossier ? (
                        <button type="button" className="btn btn-sm" onClick={() => copyDossier(d.dossier)} title={d.dossier}>
                          <Copy size={12} /> Copier
                        </button>
                      ) : '—'}
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(d)}>
                        <Edit3 size={14} />
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleDelete(d)}>
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <form className="modal-box" onClick={(e) => e.stopPropagation()} onSubmit={handleSave}>
            <div className="modal-head">
              <h2>
                <Layers size={17} style={{ marginRight: 6 }} />
                {editing ? 'Modifier le dossier dessin' : 'Ajouter un dossier dessin'}
              </h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="grid-2">
                <label className="field">
                  <span className="field-label">Nom / Chantier *</span>
                  <input
                    className="input"
                    required
                    value={form.chantier}
                    onChange={(e) => setForm({ ...form, chantier: e.target.value })}
                  />
                </label>
                <label className="field">
                  <span className="field-label">Année</span>
                  <input
                    className="input"
                    type="number"
                    value={form.annee}
                    onChange={(e) => setForm({ ...form, annee: e.target.value })}
                  />
                </label>
              </div>
              <label className="field">
                <span className="field-label">Relier au chantier primaire (optionnel)</span>
                <select
                  className="select"
                  value={form.chantier_id}
                  onChange={(e) => setForm({ ...form, chantier_id: e.target.value })}
                >
                  <option value="">— Aucun —</option>
                  {chantiers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.numero ? `${c.numero} · ` : ''}{c.designation}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">Chemin dossier réseau</span>
                <input
                  className="input"
                  placeholder="N:\CHANTIER\..."
                  value={form.dossier}
                  onChange={(e) => setForm({ ...form, dossier: e.target.value })}
                />
              </label>
              <label className="field">
                <span className="field-label">Gammes (séparées par virgule)</span>
                <input
                  className="input"
                  placeholder="Comète 70TH, Espace 70TH"
                  value={form.gammes}
                  onChange={(e) => setForm({ ...form, gammes: e.target.value })}
                />
              </label>
              <label className="field">
                <span className="field-label">Supports</span>
                <input
                  className="input"
                  placeholder="Béton, Ossature Bois"
                  value={form.supports}
                  onChange={(e) => setForm({ ...form, supports: e.target.value })}
                />
              </label>
              <label className="field">
                <span className="field-label">Environnement</span>
                <input
                  className="input"
                  placeholder="ITE, Bardage extérieure, Rénovation"
                  value={form.environnements}
                  onChange={(e) => setForm({ ...form, environnements: e.target.value })}
                />
              </label>
              <label className="field">
                <span className="field-label">Types de pose</span>
                <input
                  className="input"
                  placeholder="Isolation 160mm, Tableau"
                  value={form.types_pose}
                  onChange={(e) => setForm({ ...form, types_pose: e.target.value })}
                />
              </label>
              <label className="field">
                <span className="field-label">Occultations</span>
                <input
                  className="input"
                  placeholder="BSO, VR, Sans"
                  value={form.occultations}
                  onChange={(e) => setForm({ ...form, occultations: e.target.value })}
                />
              </label>
              <label className="field">
                <span className="field-label">Notes techniques</span>
                <textarea
                  className="textarea"
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </label>
              <label className="field">
                <span className="field-label">Aperçu coupe / plan (image ou PDF)</span>
                <div className="flex-row">
                  <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                    <Upload size={14} /> {apercuFile ? apercuFile.name : 'Choisir un fichier…'}
                    <input
                      type="file"
                      hidden
                      accept="image/*,.pdf"
                      onChange={(e) => setApercuFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
              </label>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setModalOpen(false)}>Annuler</button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
