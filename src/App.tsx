import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Info, XCircle } from 'lucide-react';
import type { BootstrapPayload, Member, ProposalAction, UserRole } from '@shared/types';
import { api, isUsingStaticDemoMode, subscribeRealtime } from '@/api/client';
import { AdminModal, type AdminEditorPreset, type AdminTab } from '@/components/AdminModal';
import { AiStudioModal, type AiTab } from '@/components/AiStudioModal';
import { AuthModal } from '@/components/AuthModal';
import { FamilyTreeCanvas, type FamilyTreeCanvasHandle } from '@/components/FamilyTreeCanvas';
import { HeaderBar } from '@/components/HeaderBar';
import { KinshipModal } from '@/components/KinshipModal';
import { MemberDetailDrawer } from '@/components/MemberDetailDrawer';
import { MemorialCalendarModal } from '@/components/MemorialCalendarModal';
import { MemorialTicker } from '@/components/MemorialTicker';
import { PrintableDirectory } from '@/components/PrintableDirectory';
import { PrintExportModal } from '@/components/PrintExportModal';
import { ProposalModal } from '@/components/ProposalModal';
import { StatsModal } from '@/components/StatsModal';
import { TabooNameModal } from '@/components/TabooNameModal';
import type { TreeFilterOptions } from '@/utils/treeLayout';

type ActiveModal =
  | null
  | 'auth'
  | 'ai'
  | 'kinship'
  | 'taboo'
  | 'memorials'
  | 'stats'
  | 'print'
  | 'proposal'
  | 'admin';

interface ToastItem {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

export function App() {
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole>('guest');
  const [isRealtimeConnected, setIsRealtimeConnected] = useState(false);
  const [onlineCount, setOnlineCount] = useState(1);

  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [highlightedMemberId, setHighlightedMemberId] = useState<string | null>(null);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());

  const [filters, setFilters] = useState<TreeFilterOptions>({
    showXuatDinh: true,
    showSpouses: true,
    showDaughters: true,
    minGen: 1,
    maxGen: 12,
    branchFilter: 'ALL',
    statusFilter: 'all',
  });

  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [aiTab, setAiTab] = useState<AiTab>('chat');
  const [aiMemberId, setAiMemberId] = useState<string | null>(null);
  const [kinshipInitialA, setKinshipInitialA] = useState<string | null>(null);
  const [proposalConfig, setProposalConfig] = useState<{
    action: ProposalAction;
    target: Member | null;
  }>({ action: 'update_member', target: null });
  const [adminTab, setAdminTab] = useState<AdminTab>('fifo');
  const [adminPreset, setAdminPreset] = useState<AdminEditorPreset | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const treeRef = useRef<FamilyTreeCanvasHandle>(null);

