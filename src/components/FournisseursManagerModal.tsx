import { useEffect } from 'react';
import { Truck, X } from 'lucide-react';
import { FournisseursManagerList } from './FournisseursManagerList';

interface FournisseursManagerModalProps {
  open: boolean;
  fournisseurs: string[];
  onClose: () => void;
  onFournisseursChange: (nextFournisseurs: string[], commandesChanged?: boolean) => void;
  onFournisseurAdded?: (name: string) => void;
  onFournisseurRenamed?: (oldName: string, newName: string) => void;
  onFournisseurDeleted?: (name: string, clearedFromCommandes: boolean) => void;
}

export function FournisseursManagerModal({
  open,
  fournisseurs,
  onClose,
  onFournisseursChange,
  onFournisseurAdded,
  onFournisseurRenamed,
  onFournisseurDeleted,
}: FournisseursManagerModalProps) {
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
        aria-label="Gestion des fournisseurs de commandes"
      >
        <div className="modal-head">
          <div className="flex-row" style={{ gap: 8 }}>
            <Truck size={18} />
            <h2>Fournisseurs · Commandes ({fournisseurs.length})</h2>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Fermer">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p className="text-muted text-sm" style={{ margin: 0 }}>
            Ajoutez, renommez ou supprimez les fournisseurs disponibles pour les commandes.
            Le renommage met automatiquement à jour les commandes existantes.
          </p>
          <FournisseursManagerList
            fournisseurs={fournisseurs}
            onFournisseursChange={onFournisseursChange}
            onFournisseurAdded={onFournisseurAdded}
            onFournisseurRenamed={onFournisseurRenamed}
            onFournisseurDeleted={onFournisseurDeleted}
          />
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
