// Which of Nayboro's own icons an event shows (public/event-icons/nayboro-event-*.svg, Ankur's set, Dec 13).
// Never a photo. In order: an icon the team picked for that event, the title's keywords, the team's older icon
// choice (mapped to the new set), then its category's icon. The tile colour always follows the category.

import { EVENT_CATEGORIES, categoryOf } from "@/config/app";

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
  [/gurdwara|gurpurab|sikh/, "faith-gurdwara"],
  [/mosque|\beid\b|ramadan|iftar/, "faith-mosque"],
  [/synagogue|hanukkah|chanukah/, "faith-synagogue"],
  [/church|carol|mass\b/, "faith-church"],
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
  return EVENT_CATEGORIES[categoryOf(e.kind)].icon;
}
