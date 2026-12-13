// Each event's two tags (Events handoff v3, Dec 13): its icon (public/event-icons/nayboro-event-*.svg, Ankur's 58)
// and its category (drives the filter chips). Never a photo.
// Icon, in order: one the team picked for that event, the title's keywords, the team's older icon choice (mapped
// to the new set), then by kind; anything unmatched is meetup-coffee. Category: from the kind when it decides
// (Sports, Temple, Food, Kids…), else from the icon (each icon belongs to one category); unmatched = Social.

import { ICON_CATEGORY, KIND_CATEGORY, type EventCategory } from "@/config/app";

/** Title keywords → icon. First match wins, so the more specific words come first. */
const RULES: [RegExp, string][] = [
  [/christmas extravaganza|aglow/, "holiday-tree"],
  [/six flags|theme park|amusement/, "theme-park"],
  [/\btrains?\b|railway/, "trains"],
  [/cricket/, "sports-cricket"],
  [/basketball|mavericks|wings\b/, "basketball"],
  [/soccer|fc dallas|futbol/, "soccer"],
  [/marathon|half marathon|\b5k\b|\b10k\b|turkey trot|\brun\b|fun run|race\b/, "running"],
  [/badminton|tennis|pickleball|gym|fitness|bootcamp/, "fitness-gym"],
  [/cowboys|football|bowl\b|bowl classic|rangers|stars\b|game day/, "tickets-events"],
  [/cycling|bike ride|cyclo/, "cycling"],
  [/swim|beach|pool party|splash/, "swimming-beach"],
  [/road trip|day trip|\btravel\b|excursion/, "travel-trips"],
  [/car show|cars and coffee|car meet/, "car-meetup"],
  [/singles|speed dating|mixer for singles/, "singles-dating"],
  [/gardening|plant swap/, "gardening"],
  [/health fair|blood drive|clinic|vaccin|checkup|medical/, "health-medical"],
  [/happy hour|drinks|wine|beer|brewery/, "drinks-social"],
  [/hike|hiking|trail walk/, "hiking"],
  [/yoga|meditation|wellness/, "wellness-yoga"],
  [/\bzoo\b|aquarium|safari/, "zoo-animals"],
  [/\bice!|ice skating|skating|snow|winter wonderland/, "winter-ice"],
  [/arboretum|botanic|garden\b|gardens/, "park-garden"],
  [/parade/, "celebration-party"],
  [/new year|\bnye\b|fireworks|countdown/, "fireworks-newyear"],
  [/diwali|deepavali|deepotsav|diya/, "festival-diya"],
  [/garba|dandiya|bhangra|dance|navratri/, "dance-garba"],
  [/lunar new year|lantern/, "lunar-lantern"],
  [/halloween|pumpkin|fall fest|harvest/, "fall-halloween"],
  [/gurdwara|gurpurab|sikh/, "worship-gurdwara"],
  [/prayer|worship|interfaith|spiritual/, "worship-general"],
  [/mosque|\beid\b|ramadan|iftar/, "worship-mosque"],
  [/synagogue|hanukkah|chanukah/, "worship-synagogue"],
  [/church|carol|mass\b/, "worship-church"],
  [/temple|mandir|puja|pooja|gita|jayanti|aarti|bhajan|kirtan|aradhana|ekadashi|abhishek|satsang/, "temple"],
  [/christkindl|market|bazaar|mela|fair\b|shopping/, "market-shopping"],
  [/orchestra|symphony|\bdso\b|concert|music|choir|qawwali|ghazal|\blive in\b|\blive at\b/, "music-concert"],
  [/comedy|stand-?up|comedian|improv/, "show-comedy"],
  [/theater|theatre|musical|\bplay\b|drama/, "theater-arts"],
  [/movie|film|cinema|screening/, "movies"],
  [/museum|exhibit|gallery/, "museum"],
  [/photo walk|photography/, "photography"],
  [/storytime|story time/, "kids-family"],
  [/book club|reading/, "book-club"],
  [/trivia|quiz/, "trivia-quiz"],
  [/board game|game night/, "board-games"],
  [/gaming|esports|video game/, "gaming"],
  [/hackathon|coding|tech\b|developer|\bai\b/, "tech-coding"],
  [/networking|founders|career|professionals|startup/, "networking-career"],
  [/cooking class|cook-?along/, "cooking-class"],
  [/potluck|food|dinner|lunch|brunch|chaat|biryani|tasting/, "potluck-food"],
  [/banquet|gala|party|celebration|anniversary/, "celebration-party"],
  [/fundraiser|charity|donation|benefit/, "fundraiser-charity"],
  [/volunteer|seva|clean-?up/, "volunteering"],
  [/craft|art\b|painting|workshop|rangoli|mehndi/, "art-workshop"],
  [/class|lesson|course|seminar|learn/, "classes-learning"],
  [/language|hindi class|tamil class|telugu class/, "language-exchange"],
  [/baby|parenting|moms|dads/, "parenting-baby"],
  [/kids|children|family/, "kids-family"],
  [/dog|pet\b|pets/, "pets-dogs"],
  [/lights|christmas|holiday|santa|xmas/, "holiday-tree"],
  [/coffee|chai|meetup|social|mixer/, "meetup-coffee"],
];

/** The team's earlier icon choices (nayboro-icon-*) in the new set. */
const LEGACY: Record<string, string> = {
  "nayboro-icon-christmas-lights": "holiday-tree", "nayboro-icon-christmas-family": "holiday-tree",
  "nayboro-icon-parade": "celebration-party", "nayboro-icon-comedy": "show-comedy", "nayboro-icon-concert": "music-concert",
  "nayboro-icon-dance": "dance-garba", "nayboro-icon-running": "running", "nayboro-icon-sports": "tickets-events",
  "nayboro-icon-temple": "temple", "nayboro-icon-nye": "fireworks-newyear", "nayboro-icon-gathering": "meetup-coffee",
};

export function eventIcon(e: { kind: string; title: string; icon?: string | null }) {
  if (e.icon?.startsWith("nayboro-event-")) return e.icon;
  // Comedy names the comedian, not the word "comedy" ("Matt Rife: … World Tour" would read as a concert).
  if (e.kind === "Comedy") return "nayboro-event-show-comedy";
  if (e.kind === "Concert" && !/christmas|holiday|new year/i.test(e.title)) return "nayboro-event-music-concert";
  const t = e.title.toLowerCase();
  const hit = RULES.find(([re]) => re.test(t));
  if (hit) return `nayboro-event-${hit[1]}`;
  if (e.icon && LEGACY[e.icon]) return `nayboro-event-${LEGACY[e.icon]}`;
  if (e.kind === "Temple") return "nayboro-event-temple";
  if (e.kind === "Faith" || e.kind === "Worship") return "nayboro-event-worship-general";
  return "nayboro-event-meetup-coffee";
}

/** The event's category: the kind decides when it can (a Cowboys game is Sports though its icon is a ticket),
 *  else the icon's category; anything unmatched is Social. */
export function eventCategory(e: { kind: string; title: string; icon?: string | null }): EventCategory {
  return KIND_CATEGORY[e.kind] ?? ICON_CATEGORY[eventIcon(e)] ?? "social";
}
