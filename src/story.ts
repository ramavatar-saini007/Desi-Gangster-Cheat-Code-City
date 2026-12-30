import { MissionKind } from './types';

export type StoryCharacterId = 'kabir' | 'anjali' | 'raju' | 'saluja';

export interface StoryCharacter {
  id: StoryCharacterId;
  name: string;
  role: string;
  shortTag: string;
  color: string;
  badgeBg: string;
}

export interface StoryDialogueLine {
  speaker: StoryCharacterId;
  text: string;
}

export interface StoryMission {
  id: number; // 1..15
  chapter: 1 | 2 | 3;
  title: string;
  summary: string;
  kind: MissionKind;
  targetCount: number;
  timeLimitSec: number | null;
  requiredStars?: number;
  reward: number;
  intro: StoryDialogueLine[];
  outro: StoryDialogueLine[];
}

export interface StoryChapter {
  id: 1 | 2 | 3;
  title: string;
  subtitle: string;
}

export interface StoryProgress {
  completedIds: number[];
  currentIndex: number; // 0..14
  finished: boolean;
}

export const STORY_STORAGE_KEY = 'desi_gangster_story_v1';

export const STORY_CHARACTERS: Record<StoryCharacterId, StoryCharacter> = {
  kabir: {
    id: 'kabir',
    name: 'कबीर राठौर',
    role: 'मुख्य किरदार · ड्राइवर व मैकेनिक',
    shortTag: 'क',
    color: '#fbbf24',
    badgeBg: '#451a03',
  },
  anjali: {
    id: 'anjali',
    name: 'अंजलि मेहता',
    role: 'साथी · रेडियो व नक़्शा विशेषज्ञ',
    shortTag: 'अ',
    color: '#38bdf8',
    badgeBg: '#082f49',
  },
  raju: {
    id: 'raju',
    name: 'राजू "चाबी" वर्मा',
    role: 'साथी · उस्ताद मैकेनिक',
    shortTag: 'रा',
    color: '#4ade80',
    badgeBg: '#052e16',
  },
  saluja: {
    id: 'saluja',
    name: 'सेठ विक्रम सलूजा',
    role: 'खलनायक · काला काफ़िला सरगना',
    shortTag: 'स',
    color: '#f87171',
    badgeBg: '#450a0a',
  },
};

export const STORY_CHAPTERS: StoryChapter[] = [
  { id: 1, title: 'अध्याय 1: पुराने बाज़ार की जंग', subtitle: 'गैराज बचाओ और सलूजा की पहली चाल तोड़ो' },
  { id: 2, title: 'अध्याय 2: हाईवे का खेल', subtitle: 'काला काफ़िला की सप्लाई और शूटरों को रोको' },
  { id: 3, title: 'अध्याय 3: आख़िरी फ़ैसला', subtitle: 'नाकाबंदी तोड़ो और शहर आज़ाद कराओ' },
];

