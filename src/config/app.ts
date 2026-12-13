// Product copy and UI constants in ONE place.
// Anything that varies by city, community or policy lives in the database instead
// (metros, areas, topics, interests, rate_limits, app_settings) and reaches the app via app_config().

export const APP = {
  name: "Nayboro",
  tagline: "Find your people, wherever you are.",
  description: "Meet people from your hometown who live nearby, get answers from people who have been there, and find things to do together.",
  emergency: "In immediate danger? Call 911 first.",
  /** Public links on the coming-soon page. Change these to the real ones before launch. */
  // A real inbox. Switch to hello@nayboro.com once that address receives mail (no inbox there yet).
  contactEmail: "nayboro.support@gmail.com",
  /** Bump when the Terms or Privacy policy change in a way people must agree to again (stored per profile). */
  termsVersion: "2026-11-24",
  /** Shown as "Last updated" on the legal pages. */
  termsUpdated: "November 29, 2026",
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
/** Nayboro's own icon for each category, for events added without one (public/event-icons/). */
export const KIND_ICON: Record<string, string> = {
  Temple: "nayboro-icon-temple", Christmas: "nayboro-icon-christmas-lights", "Dance & culture": "nayboro-icon-dance",
  Concert: "nayboro-icon-concert", Comedy: "nayboro-icon-comedy", Sports: "nayboro-icon-sports",
  "New Year's Eve": "nayboro-icon-nye", Community: "nayboro-icon-gathering",
};

/** Events tab (design handoff, Dec 13): five categories, each with Nayboro's own two-tone icon on a tinted tile.
 *  Every event maps to one; anything new or unknown is "meetup" until a new icon is drawn. No event photos, ever. */
export const EVENT_CATEGORIES = {
  temple: { label: "Temple & festivals", chip: "Temple", icon: "nayboro-event-temple", tile: "bg-green-tint" },
  show: { label: "Shows, comedy & music", chip: "Shows", icon: "nayboro-event-show-comedy", tile: "bg-orange-tint" },
  food: { label: "Food & potlucks", chip: "Food", icon: "nayboro-event-potluck-food", tile: "bg-yellow-tint" },
  meetup: { label: "Meetups", chip: "Meetups", icon: "nayboro-event-meetup-coffee", tile: "bg-green-tint" },
  kids: { label: "Kids & family", chip: "Family", icon: "nayboro-event-kids-family", tile: "bg-orange-tint" },
} as const;
export type EventCategory = keyof typeof EVENT_CATEGORIES;
/** Which category each event kind (as the team enters it) belongs to. */
export const KIND_CATEGORY: Record<string, EventCategory> = {
  Temple: "temple", Festival: "temple", Diwali: "temple",
  Concert: "show", Comedy: "show", "Dance & culture": "show", Music: "show",
  Food: "food", Potluck: "food",
  Christmas: "kids", Family: "kids", Kids: "kids",
  Community: "meetup", Meetup: "meetup", Networking: "meetup",
};
export const categoryOf = (kind: string): EventCategory => KIND_CATEGORY[kind] ?? "meetup";

/** Turn on once phone sign-in exists, so the badge means something. */
export const PHONE_VERIFICATION_LIVE = false;
