import { useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { addFournisseur, deleteFournisseur, renameFournisseur } from '../api/client';
import { normalizeFournisseur } from '../lib/domain';
import { useToast } from './ToastProvider';

interface FournisseursManagerListProps {
  fournisseurs: string[];
  onFournisseursChange: (nextFournisseurs: string[], commandesChanged?: boolean) => void;
  onFournisseurAdded?: (name: string) => void;
  onFournisseurRenamed?: (oldName: string, newName: string) => void;
  onFournisseurDeleted?: (name: string, clearedFromCommandes: boolean) => void;
  compact?: boolean;
}

export function FournisseursManagerList({
  fournisseurs,
  onFournisseursChange,
  onFournisseurAdded,
  onFournisseurRenamed,
  onFournisseurDeleted,
  compact = false,
}: FournisseursManagerListProps) {
  const { notify } = useToast();
  const [newName, setNewName] = useState('');
  const [editingFournisseur, setEditingFournisseur] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [confirmDeleteFournisseur, setConfirmDeleteFournisseur] = useState<string | null>(null);
  const [clearFromCommandes, setClearFromCommandes] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleAdd = async () => {
    const clean = normalizeFournisseur(newName);
    if (!clean || busy) return;
    setBusy(true);
    try {
      const next = await addFournisseur(fournisseurs, clean);
      setNewName('');
      onFournisseursChange(next, false);
      onFournisseurAdded?.(clean);
      notify(`« ${clean} » ajouté aux fournisseurs`);
    } catch (err: any) {
      notify(err?.message || "Impossible d'ajouter ce fournisseur", 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRename = async (oldName: string) => {
    const clean = normalizeFournisseur(editingValue);
    if (!clean || busy) return;
    setBusy(true);
    try {
      const { fournisseurs: next, updatedCommandesCount } = await renameFournisseur(
        fournisseurs,
        oldName,
        clean
      );
      setEditingFournisseur(null);
      setEditingValue('');
      const commandesChanged = updatedCommandesCount > 0;
      onFournisseursChange(next, commandesChanged);
      onFournisseurRenamed?.(oldName, clean);
      notify(
        updatedCommandesCount > 0
          ? `« ${oldName} » renommé en « ${clean} » (${updatedCommandesCount} commande(s) mise(s) à jour)`
          : `« ${oldName} » renommé en « ${clean} »`
      );
    } catch (err: any) {
      notify(err?.message || 'Impossible de renommer ce fournisseur', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async (name: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const { fournisseurs: next, updatedCommandesCount } = await deleteFournisseur(
        fournisseurs,
        name,
        { clearFromCommandes }
      );
      const cleared = clearFromCommandes;
      setConfirmDeleteFournisseur(null);
      setClearFromCommandes(false);
      onFournisseursChange(next, cleared && updatedCommandesCount > 0);
      onFournisseurDeleted?.(name, cleared);
      notify(
        cleared && updatedCommandesCount > 0
          ? `« ${name} » supprimé (${updatedCommandesCount} commande(s) mise(s) à jour)`
          : `« ${name} » retiré de la liste des fournisseurs`,
        'info'
      );
    } catch (err: any) {
      notify(err?.message || 'Impossible de supprimer ce fournisseur', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`equipe-manager ${compact ? 'is-compact' : ''}`}>
      <div className="equipe-inline-add">
        <input
          className="input"
          placeholder="Ajouter un fournisseur (ex. Technal, Somfy)…"
          value={newName}
          disabled={busy}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              handleAdd();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              setNewName('');
            }
          }}
        />
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={busy || !newName.trim()}
          onClick={handleAdd}
        >
          <Plus size={14} /> Ajouter
        </button>
      </div>

      {fournisseurs.length === 0 ? (
        <div className="empty-state" style={{ padding: 14 }}>
          Aucun fournisseur enregistré.
        </div>
      ) : (
        <div className="equipe-manager-list">
          {fournisseurs.map((item) => {
            const isEditing = editingFournisseur === item;
            const isDeleting = confirmDeleteFournisseur === item;

            return (
              <div key={item} className="equipe-manager-row">
                {isEditing ? (
                  <div className="equipe-manager-edit-row">
                    <input
                      className="input"
                      autoFocus
                      value={editingValue}
                      disabled={busy}
                      onChange={(e) => setEditingValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          e.stopPropagation();
                          handleSaveRename(item);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          e.stopPropagation();
                          setEditingFournisseur(null);
                          setEditingValue('');
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busy || !editingValue.trim()}
                      onClick={() => handleSaveRename(item)}
                      aria-label={`Enregistrer ${item}`}
                      title="Enregistrer"
                    >
                      <Check size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={busy}
                      onClick={() => {
                        setEditingFournisseur(null);
                        setEditingValue('');
                      }}
                      aria-label="Annuler la modification"
                      title="Annuler"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : isDeleting ? (
                  <div className="equipe-confirm-bar">
                    <div className="equipe-confirm-info">
                      <strong>Supprimer « {item} » ?</strong>
                      <label className="flex-row text-sm" style={{ cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={clearFromCommandes}
                          disabled={busy}
                          onChange={(e) => setClearFromCommandes(e.target.checked)}
                        />
                        Effacer aussi sur les commandes existantes
                      </label>
                    </div>
                    <div className="flex-row" style={{ gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={busy}
                        onClick={() => {
                          setConfirmDeleteFournisseur(null);
                          setClearFromCommandes(false);
                        }}
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={busy}
                        onClick={() => handleConfirmDelete(item)}
                      >
                        Supprimer
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <span className="equipe-manager-name">{item}</span>
                    <div className="flex-row" style={{ gap: 4 }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={busy}
                        onClick={() => {
                          setConfirmDeleteFournisseur(null);
                          setClearFromCommandes(false);
                          setEditingFournisseur(item);
                          setEditingValue(item);
                        }}
                        aria-label={`Renommer ${item}`}
                        title="Renommer"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={busy}
                        onClick={() => {
                          setEditingFournisseur(null);
                          setConfirmDeleteFournisseur(item);
                          setClearFromCommandes(false);
                        }}
                        aria-label={`Supprimer ${item}`}
                        title="Supprimer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
