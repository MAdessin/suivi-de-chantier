import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT_DIR, '.env.local');
const MD_PATH = path.join(ROOT_DIR, 'data', 'notion-taches-markdown.json');
const PAGES_PATH = path.join(ROOT_DIR, 'data', 'notion-dump', 'pages.json');
const DS_PATH = path.join(ROOT_DIR, 'data', 'notion-dump', 'data_sources.json');

function loadEnvLocal() {
  const env = {};
  for (const line of fs.readFileSync(ENV_PATH, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq !== -1) env[t.slice(0, eq).trim()] = t.slice(eq + 1).trim();
  }
  return env;
}

function formatPropValue(p) {
  if (!p) return '';
  switch (p.type) {
    case 'title':
      return (p.title || []).map((t) => t.plain_text || '').join('').trim();
    case 'rich_text':
      return (p.rich_text || []).map((t) => t.plain_text || '').join('').trim();
    case 'number':
      return p.number !== null && p.number !== undefined ? String(p.number) : '';
    case 'select':
      return p.select?.name || '';
    case 'status':
      return p.status?.name || '';
    case 'multi_select':
      return (p.multi_select || []).map((x) => x.name).join(', ');
    case 'checkbox':
      return p.checkbox ? 'Oui' : 'Non';
    case 'date':
      return p.date?.start ? (p.date.end ? `${p.date.start} → ${p.date.end}` : p.date.start) : '';
    case 'formula':
      if (p.formula?.type === 'string') return p.formula.string || '';
      if (p.formula?.type === 'number') return p.formula.number !== null && p.formula.number !== undefined ? String(p.formula.number) : '';
      if (p.formula?.type === 'boolean') return p.formula.boolean ? 'Oui' : 'Non';
      return '';
    default:
      return '';
  }
}

