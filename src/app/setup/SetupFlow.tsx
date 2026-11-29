"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getClient } from "@/lib/supabase/client";
import { LogoMark } from "@/components/Logo";
import { shrinkImage } from "@/lib/geo";
import { APP, UI } from "@/config/app";

// Sign-up (Phase 0 redesign): 1 of 3 = you (photo, name, 18+) then location; 2 of 3 = hometown; 3 of 3 = interests.
// Steps: 0 profile · 1 location · 2 hometown · 3 interests · 4 done.

export type Place = { id: number; city: string; region: string; country: string; via?: string | null };
/** A US city and the metro area it belongs to (e.g. Fremont, CA · San Francisco Bay Area). */
export type Area = { id: number; name: string; state: string; metro_name: string; zip?: string | null };
export type InterestGroup = { title: string; items: { id: number; label: string }[] };
export type Level = "city" | "state" | "country" | "hidden";
export type Initial = {
  first: string; last: string; intro: string; areaId: number | null; level: Level;
  hasPhoto: boolean; roots: Place[]; interests: number[];
};

/** Unique storage path inside the user's own folder (the storage policy requires it). */
function newPhotoPath(userId: string) {
  return `${userId}/${crypto.randomUUID()}.jpg`;
}

/** Which of the 3 progress segments a step belongs to. */
const PART = [1, 1, 2, 3];
const VISIBLE = UI.interestsVisible;