  const pushToast = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const fetchBootstrap = useCallback(async () => {
    try {
      const payload = await api.bootstrap();
      setData(payload);
      setRole(payload.role);
      setOnlineCount(payload.onlineCount);
      setLoadError(null);
      document.title = `${payload.settings.clan_name} — Gia Phả Trực Tuyến`;
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Không thể kết nối máy chủ Gia Phả.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBootstrap();
  }, [fetchBootstrap]);

  // Real-time SSE live sync across all connected devices/tabs
  useEffect(() => {
    const unsubscribe = subscribeRealtime(
      (evt) => {
        if (evt.onlineCount !== undefined) {
          setOnlineCount(Math.max(1, evt.onlineCount));
        }
        if (
          evt.type === 'members_updated' ||
          evt.type === 'proposals_updated' ||
          evt.type === 'settings_updated' ||
          evt.type === 'photo_updated'
        ) {
          fetchBootstrap();
          if (evt.message) {
            pushToast(`Đồng bộ Real-time: ${evt.message}`, 'info');
          }
        }
      },
      (connected) => setIsRealtimeConnected(connected)
    );
    return unsubscribe;
  }, [fetchBootstrap, pushToast]);

  const selectedMember = useMemo(() => {
    if (!data || !selectedMemberId) return null;
    return data.members.find((m) => m.id === selectedMemberId) ?? null;
  }, [data, selectedMemberId]);

  const handleToggleCollapse = useCallback((unitId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(unitId)) next.delete(unitId);
      else next.add(unitId);
      return next;
    });
  }, []);

  const handleExpandAll = useCallback(() => {
    setCollapsedIds(new Set());
  }, []);

  const handleCollapseAll = useCallback(() => {
    if (!data) return;
    // Collapse generation 3 and deeper so the first 3 generations remain clearly readable
    const toCollapse = new Set<string>();
    for (const m of data.members) {
      if (m.generation >= 3) toCollapse.add(m.id);
    }
    setCollapsedIds(toCollapse);
  }, [data]);

  const handleJumpToMember = useCallback(
    (memberId: string) => {
      if (!data) return;
      const byId = new Map(data.members.map((m) => [m.id, m]));
      const target = byId.get(memberId);
      if (!target) return;

      // Ensure ancestors are expanded so the target node is visible on the tree
      setCollapsedIds((prev) => {
        const next = new Set(prev);
        let curr: Member | undefined = target;
        const visited = new Set<string>();
        while (curr && !visited.has(curr.id)) {
          visited.add(curr.id);
          next.delete(curr.id);
          if (curr.spouse_id) next.delete(curr.spouse_id);
          const parentId: string | null = curr.father_id || curr.mother_id || curr.spouse_id;
          curr = parentId ? byId.get(parentId) : undefined;
        }
        return next;
      });

      // Also ensure visibility filters won't hide the jumped member
      setFilters((prev) => ({
        ...prev,
        showXuatDinh: target.member_type === 'xuat_dinh' ? true : prev.showXuatDinh,
        showDaughters: target.member_type === 'con_gai' ? true : prev.showDaughters,
        showSpouses:
          target.member_type === 'vo_dau' || target.member_type === 'chong_re' ? true : prev.showSpouses,
        minGen: Math.min(prev.minGen, target.generation),
        maxGen: Math.max(prev.maxGen, target.generation),
        branchFilter: 'ALL',
        statusFilter: 'all',
      }));

      setSelectedMemberId(memberId);
      setHighlightedMemberId(memberId);
      setTimeout(() => {
        treeRef.current?.focusOnMember(memberId);
      }, 60);
      setTimeout(() => {
        setHighlightedMemberId((curr) => (curr === memberId ? null : curr));
      }, 3200);
    },
    [data]
  );

  if (loading) {
    return (
      <div className="parchment-canvas flex h-dvh flex-col items-center justify-center p-6 text-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#D4AF37] border-t-[#7A1116]" />
        <p className="mt-3 font-serif-vn text-base font-bold text-[#7A1116]">
          Đang mở cuốn Gia Phả Dòng Tộc...
        </p>
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div className="parchment-canvas flex h-dvh flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md rounded-2xl border-2 border-[#B91C1C]/40 bg-white p-6 shadow-xl">
          <h1 className="font-serif-vn text-lg font-extrabold text-[#7A1116]">
            Chưa kết nối được máy chủ dữ liệu
          </h1>
          <p className="mt-2 text-xs text-[#5C4435]">{loadError}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              fetchBootstrap();
            }}
            className="mt-4 rounded-lg bg-[#8B1A1F] px-5 py-2 text-xs font-bold text-[#FDE68A] hover:bg-[#A61C24]"
          >
            Thử kết nối lại
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="no-print flex h-dvh w-screen flex-col overflow-hidden">
        {/* 1. Ceremonial Crimson Header & Filter Toolbar */}
        <HeaderBar
          settings={data.settings}
          stats={data.stats}
          members={data.members}
          role={role}
          isRealtimeConnected={isRealtimeConnected}
          onlineCount={onlineCount}
          pendingProposalsCount={data.pendingProposalsCount}
          filters={filters}
          onChangeFilters={setFilters}
          onExpandAll={handleExpandAll}
          onCollapseAll={handleCollapseAll}
          onJumpToMember={handleJumpToMember}
          onOpenModal={(modal) => {
            if (modal === 'ai') {
              setAiTab('chat');
              setAiMemberId(selectedMember?.id ?? null);
            }
            if (modal === 'proposal') {
              setProposalConfig({
                action: 'update_member',
                target: selectedMember ?? data.members[0] ?? null,
              });
            }
            if (modal === 'admin') {
              setAdminTab('fifo');
              setAdminPreset(null);
            }
            setActiveModal(modal);
          }}
          isStaticDemo={isUsingStaticDemoMode()}
        />

        {/* 2. Upcoming Lunar Memorial Reminder Bar */}
        <MemorialTicker
          memorials={data.memorials}
          onSelectMember={handleJumpToMember}
          onOpenCalendar={() => setActiveModal('memorials')}
        />

        {/* 3. Interactive Pan & Zoom Orthogonal Family Tree Canvas */}
        <main className="relative flex flex-1 overflow-hidden">
          <FamilyTreeCanvas
            ref={treeRef}
            settings={data.settings}
            members={data.members}
            filters={filters}
            collapsedIds={collapsedIds}
            selectedMemberId={selectedMemberId}
            highlightedMemberId={highlightedMemberId}
            onToggleCollapse={handleToggleCollapse}
            onSelectMember={(id) => setSelectedMemberId(id)}
          />
        </main>
      </div>

      {/* 4. Right Slide-Over Member Detail Drawer */}
      <MemberDetailDrawer
        member={selectedMember}
        members={data.members}
        photos={selectedMember ? data.photos[selectedMember.id] ?? [] : []}
        role={role}
        onClose={() => setSelectedMemberId(null)}
        onSelectMember={(id) => handleJumpToMember(id)}
        onOpenKinshipWith={(id) => {
          setSelectedMemberId(null);
          setKinshipInitialA(id);
          setActiveModal('kinship');
        }}
        onOpenAiComposeFor={(id) => {
          setSelectedMemberId(null);
          setAiTab('compose');
          setAiMemberId(id);
          setActiveModal('ai');
        }}
        onOpenProposal={(action, target) => {
          setSelectedMemberId(null);
          setProposalConfig({ action, target });
          setActiveModal('proposal');
        }}
        onAdminEdit={(m) => {
          setSelectedMemberId(null);
          setAdminTab('editor');
          setAdminPreset({ mode: 'edit', member: m });
          setActiveModal('admin');
        }}
        onAdminAddChild={(m) => {
          setSelectedMemberId(null);
          setAdminTab('editor');
          setAdminPreset({ mode: 'add_child', member: m });
          setActiveModal('admin');
        }}
        onAdminAddSpouse={(m) => {
          setSelectedMemberId(null);
          setAdminTab('editor');
          setAdminPreset({ mode: 'add_spouse', member: m });
          setActiveModal('admin');
        }}
        onRefresh={fetchBootstrap}
        onToast={pushToast}
        onRequireLogin={() => {
          setSelectedMemberId(null);
          setActiveModal('auth');
        }}
      />

      {/* 5. All Feature Modals (Native <dialog>) */}
      <AuthModal
        open={activeModal === 'auth'}
        role={role}
        onClose={() => setActiveModal(null)}
        onRoleChanged={(nextRole) => {
          setRole(nextRole);
          fetchBootstrap();
        }}
        onToast={pushToast}
      />

      <AiStudioModal
        open={activeModal === 'ai'}
        initialTab={aiTab}
        initialMemberId={aiMemberId}
        members={data.members}
        settings={data.settings}
        role={role}
        onClose={() => setActiveModal(null)}
        onRefresh={fetchBootstrap}
        onToast={pushToast}
      />

      <KinshipModal
        open={activeModal === 'kinship'}
        members={data.members}
        initialMemberAId={kinshipInitialA}
        onClose={() => setActiveModal(null)}
        onJumpToMember={handleJumpToMember}
      />

      <TabooNameModal
        open={activeModal === 'taboo'}
        members={data.members}
        onClose={() => setActiveModal(null)}
        onJumpToMember={handleJumpToMember}
      />

      <MemorialCalendarModal
        open={activeModal === 'memorials'}
        clanName={data.settings.clan_name}
        memorials={data.memorials}
        onClose={() => setActiveModal(null)}
        onJumpToMember={handleJumpToMember}
      />

      <StatsModal
        open={activeModal === 'stats'}
        clanName={data.settings.clan_name}
        stats={data.stats}
        onClose={() => setActiveModal(null)}
        onJumpToMember={handleJumpToMember}
      />

      <ProposalModal
        open={activeModal === 'proposal'}
        role={role}
        members={data.members}
        initialAction={proposalConfig.action}
        initialTarget={proposalConfig.target}
        onClose={() => setActiveModal(null)}
        onOpenAuth={() => setActiveModal('auth')}
        onSubmitted={fetchBootstrap}
        onToast={pushToast}
      />

      <AdminModal
        open={activeModal === 'admin' && role === 'admin'}
        initialTab={adminTab}
        editorPreset={adminPreset}
        members={data.members}
        settings={data.settings}
        onClose={() => setActiveModal(null)}
        onRefresh={fetchBootstrap}
        onToast={pushToast}
      />

      <PrintExportModal
        open={activeModal === 'print'}
        settings={data.settings}
        stats={data.stats}
        getTreeElement={() => treeRef.current?.getExportElement() ?? null}
        onExpandAllBeforeExport={handleExpandAll}
        onClose={() => setActiveModal(null)}
        onToast={pushToast}
      />

      {/* 6. Formal Printable A4 Directory Document */}
      <PrintableDirectory
        settings={data.settings}
        stats={data.stats}
        members={data.members}
        memorials={data.memorials}
      />

      {/* 7. Live Toast Notifications */}
      <div
        aria-live="polite"
        className="no-print pointer-events-none fixed right-4 bottom-16 z-50 flex max-w-sm flex-col gap-2"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold shadow-xl backdrop-blur-sm ${
              t.tone === 'success'
                ? 'border-emerald-400/70 bg-emerald-950/92 text-emerald-100'
                : t.tone === 'error'
                ? 'border-red-400/70 bg-red-950/92 text-red-100'
                : 'border-[#D4AF37]/70 bg-[#3B080B]/92 text-[#FDECC8]'
            }`}
          >
            {t.tone === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : t.tone === 'error' ? (
              <XCircle className="h-4 w-4 shrink-0 text-red-400" />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-[#FDE68A]" />
            )}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </>
  );
}

export default App;
