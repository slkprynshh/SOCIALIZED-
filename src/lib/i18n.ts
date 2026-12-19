import type { SupportedLanguage } from '@/contracts';

export const LANGUAGE_LABELS: Record<SupportedLanguage, string> = {
  en: 'English',
  hi: 'हिन्दी (Hindi)',
  gu: 'ગુજરાતી (Gujarati)',
};

type TranslationMap = {
  appName: string;
  tagline: string;
  navHome: string;
  navExplore: string;
  navCreate: string;
  navMotion: string;
  navProfile: string;
  navNotifications: string;
  navSettings: string;
  navInsights: string;
  feedForYou: string;
  feedFollowing: string;
  feedEmptyTitle: string;
  feedEmptyBody: string;
  feedErrorTitle: string;
  retry: string;
  offlineBanner: string;
  mockModeBadge: string;
  signIn: string;
  signUp: string;
  signOut: string;
  ageGateNotice: string;
  dataSaverLabel: string;
  themeLabel: string;
  languageLabel: string;
  savedOnlyOwner: string;
  phase6LockedTitle: string;
  phase6LockedBody: string;
  skipToContent: string;
};

const TRANSLATIONS: Record<SupportedLanguage, TranslationMap> = {
  en: {
    appName: 'styliq.',
    tagline: 'Life deserves to be shared.',
    navHome: 'Home',
    navExplore: 'Explore',
    navCreate: 'Create',
    navMotion: 'Motion',
    navProfile: 'Profile',
    navNotifications: 'Notifications',
    navSettings: 'Settings & Safety',
    navInsights: 'Creator Insights',
    feedForYou: 'For You',
    feedFollowing: 'Following',
    feedEmptyTitle: 'Your feed is quiet right now',
    feedEmptyBody:
      'Follow creators or pick interests in Explore to see authentic posts in chronological or curated order.',
    feedErrorTitle: 'Could not load posts',
    retry: 'Try again',
    offlineBanner: 'You are offline. Showing cached views where available.',
    mockModeBadge: 'Development Mock Backend — No live server connected',
    signIn: 'Sign in',
    signUp: 'Create account',
    signOut: 'Sign out',
    ageGateNotice: '18+ verified community · Privacy-first · No auto-beautification',
    dataSaverLabel: 'Data Saver',
    themeLabel: 'Appearance',
    languageLabel: 'Language',
    savedOnlyOwner: 'Only visible to you',
    phase6LockedTitle: 'Monetization (Phase 6 — Locked)',
    phase6LockedBody:
      'Real-money creator payouts remain disabled until legal, tax, fraud, and payment provider approvals are complete.',
    skipToContent: 'Skip to main content',
  },
  hi: {
    appName: 'styliq.',
    tagline: 'जीवन साझा करने योग्य है।',
    navHome: 'होम',
    navExplore: 'खोजें',
    navCreate: 'बनाएं',
    navMotion: 'मोशन',
    navProfile: 'प्रोफ़ाइल',
    navNotifications: 'सूचनाएं',
    navSettings: 'सेटिंग्स और सुरक्षा',
    navInsights: 'क्रिएटर इनसाइट्स',
    feedForYou: 'आपके लिए',
    feedFollowing: 'फ़ॉलोइंग',
    feedEmptyTitle: 'आपकी फ़ीड अभी शांत है',
    feedEmptyBody:
      'क्रिएटर्स को फ़ॉलो करें या खोजें में अपनी रुचियां चुनें।',
    feedErrorTitle: 'पोस्ट लोड नहीं हो सकीं',
    retry: 'पुनः प्रयास करें',
    offlineBanner: 'आप ऑफ़लाइन हैं। उपलब्ध कैश सामग्री दिखाई जा रही है।',
    mockModeBadge: 'विकास मॉक बैकएंड — लाइव सर्वर कनेक्ट नहीं है',
    signIn: 'साइन इन',
    signUp: 'खाता बनाएं',
    signOut: 'साइन आउट',
    ageGateNotice: '18+ सत्यापित समुदाय · गोपनीयता सर्वोपरि · कोई ऑटो-फ़िल्टर नहीं',
    dataSaverLabel: 'डेटा सेवर',
    themeLabel: 'थीम',
    languageLabel: 'भाषा',
    savedOnlyOwner: 'केवल आपको दिखाई देता है',
    phase6LockedTitle: 'मुद्रीकरण (चरण 6 — लॉक)',
    phase6LockedBody:
      'कानूनी, कर और भुगतान स्वीकृतियां पूरी होने तक क्रिएटर भुगतान बंद हैं।',
    skipToContent: 'मुख्य सामग्री पर जाएं',
  },
  gu: {
    appName: 'styliq.',
    tagline: 'જીવન વહેંચવા જેવું છે.',
    navHome: 'હોમ',
    navExplore: 'શોધો',
    navCreate: 'બનાવો',
    navMotion: 'મોશન',
    navProfile: 'પ્રોફાઇલ',
    navNotifications: 'સૂચનાઓ',
    navSettings: 'સેટિંગ્સ અને સુરક્ષા',
    navInsights: 'ક્રિએટર ઇનસાઇટ્સ',
    feedForYou: 'તમારા માટે',
    feedFollowing: 'ફોલોઇંગ',
    feedEmptyTitle: 'તમારી ફીડ હાલ શાંત છે',
    feedEmptyBody:
      'ક્રિએટર્સને ફોલો કરો અથવા શોધો વિભાગમાં રસના વિષયો પસંદ કરો.',
    feedErrorTitle: 'પોસ્ટ્સ લોડ થઈ શકી નથી',
    retry: 'ફરી પ્રયાસ કરો',
    offlineBanner: 'તમે ઑફલાઇન છો. ઉપલબ્ધ કેશ્ડ સામગ્રી બતાવવામાં આવી રહી છે.',
    mockModeBadge: 'ડેવલપમેન્ટ મોક બેકએન્ડ — લાઇવ સર્વર જોડાયેલ નથી',
    signIn: 'સાઇન ઇન',
    signUp: 'ખાતું બનાવો',
    signOut: 'સાઇન આઉટ',
    ageGateNotice: '18+ ચકાસાયેલ સમુદાય · ગોપનીયતા પ્રથમ · કોઈ ઓટો-બ્યુટી ફિલ્ટર નહીં',
    dataSaverLabel: 'ડેટા સેવર',
    themeLabel: 'દેખાવ',
    languageLabel: 'ભાષા',
    savedOnlyOwner: 'માત્ર તમને જ દેખાય છે',
    phase6LockedTitle: 'મોનેટાઇઝેશન (તબક્કો 6 — લૉક)',
    phase6LockedBody:
      'કાનૂની, કર અને પેમેન્ટ મંજૂરીઓ પૂર્ણ ન થાય ત્યાં સુધી ચુકવણી બંધ છે.',
    skipToContent: 'મુખ્ય સામગ્રી પર જાઓ',
  },
};

export type TranslationKey = keyof TranslationMap;

export function t(language: SupportedLanguage, key: TranslationKey): string {
  return TRANSLATIONS[language][key] ?? TRANSLATIONS.en[key];
}
