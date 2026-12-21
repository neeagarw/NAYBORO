// Product copy and UI constants in ONE place.
// Anything that varies by city, community or policy lives in the database instead
// (metros, areas, topics, interests, rate_limits, app_settings) and reaches the app via app_config().

export const APP = {
  name: "Nayboro",
  tagline: "Find your people, wherever you are.",
  description: "Meet people from your hometown who live near you. Nayboro is open to everyone, wherever you live.",
  emergency: "In immediate danger? Call 911 first.",
  /** Public links on the coming-soon page. Change these to the real ones before launch. */
  // A real inbox. Switch to hello@nayboro.com once that address receives mail (no inbox there yet).
  contactEmail: "nayboro.support@gmail.com",
  /** Bump when the Terms or Privacy policy change in a way people must agree to again (stored per profile). */
  termsVersion: "2026-12-21",
  /** Shown as "Last updated" on the Terms page. */
  termsUpdated: "December 21, 2026",
  /** Shown as "Last updated" on the Privacy policy page. */
  privacyUpdated: "November 29, 2026",
  instagramUrl: "https://www.instagram.com/nayborohq/",
  /** The public site (waitlist now, the app later). The beta links here for "Join the waitlist" and invites. */
  publicUrl: "https://nayboro.com",
  /** Shown as "Coming soon to …" on the coming-soon page: the first metro we open. */
  launchMetro: "Dallas-Fort Worth",
} as const;

/** Page sizes and display limits (UI only; the database enforces its own caps). */
export const UI = {
  peoplePage: 40,
  suggestions: 4,
  /** Longest hello message (matches the database check). */
  helloMax: 200,
  /** Show the "Invite friends from home" card while the metro has fewer people than this. */
  inviteBelow: 10,
  peopleChips: 12,           // interest chips on People (all of yours; the row scrolls)
  questionsPage: 20,
  chatsPage: 50,
  messagesPage: 50,
  interestsVisible: 5,       // per group in setup before "Show N more"
  photoMaxPx: 640,
  signedUrlSeconds: 3600,
  resendCodeSeconds: 30,
  hometownResults: 5,
} as const;

/** Under a Nayboro Team member's name on their profile (only there). */
export const TEAM_LINE = "Part of the team that runs Nayboro. Happy to help you find your way around DFW.";

/** Event filter chips, in this order (kinds with no events are left out). */
export const EVENT_KIND_ORDER = ["Temple", "Christmas", "Dance & culture", "Concert", "Comedy", "Sports", "New Year's Eve", "Community"];

/** First lines offered in an empty chat ({first} = their first name). */
export const CHAT_STARTERS = ["Hi {first}! How long have you been around here?", "Hi! Want to grab chai sometime this week?"];

export const REPORT_REASONS = {
  profile: ["Fake profile", "Harassment or hate", "Scam or asking for money", "Inappropriate photo or content", "Something else"],
  chat: ["Harassment or hate", "Scam or asking for money", "Inappropriate messages", "Fake profile", "Something else"],
  content: ["Scam or asking for money", "Selling or advertising", "Harassment or hate", "False or harmful information", "Something else"],
} as const;

export const SAFETY_TIPS: [string, string][] = [
  ["Keep personal details private", "Your address, phone number and workplace can wait until you trust someone."],
  ["Never send money or codes", "No one should ask for money, gift cards, bank details or verification codes."],
  ["Watch for pressure", "Rushing you, guilt-tripping or pushing to move to WhatsApp fast are red flags."],
  ["Be careful with links and files", "Don't open unknown links or share photos of your passport, visa or ID."],
  ["You don't owe a reply", "It's fine to stop chatting, mute or block at any time."],
  ["Report anything off", "Harassment, scams or fake profiles: report them from the ⋯ menu."],
];

/** "No buying, selling or ads" in Explore. A light check; moderators handle the rest. */
export const SELLING_PATTERN = /\b(for sale|selling|buy my|dm for price|discount code|promo code|whatsapp me|earn \$|work from home)\b/i;

/** Event categories offered in Admin (events can still have any kind). */
/** The one category list: Explore's Category menu and Admin's add-event form both use it. */
export const EVENT_KINDS = EVENT_KIND_ORDER;

