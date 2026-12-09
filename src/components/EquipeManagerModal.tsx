import { useEffect } from 'react';
import { Users, X } from 'lucide-react';
import { EquipeManagerList } from './EquipeManagerList';

interface EquipeManagerModalProps {
  open: boolean;
  equipe: string[];
  onClose: () => void;
  onEquipeChange: (nextEquipe: string[], planningChanged?: boolean) => void;
}

export function EquipeManagerModal({
  open,
  equipe,
  onClose,
  onEquipeChange,
}: EquipeManagerModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-box"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Gestion de l'équipe Fabrication et Pose"
      >
        <div className="modal-head">
          <div className="flex-row" style={{ gap: 8 }}>
            <Users size={18} />
            <h2>Équipe · Fabrication &amp; Pose ({equipe.length})</h2>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Fermer">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p className="text-muted text-sm" style={{ margin: 0 }}>
            Ajoutez, renommez ou supprimez les personnes disponibles pour les créneaux Fabrication et Pose.
            Le renommage met automatiquement à jour les créneaux existants.
          </p>
          <EquipeManagerList equipe={equipe} onEquipeChange={onEquipeChange} />
        </div>

        <div className="modal-foot">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
