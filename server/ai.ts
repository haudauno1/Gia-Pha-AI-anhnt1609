import { GoogleGenAI } from '@google/genai';
import { buildLunarMemorials, getTodayLunarSummary } from '../shared/lunar';
import { computeClanStats } from '../shared/stats';
import { checkTabooName } from '../shared/taboo';
import type {
  AiDigitizedMember,
  AiNameSuggestion,
  ClanSettings,
  Member,
} from '../shared/types';

export const GEMINI_MODEL = 'gemini-4-hydrogen';

export function resolveApiKey(headerKey?: string | null): {
  apiKey: string | null;
  source: 'server_env' | 'client_key' | 'none';
} {
  const envKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  if (envKey) return { apiKey: envKey, source: 'server_env' };
  const clientKey = (headerKey || '').trim();
  if (clientKey) return { apiKey: clientKey, source: 'client_key' };
  return { apiKey: null, source: 'none' };
}

function buildClanContextSummary(settings: ClanSettings, members: Member[]): string {
  const stats = computeClanStats(members);
  const memorials = buildLunarMemorials(members);
  const today = getTodayLunarSummary();
  const byId = new Map(members.map((m) => [m.id, m]));

  const upcoming = [...memorials]
    .sort((a, b) => a.days_until - b.days_until)
    .slice(0, 8)
    .map(
      (m) =>
        `- ${m.full_name} (Đời ${m.generation}): Giỗ ${m.lunar_date} ÂL (DL sắp tới: ${m.next_solar_date}, còn ${m.days_until} ngày)`
    )
    .join('\n');

  const compactMembers = members
    .map((m) => {
      const father = m.father_id ? byId.get(m.father_id)?.full_name : '';
      const spouse = m.spouse_id ? byId.get(m.spouse_id)?.full_name : '';
      return `[${m.id}] ${m.full_name}${m.taboo_name ? ` (Húy: ${m.taboo_name})` : ''} | Đời ${m.generation} | ${m.branch_name} | ${m.member_type}${m.is_eldest ? ' (Con trưởng/Đích tôn)' : ''}${m.is_martyr ? ' (LIỆT SỸ)' : ''} | ${m.status === 'alive' ? 'Còn sống' : 'Đã khuất'} | Sinh: ${m.birth_date || '?'} | Mất: ${m.death_date || '-'} | Giỗ ÂL: ${m.lunar_death_date || '-'}${father ? ` | Bố: ${father}` : ''}${spouse ? ` | Phối ngẫu: ${spouse}` : ''}${m.occupation ? ` | Nghề: ${m.occupation}` : ''}${m.biography ? ` | Tiểu sử: ${m.biography}` : ''}`;
    })
    .join('\n');

  return [
    `TÊN DÒNG HỌ: ${settings.clan_name}`,
    `PHỤ ĐỀ: ${settings.clan_subtitle}`,
    `CÂU ĐỐI: ${settings.scroll_motto}`,
    `QUÊ QUÁN: ${settings.hometown} | TỪ ĐƯỜNG: ${settings.ancestral_hall}`,
    `HÔM NAY: Dương lịch ${today.solarLabel} | Âm lịch ${today.lunarLabel}`,
    `TỔNG QUAN: ${stats.total} thành viên, ${stats.generations} đời, còn sống ${stats.alive}, đã khuất ${stats.deceased}, Liệt sỹ: ${stats.martyrs_count}.`,
    `NGÀY GIỖ SẮP TỚI:\n${upcoming || 'Chưa có'}`,
    `DANH SÁCH THÀNH VIÊN:\n${compactMembers}`,
  ].join('\n\n');
}

function getClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({ apiKey });
}

/**
 * 1. Conversational Family Tree Q&A (supports multi-turn via previous_interaction_id)
 */
export async function askGenealogyAssistant(params: {
  apiKey: string;
  question: string;
  settings: ClanSettings;
  members: Member[];
  previousInteractionId?: string;
}): Promise<{ answer: string; interactionId: string }> {
  const ai = getClient(params.apiKey);
  const context = buildClanContextSummary(params.settings, params.members);

  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    system_instruction:
      'Bạn là Trợ lý AI Gia Phả Dòng Tộc chuyên nghiệp, am hiểu phong tục truyền thống Việt Nam, xưng hô lễ phép, ấm áp và trang trọng. Chỉ trả lời dựa trên dữ liệu gia phả được cung cấp; nếu thông tin không có trong gia phả thì nói rõ là chưa được ghi nhận. Trình bày gọn gàng bằng tiếng Việt có dấu.',
    input: params.previousInteractionId
      ? params.question
      : `Dưới đây là toàn bộ dữ liệu hiện tại của dòng họ:\n\n${context}\n\nCâu hỏi của con cháu: ${params.question}`,
    previous_interaction_id: params.previousInteractionId || undefined,
  });

  return {
    answer: interaction.output_text || 'Xin lỗi, trợ lý AI chưa thể tạo câu trả lời lúc này.',
    interactionId: interaction.id,
  };
}

