import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Baby,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileScan,
  Flame,
  KeyRound,
  Loader2,
  MessageSquareText,
  Save,
  Send,
  Sparkles,
  Upload,
  UserPlus,
} from 'lucide-react';
import { generateNextMemberId } from '@shared/stats';
import { normalizeVietnamese } from '@shared/taboo';
import type {
  AiDigitizedMember,
  AiNameSuggestion,
  AiStatus,
  ClanSettings,
  Member,
  UserRole,
} from '@shared/types';
import { api, getStoredGeminiKey, setStoredGeminiKey } from '@/api/client';
import { ModalDialog } from './ModalDialog';

export type AiTab = 'chat' | 'digitize' | 'compose' | 'names';

interface AiStudioModalProps {
  open: boolean;
  initialTab?: AiTab;
  initialMemberId?: string | null;
  members: Member[];
  settings: ClanSettings;
  role: UserRole;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
}

const SAMPLE_PAPER_TEXT = `Trích lục sổ gia phả nhánh Đời 7 (bổ sung năm 2026):
1. Nguyễn Minh Khang, con trai trưởng của ông Nguyễn Văn Hữu (Đời 6), sinh năm 2024 tại Hà Nội, hiện còn sống.
2. Cụ Nguyễn Văn Phú (tự Đức Phú), em út của cụ Nguyễn Văn Minh ở Đời 2, sinh 1874, mất 1948, ngày giỗ âm lịch 18/04, làm nghề dạy chữ Nho tại làng Phú Minh.`;