export const STORY_MISSIONS: StoryMission[] = [
  // अध्याय 1: पुराने बाज़ार की जंग (1–5)
  {
    id: 1,
    chapter: 1,
    title: 'मिसाल-ए-शुरुआत',
    summary: 'दो ठिकानों पर गैराज के ज़रूरी काग़ज़ात पहुँचाओ।',
    kind: 'courier_delivery',
    targetCount: 2,
    timeLimitSec: 75,
    reward: 1400,
    intro: [
      { speaker: 'raju', text: 'कबीर, सलूजा के लोग सुबह ही नोटिस लेकर आए थे! ये काग़ज़ात तुरंत बाज़ार पहुँचा।' },
      { speaker: 'kabir', text: 'फ़िक्र मत कर राजू भाई, पुराना गैराज कोई नहीं छीन पाएगा।' },
    ],
    outro: [
      { speaker: 'anjali', text: 'काग़ज़ सही जगह पहुँच गए। अब सलूजा के आदमी चौकन्ने हो गए हैं।' },
      { speaker: 'kabir', text: 'अच्छा है, उन्हें भी पता चले कि कबीर लौट आया है।' },
    ],
  },
  {
    id: 2,
    chapter: 1,
    title: 'हवा में उड़ान',
    summary: 'नज़र से बचने के लिए 2 स्टंट रैंप से छलांग लगाओ।',
    kind: 'stunt_mania',
    targetCount: 2,
    timeLimitSec: null,
    reward: 1600,
    intro: [
      { speaker: 'anjali', text: 'सड़क पर सलूजा के गुंडे खड़े हैं। रैंप वाले रास्ते से निकल!' },
      { speaker: 'raju', text: 'गाड़ी के शॉक नए डाले हैं कबीर, ज़रा उड़ान दिखा!' },
    ],
    outro: [
      { speaker: 'raju', text: 'वाह उस्ताद! क्या ज़बरदस्त छलांग थी!' },
      { speaker: 'kabir', text: 'असली खेल तो अभी शुरू हुआ है।' },
    ],
  },
  {
    id: 3,
    chapter: 1,
    title: 'तेल की टंकी पर वार',
    summary: 'अवैध डीज़ल डिपो की 3 तेल टंकियाँ उड़ाओ।',
    kind: 'petrol_chaos',
    targetCount: 3,
    timeLimitSec: null,
    reward: 1800,
    intro: [
      { speaker: 'anjali', text: 'सलूजा के अवैध डीज़ल से ही उसकी सारी गाड़ियाँ चलती हैं।' },
      { speaker: 'kabir', text: 'चलो आज उसकी सप्लाई में चिंगारी लगाते हैं।' },
    ],
    outro: [
      { speaker: 'saluja', text: 'कौन है ये नया लड़का? मेरे डिपो को राख करने की हिम्मत कैसे हुई!' },
      { speaker: 'anjali', text: 'रेडियो पर सलूजा भड़क गया है कबीर, बढ़िया काम!' },
    ],
  },
  {
    id: 4,
    chapter: 1,
    title: 'लाल गाड़ी का पीछा',
    summary: 'वसूली की रसीदें ले भाग रही लाल कार को रोको।',
    kind: 'car_chase',
    targetCount: 1,
    timeLimitSec: 95,
    reward: 2100,
    intro: [
      { speaker: 'raju', text: 'सलूजा का मुनीम लाल तेज़ कार में रसीदें लेकर भाग निकला है!' },
      { speaker: 'kabir', text: 'वो शहर की हद पार करने से पहले मेरी पकड़ में होगा।' },
    ],
    outro: [
      { speaker: 'kabir', text: 'रसीदें मिल गईं। अब सबूत हमारे हाथ में हैं।' },
      { speaker: 'anjali', text: 'पर सावधान, उसने पुलिस में झूठी रिपोर्ट कर दी है!' },
    ],
  },
  {
    id: 5,
    chapter: 1,
    title: 'सायरन से आज़ादी',
    summary: '2★ पुलिस घेरे से बचकर सुरक्षित निकलो।',
    kind: 'police_escape',
    targetCount: 1,
    timeLimitSec: null,
    requiredStars: 2,
    reward: 2400,
    intro: [
      { speaker: 'anjali', text: 'सायरन तेज़ हो गए हैं! गलियाँ पकड़ और नज़र से ग़ायब हो जा।' },
      { speaker: 'kabir', text: 'घेरा टूटेगा और मैं बाज़ार की शान बचाकर रहूँगा।' },
    ],
    outro: [
      { speaker: 'raju', text: 'बाज़ार अपना रहा! पर सलूजा हाईवे वाले अड्डे से बड़ी चाल चल रहा है।' },
      { speaker: 'kabir', text: 'तो अगली मंज़िल हाईवे है।' },
    ],
  },

  // अध्याय 2: हाईवे का खेल (6–10)
  {
    id: 6,
    chapter: 2,
    title: 'रात की डिलीवरी',
    summary: 'अंजलि के 3 रेडियो बॉक्स सही ठिकानों पर पहुँचाओ।',
    kind: 'courier_delivery',
    targetCount: 3,
    timeLimitSec: 90,
    reward: 2600,
    intro: [
      { speaker: 'anjali', text: 'तीनों जगह रिसीवर रख दिए तो सलूजा की पूरी बातचीत हमें सुनाई देगी।' },
      { speaker: 'kabir', text: 'नक़्शा भेज, मैं अभी निकलता हूँ।' },
    ],
    outro: [
      { speaker: 'anjali', text: 'सिग्नल चालू! अब उसकी हर साज़िश हमारे कानों में है।' },
      { speaker: 'raju', text: 'अब कोई छुप नहीं सकता!' },
    ],
  },
  {
    id: 7,
    chapter: 2,
    title: 'गली के शूटर',
    summary: 'दुकानदारों को धमकाने वाले 2 शूटरों को रोको।',
    kind: 'target_elimination',
    targetCount: 2,
    timeLimitSec: 95,
    reward: 2800,
    intro: [
      { speaker: 'saluja', text: 'कबीर के साथ देने वाले हर दुकानदार को सबक़ सिखाओ।' },
      { speaker: 'raju', text: 'भाई, चौक पर दो हथियारबंद लोग दिख रहे हैं। जल्दी सँभाल!' },
    ],
    outro: [
      { speaker: 'kabir', text: 'दोनों को रोक दिया। अब दुकानदार चैन से काम कर सकेंगे।' },
      { speaker: 'anjali', text: 'शहर अब हमारे साथ खड़ा है कबीर।' },
    ],
  },
  {
    id: 8,
    chapter: 2,
    title: 'पुल पार धमाका',
    summary: 'हाईवे के 4 अवैध ईंधन टैंक तबाह करो।',
    kind: 'petrol_chaos',
    targetCount: 4,
    timeLimitSec: null,
    reward: 3100,
    intro: [
      { speaker: 'anjali', text: 'काला काफ़िला हाईवे पर चार नए टैंक जमा कर चुका है।' },
      { speaker: 'kabir', text: 'आज रात हाईवे की रोशनी हम बढ़ाएँगे।' },
    ],
    outro: [
      { speaker: 'saluja', text: 'मेरा पूरा काफ़िला ठप हो गया! मुझे ये लड़का ज़िंदा नहीं चाहिए!' },
      { speaker: 'raju', text: 'उसकी आवाज़ में डर साफ़ सुनाई दे रहा है!' },
    ],
  },
  {
    id: 9,
    chapter: 2,
    title: 'काला काफ़िला',
    summary: 'सलूजा के ख़ास गुर्गे की तेज़ कार को ध्वस्त करो।',
    kind: 'car_chase',
    targetCount: 1,
    timeLimitSec: 95,
    reward: 3400,
    intro: [
      { speaker: 'raju', text: 'उसका ख़ास आदमी शहर के बाहर भाग रहा है। बड़ी डींगें मारता था अपनी गाड़ी की।' },
      { speaker: 'kabir', text: 'देखते हैं उसकी गाड़ी ज़्यादा तेज़ है या मेरा जज़्बा।' },
    ],
    outro: [
      { speaker: 'kabir', text: 'गाड़ी ठप! सलूजा का सबसे तेज़ ड्राइवर भी बाहर हुआ।' },
      { speaker: 'anjali', text: 'अब बस उसका आख़िरी अड्डा बचा है।' },
    ],
  },
  {
    id: 10,
    chapter: 2,
    title: 'रफ़्तार की चुनौती',
    summary: '3 बड़े स्टंट रैंप कूदकर संदेश अंजलि तक पहुँचाओ।',
    kind: 'stunt_mania',
    targetCount: 3,
    timeLimitSec: null,
    reward: 3700,
    intro: [
      { speaker: 'anjali', text: 'चिप में सलूजा के असली खाते हैं। नीचे हर मोड़ पर जाल है, ऊपर से आ!' },
      { speaker: 'kabir', text: 'तीन छलांगें और दूसरा अध्याय पूरा!' },
    ],
    outro: [
      { speaker: 'anjali', text: 'खाते मिल गए! अब आख़िरी लड़ाई के लिए हम तैयार हैं।' },
      { speaker: 'raju', text: 'तैयारी पक्की है कबीर, अब शहर आज़ाद कराकर ही मानेंगे।' },
    ],
  },

  // अध्याय 3: आख़िरी फ़ैसला (11–15)
  {
    id: 11,
    chapter: 3,
    title: 'आख़िरी ठिकाने',
    summary: 'सलूजा के 3 बाहरी पहरेदारों को हटाओ।',
    kind: 'target_elimination',
    targetCount: 3,
    timeLimitSec: 105,
    reward: 4000,
    intro: [
      { speaker: 'anjali', text: 'तीनों पहरेदार गोदाम के बाहर तैनात हैं। पहले रास्ता साफ़ करना होगा।' },
      { speaker: 'kabir', text: 'ध्यान रखना, आज चूकने का वक़्त नहीं है।' },
    ],
    outro: [
      { speaker: 'raju', text: 'रास्ता खुला है! पर पुलिस नाकाबंदी शुरू हो चुकी है।' },
      { speaker: 'kabir', text: 'चलो, नाकाबंदी भी पार कर लेंगे।' },
    ],
  },
  {
    id: 12,
    chapter: 3,
    title: 'फ़र्ज़ी नाकाबंदी',
    summary: 'भारी 3★ पुलिस घेरे को तोड़कर बच निकलो।',
    kind: 'police_escape',
    targetCount: 1,
    timeLimitSec: null,
    requiredStars: 3,
    reward: 4500,
    intro: [
      { speaker: 'saluja', text: 'पूरी पुलिस फोर्स उतार दो! कबीर आज बचना नहीं चाहिए!' },
      { speaker: 'anjali', text: 'तीन स्टार अलर्ट है कबीर! धैर्य से मोड़ काट और छुप जा!' },
    ],
    outro: [
      { speaker: 'kabir', text: 'नाकाबंदी टूट गई! अब सलूजा के पास कोई सहारा नहीं बचा।' },
      { speaker: 'anjali', text: 'बस मुख्य गोदाम की सप्लाई ख़त्म करनी है।' },
    ],
  },
  {
    id: 13,
    chapter: 3,
    title: 'बारूद की लंका',
    summary: 'मुख्य गोदाम की 5 तेल टंकियाँ उड़ाओ।',
    kind: 'petrol_chaos',
    targetCount: 5,
    timeLimitSec: null,
    reward: 4800,
    intro: [
      { speaker: 'raju', text: 'ये पाँचों टंकियाँ फूटते ही सलूजा का पूरा कारोबार ढह जाएगा।' },
      { speaker: 'kabir', text: 'गैराज के नाम, बाज़ार के नाम!' },
    ],
    outro: [
      { speaker: 'anjali', text: 'गोदाम साफ़! अब सलूजा खुद अपनी गाड़ी लेकर भागेगा!' },
      { speaker: 'kabir', text: 'आने दो, उसी का इंतज़ार था।' },
    ],
  },
  {
    id: 14,
    chapter: 3,
    title: 'महासंग्राम स्टंट',
    summary: 'अंतिम पीछे से पहले 4 स्टंट रैंप पार करो।',
    kind: 'stunt_mania',
    targetCount: 4,
    timeLimitSec: null,
    reward: 5200,
    intro: [
      { speaker: 'raju', text: 'मुख्य सड़कें जाम हैं। कबीर, स्टंट रैंप से सीधा हाईवे पकड़!' },
      { speaker: 'kabir', text: 'आसमान छूकर उतरूँगा और सलूजा को रोकूँगा।' },
    ],
    outro: [
      { speaker: 'anjali', text: 'वो ठीक सामने दिख रहा है! आख़िरी वार कर दे कबीर!' },
      { speaker: 'kabir', text: 'चलो, कहानी ख़त्म करने का वक़्त आ गया।' },
    ],
  },
  {
    id: 15,
    chapter: 3,
    title: 'सलूजा का अंत',
    summary: 'सेठ विक्रम सलूजा की बख़्तरबंद कार रोककर शहर आज़ाद कराओ।',
    kind: 'car_chase',
    targetCount: 1,
    timeLimitSec: 110,
    reward: 7500,
    intro: [
      { speaker: 'saluja', text: 'तुमने मेरा सब कुछ छीन लिया कबीर! पर मेरी गाड़ी नहीं पकड़ पाओगे!' },
      { speaker: 'kabir', text: 'तूने शहर का सुकून छीना था सलूजा। आज हिसाब बराबर होगा!' },
    ],
    outro: [
      { speaker: 'anjali', text: 'ख़बर फैल गई — सेठ सलूजा का साम्राज्य ख़त्म हुआ और शहर आज़ाद है!' },
      { speaker: 'raju', text: 'पुराना गैराज फिर से चमक रहा है उस्ताद! जश्न मनाते हैं!' },
    ],
  },
];

