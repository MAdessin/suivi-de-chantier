export interface AppConfig {
  fournisseurs: string[];
  equipe: string[];
  etatsChantier: string[];
  destinationsCommande: string[];
  statutsLivraison: string[];
  typesTache: string[];
  statutsTache: string[];
  prioritesTache: string[];
  statutsDept: string[];
}

export interface CommandeMeta {
  fournisseur: string;
  isInstallux: boolean;
  daysDiff: number | null;
  isLivree: boolean;
  effectiveStatut: 'À commander' | 'En attente' | 'Livré' | 'Annulé';
  tone: 'green' | 'red' | 'amber' | 'blue' | 'muted' | 'neutral';
  label: string;
}

export interface Commande {
  id: number;
  notion_id: string | null;
  chantier_id: number | null;
  chantier_numero?: string | null;
  chantier_designation?: string | null;
  chantier_etat?: string | null;
  chantier_archive?: 'Actif' | 'Archivé' | null;
  article: string;
  nom_complet: string;
  fournisseur: string;
  destination: 'Fab' | 'Pose' | 'Fourniture Seul' | string;
  date_commande: string | null;
  date_livraison: string | null;
  statut_livraison: string;
  recu_le: string | null;
  delai_texte: string;
  bon_json: any | null;
  has_bon: boolean;
  commentaire: string;
  created_at: string | null;
  meta: CommandeMeta;
}

export interface PlanningBureauMeta {
  isOutlook: boolean;
  allDay: boolean;
  heureDebut: string | null;
  heureFin: string | null;
  horaireLabel: string | null;
  lieu: string;
  organisateur: string;
  categories: string[];
  piecesJointes: string[];
  calendrier: string;
  notes: string;
}

export interface PlanningItem {
  id: number;
  notion_id?: string | null;
  chantier_id: number | null;
  chantier_numero?: string | null;
  chantier_designation?: string | null;
  chantier_etat?: string | null;
  nom: string;
  poste: 'Fabrication' | 'Pose' | 'Bureau' | string;
  equipe: string[];
  date_debut: string | null;
  date_fin: string | null;
  prevenu: boolean;
  semaine_label: string;
  commentaire: string;
  bureauMeta?: PlanningBureauMeta;
}

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface PieceJointe {
  id: number;
  entity_type: 'tache' | 'chantier' | 'dessin';
  entity_id: number;
  nom_fichier: string;
  storage_path: string;
  mime_type: string;
  taille_octets: number | null;
  created_at: string;
}

export interface Tache {
  id: number;
  notion_id: string | null;
  chantier_id: number | null;
  chantier_numero?: string | null;
  chantier_designation?: string | null;
  chantier_archive?: 'Actif' | 'Archivé' | null;
  titre: string;
  type: string;
  statut: string;
  priorite: string;
  date_limite: string | null;
  commentaire: string;
  contenu_md: string;
  checklist_json: ChecklistItem[];
  created_at: string | null;
  en_retard?: boolean;
  chantier_auto_archived?: boolean;
}

export type StatutArchive = 'Actif' | 'Archivé';

export interface Chantier {
  id: number;
  numero: string;
  sort_key: string;
  designation: string;
  etat: string;
  statut_archive: StatutArchive;
  archived_at: string | null;
  montant_marche: number | null;
  fourniture_seul: boolean;
  date_chantier: string | null;
  date_facturation: string | null;
  commentaire: string;
  jalons_json: Record<string, boolean>;
  commandes_fab?: Commande[];
  commandes_pose?: Commande[];
  planning?: PlanningItem[];
  taches_ouvertes?: number;
}

export interface Dessin {
  id: number;
  chantier_id: number | null;
  chantier_numero?: string | null;
  chantier_designation?: string | null;
  chantier: string;
  dossier: string;
  annee: number | null;
  gammes: string[];
  supports: string[];
  environnements: string[];
  types_pose: string[];
  occultations: string[];
  apercu_path: string | null;
  notes: string;
}