export function SetupFlow({ mode = "flow", photoUrl = null, startStep = 0, userId, initialArea, prefillRoot = null, prefillFirst = "", prefillLast = "", groups, initial, minInterests: MIN_INTERESTS, maxHometowns }: { mode?: "flow" | "edit" | "area"; photoUrl?: string | null; startStep?: number; userId: string; initialArea: Area | null; prefillRoot?: Place | null; prefillFirst?: string; prefillLast?: string; groups: InterestGroup[]; initial: Initial | null; minInterests: number; maxHometowns: number }) {
  const router = useRouter();
  const editing = !!initial;
  // flow = sign-up, one step at a time. edit = /you/edit, every part of the profile on one page.
  // area = /you/area, only the "where do you live" part.
  const flow = mode === "flow";
  const show = (n: number) => (mode === "edit" ? n === 0 || n === 2 || n === 3 : mode === "area" ? n === 1 : step === n);

  const [step, setStep] = useState(startStep);
  // roots
  const [roots, setRoots] = useState<Place[]>(initial?.roots ?? (prefillRoot ? [prefillRoot] : []));
  const [adding, setAdding] = useState(false);
  const [level, setLevel] = useState<Level>(initial?.level ?? "state");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[] | null>(null);
  const [alreadyHave, setAlreadyHave] = useState<string | null>(null);   // the search only found a hometown already picked
  // interests
  const [picked, setPicked] = useState<number[]>(initial?.interests ?? []);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  // now
  const [now, setNow] = useState<Area | null>(initialArea);
  const [typing, setTyping] = useState(false);
  const [cityQuery, setCityQuery] = useState("");
  const [locating, setLocating] = useState(false);
  const [locNote, setLocNote] = useState<string | null>(null);
  // you
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [first, setFirst] = useState(initial?.first ?? prefillFirst);
  const [last, setLast] = useState(initial?.last ?? prefillLast);
  const [intro, setIntro] = useState(initial?.intro ?? "");
  const [adult, setAdult] = useState(editing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bodyRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const cityRef = useRef<HTMLInputElement>(null);
  const introRef = useRef<HTMLTextAreaElement>(null);

  const searching = roots.length === 0 || adding;
  const [cityResults, setCityResults] = useState<Area[] | null>(null);
  const labels = useMemo(() => new Map(groups.flatMap((g) => g.items.map((i) => [i.id, i.label] as const))), [groups]);

  // Hometown search: the shared search_places (worldwide, older names like "Bangalore", biggest places first), up to 5.
  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    let live = true;
    const t = setTimeout(async () => {
      const { data } = await getClient().rpc("search_places", { p_q: q, p_limit: UI.hometownResults + 3 });
      if (!live) return;
      const all = (data ?? []) as Place[];
      const fresh = all.filter((p) => !roots.some((r) => r.id === p.id));
      setResults(fresh.slice(0, UI.hometownResults));
      setAlreadyHave(fresh.length === 0 && all.length > 0 ? all[0].city : null);
    }, 150);
    return () => { live = false; clearTimeout(t); };
  }, [query, roots]);

  const displayName = first.trim() ? first.trim() + (last.trim() ? ` ${last.trim()[0].toUpperCase()}.` : "") : "You";
  const shownRoot = !roots[0] || level === "hidden" ? null : level === "city" ? roots[0].city : level === "state" ? roots[0].region : roots[0].country;
  // Catalog order, so the preview doesn't reshuffle when an interest is toggled off and on.
  const order = useMemo(() => new Map(groups.flatMap((g) => g.items.map((i) => i.id)).map((id, n) => [id, n] as const)), [groups]);
  const firstThree = [...picked].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0)).slice(0, 3).map((id) => labels.get(id)).filter(Boolean).join(" · ");

  function go(n: number) {
    setStep(n);
    setError(null);
    bodyRef.current?.scrollTo(0, 0);
  }

  // Typed city or ZIP: search every US city (debounced).
  useEffect(() => {
    const q = cityQuery.trim();
    if (q.length < 2) return;
    let live = true;
    const t = setTimeout(async () => {
      const { data } = await getClient().rpc("search_areas", { p_q: q, p_limit: 6 });
      if (live) setCityResults((data ?? []) as Area[]);
    }, 200);
    return () => { live = false; clearTimeout(t); };
  }, [cityQuery]);

  function findCity() {
    setLocNote(null);
    if (!("geolocation" in navigator)) { setTyping(true); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        // Sent once to find the nearest city; the database returns the city and stores nothing.
        const { data } = await getClient().rpc("locate_area", { p_lat: pos.coords.latitude, p_lng: pos.coords.longitude });
        setLocating(false);
        const hit = ((data ?? []) as Area[])[0];
        if (hit) { setNow(hit); setTyping(false); }
        else { setTyping(true); setLocNote("We couldn't match your location to a US city. Type your city or ZIP instead."); }
      },
      () => { setLocating(false); setTyping(true); setLocNote("We couldn't get your location. Type your city or ZIP instead."); },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    );
  }

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const blob = await shrinkImage(f, UI.photoMaxPx);
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setError("We couldn't read that photo. Try a different one.");
    }
  }

  async function finish() {
    setSaving(true);
    setError(null);
    let photoPath: string | null = null;
    if (photo) {
      photoPath = newPhotoPath(userId);
      const up = await getClient().storage.from("avatars").upload(photoPath, photo.blob, { contentType: "image/jpeg", upsert: false });
      if (up.error) { setSaving(false); setError("Your photo didn't upload. Try again, or remove it for now."); return; }
    }
    const { error } = await getClient().rpc("save_profile", {
      p_first: first.trim(), p_last: last.trim(), p_intro: intro.trim(), p_photo: photoPath,
      p_area: now!.id, p_level: level, p_roots: roots.map((r) => r.id), p_interests: picked, p_adult: adult,
    });
    if (!error) await getClient().rpc("record_terms", { p_version: APP.termsVersion });   // proof of what was agreed, and when
    setSaving(false);
    if (error) { setError("Something went wrong saving your profile. Please try again."); return; }
    go(4);
  }
  async function saveEdit() {
    setSaving(true);
    setError(null);
    if (mode === "area") {
      const { error } = await getClient().rpc("set_my_area", { p_area: now!.id });
      setSaving(false);
      if (error) { setError("Something went wrong. Please try again."); return; }
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full load: the area shows on many screens
      window.location.assign("/you/settings");
      return;
    }
    let photoPath: string | null = null;
    if (photo) {
      photoPath = newPhotoPath(userId);
      const up = await getClient().storage.from("avatars").upload(photoPath, photo.blob, { contentType: "image/jpeg", upsert: false });
      if (up.error) { setSaving(false); setError("Your photo didn't upload. Try again, or remove it for now."); return; }
    }
    // A null photo keeps the current one (save_profile never clears it).
    const { error } = await getClient().rpc("save_profile", {
      p_first: first.trim(), p_last: last.trim(), p_intro: intro.trim(), p_photo: photoPath,
      p_area: now!.id, p_level: level, p_roots: roots.map((r) => r.id), p_interests: picked, p_adult: true,
    });
    setSaving(false);
    if (error) { setError("Something went wrong saving your profile. Please try again."); return; }
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full load: the profile shows on many screens
    window.location.assign("/you");
  }
  const leave = () => (history.length > 1 ? router.back() : router.push(mode === "area" ? "/you/settings" : "/you"));
  // The location step opens on the city box when the phone can't share a position.

  // ───────── footer button ─────────
  let next: { label: React.ReactNode; disabled: boolean; onClick: () => void };
  if (step === 0) next = { label: "Continue", disabled: !first.trim() || !adult, onClick: () => go(1) };
  else if (step === 1)
    next = now
      ? { label: "Continue", disabled: false, onClick: () => go(2) }
      // While typing a city, the main button waits for a pick (it doesn't switch to GPS).
      : typing
        ? { label: "Continue", disabled: true, onClick: () => {} }
        : { label: locating ? "Finding your area..." : <><PinIcon />Allow location</>, disabled: locating, onClick: findCity };
  else if (step === 2) next = { label: "Continue", disabled: roots.length === 0, onClick: () => go(3) };
  else if (step === 3) next = { label: saving ? "Saving..." : editing ? "Save" : "Finish", disabled: saving || picked.length < MIN_INTERESTS, onClick: finish };
  // Full page load: the profile just changed, so every screen (and this one, if reopened) starts fresh.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- deliberate fresh load
  else next = { label: editing ? "Back to Nayboro" : "Start exploring", disabled: false, onClick: () => window.location.assign("/explore") };

  // Edit screens: why Save is greyed out, shown next to it.
  const why = mode === "area" ? (!now ? "Pick your city first." : null)
    : !first.trim() ? "Add your first name to save." : roots.length === 0 ? "Add a hometown to save." : picked.length < MIN_INTERESTS ? `Pick ${MIN_INTERESTS - picked.length} more interest${MIN_INTERESTS - picked.length === 1 ? "" : "s"} to save.` : null;
  const filteredCities = cityQuery.trim().length >= 2 ? cityResults ?? [] : [];
  const areaLabel = now ? `${now.metro_name}` : "your area";
  const levels: [Level, string, string][] = roots[0] ? [
    ["city", roots[0].city, "Shows your city"], ["state", roots[0].region, "Hides your city"],
    ["country", roots[0].country, "Country only"], ["hidden", "Don't show", "No hometown on your profile"],
  ] : [];

  return (
    <div className="app-frame">
      {!flow && (
        <div className="flex items-center gap-3 border-b border-line-soft px-4 pb-3 pt-3.5">
          <button aria-label="Back" onClick={leave} className="flex h-11 w-11 flex-none items-center justify-center rounded-full border border-line bg-surface"><BackIcon /></button>
          <h1 className="m-0 font-display text-[22px] font-extrabold">{mode === "area" ? "My area" : "Edit profile"}</h1>
        </div>
      )}
      {flow && step < 4 && (
        <div className="flex items-center gap-3.5 px-5 pb-1.5 pt-[18px]">
          {step > 0 && !(editing && step === startStep) ? (
            <button aria-label="Back" onClick={() => go(step - 1)} className="flex h-11 w-11 flex-none items-center justify-center rounded-full border border-line bg-surface"><BackIcon /></button>
          ) : editing ? (
            // Opened on one step ("My area" in Settings, "Finish" on the You tab): Close goes back where you came from.
            <button aria-label="Close" onClick={() => (startStep > 0 ? (history.length > 1 ? router.back() : router.push("/you")) : router.push("/you"))} className="flex h-11 w-11 flex-none items-center justify-center rounded-full border border-line bg-surface"><BackIcon /></button>
          ) : <span className="w-11" />}
          <div className="grid flex-1 grid-cols-3 gap-1.5" role="progressbar" aria-label="Sign-up progress" aria-valuemin={1} aria-valuemax={3} aria-valuenow={PART[step]}>
            {[1, 2, 3].map((n) => <i key={n} className={`h-1.5 rounded-[3px] ${n <= PART[step] ? "bg-green" : "bg-line"}`} />)}
          </div>
          <span className="text-[13px] text-muted">{PART[step]} of 3</span>
        </div>
      )}

      <section ref={bodyRef} className={`flex flex-1 flex-col gap-5 overflow-y-auto px-5 pb-5 pt-[18px] ${flow && step === 4 ? "items-center justify-center text-center" : ""}`}>
        {/* ───────── 1 of 3: YOU ───────── */}
        {show(0) && (
          <>
            {flow ? <Heading title={editing ? "Your profile" : "Let's set you up"} lead="This is what people see when you say hi." /> : <h2 className="m-0 text-[15px] font-bold">Photo and name</h2>}
            <div className="flex items-center gap-4">
              <div className="flex h-[88px] w-[88px] flex-none items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-photo-dash bg-orange-tint text-orange-icon">
                {/* eslint-disable-next-line @next/next/no-img-element -- local preview of an unsaved photo */}
                {photo || photoUrl ? <img src={photo?.url ?? photoUrl!} alt="Your photo" className="h-full w-full object-cover" /> : <PersonIcon />}
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="photoInput" className="inline-flex h-11 cursor-pointer items-center gap-1.5 self-start rounded-[14px] border-2 border-green bg-surface px-4 text-sm font-bold text-green">
                  <PlusIcon size={16} />{photo || initial?.hasPhoto ? "Change photo" : "Add a photo"}
                </label>
                <input id="photoInput" type="file" accept="image/*" onChange={onPhoto} className="absolute h-px w-px opacity-0" />
                <span className="text-xs leading-[1.45] text-muted">Optional. A clear face photo gets more replies.</span>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="firstName" className="text-[13px] font-bold">First name</label>
              <input id="firstName" type="text" autoComplete="given-name" maxLength={30} value={first} onChange={(e) => setFirst(e.target.value)} className="h-[52px] w-full rounded-2xl border-2 border-line bg-surface px-4 text-base outline-none focus:border-green" />
              <label htmlFor="lastName" className="mt-1.5 text-[13px] font-bold">Last name</label>
              <input id="lastName" type="text" autoComplete="family-name" maxLength={30} value={last} onChange={(e) => setLast(e.target.value)} className="h-[52px] w-full rounded-2xl border-2 border-line bg-surface px-4 text-base outline-none focus:border-green" />
              <span className="text-xs text-muted">{first.trim() ? `Only your last initial shows: “${displayName}”` : "Only your last initial shows."}</span>
            </div>

            {editing && (
              <div className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between">
                  <label htmlFor="intro" className="text-[13px] font-bold">About you <span className="font-medium text-muted">(optional)</span></label>
                  <span className="text-xs text-muted">{intro.length}/160</span>
                </div>
                <textarea id="intro" ref={introRef} maxLength={160} value={intro} onChange={(e) => setIntro(e.target.value)} placeholder={`e.g. Weekend tennis, always up for chai.`} className="min-h-[96px] w-full resize-none rounded-2xl border-2 border-line bg-surface px-4 py-3.5 text-base leading-normal outline-none focus:border-green" />
                <span className="text-xs text-muted">Please don&apos;t share your address, phone number or details about children.</span>
              </div>
            )}

            {flow && (
              <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-line-soft bg-surface px-4 py-3.5 text-[16px]">
                <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} className="m-0 h-[22px] w-[22px] flex-none accent-green" />
                <span>I&apos;m 18 or older</span>
              </label>
            )}
            {flow && error && <p role="alert" className="text-[13px] font-semibold text-warn">{error}</p>}
          </>
        )}

        {/* ───────── 1 of 3: LOCATION (explained before the phone asks) ───────── */}
        {show(1) && (
          <>
            <div aria-hidden="true" className="relative mx-auto mt-2 flex h-36 w-36 items-center justify-center rounded-full bg-green-tint">
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-green/15 text-green"><PinIcon size={30} /></span>
              <span className="absolute right-1 top-4 h-8 w-8 rounded-full bg-orange-tint" />
              <span className="absolute bottom-5 left-1 h-6 w-6 rounded-full bg-orange-tint" />
            </div>
            <div className="text-center">
              <h2 className="m-0 font-display text-[26px] font-extrabold">{flow ? "See who's around you" : "Where do you live now?"}</h2>
              <p className="mt-1.5 text-[15px] leading-normal text-muted">Nayboro uses your location to show questions, events and people near you.</p>
            </div>
            <div className="flex flex-col gap-2.5 rounded-[20px] border border-line-soft bg-surface p-4 text-[15px]">
              <span className="flex gap-2.5"><span className="text-green"><CheckIcon /></span>Others only see your area, like &ldquo;Dallas area.&rdquo; Never your exact location.</span>
              <span className="flex gap-2.5"><span className="text-green"><CheckIcon /></span>Moving? Change your area anytime in Settings.</span>
            </div>

            {now && !typing && (
              <div className="flex items-center gap-2.5 rounded-2xl bg-green-tint px-3.5 py-3 text-green">
                <CheckIcon size={18} />
                <span className="flex flex-col"><span className="text-[15px] font-semibold">You&apos;re in {now.name}, {now.state}</span><span className="text-[13px] font-medium">Part of {now.metro_name}</span></span>
              </div>
            )}

            {typing && (
              <div className="flex flex-col gap-2">
                {locNote && <p className="text-[13px] font-semibold text-orange-text">{locNote}</p>}
                <label htmlFor="citySearch" className="text-[13px] font-bold">Your city or ZIP</label>
                <div className="flex h-[52px] items-center rounded-2xl border-2 border-line bg-surface px-4 focus-within:border-green">
                  <input id="citySearch" ref={cityRef} type="text" autoComplete="off" value={cityQuery} onChange={(e) => setCityQuery(e.target.value)} placeholder="e.g. Fremont or 94538" className="min-w-0 flex-1 bg-transparent text-base outline-none" />
                </div>
                <div className="flex flex-col gap-1.5" aria-live="polite">
                  {filteredCities.map((c) => (
                    <button key={`${c.id}-${c.zip ?? ""}`} aria-pressed={now?.id === c.id} onClick={() => setNow(c)}
                      className={`flex min-h-[52px] w-full flex-col items-start justify-center rounded-2xl border-2 px-4 py-2 text-left ${now?.id === c.id ? "border-green bg-green-tint" : "border-line-soft bg-surface"}`}>
                      <b className="text-[15px]">{c.name}, {c.state}{c.zip ? ` ${c.zip}` : ""}</b>
                      <span className="text-xs text-muted">{c.metro_name}</span>
                    </button>
                  ))}
                  {cityQuery.trim().length >= 2 && cityResults && filteredCities.length === 0 && <span className="text-[13px] text-muted">No US city or ZIP matches that yet. Check the spelling.</span>}
                  {cityQuery.trim().length < 2 && <span className="text-[13px] text-muted">Type at least 2 letters of your city, or your 5-digit ZIP.</span>}
                </div>
              </div>
            )}
          </>
        )}

        {/* ───────── 2 of 3: HOMETOWN ───────── */}
        {show(2) && (
          <>
            {flow ? <Heading title="Where's home for you?" lead="We'll help you find people from there who live near you." /> : <h2 className="m-0 mt-2 border-t border-line-soft pt-5 text-[15px] font-bold">Hometowns</h2>}

            {roots.map((p) => (
              <div key={p.id} className="flex flex-col gap-1.5">
                <span className="text-[13px] font-bold">{p === roots[0] ? "Hometown" : "Another place"}</span>
                <span className="flex h-[52px] items-center gap-2.5 rounded-2xl border-2 border-green bg-surface pl-4 pr-1">
                  <span className="text-green"><PinIcon /></span>
                  <span className="min-w-0 flex-1 truncate text-base">{p.city}, {p.region}, {p.country}</span>
                  <button aria-label={`Remove ${p.city}`} onClick={() => { const r = roots.filter((x) => x.id !== p.id); setRoots(r); setAdding(r.length === 0); }} className="flex h-11 w-11 items-center justify-center text-muted"><XIcon /></button>
                </span>
              </div>
            ))}

            {searching && (
              <div className="flex flex-col gap-2">
                <label htmlFor="rootSearch" className="text-[13px] font-bold">{roots.length ? "Another place you call home" : "Hometown"}</label>
                <div className="flex h-[52px] items-center gap-2.5 rounded-2xl border-2 border-line bg-surface px-4 text-muted focus-within:border-green">
                  <PinIcon />
                  <input id="rootSearch" ref={searchRef} type="text" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="City, area, PIN or ZIP code" className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none" />
                </div>
                <div className="flex flex-col gap-0.5 rounded-[18px] border border-line-soft bg-surface p-1.5">
                  {!query.trim() && <div className="p-3.5 text-sm text-muted">Type a city, a neighbourhood, or a PIN or ZIP code. Pick the place you feel you are from.</div>}
                  {query.trim() && results && results.length === 0 && <div className="p-3.5 text-sm text-muted">{alreadyHave ? `That's ${alreadyHave}, which is already on your list.` : "No match yet. Try your PIN or ZIP code, or a nearby bigger city."}</div>}
                  {query.trim() && results?.map((p) => (
                    <button key={`${p.id}-${p.via ?? ""}`} onClick={() => { setRoots([...roots, { ...p, via: null }]); setAdding(false); setQuery(""); }} className="flex min-h-[60px] w-full items-center gap-3.5 rounded-[14px] px-3.5 py-2.5 text-left hover:bg-ground">
                      <span className="h-[22px] w-[22px] flex-none rounded-full border-2 border-radio" />
                      <span><b className="block text-base">{p.via ?? p.city}</b><small className="text-[13px] text-muted">{p.via ? `${p.city}, ${p.region}, ${p.country}` : `${p.region}, ${p.country}`}</small></span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {!searching && roots.length < maxHometowns && (
              <button onClick={() => { setAdding(true); setTimeout(() => searchRef.current?.focus(), 30); }} className="flex min-h-11 items-center gap-1.5 self-start text-[15px] font-bold text-green">
                <PlusIcon />Add another place
              </button>
            )}

            {roots[0] && (
              <div className="flex flex-col gap-2.5">
                <span className="text-[15px] font-bold">Show on my profile as</span>
                <div className="grid grid-cols-2 gap-2">
                  {levels.map(([v, name, hint]) => (
                    <button key={v} aria-pressed={level === v} aria-label={`${name}, ${hint}`} onClick={() => setLevel(v)}
                      className={`flex min-h-[52px] min-w-0 items-center justify-center rounded-2xl border-2 px-3 text-center text-[15px] font-semibold [overflow-wrap:anywhere] ${level === v ? "border-green bg-green-tint text-green" : "border-line bg-surface"}`}>
                      {name}
                    </button>
                  ))}
                </div>
                <span className="text-[13px] leading-snug text-muted">
                  {level === "hidden" ? "Hidden from your profile. We still use it quietly to suggest people from home, without ever showing it."
                    : level === "city" ? "People see your city." : level === "state" ? "People see your state, not your city." : "People see only your country."}
                </span>
                <span className="mt-1 text-xs font-bold tracking-[1px] text-muted">HOW OTHERS SEE YOU</span>
                <div className="flex items-center gap-3 rounded-[18px] border border-line-soft bg-surface p-3.5">
                  <Avatar photo={photo?.url ?? photoUrl ?? undefined} first={first} />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-[16px]"><b>{displayName}</b><span className="text-[14px] text-muted"> · {shownRoot ? `From ${shownRoot} · ` : ""}Lives near {areaLabel}</span></span>
                    {firstThree && <span className="text-[13px] font-semibold text-green">{firstThree}</span>}
                  </span>
                </div>
              </div>
            )}
          </>
        )}

        {/* ───────── 3 of 3: INTERESTS ───────── */}
        {show(3) && (
          <>
            {flow ? <Heading title="What are you into?" lead="Pick three or more. We use them to find people nearby you'd get along with." /> : <h2 className="m-0 mt-2 border-t border-line-soft pt-5 text-[15px] font-bold">Interests <span className="font-medium text-muted">(pick {MIN_INTERESTS} or more)</span></h2>}
            <div className="flex flex-col gap-3.5">
              {groups.map((g) => {
                const open = expanded[g.title];
                const shown = open ? g.items : g.items.slice(0, VISIBLE);
                const n = g.items.filter((i) => picked.includes(i.id)).length;
                return (
                  <div key={g.title} className="flex flex-col gap-3 rounded-[20px] border border-line-soft bg-surface p-4">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-[17px] font-bold">{g.title}</span>
                      <span className="rounded-full bg-green-tint px-2.5 py-1 text-xs font-bold text-green">{n ? `${n} picked` : "None yet"}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {shown.map((i) => {
                        const on = picked.includes(i.id);
                        return (
                          <button key={i.id} aria-pressed={on} onClick={() => setPicked(on ? picked.filter((x) => x !== i.id) : [...picked, i.id])}
                            className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 px-4 text-[15px] font-semibold ${on ? "border-green bg-green text-white" : "border-ground bg-ground"}`}>
                            {on && <CheckIcon />}{i.label}
                          </button>
                        );
                      })}
                      {!open && g.items.length > VISIBLE && (
                        <button onClick={() => setExpanded({ ...expanded, [g.title]: true })} className="min-h-11 px-2.5 text-sm font-bold text-green">Show {g.items.length - VISIBLE} more</button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {flow && error && <p role="alert" className="text-[13px] font-semibold text-warn">{error}</p>}
          </>
        )}

        {/* ───────── DONE ───────── */}
        {flow && step === 4 && (
          <>
            <LogoMark size={72} />
            <Heading title={editing ? "Profile saved" : `You're in, ${first.trim() || "friend"}!`} lead="Here's how your profile looks to others." />
            <div className="flex w-full flex-col gap-3 rounded-3xl border border-line-soft bg-surface p-[18px] text-left">
              <div className="flex items-center gap-3">
                <Avatar photo={photo?.url} first={first} />
                <div><div className="text-lg font-bold">{displayName}</div><div className="text-[13px] text-muted">{[shownRoot && `From ${shownRoot}`, `Lives near ${areaLabel}`].filter(Boolean).join(" · ")}</div></div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {picked.slice(0, 4).map((id) => <span key={id} className="rounded-full bg-green-tint px-2.5 py-1 text-xs font-bold text-green">{labels.get(id)}</span>)}
              </div>
            </div>
          </>
        )}
      </section>

      {!flow && (
          <div className="flex flex-col gap-2 border-t border-line-soft bg-ground px-5 pb-6 pt-3">
            {error && <p role="alert" className="text-center text-[13px] font-semibold text-warn">{error}</p>}
            {why && <span className="text-center text-[13px] font-semibold text-muted">{why}</span>}
            {mode === "area" && (
              <button onClick={() => { if (typing) { setTyping(false); setLocNote(null); findCity(); } else { setTyping(true); setTimeout(() => cityRef.current?.focus(), 30); } }} className="h-11 text-[15px] font-bold text-green">
                {typing ? (locating ? "Finding your area..." : "Use my location instead") : "Enter my city instead"}
              </button>
            )}
            <div className="flex gap-2.5">
              <button onClick={leave} className="h-14 flex-1 rounded-[18px] border-2 border-line bg-surface text-[17px] font-bold">Cancel</button>
              <button onClick={saveEdit} disabled={saving || !!why} className="h-14 flex-[2] rounded-[18px] bg-green text-[17px] font-bold text-white disabled:cursor-not-allowed disabled:bg-line disabled:text-muted">{saving ? "Saving..." : "Save"}</button>
            </div>
          </div>
      )}
      {flow && (
      <div className="flex flex-col gap-2 border-t border-line-soft bg-ground px-5 pb-6 pt-3">
        {step === 3 && (
          <div className="flex items-center gap-2.5">
            <span>{Array.from({ length: MIN_INTERESTS }, (_, i) => i).map((i) => <i key={i} className={`mr-1 inline-block h-2 w-[22px] rounded ${i < picked.length ? "bg-green" : "bg-line"}`} />)}</span>
            <span className="text-[13px] font-semibold text-green">{picked.length >= MIN_INTERESTS ? `${picked.length} picked. You can change these later.` : `Pick ${MIN_INTERESTS - picked.length} more to continue`}</span>
          </div>
        )}
        {step === 0 && (!first.trim() || !adult) && (
          <span className="text-center text-[13px] font-semibold text-muted">{!first.trim() ? "Add your first name to continue." : "Nayboro is for people 18 and older. Tick the box to continue."}</span>
        )}
        <button onClick={next.onClick} disabled={next.disabled} className="flex h-14 items-center justify-center gap-2 rounded-[18px] bg-green text-[17px] font-bold text-white disabled:cursor-not-allowed disabled:bg-line disabled:text-muted">{next.label}</button>
        {step === 0 && (
          <span className="text-center text-[13px] text-muted">
            By continuing you agree to the <a href="/terms" target="_blank" rel="noopener" className="font-semibold text-green underline">Terms</a> and{" "}
            <a href="/privacy" target="_blank" rel="noopener" className="font-semibold text-green underline">Privacy Policy</a>.
          </span>
        )}
        {step === 1 && (
          <button onClick={() => { const t = !typing; setTyping(t); setLocNote(null); if (t) setTimeout(() => cityRef.current?.focus(), 30); }} className="h-11 text-[15px] font-bold text-green">
            {typing ? "Use my location instead" : now ? "Not right? Enter my city" : "Enter my city instead"}
          </button>
        )}
        {step === 2 && <span className="text-center text-[13px] text-muted">You can change this anytime in Settings.</span>}
      </div>
      )}
    </div>
  );
}

function Heading({ title, lead }: { title: string; lead: string }) {
  return (
    <div>
      <h1 className="m-0 font-display text-[26px] font-extrabold leading-[1.05] tracking-[-0.5px]">{title}</h1>
      <p className="mt-1.5 text-[15px] leading-normal text-muted">{lead}</p>
    </div>
  );
}

function Avatar({ photo, first }: { photo?: string; first: string }) {
  return (
    <div className="flex h-12 w-12 flex-none items-center justify-center overflow-hidden rounded-full bg-orange-tint font-display text-lg font-extrabold text-ink">
      {/* eslint-disable-next-line @next/next/no-img-element -- local preview of an unsaved photo */}
      {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : (first.trim()[0] ?? "?").toUpperCase()}
    </div>
  );
}

const svg = { "aria-hidden": true, fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const;
const BackIcon = () => <svg {...svg} width="20" height="20" viewBox="0 0 24 24" strokeWidth="2"><path d="M15 18l-6-6 6-6" /></svg>;
const XIcon = ({ size = 16 }: { size?: number }) => <svg {...svg} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2.6"><path d="M7 7l10 10M17 7L7 17" /></svg>;
const PlusIcon = ({ size = 18 }: { size?: number }) => <svg {...svg} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2.2"><path d="M12 5v14M5 12h14" /></svg>;
const CheckIcon = ({ size = 16 }: { size?: number }) => <svg {...svg} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2.6"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
const PinIcon = ({ size = 20 }: { size?: number }) => <svg {...svg} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>;
const PersonIcon = () => <svg {...svg} width="34" height="34" viewBox="0 0 24 24" strokeWidth="1.8"><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4.2-6 8-6s7 2 8 6" /></svg>;
