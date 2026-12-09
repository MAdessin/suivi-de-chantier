import { useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { addEquipeMember, deleteEquipeMember, renameEquipeMember } from '../api/client';
import { useToast } from './ToastProvider';

interface EquipeManagerListProps {
  equipe: string[];
  onEquipeChange: (nextEquipe: string[], planningChanged?: boolean) => void;
  onMemberAdded?: (name: string) => void;
  onMemberRenamed?: (oldName: string, newName: string) => void;
  onMemberDeleted?: (name: string, removedFromPlanning: boolean) => void;
  compact?: boolean;
}

export function EquipeManagerList({
  equipe,
  onEquipeChange,
  onMemberAdded,
  onMemberRenamed,
  onMemberDeleted,
  compact = false,
}: EquipeManagerListProps) {
  const { notify } = useToast();
  const [newName, setNewName] = useState('');
  const [editingMember, setEditingMember] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [confirmDeleteMember, setConfirmDeleteMember] = useState<string | null>(null);
  const [removeFromPlanning, setRemoveFromPlanning] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleAdd = async () => {
    const clean = newName.trim();
    if (!clean || busy) return;
    setBusy(true);
    try {
      const next = await addEquipeMember(equipe, clean);
      setNewName('');
      onEquipeChange(next, false);
      onMemberAdded?.(clean);
      notify(`« ${clean} » ajouté(e) à l'équipe`);
    } catch (err: any) {
      notify(err?.message || "Impossible d'ajouter cette personne", 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRename = async (oldName: string) => {
    const clean = editingValue.trim();
    if (!clean || busy) return;
    setBusy(true);
    try {
      const { equipe: next, updatedSlotsCount } = await renameEquipeMember(equipe, oldName, clean);
      setEditingMember(null);
      setEditingValue('');
      const planningChanged = updatedSlotsCount > 0;
      onEquipeChange(next, planningChanged);
      onMemberRenamed?.(oldName, clean);
      notify(
        updatedSlotsCount > 0
          ? `« ${oldName} » renommé en « ${clean} » (${updatedSlotsCount} créneau(x) mis à jour)`
          : `« ${oldName} » renommé en « ${clean} »`
      );
    } catch (err: any) {
      notify(err?.message || 'Impossible de renommer cette personne', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async (name: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const { equipe: next, updatedSlotsCount } = await deleteEquipeMember(equipe, name, {
        removeFromPlanning,
      });
      const removed = removeFromPlanning;
      setConfirmDeleteMember(null);
      setRemoveFromPlanning(false);
      onEquipeChange(next, removed && updatedSlotsCount > 0);
      onMemberDeleted?.(name, removed);
      notify(
        removed && updatedSlotsCount > 0
          ? `« ${name} » supprimé(e) (${updatedSlotsCount} créneau(x) mis à jour)`
          : `« ${name} » retiré(e) de l'équipe`,
        'info'
      );
    } catch (err: any) {
      notify(err?.message || 'Impossible de supprimer cette personne', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`equipe-manager ${compact ? 'is-compact' : ''}`}>
      <div className="equipe-inline-add">
        <input
          className="input"
          placeholder="Ajouter une personne (ex. Marc DUPONT)…"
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

      {equipe.length === 0 ? (
        <div className="empty-state" style={{ padding: 14 }}>
          Aucune personne dans l’équipe.
        </div>
      ) : (
        <div className="equipe-manager-list">
          {equipe.map((member) => {
            const isEditing = editingMember === member;
            const isDeleting = confirmDeleteMember === member;

            return (
              <div key={member} className="equipe-manager-row">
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
                          handleSaveRename(member);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          e.stopPropagation();
                          setEditingMember(null);
                          setEditingValue('');
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busy || !editingValue.trim()}
                      onClick={() => handleSaveRename(member)}
                      aria-label={`Enregistrer ${member}`}
                      title="Enregistrer"
                    >
                      <Check size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={busy}
                      onClick={() => {
                        setEditingMember(null);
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
                      <strong>Supprimer « {member} » ?</strong>
                      <label className="flex-row text-sm" style={{ cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={removeFromPlanning}
                          disabled={busy}
                          onChange={(e) => setRemoveFromPlanning(e.target.checked)}
                        />
                        Retirer aussi des créneaux planifiés
                      </label>
                    </div>
                    <div className="flex-row" style={{ gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={busy}
                        onClick={() => {
                          setConfirmDeleteMember(null);
                          setRemoveFromPlanning(false);
                        }}
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={busy}
                        onClick={() => handleConfirmDelete(member)}
                      >
                        Supprimer
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <span className="equipe-manager-name">{member}</span>
                    <div className="flex-row" style={{ gap: 4 }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={busy}
                        onClick={() => {
                          setConfirmDeleteMember(null);
                          setRemoveFromPlanning(false);
                          setEditingMember(member);
                          setEditingValue(member);
                        }}
                        aria-label={`Renommer ${member}`}
                        title="Renommer"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={busy}
                        onClick={() => {
                          setEditingMember(null);
                          setConfirmDeleteMember(member);
                          setRemoveFromPlanning(false);
                        }}
                        aria-label={`Supprimer ${member}`}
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