export interface ChantierDetail extends Chantier {
  commandes: Commande[];
  planning: PlanningItem[];
  taches: Tache[];
  dessins: Dessin[];
  pieces_jointes: PieceJointe[];
}

export interface DrStoreItem {
  id: number;
  chantier_id: number | null;
  chantier_numero?: string | null;
  chantier_designation?: string | null;
  reference: string;
  numero_chantier: string;
  etat: string;
  facturation: string;
  prix_total_ht: number | null;
  date_livraison: string | null;
  recu: boolean;
}

export interface BpuArticle {
  id: number;
  marche_code: 'BC' | 'D' | string;
  numero_bpu: string;
  type: string;
  designation: string;
  unite: string;
  tarif_ma: number;
  tarif_ma_remise: number;
  tarif_roguet: number;
}

export interface Marche {
  id: number;
  nom: string;
}

export interface Commune {
  id: number;
  nom: string;
  marche_id: number | null;
  marche_nom: string;
}

export interface Entite {
  id: number;
  nom_complet: string;
  prenom: string;
  nom: string;
  fonction: string;
  telephone: string;
  email: string;
  batiments?: { id: number; nom: string }[];
}

export interface Batiment {
  id: number;
  nom: string;
  adresse: string;
  code_postal: number | null;
  commune_id: number | null;
  commune_nom?: string | null;
  marche_id?: number | null;
  marche_nom?: string | null;
  entites?: Entite[];
}

export interface DeptDevisLigne {
  id: number;
  dept_chantier_id: number;
  ordre: number;
  nom: string;
  bpu_id: number | null;
  numero_bpu?: string | null;
  bpu_type?: string | null;
  bpu_designation?: string | null;
  bpu_unite?: string | null;
  bpu_tarif_ma?: number | null;
  bpu_tarif_roguet?: number | null;
  bpu_marche_code?: string | null;
  quantite: number;
  tarif_pour_coef: number;
  coefficient: number;
  tarif_ma_remise: number;
  tarif_roguet_unitaire: number;
  total_ma: number;
  total_roguet: number;
  marge_roguet: number;
}

export interface DeptChantier {
  id: number;
  chantier_id: number | null;
  chantier_numero?: string | null;
  chantier_designation?: string | null;
  nom: string;
  batiment_id: number | null;
  batiment_nom?: string | null;
  batiment_adresse?: string | null;
  batiment_cp?: number | null;
  commune_nom?: string | null;
  marche_id?: number | null;
  marche_nom?: string | null;
  statut: string;
  teinte: string;
  date_facturation: string | null;
  vente_ma_override: number | null;
  vente_roguet_override: number | null;
  nb_lignes?: number;
  interlocuteurs?: Entite[];
  lignes?: DeptDevisLigne[];
  totaux: {
    calcule_ma: number;
    calcule_roguet: number;
    calcule_marge?: number;
    vente_ma: number;
    vente_roguet: number;
    marge_roguet: number;
  };
}

export interface DashboardData {
  today: string;
  etatsCounts: { etat: string; count: number }[];
  deptActifs: number;
  chantiersPretAFabriquer: Pick<Chantier, 'id' | 'numero' | 'designation' | 'etat' | 'montant_marche'>[];
  chantiersPretAPoser: Pick<Chantier, 'id' | 'numero' | 'designation' | 'etat' | 'montant_marche'>[];
  aCompleter: {
    chantiers: Pick<Chantier, 'id' | 'numero' | 'designation' | 'etat' | 'montant_marche'>[];
    commandes: Commande[];
    planning: PlanningItem[];
  };
  tachesUrgentes: Tache[];
  livraisonsProches: Commande[];
  planningSemaine: PlanningItem[];
  rdvBureauSemaine: PlanningItem[];
  semaineBureauLabel: string;
}

export interface OrderAssets {
  logo: string;
  signature: string;
  stamp: string;
  models: { id: string; label: string; kind: 'alu' | 'glass' | 'divers'; pdf: string; image: string }[];
}
