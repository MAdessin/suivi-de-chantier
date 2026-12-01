import React, { useState } from 'react';
import {
  Archive,
  Building2,
  CalendarCheck2,
  CalendarDays,
  CheckSquare,
  FileText,
  FolderKanban,
  HardHat,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  Search,
  Wrench,
  X,
} from 'lucide-react';

export type NavTab =
  | 'cockpit'
  | 'chantiers'
  | 'archives'
  | 'commandes'
  | 'chronologie'
  | 'planning'
  | 'taches'
  | 'dessins'
  | 'outils'
  | 'dept-chantiers'
  | 'dept-bpu'
  | 'dept-referentiel';

interface LayoutProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenSearch: () => void;
  onOpenNewBon: () => void;
  onOpenNewTache: () => void;
  onSignOut: () => void;
  userEmail: string;
  counts: {
    chantiers: number;
    archives: number;
    commandesAttente: number;
    tachesOuvertes: number;
    deptActifs: number;
  };
  children: React.ReactNode;
}

export function Layout({
  activeTab,
  onSelectTab,
  onOpenSearch,
  onOpenNewBon,
  onOpenNewTache,
  onSignOut,
  userEmail,
  counts,
  children,
}: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const select = (tab: NavTab) => {
    onSelectTab(tab);
    setMobileOpen(false);
  };

  return (
    <div className="app-shell">
      {mobileOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`}>
        <div className="brand-row">
          <div>
            <div className="brand">
              MODERN<span className="alu-tag">ALU</span>
            </div>
            <div className="brand-sub">SUIVI CHANTIER · BUREAU &amp; TERRAIN</div>
          </div>
          {mobileOpen && (
            <button
              type="button"
              className="btn btn-dark btn-sm"
              onClick={() => setMobileOpen(false)}
              aria-label="Fermer le menu"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <div className="sidebar-actions">
          <button
            type="button"
            className="btn btn-primary"
            style={{ whiteSpace: 'nowrap' }}
            onClick={() => {
              setMobileOpen(false);
              onOpenNewBon();
            }}
          >
            <FileText size={16} />
            + Bon de commande
          </button>

          <button
            type="button"
            className="btn btn-rail-secondary"
            style={{ whiteSpace: 'nowrap' }}
            onClick={() => {
              setMobileOpen(false);
              onOpenNewTache();
            }}
          >
            <Plus size={15} />
            Tâche terrain rapide
          </button>
        </div>

        <button
          type="button"
          className="search-trigger"
          onClick={() => {
            setMobileOpen(false);
            onOpenSearch();
          }}
        >
          <span className="flex-row">
            <Search size={14} />
            Rechercher…
          </span>
          <span className="kbd">Ctrl+K</span>
        </button>

        <nav aria-label="Navigation principale">
          <div className="nav-group">
            <div className="nav-group-title">Pôle A · Opérationnel</div>
            <button
              type="button"
              className={`nav-item ${activeTab === 'cockpit' ? 'active' : ''}`}
              onClick={() => select('cockpit')}
            >
              <span className="nav-item-left">
                <LayoutDashboard size={16} />
                Cockpit
              </span>
            </button>
            <button
              type="button"
              className={`nav-item ${activeTab === 'chantiers' ? 'active' : ''}`}
              onClick={() => select('chantiers')}
            >
              <span className="nav-item-left">
                <HardHat size={16} />
                Chantiers
              </span>
              <span className="nav-count">{counts.chantiers}</span>
            </button>
            <button
              type="button"
              className={`nav-item ${activeTab === 'commandes' ? 'active' : ''}`}
              onClick={() => select('commandes')}
            >
              <span className="nav-item-left">
                <Package size={16} />
                Commandes
              </span>
              <span className="nav-count">{counts.commandesAttente}</span>
            </button>
            <button
              type="button"
              className={`nav-item ${activeTab === 'chronologie' ? 'active' : ''}`}
              onClick={() => select('chronologie')}
            >
              <span className="nav-item-left">
                <CalendarCheck2 size={16} />
                Chronologie &amp; Statuts
              </span>
            </button>
            <button
              type="button"
              className={`nav-item ${activeTab === 'planning' ? 'active' : ''}`}
              onClick={() => select('planning')}
            >
              <span className="nav-item-left">
                <CalendarDays size={16} />
                Planning
              </span>
            </button>
            <button
              type="button"
              className={`nav-item ${activeTab === 'taches' ? 'active' : ''}`}
              onClick={() => select('taches')}
            >
              <span className="nav-item-left">
                <CheckSquare size={16} />
                Tâches
              </span>
              <span className="nav-count">{counts.tachesOuvertes}</span>
            </button>
            <button
              type="button"
              className={`nav-item ${activeTab === 'dessins' ? 'active' : ''}`}
              onClick={() => select('dessins')}
            >
              <span className="nav-item-left">
                <Layers size={16} />
                Dessins
              </span>
            </button>
            <button
              type="button"
              className={`nav-item ${activeTab === 'archives' ? 'active' : ''}`}
              onClick={() => select('archives')}
            >
              <span className="nav-item-left">
                <Archive size={16} />
                Archives
              </span>
              <span className="nav-count">{counts.archives}</span>
            </button>
            <button
              type="button"
              className={`nav-item ${activeTab === 'outils' ? 'active' : ''}`}
              onClick={() => select('outils')}
            >
              <span className="nav-item-left">
                <Wrench size={16} />
                Boîte à outils
              </span>
            </button>
          </div>

          <div className="nav-group" style={{ marginTop: 14 }}>
            <div className="nav-group-title">Pôle B · Département (BPU)</div>
            <button
              type="button"
              className={`nav-item ${activeTab === 'dept-chantiers' ? 'active' : ''}`}
              onClick={() => select('dept-chantiers')}
            >
              <span className="nav-item-left">
                <FolderKanban size={16} />
                Dossiers Dépt
              </span>
              <span className="nav-count">{counts.deptActifs}</span>
            </button>
            <button
              type="button"
              className={`nav-item ${activeTab === 'dept-bpu' ? 'active' : ''}`}
              onClick={() => select('dept-bpu')}
            >
              <span className="nav-item-left">
                <FileText size={16} />
                Catalogue BPU
              </span>
            </button>
            <button
              type="button"
              className={`nav-item ${activeTab === 'dept-referentiel' ? 'active' : ''}`}
              onClick={() => select('dept-referentiel')}
            >
              <span className="nav-item-left">
                <Building2 size={16} />
                Bâtiments &amp; Contacts
              </span>
            </button>
          </div>
        </nav>

        <div className="sidebar-footer">
          <div className="truncate-inline" style={{ maxWidth: '100%' }} title={userEmail}>
            {userEmail}
          </div>
          <button type="button" className="btn btn-rail-secondary btn-sm" onClick={onSignOut}>
            <LogOut size={13} /> Déconnexion
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar-mobile">
          <button
            type="button"
            className="btn btn-dark btn-sm"
            onClick={() => setMobileOpen(true)}
            aria-label="Ouvrir le menu"
          >
            <Menu size={16} />
            Menu
          </button>
          <div className="brand" style={{ fontSize: 19 }}>
            MODERN<span className="alu-tag">ALU</span>
          </div>
          <div className="flex-row" style={{ gap: 6 }}>
            <button
              type="button"
              className="btn btn-dark btn-sm"
              onClick={onOpenSearch}
              aria-label="Rechercher"
            >
              <Search size={15} />
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onOpenNewTache}
            >
              <Plus size={14} /> Tâche
            </button>
          </div>
        </header>

        <main className="page-container">{children}</main>

        <nav className="mobile-bottom-nav" aria-label="Navigation rapide terrain">
          <button
            type="button"
            className={`mobile-dock-btn ${activeTab === 'cockpit' ? 'active' : ''}`}
            onClick={() => select('cockpit')}
          >
            <LayoutDashboard size={17} />
            <span>Cockpit</span>
          </button>
          <button
            type="button"
            className={`mobile-dock-btn ${activeTab === 'chantiers' ? 'active' : ''}`}
            onClick={() => select('chantiers')}
          >
            <HardHat size={17} />
            <span>Chantiers</span>
            {counts.chantiers > 0 && <span className="mobile-dock-count">{counts.chantiers}</span>}
          </button>
          <button
            type="button"
            className={`mobile-dock-btn ${activeTab === 'commandes' ? 'active' : ''}`}
            onClick={() => select('commandes')}
          >
            <Package size={17} />
            <span>Cmdes</span>
            {counts.commandesAttente > 0 && (
              <span className="mobile-dock-count">{counts.commandesAttente}</span>
            )}
          </button>
          <button
            type="button"
            className={`mobile-dock-btn ${activeTab === 'planning' ? 'active' : ''}`}
            onClick={() => select('planning')}
          >
            <CalendarDays size={17} />
            <span>Planning</span>
          </button>
          <button
            type="button"
            className={`mobile-dock-btn ${activeTab === 'taches' ? 'active' : ''}`}
            onClick={() => select('taches')}
          >
            <CheckSquare size={17} />
            <span>Tâches</span>
            {counts.tachesOuvertes > 0 && (
              <span className="mobile-dock-count">{counts.tachesOuvertes}</span>
            )}
          </button>
        </nav>
      </div>
    </div>
  );
}
