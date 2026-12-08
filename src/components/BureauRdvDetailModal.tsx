import React, { useEffect, useState } from 'react';
import { CalendarDays, Clock, ExternalLink, MapPin, Paperclip, Trash2, User, X } from 'lucide-react';
import { deletePlanning, formatDateFr, updatePlanning } from '../api/client';
import { getCalendarCategoryTone } from '../lib/domain';
import { useToast } from './ToastProvider';
import type { Chantier, PlanningItem } from '../types';

interface BureauRdvDetailModalProps {
  item: PlanningItem | null;
  chantiers: Chantier[];
  onClose: () => void;
  onUpdated: () => Promise<void> | void;
  onOpenPlanningBureau?: () => void;
  onNavigateChantier?: (chantierId: number) => void;
}

export function BureauRdvDetailModal({
  item,
  chantiers,
  onClose,
  onUpdated,
  onOpenPlanningBureau,
  onNavigateChantier,
}: BureauRdvDetailModalProps) {
  const { notify } = useToast();
  const [linkChantierId, setLinkChantierId] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLinkChantierId(item?.chantier_id ? String(item.chantier_id) : '');
  }, [item]);

  if (!item) return null;
  const meta = item.bureauMeta;

  const handleSaveLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const nextChantierId = linkChantierId ? Number(linkChantierId) : null;
      await updatePlanning(item.id, { chantier_id: nextChantierId });
      await onUpdated();
      onClose();
      notify('Lien chantier mis à jour');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm('Supprimer ce rendez-vous ?')) return;
    await deletePlanning(item.id);
    await onUpdated();
    onClose();
    notify('Rendez-vous supprimé', 'info');
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal-box" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveLink}>
        <div className="modal-head">
          <div className="flex-row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <span className="badge amber">Bureau</span>
            {meta?.isOutlook && <span className="badge neutral">Synchronisé Outlook</span>}
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Fermer">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>{item.nom}</h2>

          <div className="flex-row" style={{ flexWrap: 'wrap', gap: 8 }}>
            <span className="badge neutral tabular">
              <CalendarDays size={12} />
              {formatDateFr(item.date_debut)}
              {item.date_fin && item.date_fin !== item.date_debut
                ? ` → ${formatDateFr(item.date_fin)}`
                : ''}
            </span>
            {meta?.horaireLabel && (
              <span className="badge amber tabular">
                <Clock size={12} />
                {meta.horaireLabel}
              </span>
            )}
          </div>

          {meta?.lieu && (
            <div className="bureau-meta-line text-sm">
              <MapPin size={14} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{meta.lieu}</span>
            </div>
          )}

          {meta?.organisateur && (
            <div className="bureau-meta-line text-sm text-muted">
              <User size={14} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>Organisateur : {meta.organisateur}</span>
            </div>
          )}

          {meta && meta.categories.length > 0 && (
            <div className="flex-row" style={{ flexWrap: 'wrap', gap: 6 }}>
              {meta.categories.map((cat) => (
                <span key={cat} className={`badge ${getCalendarCategoryTone(cat)}`}>
                  {cat}
                </span>
              ))}
            </div>
          )}

          {meta?.notes ? (
            <div className="field">
              <span className="field-label">Description</span>
              <div className="bureau-notes-full">{meta.notes}</div>
            </div>
          ) : (
            <div className="text-muted text-sm">Aucune description enregistrée dans ce rendez-vous.</div>
          )}

          {meta && meta.piecesJointes.length > 0 && (
            <div className="field">
              <span className="field-label">Pièces jointes Outlook ({meta.piecesJointes.length})</span>
              <div className="bureau-pj-list">
                {meta.piecesJointes.map((pj) => (
                  <span key={pj} className="badge neutral">
                    <Paperclip size={11} />
                    {pj}
                  </span>
                ))}
              </div>
            </div>
          )}

          {item.chantier_id && onNavigateChantier && (
            <div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  const chId = item.chantier_id!;
                  onClose();
                  onNavigateChantier(chId);
                }}
              >
                <ExternalLink size={13} />
                Ouvrir le chantier {item.chantier_numero ? `${item.chantier_numero} · ` : ''}
                {item.chantier_designation || `#${item.chantier_id}`}
              </button>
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
          {!meta?.isOutlook && (
            <button
              type="button"
              className="btn"
              style={{ marginRight: 'auto' }}
              onClick={handleDelete}
            >
              <Trash2 size={14} /> Supprimer
            </button>
          )}
          {onOpenPlanningBureau && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                onClose();
                onOpenPlanningBureau();
              }}
            >
              Ouvrir Planning Bureau
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Fermer
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            Enregistrer le lien
          </button>
        </div>
      </form>
    </div>
  );
}