function buildInlineDbTables(dataSources, pages) {
  const byParentTache = new Map();
  const byDsId = new Map();
  for (const ds of dataSources) {
    const cleanId = ds.id.replace(/-/g, '');
    byDsId.set(cleanId, ds);
    const parentId = ds.parent?.page_id;
    if (parentId) {
      if (!byParentTache.has(parentId)) byParentTache.set(parentId, []);
      byParentTache.get(parentId).push(ds);
    }
  }

  const rowsByDbId = new Map();
  for (const p of pages) {
    if (p.in_trash || p.archived) continue;
    const dbId = p.parent?.database_id;
    if (!dbId) continue;
    if (!rowsByDbId.has(dbId)) rowsByDbId.set(dbId, []);
    rowsByDbId.get(dbId).push(p);
  }

  function renderDsMarkdown(ds) {
    const title = (ds.title || []).map((t) => t.plain_text || '').join('').trim() || 'Tableau';
    const rows = rowsByDbId.get(ds.id) || [];
    if (!rows.length) return `### ${title}\n_(Tableau vide dans l'export Notion)_`;

    // Collecter les colonnes pertinentes (avec au moins une valeur non vide, ou title en premier)
    const allCols = Object.keys(rows[0].properties || {});
    const titleCol = allCols.find((c) => rows[0].properties[c]?.type === 'title');
    const orderedCols = [
      ...(titleCol ? [titleCol] : []),
      ...allCols.filter((c) => c !== titleCol),
    ];
    const nonEmptyCols = orderedCols.filter((col) =>
      rows.some((r) => formatPropValue(r.properties[col]) !== '')
    );
    const cols = nonEmptyCols.length ? nonEmptyCols : orderedCols;

    const escapeCell = (s) => String(s || '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
    const header = `| ${cols.map(escapeCell).join(' | ')} |`;
    const sep = `| ${cols.map(() => '---').join(' | ')} |`;
    const body = rows.map(
      (r) => `| ${cols.map((c) => escapeCell(formatPropValue(r.properties[c]))).join(' | ')} |`
    );
    return `### ${title}\n\n${header}\n${sep}\n${body.join('\n')}`;
  }

  return { byDsId, renderDsMarkdown };
}

function stripSpuriousIndentation(md) {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let inFence = false;
  let fenceChar = '`';
  let fenceLen = 3;
  let prevBlank = false;
  let listStack = [];

  for (const line of lines) {
    const trimmed = line.trimStart();
    if (inFence) {
      if (new RegExp(`^${fenceChar}{${fenceLen},}\\s*$`).test(trimmed)) {
        inFence = false;
        out.push(trimmed.trimEnd());
      } else {
        out.push(line);
      }
      prevBlank = false;
      continue;
    }

    const openMatch = trimmed.match(/^(`{3,}|~{3,})/);
    if (openMatch) {
      fenceChar = openMatch[1][0];
      fenceLen = openMatch[1].length;
      inFence = true;
      listStack = [];
      prevBlank = false;
      out.push(trimmed);
      continue;
    }

    if (trimmed === '') {
      out.push('');
      prevBlank = true;
      continue;
    }

    const leading = line.slice(0, line.length - trimmed.length);
    const rawIndent = leading.replace(/\t/g, '  ').length;

    if (/^(?:[-*+]|\d+[.)])\s/.test(trimmed)) {
      while (listStack.length > 0 && rawIndent < listStack[listStack.length - 1].rawIndent) {
        listStack.pop();
      }
      let outIndent = 0;
      if (listStack.length === 0) {
        listStack.push({ rawIndent, outIndent: 0 });
      } else {
        const top = listStack[listStack.length - 1];
        if (rawIndent === top.rawIndent) {
          outIndent = top.outIndent;
        } else {
          outIndent = top.outIndent + 2;
          listStack.push({ rawIndent, outIndent });
        }
      }
      out.push(`${' '.repeat(outIndent)}${trimmed}`);
      prevBlank = false;
      continue;
    }

    if (!prevBlank && listStack.length > 0 && rawIndent > listStack[listStack.length - 1].rawIndent) {
      out.push(`${' '.repeat(listStack[listStack.length - 1].outIndent + 2)}${trimmed}`);
      prevBlank = false;
      continue;
    }

    listStack = [];
    out.push(trimmed);
    prevBlank = false;
  }

  return out.join('\n');
}

function cleanNotionMarkdown(md, inlineHelper) {
  let out = md || '';

  // Remplacer les blocs <database url="https://app.notion.com/p/<id>" ...>Title</database>
  out = out.replace(/<database\s+url="https:\/\/app\.notion\.com\/p\/([a-f0-9]+)"[^>]*>[\s\S]*?<\/database>/gi, (match, hexId) => {
    const ds = inlineHelper.byDsId.get(hexId.toLowerCase());
    if (ds) return `\n${inlineHelper.renderDsMarkdown(ds)}\n`;
    return match.replace(/<[^>]+>/g, '');
  });

  // Nettoyer les balises spécifiques Notion tout en gardant le markdown lisible
  out = out
    .replace(/<empty-block\s*\/>/g, '')
    .replace(/\{color="[^"]+"\}/g, '')
    .replace(/<\/?columns>/g, '')
    .replace(/<column[^>]*>/g, '')
    .replace(/<\/column>/g, '')
    .replace(/<callout[^>]*>/g, '')
    .replace(/<\/callout>/g, '')
    .replace(/<span[^>]*>/g, '')
    .replace(/<\/span>/g, '')
    .replace(/<page[^>]*>([\s\S]*?)<\/page>/gi, '$1')
    .replace(/<br\s*\/?>/gi, '  \n');

  out = stripSpuriousIndentation(out)
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return out;
}

async function main() {
  const env = loadEnvLocal();
  const supabase = createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const rawMdMap = JSON.parse(fs.readFileSync(MD_PATH, 'utf8'));
  const dataSources = JSON.parse(fs.readFileSync(DS_PATH, 'utf8'));
  const pages = JSON.parse(fs.readFileSync(PAGES_PATH, 'utf8'));
  const inlineHelper = buildInlineDbTables(dataSources, pages);

  const { data: taches, error: tErr } = await supabase
    .from('taches')
    .select('id, notion_id, titre');
  if (tErr) throw tErr;

  const tacheByNotionId = new Map(taches.filter((t) => t.notion_id).map((t) => [t.notion_id, t]));

  let updatedCount = 0;
  let uploadedImages = 0;

  for (const [notionId, rawMd] of Object.entries(rawMdMap)) {
    const tache = tacheByNotionId.get(notionId);
    if (!tache) {
      console.log(`  [Ignoré] Tâche introuvable pour notion_id=${notionId}`);
      continue;
    }

    let md = String(rawMd || '');
    const imgRegex = /!\[([^\]]*)\]\((https:\/\/[^)\s]+)\)/g;
    const matches = [...md.matchAll(imgRegex)];

    for (let idx = 0; idx < matches.length; idx++) {
      const fullMatch = matches[idx][0];
      const alt = matches[idx][1] || `image-${idx + 1}`;
      const imgUrl = matches[idx][2];
      try {
        const res = await fetch(imgUrl);
        if (!res.ok) {
          console.warn(`  [Avertissement] Téléchargement image échoué (${res.status}) pour "${tache.titre}"`);
          continue;
        }
        const contentType = res.headers.get('content-type') || 'image/png';
        const ext = contentType.includes('jpeg') ? 'jpg' : contentType.includes('webp') ? 'webp' : 'png';
        const filename = `notion-img-${idx + 1}.${ext}`;
        const storagePath = `taches/${tache.id}/${filename}`;
        const buf = Buffer.from(await res.arrayBuffer());

        const { error: upErr } = await supabase.storage
          .from('attachments')
          .upload(storagePath, buf, { contentType, upsert: true });
        if (upErr) throw upErr;

        // Enregistrer dans pieces_jointes sans doublon
        const { data: existingPj } = await supabase
          .from('pieces_jointes')
          .select('id')
          .eq('entity_type', 'tache')
          .eq('entity_id', tache.id)
          .eq('storage_path', storagePath)
          .maybeSingle();

        if (!existingPj) {
          const { error: pjErr } = await supabase.from('pieces_jointes').insert({
            entity_type: 'tache',
            entity_id: tache.id,
            nom_fichier: filename,
            storage_path: storagePath,
            mime_type: contentType,
            taille_octets: buf.length,
          });
          if (pjErr) throw pjErr;
        }

        md = md.replace(fullMatch, `![${alt}](storage://attachments/${storagePath})`);
        uploadedImages++;
      } catch (e) {
        console.warn(`  [Avertissement] Erreur image pour "${tache.titre}": ${e.message}`);
      }
    }

    const cleanedMd = cleanNotionMarkdown(md, inlineHelper);
    if (!cleanedMd) continue;

    const { error: upTaskErr } = await supabase
      .from('taches')
      .update({ contenu_md: cleanedMd })
      .eq('id', tache.id);
    if (upTaskErr) throw upTaskErr;

    updatedCount++;
    console.log(`  [OK] #${tache.id} "${tache.titre}" (${cleanedMd.length} car.)`);
  }

  console.log(`\nImport contenu tâches terminé : ${updatedCount} tâche(s) enrichie(s), ${uploadedImages} image(s) stockée(s) dans attachments.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