/** Events tab (design handoff v3, Dec 13): 11 categories (v4: Faith is now Worship). Each event has a category (drives the filter chips) and its
 *  own icon (see src/lib/event-icon.ts). Tiles rotate mint / peach / cream by category. No event photos, ever.
 *  `icon` is the chip's 18px icon. */
export const EVENT_CATEGORIES = {
  worship: { label: "Worship", chip: "Worship", icon: "nayboro-event-worship-general", tile: "bg-green-tint" },
  festivals: { label: "Festivals", chip: "Festivals", icon: "nayboro-event-festival-diya", tile: "bg-orange-tint" },
  music_shows: { label: "Music & shows", chip: "Music & shows", icon: "nayboro-event-music-concert", tile: "bg-yellow-tint" },
  food: { label: "Food", chip: "Food", icon: "nayboro-event-potluck-food", tile: "bg-yellow-tint" },
  sports: { label: "Sports", chip: "Sports", icon: "nayboro-event-sports-cricket", tile: "bg-green-tint" },
  outdoors: { label: "Outdoors", chip: "Outdoors", icon: "nayboro-event-park-garden", tile: "bg-green-tint" },
  kids: { label: "Kids", chip: "Kids", icon: "nayboro-event-kids-family", tile: "bg-orange-tint" },
  learning: { label: "Learning", chip: "Learning", icon: "nayboro-event-classes-learning", tile: "bg-green-tint" },
  social: { label: "Social", chip: "Social", icon: "nayboro-event-meetup-coffee", tile: "bg-orange-tint" },
  arts: { label: "Arts", chip: "Arts", icon: "nayboro-event-art-workshop", tile: "bg-orange-tint" },
  community: { label: "Community", chip: "Community", icon: "nayboro-event-volunteering", tile: "bg-yellow-tint" },
} as const;
export type EventCategory = keyof typeof EVENT_CATEGORIES;

/** Which category each icon belongs to (handoff v3, "Category tags"). meetup-coffee is Social unless the
 *  team filed the event as Food. */
export const ICON_CATEGORY: Record<string, EventCategory> = Object.fromEntries(([
  ["worship", "worship-general temple worship-church worship-mosque worship-gurdwara worship-synagogue"],
  ["festivals", "festival-diya holiday-tree lunar-lantern fall-halloween fireworks-newyear celebration-party"],
  ["music_shows", "music-concert dance-garba show-comedy theater-arts movies tickets-events"],
  ["food", "potluck-food cooking-class drinks-social"],
  ["sports", "sports-cricket soccer basketball running cycling fitness-gym wellness-yoga swimming-beach"],
  ["outdoors", "hiking park-garden theme-park zoo-animals winter-ice trains travel-trips"],
  ["kids", "kids-family parenting-baby"],
  ["learning", "classes-learning tech-coding networking-career language-exchange book-club"],
  ["social", "board-games trivia-quiz gaming photography gardening pets-dogs car-meetup singles-dating meetup-coffee"],
  ["arts", "art-workshop museum"],
  ["community", "volunteering fundraiser-charity health-medical market-shopping"],
] as [EventCategory, string][]).flatMap(([c, icons]) => icons.split(" ").map((i) => [`nayboro-event-${i}`, c])));

/** Event kinds (as the team enters them) that decide the category on their own, whatever the icon:
 *  a Cowboys game is Sports even though its icon is a ticket. */
export const KIND_CATEGORY: Record<string, EventCategory> = {
  Sports: "sports", Temple: "worship", Faith: "worship", Worship: "worship", Food: "food", Potluck: "food", Family: "kids", Kids: "kids",
};

/** Email sign-in codes ("Email me a code instead"). Back on Dec 13 once Gmail SMTP accepted the App Password. */
export const EMAIL_CODES = true;
/** Digits in every emailed code (sign-in, confirm email, reset password).
 *  Must match Supabase → Authentication → Sign In / Providers → Email → "Email OTP Length". */
export const CODE_LENGTH = 6;
/** Where the landing page keeps the invite code a visitor arrived with (/r/CODE → /?ref=CODE), until setup claims it. */
export const REF_KEY = "nayboro_ref";
/** Support address (Help, and the fallback when an email can't be sent). */
export const SUPPORT_EMAIL = "nayboro.support@gmail.com";

/** Turn on once phone sign-in exists, so the badge means something. */
export const PHONE_VERIFICATION_LIVE = false;