/**
 * 2. Multimodal Paper Genealogy Digitizer (Photo of paper family tree and/or text -> structured JSON)
 */
export async function digitizeGenealogySource(params: {
  apiKey: string;
  rawText?: string;
  imageBase64?: string;
  imageMimeType?: string;
  settings: ClanSettings;
  existingMembers: Member[];
}): Promise<{ members: AiDigitizedMember[]; summary: string }> {
  const ai = getClient(params.apiKey);
  const maxGen = Math.max(1, ...params.existingMembers.map((m) => m.generation));
  const promptText = [
    `Bạn là chuyên gia số hóa gia phả Việt Nam cho "${params.settings.clan_name}" (hiện có ${params.existingMembers.length} thành viên, đến Đời ${maxGen}).`,
    'Hãy đọc kỹ hình ảnh trang gia phả giấy và/hoặc đoạn văn bản dưới đây, trích xuất danh sách thành viên thành JSON chuẩn.',
    'Quy tắc:',
    '- full_name viết IN HOA tiếng Việt có dấu (VD: NGUYỄN VĂN AN).',
    '- member_type: "xuat_dinh" (con trai nội tộc), "con_gai" (con gái nội tộc), "vo_dau" (vợ/dâu), "chong_re" (chồng/rể).',
    '- lunar_death_date định dạng "DD/MM" (VD: "15/08") nếu có ghi ngày giỗ âm lịch.',
    '- Giữ chính xác thông tin năm sinh, năm mất, tên húy, tên bố (father_name), tên vợ/chồng (spouse_name), tiểu sử.',
    params.rawText?.trim() ? `\nNỘI DUNG VĂN BẢN:\n${params.rawText.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const inputParts: Array<
    { type: 'text'; text: string } | { type: 'image'; data: string; mime_type: string }
  > = [{ type: 'text', text: promptText }];

  if (params.imageBase64 && params.imageMimeType) {
    const cleanB64 = params.imageBase64.replace(/^data:[^;]+;base64,/, '');
    inputParts.push({
      type: 'image',
      data: cleanB64,
      mime_type: params.imageMimeType,
    });
  }

  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    input: inputParts as never,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: {
            type: 'string',
            description: 'Tóm tắt ngắn gọn tiếng Việt những gì AI đọc được từ tài liệu gia phả',
          },
          members: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                full_name: { type: 'string' },
                taboo_name: { type: 'string' },
                gender: { type: 'string', enum: ['male', 'female'] },
                member_type: {
                  type: 'string',
                  enum: ['xuat_dinh', 'con_gai', 'vo_dau', 'chong_re'],
                },
                generation: { type: 'integer' },
                branch_name: { type: 'string' },
                child_order: { type: 'integer' },
                is_eldest: { type: 'boolean' },
                is_martyr: { type: 'boolean' },
                status: { type: 'string', enum: ['alive', 'deceased'] },
                birth_date: { type: 'string' },
                death_date: { type: 'string' },
                lunar_death_date: { type: 'string' },
                father_name: { type: 'string' },
                spouse_name: { type: 'string' },
                occupation: { type: 'string' },
                biography: { type: 'string' },
                notes: { type: 'string' },
              },
              required: ['full_name', 'gender', 'member_type', 'generation', 'status'],
            },
          },
        },
        required: ['summary', 'members'],
      },
    },
  });

  const rawOut = interaction.output_text || '{}';
  const parsed = JSON.parse(rawOut) as { summary?: string; members?: AiDigitizedMember[] };
  return {
    summary: parsed.summary || 'Đã trích xuất dữ liệu thành viên từ tài liệu.',
    members: Array.isArray(parsed.members) ? parsed.members : [],
  };
}

/**
 * 3. Compose Traditional Vietnamese Memorial Prayer (Văn Khấn Ngày Giỗ) or Biography
 */
export async function composeAncestralText(params: {
  apiKey: string;
  mode: 'vankhan' | 'biography';
  member: Member;
  allMembers: Member[];
  settings: ClanSettings;
  extraNotes?: string;
}): Promise<{ content: string }> {
  const ai = getClient(params.apiKey);
  const byId = new Map(params.allMembers.map((m) => [m.id, m]));
  const father = params.member.father_id ? byId.get(params.member.father_id)?.full_name : '';
  const spouse = params.allMembers.find(
    (m) => m.id === params.member.spouse_id || m.spouse_id === params.member.id
  )?.full_name;
  const children = params.allMembers
    .filter((m) => m.father_id === params.member.id || m.mother_id === params.member.id)
    .map((c) => c.full_name)
    .join(', ');
  const today = getTodayLunarSummary();

  const memberProfile = [
    `Họ và tên: ${params.member.full_name}`,
    `Tên húy/Hiệu: ${params.member.taboo_name || 'Chưa ghi nhận'}`,
    `Đời thứ: ${params.member.generation} (${params.member.branch_name})`,
    `Giới tính: ${params.member.gender === 'male' ? 'Nam' : 'Nữ'}`,
    `Liệt sỹ: ${params.member.is_martyr ? 'Có' : 'Không'}`,
    `Sinh – Mất: ${params.member.birth_date || '?'} – ${params.member.death_date || (params.member.status === 'deceased' ? 'Đã khuất' : 'Còn sống')}`,
    `Ngày giỗ Âm lịch: ${params.member.lunar_death_date || 'Chưa ghi nhận'}`,
    `Cha: ${father || 'Chưa ghi nhận'} | Phối ngẫu: ${spouse || 'Chưa ghi nhận'}`,
    `Các con: ${children || 'Chưa ghi nhận'}`,
    `Nghề nghiệp / Giải thưởng: ${[params.member.occupation, params.member.awards].filter(Boolean).join(' · ') || 'Chưa ghi nhận'}`,
    `Tiểu sử hiện có: ${params.member.biography || 'Chưa có'}`,
    `Từ đường / Quê quán: ${params.settings.ancestral_hall}, ${params.settings.hometown}`,
    `Hôm nay Âm lịch: ${today.lunarLabel}`,
  ].join('\n');

  const prompt =
    params.mode === 'vankhan'
      ? `Hãy soạn một bài VĂN KHẤN NGÀY GIỖ cổ truyền Việt Nam trang nghiêm, chuẩn mực, đầy đủ lễ nghi (Nam mô A Di Đà Phật, kính lạy cửu huyền thất tổ, tên húy/hiệu của vị tiền bối, lời tưởng nhớ công đức và cầu phúc cho con cháu). Có ghi rõ chỗ [Tên tín chủ] để con cháu tự điền khi khấn.\n\nThông tin:\n${memberProfile}${params.extraNotes ? `\nYêu cầu thêm: ${params.extraNotes}` : ''}`
      : `Hãy biên tập một đoạn KÝ ỨC & TIỂU SỬ (khoảng 140–220 chữ) thật trang trọng, ấm áp, lưu truyền trong cuốn Gia phả dòng họ dựa trên hồ sơ dưới đây. Không bịa đặt sự kiện sai lệch.\n\nThông tin:\n${memberProfile}${params.extraNotes ? `\nGhi chú thêm của gia đình: ${params.extraNotes}` : ''}`;

  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    system_instruction:
      'Bạn là nhà nghiên cứu văn hóa, Hán Nôm và gia phả học Việt Nam. Văn phong trang trọng, chuẩn xác, giàu tình cảm gia tộc.',
    input: prompt,
  });

  return { content: interaction.output_text || '' };
}

/**
 * 4. Suggest Meaningful Vietnamese Names + Deterministic Taboo-Safety Verification
 */
export async function suggestSafeNames(params: {
  apiKey: string;
  surname: string;
  gender: 'male' | 'female';
  styleWish: string;
  parentId?: string | null;
  members: Member[];
}): Promise<{ suggestions: AiNameSuggestion[] }> {
  const ai = getClient(params.apiKey);

  // Build explicit avoid-list from elders' taboo_name & given names so Gemini avoids them upfront
  const avoidTokens = new Set<string>();
  for (const m of params.members) {
    if (m.generation <= 5 || m.status === 'deceased') {
      if (m.taboo_name) {
        m.taboo_name.split(/\s+/).forEach((t) => t.length >= 2 && avoidTokens.add(t));
      }
      const last = m.full_name.trim().split(/\s+/).at(-1);
      if (last) avoidTokens.add(last);
    }
  }

  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    input: [
      `Hãy gợi ý 6 tên tiếng Việt thật hay, ý nghĩa cho bé ${params.gender === 'male' ? 'TRAI' : 'GÁI'} mang họ "${params.surname}".`,
      `Mong muốn của gia đình: ${params.styleWish || 'Trang nhã, học giỏi, hiếu thảo, bình an'}.`,
      `QUAN TRỌNG — TUYỆT ĐỐI TRÁNH đặt tên chính trùng với tên húy / tên các cụ đời trên sau đây: ${Array.from(avoidTokens).slice(0, 60).join(', ')}.`,
    ].join('\n'),
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          suggestions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                full_name: { type: 'string' },
                meaning: { type: 'string' },
                style: { type: 'string' },
              },
              required: ['full_name', 'meaning', 'style'],
            },
          },
        },
        required: ['suggestions'],
      },
    },
  });

  const parsed = JSON.parse(interaction.output_text || '{}') as {
    suggestions?: { full_name: string; meaning: string; style: string }[];
  };

  // Run deterministic checkTabooName() on every AI suggestion!
  const verified: AiNameSuggestion[] = (parsed.suggestions || []).map((item) => {
    const check = checkTabooName(params.members, item.full_name, params.parentId || null);
    return {
      full_name: item.full_name,
      meaning: item.meaning,
      style: item.style,
      taboo_status: check.overallStatus,
      taboo_summary: check.summary,
    };
  });

  return { suggestions: verified };
}
