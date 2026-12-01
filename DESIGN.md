---
name: Modern’Alu — Suivi de Chantier
description: Système graphique d’atelier et de bureau sur rampe tonale neutre à 12 niveaux (--z0 à --z11), filets 1px nets, typographie technique et marqueur jaune-citron Modern’Alu (#e6eb00).
colors:
  z0: "#0f1010"
  z1: "#1b1c1e"
  z2: "#27292c"
  z3: "#3b3d40"
  z4: "#545651"
  z5: "#6c6e67"
  z6: "#93958d"
  z7: "#b4b5ad"
  z8: "#cfd0c9"
  z9: "#e7e7e2"
  z10: "#f3f3ef"
  z11: "#ffffff"
  surface-hover: "#f7f7f2"
  accent: "#e6eb00"
  accent-hover: "#d7dc00"
  accent-soft: "#fafbe0"
  accent-ink: "#141508"
  tone-green-bg: "#e6f4ea"
  tone-green-fg: "#14532d"
  tone-green-border: "#86bf9a"
  tone-red-bg: "#fce8e6"
  tone-red-fg: "#8c1d18"
  tone-red-border: "#d9938f"
  tone-amber-bg: "#fef4d6"
  tone-amber-fg: "#6e4700"
  tone-amber-border: "#d6b25e"
  tone-blue-bg: "#e6effa"
  tone-blue-fg: "#184276"
  tone-blue-border: "#99bce2"
  tone-purple-bg: "#efeafa"
  tone-purple-fg: "#4a2d82"
  tone-purple-border: "#bcaae3"
typography:
  display:
    fontFamily: "'Barlow Condensed', 'Arial Narrow', system-ui, sans-serif"
    fontSize: "29px"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "0.02em"
  headline:
    fontFamily: "'Barlow Condensed', 'Arial Narrow', system-ui, sans-serif"
    fontSize: "16.5px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.04em"
  title:
    fontFamily: "'Public Sans', system-ui, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "16.5px"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "-0.015em"
  body:
    fontFamily: "'Public Sans', system-ui, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "13.5px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
  label:
    fontFamily: "'Barlow Condensed', 'Arial Narrow', system-ui, sans-serif"
    fontSize: "12.5px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.06em"
  mono:
    fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "11.5px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.04em"
rounded:
  xs: "2px"
  sm: "3px"
  md: "4px"
  lg: "4px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "14px"
  xl: "20px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "7px 13px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
  button-secondary:
    backgroundColor: "{colors.z11}"
    textColor: "{colors.z1}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "7px 13px"
    height: "36px"
  button-secondary-hover:
    backgroundColor: "{colors.z10}"
  button-dark:
    backgroundColor: "{colors.z2}"
    textColor: "{colors.z11}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "7px 13px"
    height: "36px"
  button-dark-hover:
    backgroundColor: "{colors.z3}"
  button-danger:
    backgroundColor: "{colors.tone-red-bg}"
    textColor: "{colors.tone-red-fg}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "7px 13px"
    height: "36px"
  input-default:
    backgroundColor: "{colors.z11}"
    textColor: "{colors.z1}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "7px 10px"
    height: "36px"
  chip-default:
    backgroundColor: "{colors.z11}"
    textColor: "{colors.z1}"
    typography: "{typography.body}"
    rounded: "{rounded.xs}"
    padding: "6px 11px"
    height: "36px"
  chip-active:
    backgroundColor: "{colors.z1}"
    textColor: "{colors.accent}"
    typography: "{typography.body}"
    rounded: "{rounded.xs}"
    padding: "6px 11px"
    height: "36px"
  panel-card:
    backgroundColor: "{colors.z11}"
    textColor: "{colors.z1}"
    rounded: "{rounded.md}"
    padding: "14px"
  kpi-strip:
    backgroundColor: "{colors.z11}"
    textColor: "{colors.z1}"
    rounded: "{rounded.md}"
    padding: "10px 12px"
  sidebar-rail:
    backgroundColor: "{colors.z1}"
    textColor: "{colors.z10}"
    padding: "16px 12px"
    width: "236px"
  drawer-sheet:
    backgroundColor: "{colors.z11}"
    textColor: "{colors.z1}"
    width: "760px"
  mobile-dock:
    backgroundColor: "{colors.z11}"
    textColor: "{colors.z2}"
    height: "54px"
---

# Design System: Modern’Alu — Suivi de Chantier

## Overview

**Creative North Star: "La Feuille de Zone d’Atelier"**

Le système visuel de **Modern’Alu** transpose la rigueur d’un bordereau de fabrication et d’un plan de chantier dans une interface de pilotage web destinée aussi bien au poste bureautique qu’au smartphone en atelier ou en extérieur. L’architecture chromatique repose sur une rampe neutre calibrée de douze valeurs (`--z0` à `--z11`), des filets francs de `1px` et des rayons architecturaux serrés (`2px` à `4px`), afin d’offrir une lecture immédiate des chantiers, livraisons, retards et tâches sans bruit décoratif ni défilement superflu.

Issu de la grammaire visuelle `operate-b-exposure-record-zone-sheets` et adapté à l’identité de **Modern’Alu**, le système réserve le jaune-citron identitaire (`#e6eb00` sur encre `#141508`) aux actions principales, à l’état actif de navigation et au marquage de l’enseigne (`MODERN ALU`). Les alertes de rétention (éléments à compléter) et les conflits/retards sont signalés géométriquement par des hachures techniques cantonnées à la marge gauche des lignes et en-têtes, garantissant une lisibilité intacte en plein soleil comme pour les utilisateurs daltoniens.

- **Key Characteristics:**
  - Rampe tonale neutre en 12 échelons (`--z0` `#0f1010` jusqu’à `--z11` `#ffffff`), organisant la hiérarchie entre rail sombre (`--z1`), fond de travail minéral (`--z9`), entêtes secondaires (`--z10`) et feuilles de données blanches (`--z11`).
  - Marqueur jaune-citron unique (`--accent` `#e6eb00`, encre `--accent-ink` `#141508`) utilisé avec parcimonie pour les déclencheurs d’action, les bordures actives et l’anneau de focus clavier.
  - Trois familles typographiques locales auto-hébergées : `Barlow Condensed` (titrage et étiquettes), `Public Sans` (corps de texte et contrôles), `JetBrains Mono` (codes, montants, dates et compteurs tabulaires).
  - Double langage de signalement hors texte : hachures à `45°` (`--hatch-load`) pour les fiches incomplètes et hachures croisées à `90°` (`--hatch-conflict`) pour les retards et erreurs.
  - Continuité bureau/terrain : grille à rail gauche fixe (`236px`) basculant sous `1050px` vers une barre haute sombre et un dock bas segmenté à 5 entrées persistantes.

## Colors

La palette est structurée autour d’une échelle neutre minérale et chaude (`z0`–`z11`) complétée par un unique accent identitaire et cinq jeux de tons sémantiques haute lisibilité (fond, texte, bordure).

### Primary
- **Jaune-Citron Modern’Alu** (`--accent` / `accent`, `#e6eb00`) : Marqueur d’entreprise et couleur d’action principale. Utilisé sur le badge `ALU` de la marque, les boutons primaires (`.btn-primary`), l’étape courante du stepper chantier (`.stage-step.current`), le filet actif du rail latéral et du dock mobile, la sélection de texte (`::selection`) et l’anneau externe de focus (`:focus-visible`).
- **Jaune-Citron Survol** (`--accent-hover` / `accent-hover`, `#d7dc00`) : État `:hover` des boutons primaires.
- **Jaune-Citron Pâle** (`--accent-soft` / `accent-soft`, `#fafbe0`) : Fond discret réservé à la tuile `BPU · Dépt en cours` (`.kpi-tile.is-dept`, survol `#f5f7be`) et à la zone de dépôt active du Kanban (`.kanban-col.is-drag-over`).
- **Encre sur Jaune-Citron** (`--accent-ink` / `accent-ink`, `#141508`) : Couleur de texte et d’icône sur fond `--accent`, assurant un contraste maximal sans vibration chromatique.

### Neutral
- **Encre Absolue (`--z0`)** (`#0f1010`) : Bordure droite du rail latéral, fond des compteurs de navigation sombres (`.sidebar .nav-count`) et base alpha des voiles d’arrière-plan (`rgba(15, 16, 16, 0.28)` / `0.42` / `0.5`).
- **Anthracite Atelier (`--z1`)** (`#1b1c1e`) : Alias `--ink`, `--line-ink`, `--accent-border` et `--focus`. Fond du rail latéral (`.sidebar`), de la barre mobile haute (`.topbar-mobile`), de l’en-tête d’authentification (`.auth-card-head`), des tuiles KPI focalisées (`.kpi-tile.is-focus`), des onglets actifs (`.tab-btn.active`) et des bordures fortes de modales/tiroirs (`2px solid var(--z1)`).
- **Ardoise Rail (`--z2`)** (`#27292c`) : Fond des boutons secondaires sombres (`.btn-dark`, `.btn-rail-secondary`), du champ recherche dans le rail (`.search-trigger`) et de l’état survol/actif des items du rail.
- **Acier Sombre (`--z3`)** (`#3b3d40`) : Séparateurs internes du rail sombre, en-têtes de colonnes de tableaux (`.data-table th`), libellés de tuiles KPI (`.kpi-label`) et texte des onglets inactifs.
- **Gris Graphite (`--z4`)** (`#545651`) : Alias `--muted`. Sous-titres de page, labels de champs (`.field-label`), placeholders et bordures des boutons sombres.
- **Gris Neutre (`--z5`)** (`#6c6e67`) : Échelon médian de la rampe tonale neutre.
- **Gris Ciment (`--z6`)** (`#93958d`) : Curseur de barre de défilement et bordure de survol des contrôles du rail sombre.
- **Gris Aluminium (`--z7`)** (`#b4b5ad`) : Alias `--line-strong`. Bordures structurales des panneaux (`.panel`), champs (`.input`, `.select`, `.textarea`), barres de filtres (`.filters-bar`), en-têtes de page et sous-titres clairs dans le rail sombre.
- **Gris Clair (`--z8`)** (`#cfd0c9`) : Alias `--line`. Séparateurs de lignes de tableaux (`.data-table td`), de listes (`.sheet-row`), de tuiles KPI et des boutons du dock mobile.
- **Fond Minéral (`--z9`)** (`#e7e7e2`) : Alias `--bg`. Fond général de la zone de travail (`.main-area`), de l’écran de connexion (`.auth-screen`) et de l’intérieur des tiroirs (`.drawer-body`).
- **Papier Technique (`--z10`)** (`#f3f3ef`) : Alias `--surface-alt`. Fond des en-têtes de panneaux (`.panel-head`), en-têtes de tableaux, barres de filtres (`.filters-bar`), badges neutres (`.num-badge`, `.badge`), colonnes Kanban et blocs de code Markdown.
- **Blanc Pur (`--z11`)** (`#ffffff`) : Alias `--surface`. Fond des cartes, panneaux (`.panel`), tiroirs (`.drawer-panel`), modales (`.modal-box`), champs de saisie et boutons secondaires.
- **Blanc Survol (`--surface-hover`)** (`#f7f7f2`) : Survol des lignes cliquables dans les tableaux et listes d’action (`.sheet-row-action:hover`).

### Semantic Tones (Haute Lisibilité)
- **Vert Validation (`tone-green`)** : Fond `#e6f4ea`, texte `#14532d`, bordure `#86bf9a`. Utilisé pour les commandes réceptionnées, jalons validés et étapes terminées (`.stage-step.done`, `.toast-item.success`).
- **Rouge Alerte / Retard (`tone-red`)** : Fond `#fce8e6`, texte `#8c1d18`, bordure `#d9938f`. Utilisé pour les retards, erreurs d’authentification, boutons destructifs (`.btn-danger`, survol `#f5d3cf`) et toasts d’erreur.
- **Ambre Vigilance (`tone-amber`)** : Fond `#fef4d6`, texte `#6e4700`, bordure `#d6b25e`. Utilisé pour les éléments incomplets (`Sans N°`, `Montant manquant`, `Date à déterminer`, `Fournisseur ?`).
- **Bleu Information / Pose (`tone-blue`)** : Fond `#e6effa`, texte `#184276`, bordure `#99bce2`. Utilisé pour les créneaux de pose, bannières de suggestion (`.suggestion-banner`), badges `Page` Markdown et toasts d’information.
- **Violet Fabrication (`tone-purple`)** : Fond `#efeafa`, texte `#4a2d82`, bordure `#bcaae3`. Utilisé pour identifier le poste `Fabrication` dans le planning.

### Named Rules
**The Single-Marker Rule.** L’accent jaune-citron (`#e6eb00`) reste cantonné aux actions primaires, aux marqueurs d’état actif et à l’anneau de focus ; ne jamais l’employer comme fond de panneau courant ni comme couleur de texte sur fond clair.

**The Border-Only Hatch Rule.** Les motifs de hachures (`--hatch-load` à `-45deg` avec `rgba(27, 28, 30, 0.14)` et `--hatch-conflict` croisé `-45deg`/`45deg` avec `rgba(140, 29, 24, 0.24)`) sont masqués par un dégradé opaque après `7px` (ou `8px` sur `.panel-head-hold`) afin de ne jamais passer sous le texte.

## Typography

**Display Font:** `'Barlow Condensed', 'Arial Narrow', system-ui, sans-serif` (graisses locales 600 et 700).
**Body Font:** `'Public Sans', system-ui, -apple-system, BlinkMacSystemFont, sans-serif` (graisses locales 400, 500, 600 et 700).
**Label/Mono Font:** `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` (graisses locales 500 et 600, activé avec `font-variant-numeric: tabular-nums` via `.tabular`, `.kpi-value`, `.nav-count`).

**Character:** L’association d’une condensée géométrique en capitales (`Barlow Condensed`) pour les repères structurels, d’une linéale neutre (`Public Sans`) en corps courant exclusivement sur les zones claires, et d’une chasse fixe tabulaire (`JetBrains Mono`) pour toutes les valeurs chiffrées assure un alignement vertical rigoureux dans les tableaux et bandeaux de pilotage.

### Hierarchy
- **Display** (`700`, `29px` desktop / `24px` mobile `<= 768px`, `line-height: 1.05`, `letter-spacing: 0.02em`, `uppercase`, `text-wrap: balance`) : Titres principaux de vue (`.page-header h1`) et marque `MODERN ALU` (`23px` desktop, `19px` barre mobile).
- **Headline** (`700`, `16.5px` à `18px`, `line-height: 1.2`, `letter-spacing: 0.03em` à `0.04em`, `uppercase`) : En-têtes de panneaux (`.panel-head h2` à `16.5px`), titres de modales (`.modal-head h2` à `18px`) et colonnes Kanban (`.kanban-col-head` à `14px`).
- **Title** (`700`, `16.5px`, `line-height: 1.3`, `letter-spacing: -0.015em`, `Public Sans`) : Champs titre éditables en tête de tiroir (`.drawer-title-input`).
- **Body** (`400`–`600`, `13.5px` base / `13px` lignes et boutons / `12.5px` textes secondaires `.text-sm`, `line-height: 1.45`, `Public Sans`) : Texte courant, contrôles de formulaires, cellules de tableaux et rendu Markdown (`.rich-md` à `line-height: 1.55`).
- **Label** (`700`, `11.5px` à `13px`, `letter-spacing: 0.04em` à `0.1em`, `uppercase`, `Barlow Condensed`) : Intitulés de groupes de navigation (`.nav-group-title` `11.5px`), étiquettes de champs (`.field-label` `12.5px`), en-têtes de colonnes (`.data-table th` `12px`), libellés KPI (`.kpi-label` `13px` / `11.5px` mobile) et boutons du dock mobile (`.mobile-dock-btn` `11.5px`).
- **Mono / Tabular** (`500`–`600`, `9.5px` à `22px`, `JetBrains Mono`, `tabular-nums`) : Chiffres KPI (`.kpi-value` `22px` desktop / `19px` mobile), codes d’étape (`.kpi-code` `10px`), numéros de chantier (`.num-badge` `11.5px`), badges (`.badge` `11px`), raccourcis clavier (`.kbd` `10.5px`) et compteurs (`.nav-count` `11px`, `.mobile-dock-count` `9.5px`).

### Named Rules
**The Light-Zone Body Rule.** `Public Sans` porte le texte de lecture et les formulaires sur les zones claires (`--z9` à `--z11`), tandis que `Barlow Condensed` en capitales suivies structure toutes les en-têtes de section, étiquettes de champs et colonnes.

**The Tabular Mono Rule.** Tout numéro de chantier, montant en euros, date, code d’étape ou compteur utilise `JetBrains Mono` avec `font-variant-numeric: tabular-nums` et `white-space: nowrap` pour empêcher le décalage horizontal des colonnes.

## Layout

L’espace applicatif utilise une grille CSS à deux colonnes (`.app-shell` : `236px minmax(0, 1fr)`, `min-height: 100vh`) : un rail de navigation sombre collant à gauche (`.sidebar`, hauteur `100dvh`) et une zone de contenu claire bornée à `max-width: 1560px` (`.page-container`, marges intérieures `20px 26px 40px` sur desktop).

Sur le Cockpit, le rythme de la page suit un séquencement strict : en-tête de vue (`.page-header` avec bordure basse `--line-strong`), bande continue des étapes de chantier + BPU (`.kpi-strip` en `grid-template-columns: repeat(auto-fit, minmax(126px, 1fr))` avec `gap: 0` et séparateurs `1px`), puis grille opérationnelle à 2 colonnes (`.cockpit-grid`, `gap: 14px`). Les vues planning utilisent une grille 5 jours (`.week-grid`, `gap: 10px`) et la bibliothèque de dessins une grille fluide (`repeat(auto-fill, minmax(310px, 1fr))`, `gap: 14px`).

### Responsive Breakpoints
- **`<= 1200px`** : La grille des filtres dessins (`.dessin-filters-grid`) et la grille planning hebdomadaire (`.week-grid`) passent à `2` colonnes.
- **`<= 1050px`** (Bascule tablettes & terrain) :
  - `.app-shell` passe en `1` colonne ; le rail fixe `.sidebar` est masqué et s’ouvre en tiroir latéral gauche (`width: 274px`, `z-index: 90`) au-dessus d’un voile (`.sidebar-backdrop`).
  - Apparition de `.topbar-mobile` (collante en haut, fond `--z1`, bordure basse `2px solid var(--accent)`) et de `.mobile-bottom-nav` (fixée en bas, 5 colonnes égales, `padding-bottom: env(safe-area-inset-bottom)`).
  - `.cockpit-grid` et `.bc-grid` (modal Bon de commande) passent en `1` colonne ; `.page-container` réserve `padding-bottom: calc(82px + env(safe-area-inset-bottom))` et les toasts remontent à `bottom: calc(70px + env(safe-area-inset-bottom))`.
- **`<= 768px`** (Mobile plein champ) :
  - `.page-container` resserre ses marges à `12px 12px calc(82px + env(safe-area-inset-bottom))` ; `.grid-2`, `.grid-3`, `.jalons-grid`, `.dessin-filters-grid` et `.week-grid` passent à `1` colonne.
  - Les tableaux larges (`.desktop-table`) sont masqués au profit des cartes empilées (`.mobile-cards`, `gap: 10px`).
  - `.kpi-strip` passe en grille `2` colonnes ; si le nombre de tuiles est impair, la dernière tuile s’étend sur toute la largeur (`grid-column: 1 / -1`) en ligne horizontale.
  - Les tiroirs (`.drawer-panel`) occupent `100vw` sans bordure gauche et les modales (`.modal-box`) deviennent plein écran (`100dvh`, `border-radius: 0`, `border-width: 0`).
  - Les cibles tactiles passent à `min-height: 40px` pour `.btn` et `min-height: 34px` pour `.btn-sm`.

### Named Rules
**The Zero-Gap Strip Rule.** La rampe d’états `.kpi-strip` est un bloc unique encadré (`1px solid var(--z1)`) sans espacement entre tuiles (`gap: 0`), divisé uniquement par des filets `1px solid var(--line)` pour lire l’avancement comme une réglette graduée.

## Elevation & Depth

Le système est fondamentalement **plat et architectural** : la hiérarchie au repos est portée par le contraste de la rampe tonale (`--z9` / `--z10` / `--z11` / `--z1`) et par des bordures nettes de `1px` ou `2px`, jamais par des ombres portées décoratives sur les cartes de contenu. Les ombres sont réservées exclusivement aux surfaces superposées ou aux micro-retours d’interaction.

### Shadow Vocabulary
- **Micro-arête de survol** (`--shadow-sm`: `0 1px 0 rgba(15, 16, 16, 0.08)`) : Légère assise appliquée au survol d’une carte Kanban (`.kanban-card:hover`) en complément du passage de bordure à `--z1`.
- **Masse de tiroir superposé** (`--shadow-sheet`: `-14px 0 32px rgba(15, 16, 16, 0.18)`) : Détachement latéral du tiroir de détail (`.drawer-panel`, animé sur `0.22s` via `--ease-sheet`: `cubic-bezier(0.22, 1, 0.36, 1)`) au-dessus du voile `rgba(15, 16, 16, 0.28)`.
- **Élévation flottante** (`--shadow-lg`: `0 18px 42px rgba(15, 16, 16, 0.24)`) : Utilisée pour la pile de notifications (`.toast-item`) et le rail mobile ouvert en tiroir (`.sidebar.mobile-open`).
- **Assise de boîte modale / carte d’accès** (`0 2px 0 rgba(15, 16, 16, 0.16)`, définie localement sur `.modal-box` et `.auth-card`) : Fine arête inférieure de `2px` accompagnant la bordure `2px solid var(--z1)` des fenêtres focales.

### Named Rules
**The Flat-By-Default Rule.** Les panneaux, tableaux, barres de filtres et tuiles KPI restent strictement dépourvus d’ombre portée au repos ; seule la superposition réelle (tiroir, modale, toast, menu mobile) projette une ombre.

## Shapes

La géométrie du système rejette les arrondis organiques (« pilules » ou cartes molles) au profit de coins coupés courts et techniques compris entre `2px` et `4px` :
- `--radius-xs` (`2px`) : Badges de statut (`.badge`), numéros de chantier (`.num-badge`), compteurs (`.nav-count`, `.mobile-dock-count`), puces tactiles (`.chip-btn`), raccourcis (`.kbd`), items de navigation du rail sombre et lignes de commande chronologiques.
- `--radius-sm` (`3px`) : Boutons (`.btn`), champs de saisie (`.input`, `.select`, `.textarea`), onglets segmentés (`.tabs`), cartes Kanban (`.kanban-card`), vignettes de pièces jointes et toasts.
- `--radius-md` (`4px`) / `--radius-lg` (`4px`) : Conteneurs majeurs — panneaux (`.panel`), barre de filtres (`.filters-bar`), réglette KPI (`.kpi-strip`), modales (`.modal-box`), carte d’authentification (`.auth-card`) et cartes de chronologie.
- **Annulation plein écran** : Sous `768px`, les modales et tiroirs passent à `border-radius: 0` et `border-width: 0` pour épouser les bords de l’écran mobile.

### Named Rules
**The Architectural Radius Ceiling.** Aucun composant de l’interface ne dépasse `4px` de rayon (`--radius-lg: 4px`) ; la distinction entre éléments imbriqués repose sur l’épaisseur des filets (`1px` interne vs `2px` sur les surfaces modales) et le changement de zone tonale.

## Components

Les composants privilégient le contraste franc, la densité utile et des états interactifs lisibles immédiatement au clavier comme au toucher. Toutes les transitions standard s’exécutent en `0.14s var(--ease-sheet)` (`cubic-bezier(0.22, 1, 0.36, 1)`), ramenées à `0.01ms` sous `prefers-reduced-motion: reduce`.

### Buttons
- **Shape:** Rectangulaire technique à coins `3px` (`--radius-sm`), hauteur minimale `36px` sur desktop (`40px` sous `768px`), `min-height: 30px` (`34px` mobile) pour `.btn-sm`, enfoncement tactile `translateY(1px)` sur `:active`.
- **Primary (`.btn-primary`):** Fond `--accent` (`#e6eb00`), texte `--accent-ink` (`#141508`), graisse `700`, bordure `1px solid var(--z1)`, padding `7px 13px`. Survol sur `--accent-hover` (`#d7dc00`).
- **Secondary (`.btn`):** Fond `--z11` (`#ffffff`), texte `--z1` (`#1b1c1e`), graisse `600`, bordure `1px solid var(--z1)`. Survol `--z10`.
- **Dark / Rail Secondary (`.btn-dark`, `.btn-rail-secondary`):** Fond `--z2` (`#27292c`), bordure `--z4` (`#545651`), texte `--z11` (`#ffffff`). Survol `--z3` (`#3b3d40`) ; `.btn-rail-secondary:hover` passe sa bordure à `--accent`.
- **Danger / Ghost (`.btn-danger`, `.btn-ghost`):** `.btn-danger` en `--tone-red-bg` / `--tone-red-fg` / bordure `--tone-red-fg` (survol `#f5d3cf`). `.btn-ghost` transparent sans bordure jusqu’au survol `--z10` + bordure `--line`.

### Chips
- **Style (`.chip-btn`):** Puce tactile de sélection rapide (ex. type d’intervention dans `QuickTacheModal`), rayon `--radius-xs` (`2px`), `min-height: 36px`, padding `6px 11px`, fond `--z11`, bordure `1px solid var(--line-strong)`, graisse `600`.
- **State:** Survol sur fond `--z10` et bordure `--z1`. État `.active` : inversion franche en fond `--z1` (`#1b1c1e`) avec texte `--accent` (`#e6eb00`) et graisse `700`.

### Cards / Containers
- **Corner Style:** `--radius-md` (`4px`) pour `.panel`, `.filters-bar`, `.chrono-chantier-card` et `.mobile-card` ; `--radius-sm` (`3px`) pour `.kanban-card` et `.week-card`.
- **Background:** `--z11` (`#ffffff`) pour les panneaux et cartes d’action ; `--z10` (`#f3f3ef`) pour les en-têtes `.panel-head`, sous-en-têtes `.panel-subhead`, colonnes Kanban et barres de filtres.
- **Shadow Strategy:** Plat au repos (`none`), seule `.kanban-card:hover` active `--shadow-sm`.
- **Border:** `1px solid var(--line-strong)` (`#b4b5ad`), bordure interne de lignes `1px solid var(--line)` (`#cfd0c9`). Les cartes/lignes en alerte `.is-conflict` ajoutent `--hatch-conflict` en bande gauche de `7px` (`.mobile-card.is-conflict`, `.kanban-card.is-conflict` avec bordure `--tone-red-border`).
- **Internal Padding:** `10px 14px` sur `.panel-head` et `.sheet-row`, `14px` sur `.panel-body`, `12px` sur `.mobile-card`, `10px` sur `.kanban-card`.

### Inputs / Fields
- **Style:** `.input`, `.select`, `.textarea` sur fond `--z11`, texte `--ink`, bordure `1px solid var(--line-strong)`, rayon `--radius-sm` (`3px`), padding `7px 10px`, `min-height: 36px` (`76px` pour `.textarea`), `font-size: 13.5px`. Étiquette `.field-label` au-dessus en `Barlow Condensed` `12.5px` `700` majuscule (`--muted`).
- **Focus:** Bordure bascule sur `--z1` ; `:focus-visible` global applique un double contour haute visibilité (`outline: 2px solid var(--z1); outline-offset: 2px; box-shadow: 0 0 0 4px var(--accent);`).
- **Disabled / Error:** Boutons désactivés à `opacity: 0.55` (`cursor: not-allowed`). Les erreurs de formulaire critiques (`.auth-error`) combinent `--tone-red-bg`, texte `--tone-red-fg`, bordure `--tone-red-border` et bande gauche `--hatch-conflict`.

### Navigation
- **Desktop Sidebar Rail (`.sidebar`):** Colonne fixe `236px` sur fond `--z1`, bordure droite `1px solid var(--z0)`, regroupant l’identité `MODERN ALU` + sous-titre mono, les deux actions rapides (`+ Bon de commande` en `.btn-primary`, `Tâche terrain rapide` en `.btn-rail-secondary`), le déclencheur de recherche (`Ctrl+K`), les deux pôles (`Pôle A · Opérationnel`, `Pôle B · Département (BPU)`) et le pied de session. L’item actif (`.sidebar .nav-item.active`) reçoit un fond `--z2`, une bordure `1px solid var(--accent)`, une icône `--accent` et un compteur `--nav-count` jaune-citron sur `--accent-ink`.
- **Mobile Topbar & Segmented Bottom Dock (`<= 1050px`):** En-tête collant `.topbar-mobile` (`--z1`, soulignement `2px solid var(--accent)`) avec accès tiroir Menu, marque compacte, Recherche et `+ Tâche`. En pied d’écran, `.mobile-bottom-nav` fixe 5 touches égales (`Cockpit`, `Chantiers`, `Cmdes`, `Planning`, `Tâches`, `min-height: 54px`) séparées par des filets `1px solid var(--line)` sous une bordure haute `2px solid var(--z1)` ; la touche active bascule sur fond `--z1`, texte blanc, icône `--accent`, compteur `--accent` et liseré supérieur `inset 0 3px 0 var(--accent)`.

### Signature Components
- **KPI Zone Strip (`.kpi-strip`):** Réglette horizontale continue des 7 états chantiers (`01` à `07`) et de l’indicateur `BPU · Dépt en cours`. La tuile `Prêt à Fabriquer` (`.is-focus`) s’allume en `--z1` avec code `--accent` dès qu’un chantier est prêt.
- **Zone Sheet Rows & Hatch Indicators (`.sheet-list`, `.sheet-row`, `.is-hold`, `.is-conflict`):** Liste d’éléments pleine largeur séparée par des filets `1px`, où les fiches incomplètes reçoivent `--hatch-load` et les retards `--hatch-conflict` sur les `7px` du bord gauche sans jamais altérer le contraste du texte.
- **Physical Overlay Drawers (`.drawer-panel`):** Tiroirs latéraux droits (`min(760px, 100vw)`, bordure gauche `2px solid var(--z1)`, `--shadow-sheet`) hébergeant les fiches détaillées (`CommandeDetailDrawer`, `TacheDetailDrawer`, `DeptDevisEditor`) avec en-tête `--z10` et corps sur fond `--bg` (`--z9`) contenant des panneaux blancs `--z11`.

## Do's and Don'ts

### Do:
- **Do** conserver la rampe neutre `--z0` à `--z11` pour structurer les plans (rail `--z1`, fond `--z9`, en-têtes `--z10`, panneaux `--z11`) sans introduire de gris bleutés ou de fonds marketing génériques.
- **Do** réserver `--accent` (`#e6eb00`) avec `--accent-ink` (`#141508`) aux actions principales, aux marqueurs d’état actif et à l’anneau de focus `:focus-visible`.
- **Do** cantonner `--hatch-load` et `--hatch-conflict` à la bande marginale gauche de `7px`–`8px` via le masquage par dégradé opaque, afin que le texte reste sur fond uni (`--z11`, `--z10` ou `--tone-red-bg`).
- **Do** appliquer `.tabular` (`JetBrains Mono`, `font-variant-numeric: tabular-nums`) sur tous les montants, cotes, dates, numéros de chantier et compteurs.
- **Do** maintenir des cibles tactiles d’au moins `40px` (`54px` pour le dock mobile) et la bascule `.desktop-table` → `.mobile-cards` sous `768px`.

### Don't:
- **Don't** placer de texte blanc ou gris clair sur `--accent` (`#e6eb00`) ; utiliser exclusivement `--accent-ink` (`#141508`).
- **Don't** utiliser de rayons supérieurs à `4px` (`--radius-lg: 4px`) sur les cartes, boutons, puces ou champs.
- **Don't** ajouter d’ombres portées décoratives aux panneaux, lignes de tableaux ou tuiles KPI au repos (`The Flat-By-Default Rule`).
- **Don't** poser un motif de hachures directement derrière un libellé ou une valeur chiffrée.
- **Don't** supprimer la barre d’accès terrain basse (`.mobile-bottom-nav`) ni l’action rapide `+ Tâche` sous `1050px`.
