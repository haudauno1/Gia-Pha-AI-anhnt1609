export type UserRole = 'guest' | 'member' | 'admin';

export type Gender = 'male' | 'female';

/**
 * - xuat_dinh: Patrilineal male descendant (Con trai nội tộc / Xuất đinh)
 * - con_gai: Patrilineal female descendant (Con gái nội tộc)
 * - vo_dau: Wife / daughter-in-law married into the clan (Vợ / Dâu)
 * - chong_re: Husband / son-in-law married to a daughter (Chồng / Rể)
 */
export type MemberType = 'xuat_dinh' | 'con_gai' | 'vo_dau' | 'chong_re';

export type LivingStatus = 'alive' | 'deceased';

export interface MemberPhoto {
  id: number;
  member_id: string;
  url: string;
  caption: string;
  is_avatar: number; // 0 or 1
  uploaded_by: string;
  created_at: string;
}

export interface Member {
  id: string;
  full_name: string;
  taboo_name: string; // Tên húy / Tên tự / Hiệu
  gender: Gender;
  member_type: MemberType;
  generation: number; // Đời thứ (1, 2, 3...)
  branch_name: string; // Chi 1, Chi 2...
  child_order: number; // Thứ tự con (1 = Trưởng, 2 = Thứ 2...)
  is_eldest: number; // 1 = Con trưởng / Đích tôn (khung viền vàng, tên đỏ)
  is_martyr: number; // 1 = Liệt sỹ
  status: LivingStatus;
  birth_date: string; // VD: "1988" hoặc "15/03/1988"
  death_date: string; // VD: "1998" hoặc "20/10/1998"
  lunar_death_date: string; // VD: "15/08" (DD/MM Âm lịch)
  father_id: string | null;
  mother_id: string | null;
  spouse_id: string | null; // Primary spouse link (for spouses married in: points to bloodline partner)
  avatar_url: string;
  occupation: string; // Nghề nghiệp
  workplace: string; // Nơi công tác
  academic_degree: string; // Học vị (Cử nhân, Thạc sĩ, Tiến sĩ...)
  academic_title: string; // Học hàm (GS, PGS...)
  awards: string; // Giải thưởng / Huân chương
  address: string; // Địa chỉ hiện tại / Nguyên quán
  phone: string; // Số điện thoại
  husband_family_info: string; // Thông tin nhà chồng (cho Con gái)
  biography: string; // Ký ức & tiểu sử
  notes: string; // Ghi chú thêm
  verified: number; // 0 = Chưa xác minh, 1 = Đã xác minh
  verified_by: string;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export type ProposalAction = 'update_member' | 'add_child' | 'add_spouse' | 'delete_member';
export type ProposalStatus = 'pending' | 'approved' | 'rejected';

export interface Proposal {
  id: number;
  action_type: ProposalAction;
  target_member_id: string | null;
  proposer_name: string;
  proposer_contact: string;
  proposer_relation: string;
  reason: string;
  payload_json: string; // JSON string of Partial<Member>
  status: ProposalStatus;
  reviewed_by: string | null;
  review_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export interface ClanSettings {
  clan_name: string; // VD: "GIA PHẢ DÒNG TỘC HỌ NGUYỄN"
  clan_subtitle: string; // VD: "Chi tộc Thôn Đông — Xã Phú Minh"
  scroll_motto: string; // VD: "Uống nước nhớ nguồn • Ăn quả nhớ kẻ trồng cây"
  hometown: string;
  ancestral_hall: string;
  updated_at: string;
}

export interface LunarMemorialItem {
  member_id: string;
  full_name: string;
  taboo_name: string;
  generation: number;
  member_type: MemberType;
  is_eldest: boolean;
  is_martyr: boolean;
  spouse_name: string;
  lunar_date: string; // DD/MM
  lunar_day: number;
  lunar_month: number;
  next_solar_date: string; // DD/MM/YYYY
  next_solar_iso: string; // YYYY-MM-DD
  days_until: number; // 0 = hôm nay
  birth_date: string;
  death_date: string;
}

export interface GenerationStat {
  generation: number;
  total: number;
  xuat_dinh: number;
  vo_con_gai: number; // Vợ/Dâu + Con gái + Rể
  alive: number;
  deceased: number;
}

export interface ClanStats {
  total: number;
  generations: number;
  alive: number;
  deceased: number;
  martyrs_count: number;
  verified_count: number;
  unverified_count: number;
  martyrs: Member[];
  by_generation: GenerationStat[];
}

export interface KinshipStep {
  member_id: string;
  full_name: string;
  generation: number;
  relation_label: string; // e.g., "Bố", "Con trai", "Vợ", "Cụ tổ chung"
}

export interface KinshipResult {
  personA: Member;
  personB: Member;
  aCallsB: string; // A gọi B là...
  bCallsA: string; // B gọi A là...
  summary: string; // Giải thích ngắn gọn
  detailExplanation: string; // Chi tiết Đời, Chi nhánh, Vai trên/dưới
  commonAncestor: Member | null;
  generationDiff: number; // A.generation - B.generation
  path: KinshipStep[];
}

export interface TabooMatch {
  member: Member;
  matchedField: 'taboo_name' | 'full_name';
  matchedToken: string;
  severity: 'high' | 'medium' | 'low';
  reason: string;
  isDirectAncestor: boolean;
}

export interface TabooCheckResult {
  inputName: string;
  givenName: string;
  overallStatus: 'danger' | 'warning' | 'safe';
  summary: string;
  matches: TabooMatch[];
}

export interface BootstrapPayload {
  settings: ClanSettings;
  members: Member[];
  photos: Record<string, MemberPhoto[]>;
  stats: ClanStats;
  memorials: LunarMemorialItem[];
  pendingProposalsCount: number;
  role: UserRole;
  onlineCount: number;
}

export interface RealtimeEvent {
  type:
    | 'connected'
    | 'members_updated'
    | 'proposals_updated'
    | 'settings_updated'
    | 'photo_updated'
    | 'presence';
  timestamp: string;
  onlineCount?: number;
  message?: string;
}

export interface AiStatus {
  configured: boolean;
  source: 'server_env' | 'client_key' | 'none';
  model: string;
  mode: 'fullstack' | 'static_demo';
}

export interface AiDigitizedMember {
  full_name: string;
  taboo_name?: string;
  gender: Gender;
  member_type: MemberType;
  generation: number;
  branch_name?: string;
  child_order?: number;
  is_eldest?: boolean;
  is_martyr?: boolean;
  status: LivingStatus;
  birth_date?: string;
  death_date?: string;
  lunar_death_date?: string;
  father_name?: string;
  spouse_name?: string;
  occupation?: string;
  biography?: string;
  notes?: string;
}

export interface AiNameSuggestion {
  full_name: string;
  meaning: string;
  style: string;
  taboo_status: 'safe' | 'warning' | 'danger';
  taboo_summary: string;
}

