import React, { useEffect, useState } from 'react';
import { CheckSquare, ExternalLink, FileImage, Paperclip, Plus, Printer, Save, Trash2, Upload, X } from 'lucide-react';
import {
  deleteAttachment,
  deleteTache,
  downloadBcAssets,
  getSignedUrl,
  getTache,
  listPiecesJointes,
  updateTache,
  uploadAttachment,
} from '../api/client';
import { printTacheDetail } from '../lib/printTaches';
import { RichMarkdown } from './RichMarkdown';
import { useToast } from './ToastProvider';
import type { AppConfig, Chantier, ChecklistItem, PieceJointe, Tache } from '../types';

interface TacheDetailDrawerProps {
  tacheId: number | null;
  config: AppConfig;
  chantiers: Chantier[];
  onClose: () => void;
  onUpdated: () => void;
  onNavigateChantier?: (chantierId: number) => void;
}

export function TacheDetailDrawer({
  tacheId,
  config,
  chantiers,
  onClose,
  onUpdated,
  onNavigateChantier,
}: TacheDetailDrawerProps) {
  const { notify } = useToast();
  const [tache, setTache] = useState<Tache | null>(null);
  const [pieces, setPieces] = useState<PieceJointe[]>([]);
  const [signedUrls, setSignedUrls] = useState<Record<number, string>>({});
  const [mdTab, setMdTab] = useState<'preview' | 'edit'>('preview');
  const [draftMd, setDraftMd] = useState('');
  const [savingMd, setSavingMd] = useState(false);
  const [newCheckItem, setNewCheckItem] = useState('');
  const [uploading, setUploading] = useState(false);
  const [printing, setPrinting] = useState(false);

  const load = async (id: number) => {
    const [t, pjs] = await Promise.all([getTache(id), listPiecesJointes('tache', id)]);
    setTache(t);
    setDraftMd(t.contenu_md || '');
    setMdTab(t.contenu_md?.trim() ? 'preview' : 'edit');
    setPieces(pjs);

    const urls: Record<number, string> = {};
    await Promise.all(
      pjs.map(async (p) => {
        try {
          urls[p.id] = await getSignedUrl('attachments', p.storage_path);
        } catch {
          // ignore
        }
      })
    );
    setSignedUrls(urls);
  };

  useEffect(() => {
    if (!tacheId) {
      setTache(null);
      return;
    }
    load(tacheId);
  }, [tacheId]);

  useEffect(() => {
    if (!tacheId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tacheId, onClose]);

  if (!tacheId) return null;

  if (!tache) {
    return (
      <div className="drawer-backdrop" onClick={onClose}>
        <div className="drawer-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Détail tâche">
          <div className="drawer-head">
            <span className="text-muted text-sm">Chargement de la tâche…</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Fermer">
              <X size={18} />
            </button>
          </div>
          <div className="drawer-body">
            <div className="empty-state">Chargement de la tâche…</div>
          </div>
        </div>
      </div>
    );
  }

  const patchField = async (patch: Record<string, any>) => {
    const updated = await updateTache(tache.id, patch);
    setTache(updated);
    if (updated.chantier_auto_archived) {
      const label = updated.chantier_designation || updated.chantier_numero || '';
      notify(`Tâche terminée · Chantier${label ? ` « ${label} »` : ''} archivé automatiquement`);
    }
    onUpdated();
  };

  const saveMarkdown = async () => {
    setSavingMd(true);
    try {
      await patchField({ contenu_md: draftMd });
      setMdTab('preview');
      notify('Page de tâche enregistrée');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setSavingMd(false);
    }
  };

  const toggleChecklistItem = async (itemId: string) => {
    const next: ChecklistItem[] = (tache.checklist_json || []).map((it) =>
      it.id === itemId ? { ...it, done: !it.done } : it
    );
    await patchField({ checklist_json: next });
  };

  const addChecklistItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCheckItem.trim()) return;
    const next: ChecklistItem[] = [
      ...(tache.checklist_json || []),
      { id: `${Date.now()}`, label: newCheckItem.trim(), done: false },
    ];
    setNewCheckItem('');
    await patchField({ checklist_json: next });
  };

  const removeChecklistItem = async (itemId: string) => {
    const next = (tache.checklist_json || []).filter((it) => it.id !== itemId);
    await patchField({ checklist_json: next });
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const pj = await uploadAttachment('tache', tache.id, file);
      if (file.type.startsWith('image/')) {
        const nextMd = `${draftMd ? `${draftMd}\n\n` : ''}![${file.name}](storage://attachments/${pj.storage_path})`;
        setDraftMd(nextMd);
        await updateTache(tache.id, { contenu_md: nextMd });
      }
      await load(tache.id);
      onUpdated();
      notify('Pièce jointe ajoutée');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDeletePiece = async (piece: PieceJointe) => {
    if (!confirm(`Supprimer "${piece.nom_fichier}" ?`)) return;
    await deleteAttachment(piece);
    await load(tache.id);
    notify('Pièce jointe supprimée', 'info');
  };

  const handleDeleteTask = async () => {
    if (!confirm(`Supprimer la tâche "${tache.titre}" ?`)) return;
    await deleteTache(tache.id);
    onUpdated();
    onClose();
    notify('Tâche supprimée', 'info');
  };

  const handlePrint = async () => {
    setPrinting(true);
    try {
      const assets = await downloadBcAssets().catch(() => null);
      await printTacheDetail({
        tache,
        markdownOverride: draftMd,
        pieces,
        pieceUrls: signedUrls,
        logoBase64: assets?.logo || null,
      });
    } catch (err: any) {
      notify(err?.message || 'Impossible de préparer l’impression', 'error');
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Détail tâche">
        <div className="drawer-head drawer-head--stacked">
          <div className="drawer-head-top">
            <div className="flex-row" style={{ flexWrap: 'wrap' }}>
              {tache.chantier_numero && <span className="num-badge">{tache.chantier_numero}</span>}
              <span className={`badge ${tache.statut === 'Terminé' ? 'green' : tache.en_retard ? 'red' : 'blue'}`}>
                {tache.statut}
              </span>
              {tache.priorite && tache.priorite !== 'Normale' && (
                <span className={`badge ${tache.priorite === 'Urgente' ? 'red' : 'amber'}`}>
                  {tache.priorite}
                </span>
              )}
            </div>
            <div className="flex-row">
              <button
                type="button"
                className="btn btn-sm"
                onClick={handlePrint}
                disabled={printing}
                title="Imprimer la fiche tâche en A4 portrait"
              >
                <Printer size={14} /> {printing ? 'Préparation…' : 'Imprimer A4'}
              </button>
              <button type="button" className="btn btn-danger btn-sm" onClick={handleDeleteTask} title="Supprimer la tâche" aria-label="Supprimer la tâche">
                <Trash2 size={14} />
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Fermer">
                <X size={18} />
              </button>
            </div>
          </div>
          <input
            className="input drawer-title-input"
            aria-label="Titre de la tâche"
            defaultValue={tache.titre}
            key={`title-${tache.id}-${tache.titre}`}
            onBlur={(e) => e.target.value.trim() && e.target.value !== tache.titre && patchField({ titre: e.target.value.trim() })}
          />
        </div>

        <div className="drawer-body">
          {/* Propriétés */}
          <div className="panel task-props-panel">
            <div className="grid-2">
              <label className="field">
                <span className="field-label">Chantier lié</span>
                <div className="flex-row">
                  <select
                    className="select"
                    style={{ minWidth: 0, flex: 1 }}
                    value={tache.chantier_id ?? ''}
                    onChange={(e) => patchField({ chantier_id: e.target.value ? Number(e.target.value) : null })}
                  >
                    <option value="">— Sans chantier —</option>
                    {chantiers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.numero ? `${c.numero} · ` : ''}{c.designation}
                      </option>
                    ))}
                  </select>
                  {tache.chantier_id && onNavigateChantier && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ flexShrink: 0 }}
                      title="Ouvrir le chantier"
                      aria-label="Ouvrir le chantier"
                      onClick={() => {
                        onClose();
                        onNavigateChantier(tache.chantier_id!);
                      }}
                    >
                      <ExternalLink size={14} />
                    </button>
                  )}
                </div>
              </label>
              <label className="field">
                <span className="field-label">Statut</span>
                <select className="select" value={tache.statut} onChange={(e) => patchField({ statut: e.target.value })}>
                  {config.statutsTache.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid-3">
              <label className="field">
                <span className="field-label">Type</span>
                <select className="select" value={tache.type} onChange={(e) => patchField({ type: e.target.value })}>
                  <option value="">— Libre —</option>
                  {tache.type && !config.typesTache.includes(tache.type) && (
                    <option value={tache.type}>{tache.type}</option>
                  )}
                  {config.typesTache.map((tp) => (
                    <option key={tp} value={tp}>{tp}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">Priorité</span>
                <select className="select" value={tache.priorite || 'Normale'} onChange={(e) => patchField({ priorite: e.target.value })}>
                  {config.prioritesTache.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">Échéance</span>
                <input
                  className="input"
                  type="date"
                  value={tache.date_limite || ''}
                  onChange={(e) => patchField({ date_limite: e.target.value || null })}
                />
              </label>
            </div>

            <label className="field">
              <span className="field-label">Résumé rapide</span>
              <input
                className="input"
                defaultValue={tache.commentaire}
                key={`com-${tache.id}`}
                placeholder="Note courte visible dans la liste…"
                onBlur={(e) => e.target.value !== tache.commentaire && patchField({ commentaire: e.target.value })}
              />
            </label>
          </div>

          {/* Contenu riche de la page (Markdown + Tableaux + Images) */}
          <div className="panel">
            <div className="panel-head">
              <h2>Contenu de la page</h2>
              <div className="flex-row">
                <div className="tabs">
                  <button
                    type="button"
                    className={`tab-btn ${mdTab === 'preview' ? 'active' : ''}`}
                    onClick={() => setMdTab('preview')}
                  >
                    Aperçu
                  </button>
                  <button
                    type="button"
                    className={`tab-btn ${mdTab === 'edit' ? 'active' : ''}`}
                    onClick={() => setMdTab('edit')}
                  >
                    Éditer
                  </button>
                </div>
                {draftMd !== (tache.contenu_md || '') && (
                  <button type="button" className="btn btn-primary btn-sm" onClick={saveMarkdown} disabled={savingMd}>
                    <Save size={14} /> {savingMd ? 'Enregistrement…' : 'Enregistrer'}
                  </button>
                )}
              </div>
            </div>
            <div className="panel-body">
              {mdTab === 'preview' ? (
                <RichMarkdown content={draftMd} />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <textarea
                    className="textarea"
                    rows={14}
                    style={{ fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 13 }}
                    placeholder="Notes détaillées, dimensions, devis, listes à puces (- [ ] ...), tableaux Markdown..."
                    value={draftMd}
                    onChange={(e) => setDraftMd(e.target.value)}
                  />
                  <div className="flex-between">
                    <span className="text-muted text-sm">Format Markdown (titres `#`, listes `- [ ]`, tableaux `| col |`)</span>
                    <button type="button" className="btn btn-primary btn-sm" onClick={saveMarkdown} disabled={savingMd}>
                      <Save size={14} /> Enregistrer la page
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Checklist complémentaire interactive */}
          <div className="panel">
            <div className="panel-head">
              <h2>
                <CheckSquare size={15} />
                Sous-tâches ({(tache.checklist_json || []).filter((x) => x.done).length}/{(tache.checklist_json || []).length})
              </h2>
            </div>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(tache.checklist_json || []).map((item) => (
                <div key={item.id} className="flex-between" style={{ padding: '4px 0', borderBottom: '1px solid var(--line)' }}>
                  <label className="flex-row" style={{ cursor: 'pointer', flex: 1 }}>
                    <input
                      type="checkbox"
                      checked={item.done}
                      onChange={() => toggleChecklistItem(item.id)}
                    />
                    <span style={{ textDecoration: item.done ? 'line-through' : 'none', opacity: item.done ? 0.6 : 1 }}>
                      {item.label}
                    </span>
                  </label>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeChecklistItem(item.id)} aria-label="Supprimer la sous-tâche">
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
              <form className="task-checklist-form" onSubmit={addChecklistItem}>
                <input
                  className="input"
                  style={{ flex: 1, minWidth: 0 }}
                  placeholder="Ajouter une étape à cocher…"
                  value={newCheckItem}
                  onChange={(e) => setNewCheckItem(e.target.value)}
                />
                <button type="submit" className="btn btn-sm">
                  <Plus size={14} /> Ajouter
                </button>
              </form>
            </div>
          </div>

          {/* Pièces jointes & Images */}
          <div className="panel">
            <div className="panel-head">
              <h2>
                <Paperclip size={15} />
                Pièces jointes ({pieces.length})
              </h2>
              <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={14} /> {uploading ? 'Envoi…' : 'Ajouter fichier / photo'}
                <input type="file" hidden accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.dxf,.dwg" onChange={handleUpload} />
              </label>
            </div>
            <div className="panel-body">
              {pieces.length === 0 ? (
                <div className="text-muted text-sm">Aucune pièce jointe.</div>
              ) : (
                <div className="attachments-grid">
                  {pieces.map((p) => {
                    const isImg = p.mime_type.startsWith('image/');
                    const url = signedUrls[p.id];
                    return (
                      <div key={p.id} className="attachment-card">
                        {isImg && url ? (
                          <a href={url} target="_blank" rel="noreferrer">
                            <img src={url} alt={p.nom_fichier} className="attachment-thumb" />
                          </a>
                        ) : (
                          <div className="attachment-icon">
                            <FileImage size={22} />
                          </div>
                        )}
                        <div className="attachment-meta">
                          <a href={url || '#'} target="_blank" rel="noreferrer" className="truncate-inline" style={{ fontWeight: 600 }}>
                            {p.nom_fichier}
                          </a>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleDeletePiece(p)} aria-label="Supprimer">
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