export const AiStudioModal: React.FC<AiStudioModalProps> = ({
  open,
  initialTab = 'chat',
  initialMemberId,
  members,
  settings,
  role,
  onClose,
  onRefresh,
  onToast,
}) => {
  const [tab, setTab] = useState<AiTab>(initialTab);
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState(getStoredGeminiKey());
  const [showKeyPanel, setShowKeyPanel] = useState(false);

  // Tab 1: Chat
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [interactionId, setInteractionId] = useState<string | undefined>(undefined);
  const [chatLoading, setChatLoading] = useState(false);

  // Tab 2: Digitize Paper Genealogy
  const [rawText, setRawText] = useState('');
  const [imagePreview, setImagePreview] = useState<string>('');
  const [imageMime, setImageMime] = useState<string>('image/jpeg');
  const [digitizeLoading, setDigitizeLoading] = useState(false);
  const [digitizeSummary, setDigitizeSummary] = useState('');
  const [digitizedMembers, setDigitizedMembers] = useState<AiDigitizedMember[]>([]);
  const [importingDigitized, setImportingDigitized] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);

  // Tab 3: Compose Prayer / Biography
  const [composeMemberId, setComposeMemberId] = useState('');
  const [composeMode, setComposeMode] = useState<'vankhan' | 'biography'>('vankhan');
  const [composeNotes, setComposeNotes] = useState('');
  const [composedText, setComposedText] = useState('');
  const [composeLoading, setComposeLoading] = useState(false);
  const [savingBio, setSavingBio] = useState(false);

  // Tab 4: Safe Name Suggestions
  const defaultSurname = useMemo(() => {
    const match = settings.clan_name.match(/HỌ\s+([^\s—-]+)$/i);
    return match ? match[1].charAt(0).toUpperCase() + match[1].slice(1).toLowerCase() : 'Nguyễn';
  }, [settings.clan_name]);
  const [surname, setSurname] = useState(defaultSurname);
  const [babyGender, setBabyGender] = useState<'male' | 'female'>('male');
  const [parentId, setParentId] = useState('');
  const [styleWish, setStyleWish] = useState('Trang nhã, trí tuệ, bình an, hiếu thảo');
  const [suggestions, setSuggestions] = useState<AiNameSuggestion[]>([]);
  const [namesLoading, setNamesLoading] = useState(false);

  const refreshAiStatus = async () => {
    try {
      const s = await api.aiStatus();
      setStatus(s);
    } catch {
      setStatus({
        configured: Boolean(getStoredGeminiKey()),
        source: getStoredGeminiKey() ? 'client_key' : 'none',
        model: 'gemini-4-hydrogen',
        mode: 'fullstack',
      });
    }
  };

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setSurname(defaultSurname);
    setApiKeyInput(getStoredGeminiKey());
    refreshAiStatus();
    if (initialMemberId && members.some((m) => m.id === initialMemberId)) {
      setComposeMemberId(initialMemberId);
    } else if (!composeMemberId && members.length > 0) {
      setComposeMemberId(members[0].id);
    }
  }, [open, initialTab, initialMemberId, members, defaultSurname]);

  const handleSaveKey = async () => {
    setStoredGeminiKey(apiKeyInput);
    await refreshAiStatus();
    setShowKeyPanel(false);
    onToast(
      apiKeyInput.trim()
        ? 'Đã lưu Gemini API Key cho phiên làm việc hiện tại!'
        : 'Đã xóa API Key khỏi phiên trình duyệt.',
      'success'
    );
  };

  // ---------- Tab 1: Ask AI ----------
  const handleSendQuestion = async (promptOverride?: string) => {
    const q = (promptOverride ?? question).trim();
    if (!q || chatLoading) return;
    setMessages((prev) => [...prev, { id: `${Date.now()}_u`, sender: 'user', text: q }]);
    if (!promptOverride) setQuestion('');
    setChatLoading(true);
    try {
      const res = await api.aiChat(q, interactionId);
      setInteractionId(res.interactionId);
      setMessages((prev) => [...prev, { id: `${Date.now()}_a`, sender: 'ai', text: res.answer }]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể kết nối Gemini AI.';
      setMessages((prev) => [...prev, { id: `${Date.now()}_e`, sender: 'ai', text: `⚠️ ${msg}` }]);
      if (msg.includes('GEMINI_API_KEY')) setShowKeyPanel(true);
    } finally {
      setChatLoading(false);
    }
  };

  // ---------- Tab 2: Digitize Paper Genealogy ----------
  const handlePickImage = (file: File | undefined) => {
    if (!file) return;
    setImageMime(file.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onload = () => setImagePreview(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleDigitize = async () => {
    if (!rawText.trim() && !imagePreview) {
      onToast('Vui lòng tải ảnh gia phả giấy hoặc nhập đoạn văn bản trước.', 'info');
      return;
    }
    setDigitizeLoading(true);
    try {
      const res = await api.aiDigitize({
        raw_text: rawText,
        image_base64: imagePreview || undefined,
        image_mime_type: imageMime,
      });
      setDigitizeSummary(res.summary);
      setDigitizedMembers(res.members);
      onToast(`Gemini AI đã trích xuất được ${res.members.length} thành viên!`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi khi số hóa.';
      onToast(msg, 'error');
      if (msg.includes('GEMINI_API_KEY')) setShowKeyPanel(true);
    } finally {
      setDigitizeLoading(false);
    }
  };

  const handleImportDigitized = async () => {
    if (digitizedMembers.length === 0) return;
    if (role !== 'admin') {
      onToast('Vui lòng đăng nhập quyền Quản trị viên (Admin) để nhập trực tiếp vào cây gia phả.', 'info');
      return;
    }
    setImportingDigitized(true);
    try {
      let runningMembers = [...members];
      let added = 0;
      for (const item of digitizedMembers) {
        const gen = Math.max(1, Number(item.generation) || 1);
        const nextId = generateNextMemberId(runningMembers, gen);
        let fatherId: string | null = null;
        if (item.father_name) {
          const normF = normalizeVietnamese(item.father_name);
          const foundF = runningMembers.find((m) => normalizeVietnamese(m.full_name).includes(normF));
          if (foundF) fatherId = foundF.id;
        }
        let spouseId: string | null = null;
        if (item.spouse_name) {
          const normS = normalizeVietnamese(item.spouse_name);
          const foundS = runningMembers.find((m) => normalizeVietnamese(m.full_name).includes(normS));
          if (foundS) spouseId = foundS.id;
        }
        const created = await api.createMember({
          id: nextId,
          full_name: item.full_name.toUpperCase(),
          taboo_name: item.taboo_name || '',
          gender: item.gender,
          member_type: item.member_type,
          generation: gen,
          branch_name: item.branch_name || 'Chi 1 (Trưởng)',
          child_order: item.child_order || 1,
          is_eldest: item.is_eldest ? 1 : 0,
          is_martyr: item.is_martyr ? 1 : 0,
          status: item.status,
          birth_date: item.birth_date || '',
          death_date: item.death_date || '',
          lunar_death_date: item.lunar_death_date || '',
          father_id: fatherId,
          spouse_id: spouseId,
          occupation: item.occupation || '',
          biography: item.biography || '',
          notes: item.notes || 'Số hóa tự động bằng Google Gemini AI',
        });
        runningMembers.push(created);
        added++;
      }
      await onRefresh();
      onToast(`Đã nhập thành công ${added} thành viên vào cây Gia Phả!`, 'success');
      setDigitizedMembers([]);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Lỗi khi nhập thành viên.', 'error');
    } finally {
      setImportingDigitized(false);
    }
  };

  // ---------- Tab 3: Compose Văn Khấn / Biography ----------
  const handleCompose = async () => {
    if (!composeMemberId) return;
    setComposeLoading(true);
    try {
      const res = await api.aiCompose(composeMemberId, composeMode, composeNotes);
      setComposedText(res.content);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể biên soạn.';
      onToast(msg, 'error');
      if (msg.includes('GEMINI_API_KEY')) setShowKeyPanel(true);
    } finally {
      setComposeLoading(false);
    }
  };

  const handleSaveComposedToBiography = async () => {
    if (!composeMemberId || !composedText.trim() || role !== 'admin') return;
    setSavingBio(true);
    try {
      await api.updateMember(composeMemberId, { biography: composedText.trim() });
      await onRefresh();
      onToast('Đã lưu đoạn tiểu sử vào hồ sơ thành viên!', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Lỗi lưu tiểu sử.', 'error');
    } finally {
      setSavingBio(false);
    }
  };

  // ---------- Tab 4: Suggest Safe Baby Names ----------
  const handleSuggestNames = async (e: React.FormEvent) => {
    e.preventDefault();
    setNamesLoading(true);
    try {
      const res = await api.aiSuggestNames({
        surname,
        gender: babyGender,
        style_wish: styleWish,
        parent_id: parentId || null,
      });
      setSuggestions(res.suggestions);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể gợi ý tên.';
      onToast(msg, 'error');
      if (msg.includes('GEMINI_API_KEY')) setShowKeyPanel(true);
    } finally {
      setNamesLoading(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      variant="crimson"
      title="Trợ Lý AI Gia Phả — Google AI Studio (Gemini)"
      subtitle="Hỏi đáp dòng tộc · Số hóa ảnh/chữ gia phả giấy · Soạn văn khấn & tiểu sử · Gợi ý tên không phạm húy"
      icon={<Sparkles className="h-5 w-5" />}
      maxWidthClass="w-[min(96vw,880px)]"
    >
      <div className="space-y-4">
        {/* Top Gemini Connection Status Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DFCEB2] bg-[#FAF4E8] px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#7A1116] px-2.5 py-0.5 text-[11px] font-bold text-[#FDE68A]">
              <Sparkles className="h-3 w-3" /> {status?.model || 'gemini-4-hydrogen'}
            </span>
            {status?.configured ? (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                {status.source === 'server_env'
                  ? 'Đã kết nối tự động qua GEMINI_API_KEY (AI Studio / Server)'
                  : 'Đang dùng API Key phiên trình duyệt'}
              </span>
            ) : (
              <span className="font-semibold text-amber-900">
                Chưa gắn GEMINI_API_KEY — Nhấn nút bên phải để dán khóa miễn phí từ Google AI Studio
              </span>
            )}
          </div>

          {status?.source !== 'server_env' && (
            <button
              type="button"
              onClick={() => setShowKeyPanel((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF37] bg-white px-2.5 py-1 text-[11px] font-bold text-[#7A1116] hover:bg-[#FFF8EB]"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>{status?.configured ? 'Đổi API Key' : 'Gắn Gemini API Key'}</span>
            </button>
          )}
        </div>

        {/* Collapsible Session API Key Setup Panel (never hardcoded or stored permanently) */}
        {showKeyPanel && (
          <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50/80 p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-amber-950">
                Nhập Google AI Studio API Key (chỉ lưu tạm trong phiên tab này)
              </p>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-bold text-[#8B1A1F] hover:underline"
              >
                Lấy API Key miễn phí tại aistudio.google.com <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder="Dán AIzaSy... tại đây"
                className="gp-input flex-1 text-xs"
              />
              <button
                type="button"
                onClick={handleSaveKey}
                className="rounded-lg bg-[#8B1A1F] px-4 py-1.5 text-xs font-bold text-[#FDE68A] hover:bg-[#A61C24]"
              >
                Lưu khóa
              </button>
            </div>
            <p className="text-[11px] text-amber-900/80">
              Mẹo: Khi deploy lên <strong>Google AI Studio Build</strong> hoặc <strong>Cloud Run</strong>, hệ thống sẽ tự đọc biến môi trường <code className="font-mono font-bold">GEMINI_API_KEY</code> ở backend mà không cần nhập tay.
            </p>
          </div>
        )}

        {/* 4 Feature Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-[#E5D8C2] pb-2.5">
          <AiTabBtn
            active={tab === 'chat'}
            onClick={() => setTab('chat')}
            icon={<MessageSquareText className="h-3.5 w-3.5" />}
            label="Hỏi đáp Gia phả"
          />
          <AiTabBtn
            active={tab === 'digitize'}
            onClick={() => setTab('digitize')}
            icon={<FileScan className="h-3.5 w-3.5" />}
            label="Số hóa Gia phả giấy"
          />
          <AiTabBtn
            active={tab === 'compose'}
            onClick={() => setTab('compose')}
            icon={<Flame className="h-3.5 w-3.5" />}
            label="Văn khấn & Tiểu sử"
          />
          <AiTabBtn
            active={tab === 'names'}
            onClick={() => setTab('names')}
            icon={<Baby className="h-3.5 w-3.5" />}
            label="Gợi ý Tên không phạm húy"
          />
        </div>

        {/* ==================== TAB 1: CONVERSATIONAL Q&A ==================== */}
        {tab === 'chat' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {[
                'Tóm tắt lịch sử và các chi nhánh của dòng họ',
                'Sắp tới có những ngày giỗ nào cần chuẩn bị?',
                'Kể tên và công lao các Liệt sỹ trong dòng họ',
                'Liệt kê nhánh Đích tôn từ Cụ Tổ đến Đời 7',
              ].map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleSendQuestion(q)}
                  className="rounded-full border border-[#DFCEB2] bg-[#FFF8EB] px-2.5 py-1 font-semibold text-[#7A1116] hover:bg-[#FDECC8]"
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="styled-scroll h-72 space-y-2.5 overflow-y-auto rounded-xl border border-[#E5D8C2] bg-white p-3.5">
              {messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center text-xs text-[#7A6355]">
                  <Sparkles className="mb-2 h-8 w-8 text-[#D4AF37]" />
                  <p className="font-serif-vn text-sm font-bold text-[#7A1116]">
                    Xin chào! Tôi là Trợ lý AI Gia Phả {settings.clan_name}
                  </p>
                  <p className="mt-1 max-w-md">
                    Tôi đã nắm rõ toàn bộ {members.length} thành viên, lịch giỗ âm lịch và phả hệ của dòng họ. Hãy chọn một câu hỏi gợi ý hoặc đặt câu hỏi bất kỳ!
                  </p>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        m.sender === 'user'
                          ? 'bg-[#8B1A1F] text-[#FFF8E7]'
                          : 'border border-[#E5D8C2] bg-[#FAF6EE] text-[#2C1810]'
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                ))
              )}
              {chatLoading && (
                <div className="inline-flex items-center gap-2 rounded-xl bg-[#FAF6EE] px-3 py-2 text-xs text-[#7A1116]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Gemini đang tra cứu sổ gia phả...
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendQuestion();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                    e.preventDefault();
                    handleSendQuestion();
                  }
                }}
                placeholder="Hỏi về ngày giỗ, đời thứ, chi nhánh, tiểu sử các cụ..."
                className="gp-input flex-1 text-xs"
              />
              <button
                type="submit"
                disabled={chatLoading || !question.trim()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#8B1A1F] px-4 py-2 text-xs font-bold text-[#FDE68A] hover:bg-[#A61C24] disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" /> Gửi
              </button>
            </form>
          </div>
        )}

        {/* ==================== TAB 2: DIGITIZE PAPER GENEALOGY ==================== */}
        {tab === 'digitize' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {/* Image Upload */}
              <div className="space-y-2 rounded-xl border border-[#DFCEB2] bg-white p-3.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-[#7A1116]">1. Ảnh chụp trang gia phả giấy (tùy chọn)</p>
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF37] bg-[#FFF8EB] px-2.5 py-1 text-[11px] font-bold text-[#7A1116] hover:bg-[#FDECC8]"
                  >
                    <Upload className="h-3 w-3" /> Chọn ảnh
                  </button>
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      handlePickImage(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </div>
                {imagePreview ? (
                  <div className="relative">
                    <img
                      src={imagePreview}
                      alt="Ảnh trang gia phả giấy"
                      className="max-h-36 w-full rounded-lg border border-[#DFCEB2] object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => setImagePreview('')}
                      className="mt-1 text-[11px] font-semibold text-red-700 hover:underline"
                    >
                      Gỡ ảnh
                    </button>
                  </div>
                ) : (
                  <p className="rounded-lg border border-dashed border-[#DFCEB2] bg-[#FAF6EE] p-5 text-center text-[11px] text-[#7A6355]">
                    Chụp ảnh sổ gia phả viết tay hoặc in giấy — Gemini 4 Hydrogen sẽ đọc chữ và trích xuất bảng dữ liệu có cấu trúc.
                  </p>
                )}
              </div>

              {/* Text Paste */}
              <div className="space-y-2 rounded-xl border border-[#DFCEB2] bg-white p-3.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-[#7A1116]">2. Hoặc dán ghi chép gia phả</p>
                  <button
                    type="button"
                    onClick={() => setRawText(SAMPLE_PAPER_TEXT)}
                    className="text-[11px] font-bold text-[#8B1A1F] hover:underline"
                  >
                    Điền đoạn mẫu
                  </button>
                </div>
                <textarea
                  rows={5}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="Dán đoạn ghi chép gia phả bằng tiếng Việt tự nhiên (VD: Cụ Nguyễn Văn A, đời 3, sinh 1905, mất 1980, giỗ 14/07 âm lịch...)"
                  className="gp-input text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={digitizeLoading}
                onClick={handleDigitize}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B1A1F] px-5 py-2 text-xs font-bold text-[#FDE68A] hover:bg-[#A61C24] disabled:opacity-60"
              >
                {digitizeLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileScan className="h-4 w-4" />
                )}
                <span>{digitizeLoading ? 'Gemini đang phân tích...' : 'Trích xuất thành viên bằng AI'}</span>
              </button>
            </div>

            {/* Extracted Members Preview */}
            {digitizedMembers.length > 0 && (
              <div className="space-y-2.5 rounded-xl border-2 border-emerald-300 bg-emerald-50/40 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-emerald-900">
                      Đã trích xuất {digitizedMembers.length} thành viên
                    </p>
                    <p className="text-[11px] text-emerald-800">{digitizeSummary}</p>
                  </div>
                  <button
                    type="button"
                    disabled={importingDigitized}
                    onClick={handleImportDigitized}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>
                      {importingDigitized
                        ? 'Đang nhập...'
                        : role === 'admin'
                        ? 'Nhập tất cả vào Cây Gia Phả'
                        : 'Cần quyền Admin để nhập'}
                    </span>
                  </button>
                </div>

                <div className="gp-table-region max-h-56">
                  <table className="gp-table text-xs">
                    <thead>
                      <tr>
                        <th>Họ và tên</th>
                        <th>Đời</th>
                        <th>Phân loại</th>
                        <th>Sinh – Mất / Giỗ ÂL</th>
                        <th>Bố / Phối ngẫu</th>
                      </tr>
                    </thead>
                    <tbody>
                      {digitizedMembers.map((m, i) => (
                        <tr key={i}>
                          <td className="font-bold text-[#7A1116]">
                            {m.full_name}
                            {m.taboo_name ? <span className="block text-[10px] font-normal italic">Húy: {m.taboo_name}</span> : null}
                          </td>
                          <td>Đời {m.generation}</td>
                          <td>{m.member_type}</td>
                          <td>
                            {m.birth_date || '?'} – {m.death_date || (m.status === 'alive' ? 'Còn sống' : 'Khuất')}
                            {m.lunar_death_date ? ` (${m.lunar_death_date} ÂL)` : ''}
                          </td>
                          <td>{[m.father_name && `Bố: ${m.father_name}`, m.spouse_name && `PN: ${m.spouse_name}`].filter(Boolean).join(' · ') || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 3: VĂN KHẤN & BIOGRAPHY ==================== */}
        {tab === 'compose' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#DFCEB2] bg-white p-3.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#7A1116]">Chọn thành viên</label>
                <select
                  value={composeMemberId}
                  onChange={(e) => setComposeMemberId(e.target.value)}
                  className="gp-input text-xs font-semibold"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name} (Đời {m.generation}
                      {m.lunar_death_date ? ` · Giỗ ${m.lunar_death_date}` : ''})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#7A1116]">Thể loại văn bản</label>
                <select
                  value={composeMode}
                  onChange={(e) => setComposeMode(e.target.value as 'vankhan' | 'biography')}
                  className="gp-input text-xs font-semibold"
                >
                  <option value="vankhan">Bài Văn Khấn Ngày Giỗ cổ truyền</option>
                  <option value="biography">Biên tập Ký ức &amp; Tiểu sử gia phả</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#7A1116]">Ghi chú thêm (tùy chọn)</label>
                <input
                  type="text"
                  value={composeNotes}
                  onChange={(e) => setComposeNotes(e.target.value)}
                  placeholder="VD: Tổ chức giỗ tại Từ đường, nhấn mạnh công đức..."
                  className="gp-input text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={composeLoading}
                onClick={handleCompose}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B1A1F] px-5 py-2 text-xs font-bold text-[#FDE68A] hover:bg-[#A61C24] disabled:opacity-60"
              >
                {composeLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                <span>{composeLoading ? 'Đang biên soạn...' : 'Soạn ngay bằng Gemini AI'}</span>
              </button>
            </div>

            {composedText && (
              <div className="space-y-2.5 rounded-2xl border-2 border-[#D4AF37]/70 bg-[#FFFDF7] p-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE4D2] pb-2">
                  <p className="font-serif-vn text-sm font-extrabold text-[#7A1116]">
                    {composeMode === 'vankhan' ? '🕯️ Bài Văn Khấn Ngày Giỗ' : '📜 Bản Thảo Ký Ức & Tiểu Sử'}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(composedText);
                        onToast('Đã sao chép văn bản vào khay nhớ tạm!', 'success');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DFCEB2] bg-white px-2.5 py-1 text-[11px] font-bold text-[#5C4435] hover:bg-[#FAF1E2]"
                    >
                      <Copy className="h-3 w-3" /> Sao chép
                    </button>
                    {composeMode === 'biography' && role === 'admin' && (
                      <button
                        type="button"
                        disabled={savingBio}
                        onClick={handleSaveComposedToBiography}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1 text-[11px] font-bold text-white hover:bg-emerald-800"
                      >
                        <Save className="h-3 w-3" /> {savingBio ? 'Đang lưu...' : 'Lưu vào Tiểu sử'}
                      </button>
                    )}
                  </div>
                </div>
                <div className="styled-scroll max-h-72 overflow-y-auto whitespace-pre-wrap font-serif-vn text-xs leading-relaxed text-[#2C1810]">
                  {composedText}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 4: AI BABY NAME SUGGESTIONS + TABOO CHECK ==================== */}
        {tab === 'names' && (
          <div className="space-y-4">
            <form onSubmit={handleSuggestNames} className="grid grid-cols-1 gap-3 rounded-xl border border-[#DFCEB2] bg-white p-3.5 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#7A1116]">Họ của bé</label>
                <input
                  type="text"
                  required
                  value={surname}
                  onChange={(e) => setSurname(e.target.value)}
                  className="gp-input text-xs font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#7A1116]">Giới tính</label>
                <select
                  value={babyGender}
                  onChange={(e) => setBabyGender(e.target.value as 'male' | 'female')}
                  className="gp-input text-xs"
                >
                  <option value="male">Bé trai</option>
                  <option value="female">Bé gái</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#7A1116]">Con của (tùy chọn)</label>
                <select
                  value={parentId}
                  onChange={(e) => setParentId(e.target.value)}
                  className="gp-input text-xs"
                >
                  <option value="">-- Xét toàn họ --</option>
                  {members
                    .filter((m) => m.generation >= 5)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name} (Đ{m.generation})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#7A1116]">Ý nghĩa mong muốn</label>
                <input
                  type="text"
                  value={styleWish}
                  onChange={(e) => setStyleWish(e.target.value)}
                  className="gp-input text-xs"
                />
              </div>
              <div className="flex justify-end sm:col-span-4">
                <button
                  type="submit"
                  disabled={namesLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B1A1F] px-5 py-2 text-xs font-bold text-[#FDE68A] hover:bg-[#A61C24] disabled:opacity-60"
                >
                  {namesLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  <span>{namesLoading ? 'Đang chọn tên & đối chiếu phạm húy...' : 'Gợi ý 6 tên đẹp không phạm húy'}</span>
                </button>
              </div>
            </form>

            {suggestions.length > 0 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {suggestions.map((s, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-[#DFCEB2] bg-white p-3.5 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-serif-vn text-sm font-extrabold text-[#7A1116]">
                          {s.full_name}
                        </h3>
                        <span className="inline-block rounded bg-[#FAF1E2] px-1.5 py-0.5 text-[10px] font-semibold text-[#7A5438]">
                          {s.style}
                        </span>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          s.taboo_status === 'safe'
                            ? 'bg-emerald-100 text-emerald-800'
                            : s.taboo_status === 'warning'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {s.taboo_status === 'safe'
                          ? '✓ 0% Phạm húy'
                          : s.taboo_status === 'warning'
                          ? '⚠ Cân nhắc'
                          : '✕ Trùng húy'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#3D2418]">{s.meaning}</p>
                    <p className="mt-1 text-[10.5px] text-[#7A6355]">{s.taboo_summary}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </ModalDialog>
  );
};

const AiTabBtn: React.FC<{
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}> = ({ active, onClick, icon, label }) => (
  <button
    type="button"
    onClick={onClick}
    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
      active
        ? 'bg-[#8B1A1F] text-[#FDE68A] shadow-xs'
        : 'border border-[#DFCEB2] bg-white text-[#5C4435] hover:bg-[#FAF1E2]'
    }`}
  >
    {icon}
    <span>{label}</span>
  </button>
);
