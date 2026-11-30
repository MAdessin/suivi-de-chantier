import type { CommandeMeta } from '../types';

export const ETATS_CHANTIER = [
  'Devis accepté',
  'Commandes passées',
  'Prêt à Fabriquer',
  'Prêt à Poser',
  'En pose',
  'A facturer',
  'Facturé',
] as const;

export const DESTINATIONS_COMMANDE = ['Fab', 'Pose', 'Fourniture Seul'] as const;

export const STATUTS_LIVRAISON = [
  'À commander',
  'En attente',
  'Reçu',
  'Retard',
  'Annulé',
] as const;

export const FOURNISSEURS = [
  'Installux',
  'Wicona',
  'VIT',
  'Calorifloat',
  'Sovedys',
  'Alp Verre',
  'Profalux',
  'Griesser',
  'Roma',
  'Foussier',
  'Alb Alu',
  'BVL Serrulac',
  'Sunclear',
  'Bandalux',
  'Almet',
  'Ates MHZ',
  'Kingspan',
  'Dr Store',
] as const;

export const EQUIPE = [
  'Stéphane VEYRES',
  'Loïc',
  'Nicolas SAMUSO',
  'Jonathan HOAREAU',
  'Laurent VEYRES',
  'Willy RICART',
  'Julien DUPRAZ',
  'Djouldé',
  'Salva',
  'Quentin',
  'Dr Store',
] as const;

export const TYPES_TACHE = [
  'Devis',
  'Prises de côte',
  'Plans',
  'Commande',
  'Fabrication',
  'Pose',
] as const;

export const STATUTS_TACHE = [
  'À commencer',
  'En attente',
  'En progression',
  'En pause',
  'Terminé',
] as const;

export const PRIORITES_TACHE = ['Basse', 'Normale', 'Haute', 'Urgente'] as const;

export const STATUTS_DEPT = [
  'Devis',
  'Accepté',
  'Annulé',
  'Facturé',
  'Archivé',
] as const;

export const JALONS_CHANTIER = [
  { key: 'prise_cotes', label: 'Prise de cotes effectuée' },
  { key: 'plans_valides', label: 'Plans & dessins validés' },
  { key: 'commandes_recues', label: 'Matières & vitrages reçus' },
  { key: 'fab_ok', label: 'Fabrication atelier terminée' },
  { key: 'pose_ok', label: 'Pose chantier terminée' },
  { key: 'reception', label: 'Réception / Levée des réserves' },
] as const;

export function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function normalizeFournisseur(name: string | null | undefined): string {
  if (!name) return '';
  const trimmed = String(name).trim();
  if (trimmed === 'Installu') return 'Installux';
  return trimmed;
}

/**
 * Formule Notion exacte : substring(prop("N° Chantiers"), 3) + substring(prop("N° Chantiers"), 1, 3)
 * Exemples : "B4226" -> "2642", "C4124*" -> "24*41", "*SAV" -> "VSA"
 */
export function computeSortKey(numero: string | null | undefined): string {
  const n = String(numero || '').trim();
  return n.substring(3) + n.substring(1, 3);
}

export function diffDaysIso(targetIso: string | null | undefined, refIso = todayIso()): number | null {
  if (!targetIso) return null;
  const a = new Date(`${targetIso.slice(0, 10)}T00:00:00`);
  const b = new Date(`${refIso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
  return Math.round((a.getTime() - b.getTime()) / 86400000);
}

export function formatShortDateFr(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
}

/**
 * Règle métier Modern Alu :
 * - Installux indique une date de "Départ" usine (et non "Livré").
 * - Tous les autres fournisseurs indiquent une date de "Livré".
 */
export function computeCommandeMeta(
  cmd: { fournisseur?: string | null; date_livraison?: string | null; statut_livraison?: string | null; recu_le?: string | null },
  refIso = todayIso()
): CommandeMeta {
  const fournisseur = normalizeFournisseur(cmd.fournisseur);
  const isInstallux = fournisseur.toLowerCase() === 'installux';
  const daysDiff = diffDaysIso(cmd.date_livraison, refIso);
  const statut = cmd.statut_livraison || 'En attente';

  let tone: CommandeMeta['tone'] = 'neutral';
  let label = '';

  if (statut === 'Annulé') {
    tone = 'muted';
    label = 'Annulée';
  } else if (statut === 'À commander') {
    tone = 'amber';
    label = 'À commander';
  } else if (statut === 'Reçu') {
    tone = 'green';
    const actionWord = isInstallux ? 'Départ depuis' : 'Livré depuis';
    if (daysDiff !== null && daysDiff <= 0) {
      label = `${actionWord} ${Math.abs(daysDiff)} j`;
    } else if (cmd.recu_le) {
      label = `Reçu le ${formatShortDateFr(cmd.recu_le)}`;
    } else {
      label = isInstallux ? 'Départ effectué' : 'Reçu';
    }
  } else if (statut === 'Retard') {
    tone = 'red';
    if (daysDiff !== null && daysDiff < 0) {
      label = `Retard ${Math.abs(daysDiff)} j`;
    } else {
      label = 'En retard';
    }
  } else {
    if (daysDiff === null) {
      tone = 'amber';
      label = 'Date à confirmer';
    } else if (daysDiff < 0) {
      tone = 'red';
      label = isInstallux
        ? `Départ dépassé de ${Math.abs(daysDiff)} j`
        : `Retard livraison ${Math.abs(daysDiff)} j`;
    } else if (daysDiff === 0) {
      tone = 'blue';
      label = isInstallux ? "Départ aujourd'hui" : "Livré aujourd'hui";
    } else {
      tone = daysDiff <= 3 ? 'blue' : 'neutral';
      const verb = isInstallux ? 'Départ le' : 'Livré le';
      label = `${verb} ${formatShortDateFr(cmd.date_livraison)} (${daysDiff} j)`;
    }
  }

  return {
    fournisseur,
    isInstallux,
    daysDiff,
    tone,
    label,
  };
}

export function computeDevisLigne(
  ligne: { quantite?: number | null; tarif_pour_coef?: number | null; coefficient?: number | null },
  bpu: { tarif_ma?: number | null; tarif_roguet?: number | null } | null = null
) {
  const qu = Number(ligne.quantite) || 0;
  const tarifCoef = Number(ligne.tarif_pour_coef) || 0;
  const coef = Number(ligne.coefficient) || 0;
  const bpuTarifMa = bpu ? Number(bpu.tarif_ma) || 0 : 0;
  const bpuTarifRoguet = bpu ? Number(bpu.tarif_roguet) || 0 : 0;

  const tarifMaRemise = bpuTarifMa * 0.97;
  const totalMa = tarifMaRemise === 0 ? qu * tarifCoef * coef * 0.97 : qu * tarifMaRemise;
  const totalRoguet = tarifMaRemise === 0 ? qu * tarifCoef * coef : qu * bpuTarifRoguet;
  const margeRoguet = totalRoguet - totalMa;

  return {
    tarif_ma_remise: tarifMaRemise,
    tarif_roguet_unitaire: bpuTarifRoguet,
    total_ma: totalMa,
    total_roguet: totalRoguet,
    marge_roguet: margeRoguet,
  };
}

export function computeWeekLabel(dateIso: string | null | undefined): string {
  if (!dateIso) return 'Sans date';
  const d = new Date(`${dateIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return 'Sans date';
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `Semaine ${weekNo} - ${d.getUTCFullYear()}`;
}
