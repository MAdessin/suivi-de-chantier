import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT_DIR, '.env.local');
const DB_PATH = path.join(ROOT_DIR, 'data', 'modern-alu.db');
const BC_ASSETS_PATH = 'C:\\Users\\jpduheron\\Documents\\Projets\\MA - Bon de Commande\\assets.js';

function loadEnvLocal() {
  if (!fs.existsSync(ENV_PATH)) {
    throw new Error(`.env.local introuvable (${ENV_PATH})`);
  }
  const env = {};
  for (const line of fs.readFileSync(ENV_PATH, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    env[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return env;
}

function safeJsonParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function upsertBatch(supabase, table, rows, onConflict = 'notion_id') {
  if (!rows.length) return [];
  const results = [];
  const chunkSize = 200;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const { data, error } = await supabase
      .from(table)
      .upsert(chunk, { onConflict })
      .select('*');
    if (error) {
      throw new Error(`Erreur upsert ${table}: ${error.message}`);
    }
    results.push(...(data || []));
  }
  return results;
}

async function main() {
  const env = loadEnvLocal();
  const url = env.VITE_SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('VITE_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY manquant dans .env.local');
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const db = new DatabaseSync(DB_PATH, { readOnly: true });

  const idMaps = {
    marches: new Map(),
    communes: new Map(),
    batiments: new Map(),
    entites: new Map(),
    bpu: new Map(),
    chantiers: new Map(),
    deptChantiers: new Map(),
  };

  console.log('1. Migration Pôle B : marches, communes, batiments, entites, bpu_articles...');
  const marchesRows = db.prepare('SELECT * FROM marches').all();
  const upMarches = await upsertBatch(
    supabase,
    'marches',
    marchesRows.map((r) => ({ notion_id: r.notion_id, nom: r.nom }))
  );
  marchesRows.forEach((r) => {
    const found = upMarches.find((u) => u.notion_id === r.notion_id);
    if (found) idMaps.marches.set(r.id, found.id);
  });

  const communesRows = db.prepare('SELECT * FROM communes').all();
  const upCommunes = await upsertBatch(
    supabase,
    'communes',
    communesRows.map((r) => ({
      notion_id: r.notion_id,
      nom: r.nom,
      marche_id: r.marche_id ? idMaps.marches.get(r.marche_id) ?? null : null,
    }))
  );
  communesRows.forEach((r) => {
    const found = upCommunes.find((u) => u.notion_id === r.notion_id);
    if (found) idMaps.communes.set(r.id, found.id);
  });

  const batimentsRows = db.prepare('SELECT * FROM batiments').all();
  const upBatiments = await upsertBatch(
    supabase,
    'batiments',
    batimentsRows.map((r) => ({
      notion_id: r.notion_id,
      nom: r.nom,
      adresse: r.adresse || '',
      code_postal: r.code_postal ?? null,
      commune_id: r.commune_id ? idMaps.communes.get(r.commune_id) ?? null : null,
    }))
  );
  batimentsRows.forEach((r) => {
    const found = upBatiments.find((u) => u.notion_id === r.notion_id);
    if (found) idMaps.batiments.set(r.id, found.id);
  });

  const entitesRows = db.prepare('SELECT * FROM entites').all();
  const upEntites = await upsertBatch(
    supabase,
    'entites',
    entitesRows.map((r) => ({
      notion_id: r.notion_id,
      nom_complet: r.nom_complet,
      prenom: r.prenom || '',
      nom: r.nom || '',
      fonction: r.fonction || '',
      telephone: r.telephone || '',
      email: r.email || '',
    }))
  );
  entitesRows.forEach((r) => {
    const found = upEntites.find((u) => u.notion_id === r.notion_id);
    if (found) idMaps.entites.set(r.id, found.id);
  });

  const batEntRows = db.prepare('SELECT * FROM batiment_entites').all();
  if (batEntRows.length) {
    const mappedBatEnt = batEntRows
      .map((r) => ({
        batiment_id: idMaps.batiments.get(r.batiment_id),
        entite_id: idMaps.entites.get(r.entite_id),
      }))
      .filter((r) => r.batiment_id && r.entite_id);
    const { error } = await supabase
      .from('batiment_entites')
      .upsert(mappedBatEnt, { onConflict: 'batiment_id,entite_id' });
    if (error) throw new Error(`Erreur batiment_entites: ${error.message}`);
  }

  const bpuRows = db.prepare('SELECT * FROM bpu_articles').all();
  const upBpu = await upsertBatch(
    supabase,
    'bpu_articles',
    bpuRows.map((r) => ({
      notion_id: r.notion_id,
      marche_code: r.marche_code,
      numero_bpu: r.numero_bpu,
      type: r.type || '',
      designation: r.designation || '',
      unite: r.unite || 'U',
      tarif_ma: Number(r.tarif_ma || 0),
      tarif_roguet: Number(r.tarif_roguet || 0),
    }))
  );
  bpuRows.forEach((r) => {
    const found = upBpu.find((u) => u.notion_id === r.notion_id);
    if (found) idMaps.bpu.set(r.id, found.id);
  });

  console.log('2. Migration Base primaire Chantiers (A facturer -> Archivé)...');
  const chantiersRows = db.prepare('SELECT * FROM chantiers').all();
  const nowIso = new Date().toISOString();
  const upChantiers = await upsertBatch(
    supabase,
    'chantiers',
    chantiersRows.map((r) => {
      const isArchived = r.etat === 'A facturer';
      return {
        notion_id: r.notion_id,
        numero: r.numero || '',
        designation: r.designation,
        etat: r.etat || 'Devis accepté',
        statut_archive: isArchived ? 'Archivé' : 'Actif',
        archived_at: isArchived ? nowIso : null,
        montant_marche: r.montant_marche ?? null,
        fourniture_seul: Boolean(r.fourniture_seul),
        date_chantier: r.date_chantier || null,
        date_facturation: r.date_facturation || null,
        commentaire: r.commentaire || '',
        jalons_json: {},
      };
    })
  );
  const chantierByNumero = new Map();
  const chantierByDesignation = new Map();
  chantiersRows.forEach((r) => {
    const found = upChantiers.find((u) => u.notion_id === r.notion_id);
    if (found) {
      idMaps.chantiers.set(r.id, found.id);
      if (found.numero) chantierByNumero.set(found.numero.trim().toUpperCase(), found.id);
      if (found.designation) chantierByDesignation.set(found.designation.trim().toLowerCase(), found.id);
    }
  });

  console.log('3. Migration Commandes, Planning, Tâches...');
  const commandesRows = db.prepare('SELECT * FROM commandes').all();
  await upsertBatch(
    supabase,
    'commandes',
    commandesRows.map((r) => ({
      notion_id: r.notion_id,
      chantier_id: r.chantier_id ? idMaps.chantiers.get(r.chantier_id) ?? null : null,
      article: r.article,
      nom_complet: r.nom_complet || '',
      fournisseur: r.fournisseur || '',
      destination: r.destination || 'Fab',
      date_commande: r.date_commande || null,
      date_livraison: r.date_livraison || null,
      statut_livraison: r.statut_livraison || 'En attente',
      recu_le: r.recu_le || null,
      delai_texte: r.delai_texte || '',
      bon_json: r.bon_json ? safeJsonParse(r.bon_json, null) : null,
      commentaire: r.commentaire || '',
    }))
  );

  const planningRows = db.prepare('SELECT * FROM planning').all();
  await upsertBatch(
    supabase,
    'planning',
    planningRows.map((r) => ({
      notion_id: r.notion_id,
      chantier_id: r.chantier_id ? idMaps.chantiers.get(r.chantier_id) ?? null : null,
      nom: r.nom || '',
      poste: r.poste || 'Pose',
      equipe: safeJsonParse(r.equipe_json, []),
      date_debut: r.date_debut || null,
      date_fin: r.date_fin || null,
      prevenu: Boolean(r.prevenu),
      commentaire: r.commentaire || '',
    }))
  );

  const tachesRows = db.prepare('SELECT * FROM taches').all();
  await upsertBatch(
    supabase,
    'taches',
    tachesRows.map((r) => ({
      notion_id: r.notion_id,
      chantier_id: r.chantier_id ? idMaps.chantiers.get(r.chantier_id) ?? null : null,
      titre: r.titre,
      type: r.type || '',
      statut: r.statut || 'À commencer',
      priorite: 'Normale',
      date_limite: r.date_limite || null,
      commentaire: r.commentaire || '',
    }))
  );

  console.log('4. Migration Dessins & Dr Store (avec auto-liaison chantier_id)...');
  const dessinsRows = db.prepare('SELECT * FROM dessins').all();
  await upsertBatch(
    supabase,
    'dessins',
    dessinsRows.map((r) => {
      const chId = chantierByDesignation.get((r.chantier || '').trim().toLowerCase()) ?? null;
      return {
        notion_id: r.notion_id,
        chantier_id: chId,
        chantier: r.chantier,
        dossier: r.dossier || '',
        annee: r.annee ?? null,
        gammes: safeJsonParse(r.gammes_json, []),
        supports: safeJsonParse(r.supports_json, []),
        environnements: safeJsonParse(r.environnements_json, []),
        types_pose: safeJsonParse(r.types_pose_json, []),
        occultations: safeJsonParse(r.occultations_json, []),
      };
    })
  );

  const drStoreRows = db.prepare('SELECT * FROM dr_store').all();
  await upsertBatch(
    supabase,
    'dr_store',
    drStoreRows.map((r) => {
      const chId = r.numero_chantier
        ? chantierByNumero.get(r.numero_chantier.trim().toUpperCase()) ?? null
        : null;
      return {
        notion_id: r.notion_id,
        chantier_id: chId,
        reference: r.reference,
        numero_chantier: r.numero_chantier || '',
        etat: r.etat || 'Devis',
        facturation: r.facturation || '',
        prix_total_ht: r.prix_total_ht ?? null,
        date_livraison: r.date_livraison || null,
        recu: Boolean(r.recu),
      };
    })
  );

  console.log('5. Migration Pôle B Dossiers Département & Lignes de devis...');
  const deptChantiersRows = db.prepare('SELECT * FROM dept_chantiers').all();
  const upDeptChantiers = await upsertBatch(
    supabase,
    'dept_chantiers',
    deptChantiersRows.map((r) => ({
      notion_id: r.notion_id,
      nom: r.nom,
      batiment_id: r.batiment_id ? idMaps.batiments.get(r.batiment_id) ?? null : null,
      statut: r.statut || 'Devis',
      teinte: r.teinte || '',
      date_facturation: r.date_facturation || null,
      vente_ma_override: r.vente_ma_override ?? null,
      vente_roguet_override: r.vente_roguet_override ?? null,
    }))
  );
  deptChantiersRows.forEach((r) => {
    const found = upDeptChantiers.find((u) => u.notion_id === r.notion_id);
    if (found) idMaps.deptChantiers.set(r.id, found.id);
  });

  const devisLignesRows = db.prepare('SELECT * FROM dept_devis_lignes').all();
  await upsertBatch(
    supabase,
    'dept_devis_lignes',
    devisLignesRows.map((r) => ({
      notion_id: r.notion_id,
      dept_chantier_id: idMaps.deptChantiers.get(r.dept_chantier_id),
      ordre: r.ordre || 0,
      nom: r.nom || '',
      bpu_id: r.bpu_id ? idMaps.bpu.get(r.bpu_id) ?? null : null,
      quantite: Number(r.quantite || 0),
      tarif_pour_coef: Number(r.tarif_pour_coef || 0),
      coefficient: Number(r.coefficient || 0),
    }))
  );

  console.log('6. Upload des assets Bon de Commande vers le bucket privé bc-assets...');
  if (fs.existsSync(BC_ASSETS_PATH)) {
    const raw = fs.readFileSync(BC_ASSETS_PATH, 'utf8').trim();
    const jsonText = raw.replace(/^window\.ORDER_ASSETS\s*=\s*/, '').replace(/;\s*$/, '');
    const parsed = JSON.parse(jsonText);
    const payload = Buffer.from(JSON.stringify(parsed), 'utf8');
    const { error: uploadErr } = await supabase.storage
      .from('bc-assets')
      .upload('order-assets.json', payload, {
        contentType: 'application/json',
        upsert: true,
      });
    if (uploadErr) throw new Error(`Erreur upload bc-assets: ${uploadErr.message}`);
    console.log(`   -> order-assets.json uploadé (${(payload.length / 1024 / 1024).toFixed(2)} Mo)`);
  } else {
    console.warn(`   -> Fichier assets.js non trouvé : ${BC_ASSETS_PATH}`);
  }

  console.log('\n=== Comparatif SQLite vs Supabase ===');
  const tablesToCheck = [
    'chantiers',
    'commandes',
    'planning',
    'taches',
    'dessins',
    'dr_store',
    'marches',
    'communes',
    'batiments',
    'entites',
    'bpu_articles',
    'dept_chantiers',
    'dept_devis_lignes',
  ];
  for (const t of tablesToCheck) {
    const sqliteCount = db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get().c;
    const { count, error } = await supabase.from(t).select('*', { count: 'exact', head: true });
    if (error) throw new Error(`Erreur count ${t}: ${error.message}`);
    console.log(`  ${t.padEnd(20)} SQLite=${String(sqliteCount).padStart(4)}  Supabase=${String(count).padStart(4)}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
