import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const DB_PATH = process.env.MODERN_ALU_DB || path.join(DATA_DIR, 'modern-alu.db');

let _db = null;

export function getDb() {
  if (_db) return _db;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  initSchema(db);
  _db = db;
  return _db;
}

export function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS chantiers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      notion_id TEXT UNIQUE,
      numero TEXT NOT NULL DEFAULT '',
      sort_key TEXT NOT NULL DEFAULT '',
      designation TEXT NOT NULL,
      etat TEXT NOT NULL DEFAULT 'Devis accepté',
      montant_marche REAL,
      fourniture_seul INTEGER NOT NULL DEFAULT 0,
      date_chantier TEXT,
      date_facturation TEXT,
      commentaire TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_chantiers_etat ON chantiers(etat);
    CREATE INDEX IF NOT EXISTS idx_chantiers_sort_key ON chantiers(sort_key);

    CREATE TABLE IF NOT EXISTS commandes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      notion_id TEXT UNIQUE,
      chantier_id INTEGER REFERENCES chantiers(id) ON DELETE SET NULL,
      article TEXT NOT NULL,
      nom_complet TEXT NOT NULL DEFAULT '',
      fournisseur TEXT NOT NULL DEFAULT '',
      destination TEXT NOT NULL DEFAULT 'Fab',
      date_commande TEXT,
      date_livraison TEXT,
      statut_livraison TEXT NOT NULL DEFAULT 'En attente',
      recu_le TEXT,
      delai_texte TEXT NOT NULL DEFAULT '',
      bon_json TEXT,
      commentaire TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_commandes_chantier ON commandes(chantier_id);
    CREATE INDEX IF NOT EXISTS idx_commandes_statut ON commandes(statut_livraison);

    CREATE TABLE IF NOT EXISTS planning (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      notion_id TEXT UNIQUE,
      chantier_id INTEGER REFERENCES chantiers(id) ON DELETE SET NULL,
      nom TEXT NOT NULL DEFAULT '',
      poste TEXT NOT NULL DEFAULT 'Pose',
      equipe_json TEXT NOT NULL DEFAULT '[]',
      date_debut TEXT,
      date_fin TEXT,
      prevenu INTEGER NOT NULL DEFAULT 0,
      commentaire TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_planning_chantier ON planning(chantier_id);
    CREATE INDEX IF NOT EXISTS idx_planning_date ON planning(date_debut);

    CREATE TABLE IF NOT EXISTS taches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      notion_id TEXT UNIQUE,
      chantier_id INTEGER REFERENCES chantiers(id) ON DELETE SET NULL,
      titre TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT '',
      statut TEXT NOT NULL DEFAULT 'À commencer',
      date_limite TEXT,
      commentaire TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_taches_chantier ON taches(chantier_id);
    CREATE INDEX IF NOT EXISTS idx_taches_statut ON taches(statut);

    CREATE TABLE IF NOT EXISTS dessins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      notion_id TEXT UNIQUE,
      chantier TEXT NOT NULL,
      dossier TEXT NOT NULL DEFAULT '',
      annee INTEGER,
      gammes_json TEXT NOT NULL DEFAULT '[]',
      supports_json TEXT NOT NULL DEFAULT '[]',
      environnements_json TEXT NOT NULL DEFAULT '[]',
      types_pose_json TEXT NOT NULL DEFAULT '[]',
      occultations_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS dr_store (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      notion_id TEXT UNIQUE,
      reference TEXT NOT NULL,
      numero_chantier TEXT NOT NULL DEFAULT '',
      etat TEXT NOT NULL DEFAULT 'Devis',
      facturation TEXT NOT NULL DEFAULT '',
      prix_total_ht REAL,
      date_livraison TEXT,
      recu INTEGER NOT NULL DEFAULT 0
    );

    -- Pôle B : Département (Marchés Publics / BPU)
    CREATE TABLE IF NOT EXISTS marches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      notion_id TEXT UNIQUE,
      nom TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS communes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      notion_id TEXT UNIQUE,
      nom TEXT NOT NULL,
      marche_id INTEGER REFERENCES marches(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS batiments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      notion_id TEXT UNIQUE,
      nom TEXT NOT NULL,
      adresse TEXT NOT NULL DEFAULT '',
      code_postal INTEGER,
      commune_id INTEGER REFERENCES communes(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS entites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      notion_id TEXT UNIQUE,
      nom_complet TEXT NOT NULL,
      prenom TEXT NOT NULL DEFAULT '',
      nom TEXT NOT NULL DEFAULT '',
      fonction TEXT NOT NULL DEFAULT '',
      telephone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS batiment_entites (
      batiment_id INTEGER NOT NULL REFERENCES batiments(id) ON DELETE CASCADE,
      entite_id INTEGER NOT NULL REFERENCES entites(id) ON DELETE CASCADE,
      PRIMARY KEY (batiment_id, entite_id)
    );

    CREATE TABLE IF NOT EXISTS bpu_articles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      notion_id TEXT UNIQUE,
      marche_code TEXT NOT NULL DEFAULT 'BC',
      numero_bpu TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT '',
      designation TEXT NOT NULL DEFAULT '',
      unite TEXT NOT NULL DEFAULT 'U',
      tarif_ma REAL NOT NULL DEFAULT 0,
      tarif_roguet REAL NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_bpu_marche ON bpu_articles(marche_code);
    CREATE INDEX IF NOT EXISTS idx_bpu_numero ON bpu_articles(numero_bpu);

    CREATE TABLE IF NOT EXISTS dept_chantiers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      notion_id TEXT UNIQUE,
      nom TEXT NOT NULL,
      batiment_id INTEGER REFERENCES batiments(id) ON DELETE SET NULL,
      statut TEXT NOT NULL DEFAULT 'Devis',
      teinte TEXT NOT NULL DEFAULT '',
      date_facturation TEXT,
      vente_ma_override REAL,
      vente_roguet_override REAL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS dept_devis_lignes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      notion_id TEXT UNIQUE,
      dept_chantier_id INTEGER NOT NULL REFERENCES dept_chantiers(id) ON DELETE CASCADE,
      ordre INTEGER NOT NULL DEFAULT 0,
      nom TEXT NOT NULL DEFAULT '',
      bpu_id INTEGER REFERENCES bpu_articles(id) ON DELETE SET NULL,
      quantite REAL NOT NULL DEFAULT 0,
      tarif_pour_coef REAL NOT NULL DEFAULT 0,
      coefficient REAL NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_dept_lignes_chantier ON dept_devis_lignes(dept_chantier_id);
  `);
}