export function loadStoryProgress(): StoryProgress {
  try {
    const raw = window.localStorage.getItem(STORY_STORAGE_KEY);
    if (!raw) {
      return { completedIds: [], currentIndex: 0, finished: false };
    }
    const parsed = JSON.parse(raw) as Partial<StoryProgress>;
    const rawIds = Array.isArray(parsed.completedIds)
      ? parsed.completedIds.filter(
          (n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= STORY_MISSIONS.length
        )
      : [];
    const completedIds = Array.from(new Set(rawIds)).sort((a, b) => a - b);
    const currentIndex =
      typeof parsed.currentIndex === 'number' && Number.isFinite(parsed.currentIndex)
        ? Math.max(0, Math.min(STORY_MISSIONS.length - 1, Math.floor(parsed.currentIndex)))
        : 0;
    return {
      completedIds,
      currentIndex,
      finished: Boolean(parsed.finished) || completedIds.length >= STORY_MISSIONS.length,
    };
  } catch {
    return { completedIds: [], currentIndex: 0, finished: false };
  }
}

export function saveStoryProgress(progress: StoryProgress): void {
  try {
    window.localStorage.setItem(STORY_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage failures in restricted WebViews
  }
}

export function markStoryMissionComplete(prev: StoryProgress, missionId: number): StoryProgress {
  const completedSet = new Set(prev.completedIds);
  completedSet.add(missionId);
  const completedIds = Array.from(completedSet).sort((a, b) => a - b);
  const nextIndex = STORY_MISSIONS.findIndex((m) => !completedSet.has(m.id));
  const finished = nextIndex === -1;
  const next: StoryProgress = {
    completedIds,
    currentIndex: finished ? STORY_MISSIONS.length - 1 : nextIndex,
    finished,
  };
  saveStoryProgress(next);
  return next;
}

export function getStoryMissionReward(
  mission: StoryMission,
  completedIds: number[]
): { reward: number; isReplay: boolean } {
  const isReplay = completedIds.includes(mission.id);
  if (!isReplay) {
    return { reward: mission.reward, isReplay: false };
  }
  const replayBonus = Math.max(50, Math.round((mission.reward * 0.1) / 10) * 10);
  return { reward: replayBonus, isReplay: true };
}

export function getNextStoryMission(progress: StoryProgress): StoryMission | null {
  const completedSet = new Set(progress.completedIds);
  return STORY_MISSIONS.find((m) => !completedSet.has(m.id)) ?? null;
}

export const SHARED_SAVE_KEY = 'desi_gangster_save_v1';

/**
 * Shared cash balance persisted across BOTH 2D Classic and 3D Open-World modes.
 */
export function loadSharedCash(): number {
  try {
    const raw = window.localStorage.getItem(SHARED_SAVE_KEY);
    if (!raw) return 500;
    const parsed = JSON.parse(raw) as { cash?: unknown };
    return typeof parsed.cash === 'number' && Number.isFinite(parsed.cash)
      ? Math.max(0, Math.round(parsed.cash))
      : 500;
  } catch {
    return 500;
  }
}

export function addSharedCash(amount: number): number {
  try {
    const raw = window.localStorage.getItem(SHARED_SAVE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const prevCash =
      typeof parsed.cash === 'number' && Number.isFinite(parsed.cash)
        ? Math.max(0, Math.round(parsed.cash))
        : 500;
    const nextCash = Math.max(0, Math.round(prevCash + amount));
    window.localStorage.setItem(
      SHARED_SAVE_KEY,
      JSON.stringify({
        ...parsed,
        cash: nextCash,
      })
    );
    return nextCash;
  } catch {
    return loadSharedCash();
  }
}

export interface Story3DTarget {
  x: number;
  z: number;
  label: string;
  zoneName: string;
}

/**
 * Reachable open-road / plaza 3D coordinates for every one of the 15 story missions
 * so players can follow the glowing beacon in 3D and on MiniMap3D / WorldMap3DModal.
 */
export const STORY_3D_TARGETS: Record<number, Story3DTarget> = {
  1: { x: -24, z: -24, label: 'पुराना बाज़ार चौक', zoneName: 'Downtown City' },
  2: { x: -24, z: 74, label: 'शहर स्टंट रैंप', zoneName: 'South Highway' },
  3: { x: 118, z: -12, label: 'डीज़ल डिपो यार्ड', zoneName: 'Industrial Area' },
  4: { x: 24, z: -24, label: 'लाल कार इंटरसेप्ट', zoneName: 'East Avenue' },
  5: { x: -72, z: 112, label: 'सुरक्षित ठिकाना', zoneName: 'Safe House Villa' },
  6: { x: -72, z: 24, label: 'रेडियो रिसीवर पॉइंट', zoneName: 'West Market' },
  7: { x: 24, z: 24, label: 'दुकानदार चौक', zoneName: 'City Center' },
  8: { x: 69, z: -24, label: 'हाईवे पुल डिपो', zoneName: 'Highway Bridge' },
  9: { x: 92, z: 42, label: 'कोस्टल हाईवे', zoneName: 'East Coastal Hwy' },
  10: { x: 146, z: 78, label: 'एयरपोर्ट स्टंट रैंप', zoneName: 'Airport & Stunts' },
  11: { x: 108, z: -48, label: 'गोदाम चौकी', zoneName: 'Industrial Gate' },
  12: { x: -125, z: 86, label: 'ग्रामीण नाकाबंदी', zoneName: 'Rural Highway' },
  13: { x: 142, z: 16, label: 'मुख्य तेल यार्ड', zoneName: 'Industrial Area' },
  14: { x: 148, z: 126, label: 'रनवे महासंग्राम रैंप', zoneName: 'Airport & Stunts' },
  15: { x: 94, z: -122, label: 'आर्मी कैंट गेट (सलूजा)', zoneName: 'Army Cantt' },
};

export function getStoryMission3DTarget(missionId: number): Story3DTarget | null {
  return STORY_3D_TARGETS[missionId] ?? null;
}

export type Weapon3DId = 'unarmed' | 'pistol' | 'smg' | 'shotgun' | 'ak47' | 'sniper' | 'rpg';

export interface Weapon3DSpec {
  id: Weapon3DId;
  label: string;
  shortLabel: string;
  price: number;
  ammoPackPrice: number;
  ammoPackSize: number;
  startAmmo: number;
  damage: number;
  fireRate: number;
  pellets: number;
  spread: number;
  bulletSpeed: number;
  range: number;
  recoil: number;
  muzzleScale: number;
  muzzleColorHex: number;
  isExplosive: boolean;
  desc: string;
}

export const GUN_SHOP_ITEMS: Weapon3DSpec[] = [
  {
    id: 'unarmed',
    label: 'Unarmed (Empty Hands)',
    shortLabel: 'Fist',
    price: 0,
    ammoPackPrice: 0,
    ammoPackSize: 0,
    startAmmo: 0,
    damage: 0,
    fireRate: 0.45,
    pellets: 0,
    spread: 0,
    bulletSpeed: 0,
    range: 2.5,
    recoil: 0.25,
    muzzleScale: 0,
    muzzleColorHex: 0xffffff,
    isExplosive: false,
    desc: 'Empty hands · Clean walk & melee stance',
  },
  {
    id: 'pistol',
    label: 'Desi Pistol 9mm',
    shortLabel: 'Pistol',
    price: 0,
    ammoPackPrice: 300,
    ammoPackSize: 36,
    startAmmo: 999,
    damage: 24,
    fireRate: 0.22,
    pellets: 1,
    spread: 0.014,
    bulletSpeed: 64,
    range: 65,
    recoil: 0.36,
    muzzleScale: 0.72,
    muzzleColorHex: 0xffe599,
    isExplosive: false,
    desc: 'Fast, light starter · Unlimited base ammo',
  },
  {
    id: 'smg',
    label: 'SMG / Uzi',
    shortLabel: 'SMG',
    price: 3200,
    ammoPackPrice: 450,
    ammoPackSize: 80,
    startAmmo: 120,
    damage: 16,
    fireRate: 0.08,
    pellets: 1,
    spread: 0.045,
    bulletSpeed: 68,
    range: 56,
    recoil: 0.48,
    muzzleScale: 0.85,
    muzzleColorHex: 0xffd966,
    isExplosive: false,
    desc: 'Rapid continuous fire · Street sprayer',
  },
  {
    id: 'shotgun',
    label: 'Pump Shotgun',
    shortLabel: 'Shotgun',
    price: 4500,
    ammoPackPrice: 600,
    ammoPackSize: 16,
    startAmmo: 24,
    damage: 22,
    fireRate: 0.68,
    pellets: 5,
    spread: 0.11,
    bulletSpeed: 56,
    range: 34,
    recoil: 0.95,
    muzzleScale: 1.38,
    muzzleColorHex: 0xff9b38,
    isExplosive: false,
    desc: '5-pellet heavy close-range blast',
  },
  {
    id: 'ak47',
    label: 'AK-47 Rifle',
    shortLabel: 'AK-47',
    price: 9500,
    ammoPackPrice: 800,
    ammoPackSize: 60,
    startAmmo: 90,
    damage: 29,
    fireRate: 0.11,
    pellets: 1,
    spread: 0.028,
    bulletSpeed: 78,
    range: 88,
    recoil: 0.64,
    muzzleScale: 1.12,
    muzzleColorHex: 0xffcf5a,
    isExplosive: false,
    desc: 'Strong auto damage · Medium recoil',
  },
  {
    id: 'sniper',
    label: 'Sniper Rifle',
    shortLabel: 'Sniper',
    price: 16000,
    ammoPackPrice: 1000,
    ammoPackSize: 12,
    startAmmo: 18,
    damage: 120,
    fireRate: 0.95,
    pellets: 1,
    spread: 0.002,
    bulletSpeed: 135,
    range: 155,
    recoil: 1.0,
    muzzleScale: 1.25,
    muzzleColorHex: 0xe0f2fe,
    isExplosive: false,
    desc: 'Scoped long-range 1-shot precision',
  },
  {
    id: 'rpg',
    label: 'RPG-7 Launcher',
    shortLabel: 'RPG',
    price: 28000,
    ammoPackPrice: 2000,
    ammoPackSize: 4,
    startAmmo: 6,
    damage: 175,
    fireRate: 1.25,
    pellets: 1,
    spread: 0.008,
    bulletSpeed: 46,
    range: 115,
    recoil: 1.0,
    muzzleScale: 2.1,
    muzzleColorHex: 0xff6a1a,
    isExplosive: true,
    desc: 'Huge rocket blast · Wrecks cars & helis',
  },
];

export interface JewelleryItem {
  id: string;
  label: string;
  price: number;
  category: 'chain' | 'watch' | 'rare';
  desc: string;
  accentHex: string;
}

export const JEWELLERY_ITEMS: JewelleryItem[] = [
  {
    id: 'gold_chain',
    label: '24K Gold Chain',
    price: 8500,
    category: 'chain',
    desc: 'Heavy desi rope chain · Pure boss drip',
    accentHex: '#facc15',
  },
  {
    id: 'diamond_watch',
    label: 'Royal Diamond Watch',
    price: 15000,
    category: 'watch',
    desc: 'Iced-out chronograph bezel',
    accentHex: '#38bdf8',
  },
  {
    id: 'cuban_bracelet',
    label: 'Cuban Link Bracelet',
    price: 11000,
    category: 'chain',
    desc: 'Solid gold wrist piece',
    accentHex: '#fbbf24',
  },
  {
    id: 'maharaja_ring',
    label: 'Maharaja Emerald Ring',
    price: 22000,
    category: 'rare',
    desc: 'Rare collector gemstone',
    accentHex: '#34d399',
  },
  {
    id: 'kohinoor_pendant',
    label: 'Diamond Crest Pendant',
    price: 38000,
    category: 'rare',
    desc: 'Ultra-rare heirloom pendant',
    accentHex: '#e879f9',
  },
];

export interface PlayerInventory3D {
  ownedWeapons: Weapon3DId[];
  ammo: Record<Weapon3DId, number>;
  equippedWeapon: Weapon3DId;
  ownedJewellery: string[];
}

export const INVENTORY_3D_KEY = 'desi_gangster_inv_v1';

const DEFAULT_INVENTORY_3D: PlayerInventory3D = {
  ownedWeapons: ['unarmed', 'pistol'],
  ammo: {
    unarmed: 0,
    pistol: 999,
    smg: 0,
    shotgun: 0,
    ak47: 0,
    sniper: 0,
    rpg: 0,
  },
  equippedWeapon: 'pistol',
  ownedJewellery: [],
};

export function loadInventory3D(): PlayerInventory3D {
  try {
    const raw = window.localStorage.getItem(INVENTORY_3D_KEY);
    if (!raw) return { ...DEFAULT_INVENTORY_3D, ownedWeapons: [...DEFAULT_INVENTORY_3D.ownedWeapons], ammo: { ...DEFAULT_INVENTORY_3D.ammo }, ownedJewellery: [] };
    const parsed = JSON.parse(raw) as Partial<PlayerInventory3D>;
    const validIds = new Set<Weapon3DId>(['unarmed', 'pistol', 'smg', 'shotgun', 'ak47', 'sniper', 'rpg']);
    const owned = Array.isArray(parsed.ownedWeapons)
      ? Array.from(new Set<Weapon3DId>(['unarmed', 'pistol', ...parsed.ownedWeapons.filter((w): w is Weapon3DId => validIds.has(w as Weapon3DId))]))
      : (['unarmed', 'pistol'] as Weapon3DId[]);
    const ammo: Record<Weapon3DId, number> = {
      unarmed: 0,
      pistol: 999,
      smg: Math.max(0, Math.round(Number(parsed.ammo?.smg ?? 0))),
      shotgun: Math.max(0, Math.round(Number(parsed.ammo?.shotgun ?? 0))),
      ak47: Math.max(0, Math.round(Number(parsed.ammo?.ak47 ?? 0))),
      sniper: Math.max(0, Math.round(Number(parsed.ammo?.sniper ?? 0))),
      rpg: Math.max(0, Math.round(Number(parsed.ammo?.rpg ?? 0))),
    };
    const eq = parsed.equippedWeapon && validIds.has(parsed.equippedWeapon) && owned.includes(parsed.equippedWeapon)
      ? parsed.equippedWeapon
      : 'pistol';
    const jew = Array.isArray(parsed.ownedJewellery)
      ? parsed.ownedJewellery.filter((x): x is string => typeof x === 'string')
      : [];
    return { ownedWeapons: owned, ammo, equippedWeapon: eq, ownedJewellery: jew };
  } catch {
    return { ...DEFAULT_INVENTORY_3D, ownedWeapons: [...DEFAULT_INVENTORY_3D.ownedWeapons], ammo: { ...DEFAULT_INVENTORY_3D.ammo }, ownedJewellery: [] };
  }
}

export function saveInventory3D(inv: PlayerInventory3D): void {
  try {
    window.localStorage.setItem(INVENTORY_3D_KEY, JSON.stringify(inv));
  } catch {
    // ignore quota errors
  }
}

export function getWeapon3DSpec(id: Weapon3DId): Weapon3DSpec {
  return GUN_SHOP_ITEMS.find((w) => w.id === id) ?? GUN_SHOP_ITEMS[0];
}


