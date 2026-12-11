import { useEffect, useMemo, useState } from 'react';
import { HashRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  getAppConfig,
  getGlobalSidebarCounts,
  listChantiers,
  loadEquipe,
  loadFournisseurs,
} from './api/client';
import { EQUIPE, FOURNISSEURS } from './lib/domain';
import { AuthGate } from './components/AuthGate';
import { BonDeCommandeModal } from './components/BonDeCommandeModal';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { Layout, type NavTab } from './components/Layout';
import { QuickTacheModal } from './components/QuickTacheModal';
import { ToastProvider } from './components/ToastProvider';
import { supabase } from './lib/supabase';
import { BoiteAOutilsPage } from './pages/BoiteAOutilsPage';
import { ChantiersPage } from './pages/ChantiersPage';
import { ChronologiePage } from './pages/ChronologiePage';
import { CommandesPage } from './pages/CommandesPage';
import { DashboardPage } from './pages/DashboardPage';
import { DeptBpuPage } from './pages/DeptBpuPage';
import { DeptChantiersPage } from './pages/DeptChantiersPage';
import { DeptReferentielPage } from './pages/DeptReferentielPage';
import { DessinsPage } from './pages/DessinsPage';
import { PlanningPage } from './pages/PlanningPage';
import { TachesPage } from './pages/TachesPage';
import type { Chantier, Commande } from './types';

const TAB_TO_PATH: Record<NavTab, string> = {
  cockpit: '/',
  chantiers: '/chantiers',
  archives: '/archives',
  commandes: '/commandes',
  chronologie: '/chronologie',
  planning: '/planning',
  taches: '/taches',
  dessins: '/dessins',
  outils: '/outils',
  'dept-chantiers': '/departement',
  'dept-bpu': '/departement/bpu',
  'dept-referentiel': '/departement/referentiel',
};

function pathToTab(pathname: string): NavTab {
  const found = (Object.entries(TAB_TO_PATH) as [NavTab, string][]).find(
    ([, p]) => p === pathname
  );
  return found ? found[0] : 'cockpit';
}

