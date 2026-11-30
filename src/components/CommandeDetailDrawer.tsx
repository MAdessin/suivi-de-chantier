import React, { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, FileText, Save, Trash2, X } from 'lucide-react';
import { deleteCommande, formatDateFr, updateCommande } from '../api/client';
import { normalizeFournisseur } from '../lib/domain';
import { useToast } from './ToastProvider';
import type { AppConfig, Chantier, Commande } from '../types';

interface CommandeDetailDrawerProps {
  commande: Commande | null;
  config: AppConfig;
  chantiers: Chantier[];
  onClose: () => void;
  onUpdated: () => void;
  onEditBon?: (cmd: Commande) => void;
  onNavigateChantier?: (chantierId: number) => void;
}

export function CommandeDetailDrawer({
  commande,
  config,
  chantiers,
  onClose,
  onUpdated,
  onEditBon,
  onNavigateChantier,
}: CommandeDetailDrawerProps) {
  const { notify } = useToast();
  const [article, setArticle] = useState('');
  const [chantierId, setChantierId] = useState('');
  const [fournisseur, setFournisseur] = useState('');
  const [destination, setDestination] = useState('Fab');
  const [dateCommande, setDateCommande] = useState('');
  const [dateLivraison, setDateLivraison] = useState('');
  const [statutLivraison, setStatutLivraison] = useState('En attente');
  const [delaiTexte, setDelaiTexte] = useState('');
  const [commentaire, setCommentaire] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!commande) return;
    setArticle(commande.article || '');
    setChantierId(commande.chantier_id ? String(commande.chantier_id) : '');
    setFournisseur(normalizeFournisseur(commande.fournisseur || ''));
    setDestination(commande.destination || 'Fab');
    setDateCommande(commande.date_commande || '');
    setDateLivraison(commande.date_livraison || '');
    setStatutLivraison(commande.statut_livraison || 'En attente');
    setDelaiTexte(commande.delai_texte || '');
    setCommentaire(commande.commentaire || '');
  }, [commande]);

  useEffect(() => {
    if (!commande) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [commande, onClose]);

  if (!commande) return null;

  const isInstallux = normalizeFournisseur(fournisseur).toLowerCase() === 'installux';
  const linkedChantier = chantierId ? chantiers.find((c) => c.id === Number(chantierId)) : null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!article.trim()) return;
    setSaving(true);
    try {
      const nextChId = chantierId ? Number(chantierId) : null;
      const numPrefix = linkedChantier?.numero ? `${linkedChantier.numero} - ` : '';
      const payload: Record<string, any> = {
        article: article.trim(),
        nom_complet: `${numPrefix}${article.trim()}`,
        chantier_id: nextChId,
        fournisseur: normalizeFournisseur(fournisseur),
        destination,
        date_commande: dateCommande || null,
        date_livraison: dateLivraison || null,
        statut_livraison: statutLivraison,
        delai_texte: delaiTexte,
        commentaire,
      };
      if (statutLivraison === 'Reçu' && dateLivraison) {
        payload.recu_le = dateLivraison;
      }
      await updateCommande(commande.id, payload);
      notify('Commande mise à jour');
      onUpdated();
      onClose();
    } catch (err: any) {
      notify(err.message || 'Erreur lors de la mise à jour', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleMarkRecu = async () => {
    setSaving(true);
    try {
      await updateCommande(commande.id, { statut_livraison: 'Reçu' });
      notify('Commande marquée reçue');
      onUpdated();
      onClose();
    } catch (err: any) {
      notify(err.message || 'Erreur lors de la mise à jour', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm(`Supprimer la commande « ${commande.article} » ?`)) return;
    setSaving(true);
    try {
      await deleteCommande(commande.id);
      notify('Commande supprimée', 'info');
      onUpdated();
      onClose();
    } catch (err: any) {
      notify(err.message || 'Impossible de supprimer la commande', 'error');
    } finally {
      setSaving(false);
    }
  };

  const extraFournisseur =
    fournisseur && !config.fournisseurs.includes(fournisseur) ? fournisseur : null;

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <form
        className="drawer-panel"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSave}
        role="dialog"
        aria-label="Modifier la commande"
      >
        <div className="drawer-head drawer-head--stacked">
          <div className="drawer-head-top">
            <div className="flex-row" style={{ flexWrap: 'wrap', gap: 6 }}>
              {commande.chantier_numero && (
                <span className="num-badge">{commande.chantier_numero}</span>
              )}
              <span className={`badge ${commande.destination === 'Fab' ? 'blue' : commande.destination === 'Pose' ? 'red' : 'green'}`}>
                {commande.destination}
              </span>
              <span className={`badge ${commande.meta.tone}`}>{commande.meta.label}</span>
            </div>
            <div className="flex-row" style={{ gap: 6 }}>
              {onEditBon && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    onClose();
                    onEditBon(commande);
                  }}
                >
                  <FileText size={14} /> {commande.has_bon ? 'Ouvrir le bon' : 'Bon de commande'}
                </button>
              )}
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={handleDelete}
                disabled={saving}
                title="Supprimer la commande"
              >
                <Trash2 size={14} />
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onClose}
                aria-label="Fermer"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          <input
            className="input drawer-title-input"
            required
            value={article}
            onChange={(e) => setArticle(e.target.value)}
            placeholder="Article commandé…"
            aria-label="Article"
          />
        </div>

        <div className="drawer-body">
          <div className="panel task-props-panel">
            <label className="field">
              <div className="flex-between">
                <span className="field-label">Chantier lié</span>
                {chantierId && onNavigateChantier && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      onClose();
                      onNavigateChantier(Number(chantierId));
                    }}
                  >
                    <ExternalLink size={13} /> Ouvrir fiche chantier
                  </button>
                )}
              </div>
              <select
                className="select"
                value={chantierId}
                onChange={(e) => setChantierId(e.target.value)}
              >
                <option value="">— Sans chantier —</option>
                {chantiers.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.numero ? `${ch.numero} · ` : ''}{ch.designation}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid-2">
              <label className="field">
                <span className="field-label">Fournisseur</span>
                <select
                  className="select"
                  value={fournisseur}
                  onChange={(e) => setFournisseur(e.target.value)}
                >
                  <option value="">— À renseigner —</option>
                  {config.fournisseurs.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                  {extraFournisseur && (
                    <option value={extraFournisseur}>{extraFournisseur}</option>
                  )}
                </select>
              </label>

              <label className="field">
                <span className="field-label">Pour :</span>
                <select
                  className="select"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                >
                  {config.destinationsCommande.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid-2">
              <label className="field">
                <span className="field-label">
                  {isInstallux ? 'Date de départ usine (Installux)' : 'Date de livraison'}
                </span>
                <input
                  type="date"
                  className="input"
                  value={dateLivraison}
                  onChange={(e) => setDateLivraison(e.target.value)}
                />
              </label>

              <label className="field">
                <span className="field-label">Statut livraison</span>
                <select
                  className="select"
                  value={statutLivraison}
                  onChange={(e) => setStatutLivraison(e.target.value)}
                >
                  {config.statutsLivraison.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid-2">
              <label className="field">
                <span className="field-label">Date de commande</span>
                <input
                  type="date"
                  className="input"
                  value={dateCommande}
                  onChange={(e) => setDateCommande(e.target.value)}
                />
              </label>

              <label className="field">
                <span className="field-label">Délai annoncé (texte)</span>
                <input
                  className="input"
                  value={delaiTexte}
                  onChange={(e) => setDelaiTexte(e.target.value)}
                  placeholder="Ex. : Semaine 49, 3 semaines…"
                />
              </label>
            </div>

            {commande.recu_le && (
              <div className="text-muted text-sm">
                Reçu / Départ enregistré le : <strong>{formatDateFr(commande.recu_le)}</strong>
              </div>
            )}

            <label className="field">
              <span className="field-label">Commentaire</span>
              <textarea
                className="textarea"
                rows={3}
                value={commentaire}
                onChange={(e) => setCommentaire(e.target.value)}
                placeholder="Notes, relances fournisseur, références…"
              />
            </label>
          </div>
        </div>

        <div className="modal-foot" style={{ justifyContent: 'space-between' }}>
          <div>
            {statutLivraison !== 'Reçu' && (
              <button
                type="button"
                className="btn"
                disabled={saving}
                onClick={handleMarkRecu}
              >
                <CheckCircle2 size={15} /> Marquer reçu
              </button>
            )}
          </div>
          <div className="flex-row" style={{ gap: 8 }}>
            <button type="button" className="btn" onClick={onClose}>
              Annuler
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={15} /> {saving ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
