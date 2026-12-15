import type {
  AiDigitizedMember,
  AiNameSuggestion,
  AiStatus,
  BootstrapPayload,
  ClanSettings,
  Member,
  MemberPhoto,
  Proposal,
  ProposalAction,
  RealtimeEvent,
  UserRole,
} from '@shared/types';
import { localDemoAdapter } from './localDemoAdapter';

const TOKEN_STORAGE_KEY = 'giapha_auth_token_v1';
const GEMINI_KEY_STORAGE = 'giapha_user_gemini_key_v1';

let useStaticDemoFallback = false;

export function isUsingStaticDemoMode(): boolean {
  return useStaticDemoFallback;
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getStoredGeminiKey(): string {
  try {
    return sessionStorage.getItem(GEMINI_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function setStoredGeminiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (trimmed) sessionStorage.setItem(GEMINI_KEY_STORAGE, trimmed);
    else sessionStorage.removeItem(GEMINI_KEY_STORAGE);
  } catch {
    // ignore storage errors
  }
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const geminiKey = getStoredGeminiKey();
  const headers = new Headers(options.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (geminiKey && url.startsWith('/api/ai')) {
    headers.set('X-Gemini-Api-Key', geminiKey);
  }
  if (!(options.body instanceof FormData) && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    let msg = `Lỗi máy chủ (${res.status})`;
    if (contentType.includes('application/json')) {
      try {
        const errData = (await res.json()) as { error?: string };
        if (errData.error) msg = errData.error;
      } catch {
        // keep default message
      }
    }
    throw new Error(msg);
  }
  if (!contentType.includes('application/json')) {
    throw new Error('BACKEND_UNAVAILABLE');
  }
  return (await res.json()) as T;
}

export const api = {
  bootstrap: async (): Promise<BootstrapPayload> => {
    if (useStaticDemoFallback) {
      return localDemoAdapter.bootstrap();
    }
    try {
      return await apiFetch<BootstrapPayload>('/api/bootstrap');
    } catch {
      // Gracefully activate Zero-Backend Demo mode (e.g. static web deploy / AI Studio frontend preview)
      useStaticDemoFallback = true;
      return localDemoAdapter.bootstrap();
    }
  },

  login: async (password: string) => {
    if (useStaticDemoFallback) return localDemoAdapter.login(password);
    const res = await apiFetch<{ role: UserRole; token: string; message: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    setStoredToken(res.token);
    return res;
  },

  logout: async () => {
    setStoredToken(null);
    if (useStaticDemoFallback) return localDemoAdapter.logout();
    return apiFetch<{ role: UserRole }>('/api/auth/logout', { method: 'POST' });
  },

  createMember: (data: Partial<Member>) =>
    useStaticDemoFallback
      ? localDemoAdapter.createMember(data)
      : apiFetch<Member>('/api/members', { method: 'POST', body: JSON.stringify(data) }),

  updateMember: (id: string, data: Partial<Member>) =>
    useStaticDemoFallback
      ? localDemoAdapter.updateMember(id, data)
      : apiFetch<Member>(`/api/members/${encodeURIComponent(id)}`, {
          method: 'PUT',
          body: JSON.stringify(data),
        }),

  deleteMember: (id: string) =>
    useStaticDemoFallback
      ? localDemoAdapter.deleteMember(id)
      : apiFetch<{ deleted: string }>(`/api/members/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  verifyMember: (id: string, verifiedBy?: string) =>
    useStaticDemoFallback
      ? localDemoAdapter.verifyMember(id)
      : apiFetch<Member>(`/api/members/${encodeURIComponent(id)}/verify`, {
          method: 'POST',
          body: JSON.stringify({ verified_by: verifiedBy }),
        }),

  linkMember: (
    id: string,
    links: { father_id: string | null; mother_id: string | null; spouse_id: string | null }
  ) =>
    useStaticDemoFallback
      ? localDemoAdapter.linkMember(id, links)
      : apiFetch<{ ok: boolean; id: string; newGeneration: number }>(
          `/api/members/${encodeURIComponent(id)}/link`,
          {
            method: 'POST',
            body: JSON.stringify(links),
          }
        ),

  uploadPhoto: (memberId: string, file: File, options: { is_avatar?: boolean; caption?: string } = {}) => {
    if (useStaticDemoFallback) return localDemoAdapter.uploadPhoto(memberId, file, options);
    const fd = new FormData();
    fd.append('photo', file);
    if (options.is_avatar) fd.append('is_avatar', '1');
    if (options.caption) fd.append('caption', options.caption);
    return apiFetch<MemberPhoto>(`/api/members/${encodeURIComponent(memberId)}/photos`, {
      method: 'POST',
      body: fd,
    });
  },

  deletePhoto: (photoId: number) =>
    useStaticDemoFallback
      ? localDemoAdapter.deletePhoto(photoId)
      : apiFetch<{ deleted: number }>(`/api/photos/${photoId}`, { method: 'DELETE' }),

  listProposals: () =>
    useStaticDemoFallback
      ? localDemoAdapter.listProposals()
      : apiFetch<{ pending: Proposal[]; history: Proposal[] }>('/api/proposals'),

  submitProposal: (body: {
    action_type: ProposalAction;
    target_member_id: string | null;
    proposer_name: string;
    proposer_contact: string;
    proposer_relation: string;
    reason?: string;
    payload: Partial<Member>;
  }) =>
    useStaticDemoFallback
      ? localDemoAdapter.submitProposal(body)
      : apiFetch<Proposal>('/api/proposals', {
          method: 'POST',
          body: JSON.stringify(body),
        }),

  approveProposal: (id: number, reviewNote?: string) =>
    useStaticDemoFallback
      ? localDemoAdapter.approveProposal(id, reviewNote)
      : apiFetch<{ ok: boolean }>(`/api/proposals/${id}/approve`, {
          method: 'POST',
          body: JSON.stringify({ review_note: reviewNote }),
        }),

  rejectProposal: (id: number, reviewNote?: string) =>
    useStaticDemoFallback
      ? localDemoAdapter.rejectProposal(id, reviewNote)
      : apiFetch<{ ok: boolean }>(`/api/proposals/${id}/reject`, {
          method: 'POST',
          body: JSON.stringify({ review_note: reviewNote }),
        }),

  updateSettings: (
    settings: Partial<ClanSettings> & { new_member_password?: string; new_admin_password?: string }
  ) =>
    useStaticDemoFallback
      ? localDemoAdapter.updateSettings(settings)
      : apiFetch<ClanSettings>('/api/settings', {
          method: 'PUT',
          body: JSON.stringify(settings),
        }),

  resetDemo: () =>
    useStaticDemoFallback
      ? localDemoAdapter.resetDemo()
      : apiFetch<{ ok: boolean }>('/api/settings/reset-demo', { method: 'POST' }),

  importJson: (data: unknown, mode: 'replace' | 'merge') =>
    useStaticDemoFallback
      ? localDemoAdapter.importJson(data, mode)
      : apiFetch<{ ok: boolean; imported: number }>('/api/import/json', {
          method: 'POST',
          body: JSON.stringify(
            Array.isArray(data) ? { members: data, mode } : { ...(data as Record<string, unknown>), mode }
          ),
        }),

  importCsv: (csv: string, mode: 'replace' | 'merge') =>
    useStaticDemoFallback
      ? localDemoAdapter.importCsv(csv, mode)
      : apiFetch<{ ok: boolean; imported: number }>('/api/import/csv', {
          method: 'POST',
          body: JSON.stringify({ csv, mode }),
        }),

  downloadExport: async (format: 'json' | 'csv') => {
    if (useStaticDemoFallback) return localDemoAdapter.downloadExport(format);
    const token = getStoredToken();
    const res = await fetch(`/api/export/${format}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Không thể xuất dữ liệu.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = format === 'json' ? 'gia-pha-backup.json' : 'gia-pha-danh-sach.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  // ==================== GOOGLE GEMINI AI STUDIO ENDPOINTS ====================
  aiStatus: async (): Promise<AiStatus> => {
    if (useStaticDemoFallback) {
      return localDemoAdapter.aiStatus(getStoredGeminiKey());
    }
    return apiFetch<AiStatus>('/api/ai/status');
  },

  aiChat: async (question: string, previousInteractionId?: string) => {
    if (useStaticDemoFallback) {
      const key = getStoredGeminiKey();
      if (!key) throw new Error('Vui lòng nhập Gemini API Key từ Google AI Studio ở thanh cài đặt phía trên.');
      return localDemoAdapter.aiChat(key, question, previousInteractionId);
    }
    return apiFetch<{ answer: string; interactionId: string }>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ question, previous_interaction_id: previousInteractionId }),
    });
  },

  aiDigitize: async (body: { raw_text?: string; image_base64?: string; image_mime_type?: string }) => {
    if (useStaticDemoFallback) {
      const key = getStoredGeminiKey();
      if (!key) throw new Error('Vui lòng nhập Gemini API Key từ Google AI Studio.');
      return localDemoAdapter.aiDigitize(key, body);
    }
    return apiFetch<{ summary: string; members: AiDigitizedMember[] }>('/api/ai/digitize', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  aiCompose: async (memberId: string, mode: 'vankhan' | 'biography', extraNotes?: string) => {
    if (useStaticDemoFallback) {
      const key = getStoredGeminiKey();
      if (!key) throw new Error('Vui lòng nhập Gemini API Key từ Google AI Studio.');
      return localDemoAdapter.aiCompose(key, memberId, mode, extraNotes);
    }
    return apiFetch<{ content: string }>('/api/ai/compose', {
      method: 'POST',
      body: JSON.stringify({ member_id: memberId, mode, extra_notes: extraNotes }),
    });
  },

  aiSuggestNames: async (body: {
    surname: string;
    gender: 'male' | 'female';
    style_wish?: string;
    parent_id?: string | null;
  }) => {
    if (useStaticDemoFallback) {
      const key = getStoredGeminiKey();
      if (!key) throw new Error('Vui lòng nhập Gemini API Key từ Google AI Studio.');
      return localDemoAdapter.aiSuggestNames(key, body);
    }
    return apiFetch<{ suggestions: AiNameSuggestion[] }>('/api/ai/suggest-names', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
};

export function subscribeRealtime(
  onEvent: (event: RealtimeEvent) => void,
  onStatusChange?: (connected: boolean) => void
): () => void {
  if (useStaticDemoFallback) {
    return localDemoAdapter.subscribe(onEvent, onStatusChange);
  }

  const es = new EventSource('/api/events');
  es.onopen = () => onStatusChange?.(true);
  es.onerror = () => {
    if (useStaticDemoFallback) {
      es.close();
      localDemoAdapter.subscribe(onEvent, onStatusChange);
    } else {
      onStatusChange?.(false);
    }
  };
  es.onmessage = (msg) => {
    try {
      const parsed = JSON.parse(msg.data) as RealtimeEvent;
      onEvent(parsed);
    } catch {
      // ignore malformed messages
    }
  };

  return () => {
    es.close();
  };
}