function AppShell({ userEmail }: { userEmail: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const activeTab = pathToTab(location.pathname);
  const [equipe, setEquipe] = useState<string[]>(() => [...EQUIPE]);
  const [fournisseurs, setFournisseurs] = useState<string[]>(() => [...FOURNISSEURS]);
  const config = useMemo(() => ({ ...getAppConfig(), equipe, fournisseurs }), [equipe, fournisseurs]);

  const [searchOpen, setSearchOpen] = useState(false);
  const [quickTacheOpen, setQuickTacheOpen] = useState(false);
  const [chantiers, setChantiers] = useState<Chantier[]>([]);
  const [chantierEtatFilter, setChantierEtatFilter] = useState('Tous');
  const [selectedChantierId, setSelectedChantierId] = useState<number | null>(null);
  const [selectedTacheId, setSelectedTacheId] = useState<number | null>(null);
  const [selectedDeptId, setSelectedDeptId] = useState<number | null>(null);
  const [counts, setCounts] = useState({
    chantiers: 0,
    archives: 0,
    commandesAttente: 0,
    tachesOuvertes: 0,
    deptActifs: 0,
  });

  const [bonModal, setBonModal] = useState<{
    open: boolean;
    chantierId: number | null;
    editing: Commande | null;
  }>({ open: false, chantierId: null, editing: null });
  const [refreshTick, setRefreshTick] = useState(0);

  const loadGlobal = async () => {
    const [chList, sidebarCounts, equipeList, fournisseursList] = await Promise.all([
      listChantiers({ archive: 'Actif' }),
      getGlobalSidebarCounts(),
      loadEquipe(),
      loadFournisseurs(),
    ]);
    setChantiers(chList);
    setCounts(sidebarCounts);
    setEquipe(equipeList);
    setFournisseurs(fournisseursList);
  };

  const handleEquipeChange = (nextEquipe: string[], planningChanged?: boolean) => {
    setEquipe(nextEquipe);
    if (planningChanged) {
      loadGlobal();
    }
  };

  const handleFournisseursChange = (nextFournisseurs: string[], commandesChanged?: boolean) => {
    setFournisseurs(nextFournisseurs);
    if (commandesChanged) {
      loadGlobal();
    }
  };

  useEffect(() => {
    loadGlobal();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleNavigate = (tab: NavTab, targetId?: number) => {
    if (tab === 'chantiers' && targetId) setSelectedChantierId(targetId);
    if (tab === 'archives' && targetId) setSelectedChantierId(targetId);
    if (tab === 'taches' && targetId) setSelectedTacheId(targetId);
    if (tab === 'dept-chantiers' && targetId) setSelectedDeptId(targetId);
    navigate(TAB_TO_PATH[tab]);
  };

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={(tab) => {
        if (tab === 'chantiers') setChantierEtatFilter('Tous');
        navigate(TAB_TO_PATH[tab]);
      }}
      onOpenSearch={() => setSearchOpen(true)}
      onOpenNewBon={() => setBonModal({ open: true, chantierId: null, editing: null })}
      onOpenNewTache={() => setQuickTacheOpen(true)}
      onSignOut={() => supabase.auth.signOut()}
      userEmail={userEmail}
      counts={counts}
    >
      <Routes>
        <Route
          path="/"
          element={
            <DashboardPage
              key={`dash-${refreshTick}`}
              config={config}
              chantiers={chantiers}
              etatsChantier={config.etatsChantier}
              onNavigate={handleNavigate}
              onFilterChantierEtat={(etat) => {
                setChantierEtatFilter(etat);
                navigate('/chantiers');
              }}
              onEditBon={(cmd) => setBonModal({ open: true, chantierId: cmd.chantier_id, editing: cmd })}
              onOpenNewTache={() => setQuickTacheOpen(true)}
              onOpenPlanningBureau={() => navigate('/planning?section=bureau')}
              onRefreshCounts={loadGlobal}
              onEquipeChange={handleEquipeChange}
              onFournisseursChange={handleFournisseursChange}
            />
          }
        />
        <Route
          path="/chantiers"
          element={
            <ChantiersPage
              key={`ch-actifs-${refreshTick}`}
              mode="actifs"
              config={config}
              allChantiers={chantiers}
              initialEtatFilter={chantierEtatFilter}
              initialSelectedId={selectedChantierId}
              onClearInitialSelected={() => setSelectedChantierId(null)}
              onOpenBonForChantier={(chantierId, editing) =>
                setBonModal({ open: true, chantierId, editing: editing || null })
              }
              onOpenTache={(tacheId) => handleNavigate('taches', tacheId)}
              onRefreshCounts={loadGlobal}
              onEquipeChange={handleEquipeChange}
              onFournisseursChange={handleFournisseursChange}
            />
          }
        />
        <Route
          path="/archives"
          element={
            <ChantiersPage
              key={`ch-archives-${refreshTick}`}
              mode="archives"
              config={config}
              allChantiers={chantiers}
              initialSelectedId={selectedChantierId}
              onClearInitialSelected={() => setSelectedChantierId(null)}
              onOpenBonForChantier={(chantierId, editing) =>
                setBonModal({ open: true, chantierId, editing: editing || null })
              }
              onOpenTache={(tacheId) => handleNavigate('taches', tacheId)}
              onRefreshCounts={loadGlobal}
              onEquipeChange={handleEquipeChange}
              onFournisseursChange={handleFournisseursChange}
            />
          }
        />
        <Route
          path="/commandes"
          element={
            <CommandesPage
              key={`cmd-${refreshTick}`}
              config={config}
              chantiers={chantiers}
              onOpenNewBon={() => setBonModal({ open: true, chantierId: null, editing: null })}
              onEditBon={(cmd) => setBonModal({ open: true, chantierId: cmd.chantier_id, editing: cmd })}
              onNavigate={handleNavigate}
              onRefreshCounts={loadGlobal}
              onFournisseursChange={handleFournisseursChange}
            />
          }
        />
        <Route
          path="/chronologie"
          element={
            <ChronologiePage
              key={`chrono-${refreshTick}`}
              config={config}
              onEditBon={(cmd) => setBonModal({ open: true, chantierId: cmd.chantier_id, editing: cmd })}
              onNavigateChantier={(chId) => handleNavigate('chantiers', chId)}
              onRefreshCounts={loadGlobal}
            />
          }
        />
        <Route
          path="/planning"
          element={
            <PlanningPage
              key={`plan-${refreshTick}`}
              config={config}
              chantiers={chantiers}
              onNavigateChantier={(chId) => handleNavigate('chantiers', chId)}
              onEquipeChange={handleEquipeChange}
            />
          }
        />
        <Route
          path="/taches"
          element={
            <TachesPage
              key={`task-${refreshTick}`}
              config={config}
              chantiers={chantiers}
              initialSelectedId={selectedTacheId}
              onClearInitialSelected={() => setSelectedTacheId(null)}
              onNavigateChantier={(chId) => handleNavigate('chantiers', chId)}
              onRefreshCounts={loadGlobal}
            />
          }
        />
        <Route
          path="/dessins"
          element={
            <DessinsPage
              chantiers={chantiers}
              onNavigateChantier={(chId) => handleNavigate('chantiers', chId)}
            />
          }
        />
        <Route
          path="/outils"
          element={
            <BoiteAOutilsPage
              chantiers={chantiers}
              onNavigateChantier={(chId) => handleNavigate('chantiers', chId)}
            />
          }
        />
        <Route
          path="/departement"
          element={
            <DeptChantiersPage
              config={config}
              chantiers={chantiers}
              initialSelectedId={selectedDeptId}
              onClearInitialSelected={() => setSelectedDeptId(null)}
              onNavigateChantier={(chId) => handleNavigate('chantiers', chId)}
              onRefreshCounts={loadGlobal}
            />
          }
        />
        <Route path="/departement/bpu" element={<DeptBpuPage />} />
        <Route path="/departement/referentiel" element={<DeptReferentielPage />} />
      </Routes>

      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onNavigate={handleNavigate}
      />

      <QuickTacheModal
        open={quickTacheOpen}
        onClose={() => setQuickTacheOpen(false)}
        config={config}
        chantiers={chantiers}
        onCreated={() => {
          setRefreshTick((t) => t + 1);
          loadGlobal();
        }}
      />

      <BonDeCommandeModal
        open={bonModal.open}
        onClose={() => setBonModal({ open: false, chantierId: null, editing: null })}
        chantiers={chantiers}
        fournisseurs={config.fournisseurs}
        initialChantierId={bonModal.chantierId}
        editingCommande={bonModal.editing}
        onSaved={() => {
          setRefreshTick((t) => t + 1);
          loadGlobal();
        }}
      />
    </Layout>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AuthGate>
        {(session) => (
          <HashRouter>
            <AppShell userEmail={session.user.email || 'Utilisateur connecté'} />
          </HashRouter>
        )}
      </AuthGate>
    </ToastProvider>
  );
}
