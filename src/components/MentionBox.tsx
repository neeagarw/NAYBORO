"use client";

import { useEffect, useRef, useState } from "react";
import { getClient } from "@/lib/supabase/client";
import { Avatar } from "@/components/ui";

export type MentionPerson = { id: string; display_name: string; photo_path: string | null };

/** People you can @mention in one question: its asker (unless anonymous) and its answerers, never you or anyone
 *  blocked. The database decides (mention_candidates); this only asks once per question. */
export function useMentionCandidates(questionId: string | null) {
  const [people, setPeople] = useState<MentionPerson[]>([]);
  useEffect(() => {
    if (!questionId) return;
    let live = true;
    getClient().rpc("mention_candidates", { p_question: questionId }).then(({ data }) => {
      if (live) setPeople((data ?? []) as MentionPerson[]);
    });
    return () => { live = false; };
  }, [questionId]);
  return people;
}

/** The ids of everyone written as "@Name" in the text (only from the allowed list). */
export function mentionedIds(text: string, people: MentionPerson[]) {
  return people.filter((p) => text.includes(`@${p.display_name}`)).map((p) => p.id);
}

/** A text box where typing "@" lists the people in this question; picking one writes "@Priya S. ". */
export function MentionBox({ id, value, onChange, people, maxLength, placeholder, className, rows, autoGrow = false, hint = true, autoFocus, label, onKeyDown, onBlur }: {
  id: string; value: string; onChange: (v: string) => void; people: MentionPerson[];
  maxLength: number; placeholder?: string; className: string;
  /** Inline comment style: start at one line and grow with the text (up to about 6 lines). */
  rows?: number; autoGrow?: boolean; hint?: boolean; autoFocus?: boolean; label?: string;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onBlur?: (e: React.FocusEvent<HTMLTextAreaElement>) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);
  // The "@word" right before the caret, if any.
  const before = value.slice(0, caret);
  const m = /(^|\s)@([^\s@]{0,20})$/.exec(before);
  const query = m ? m[2].toLowerCase() : null;
  const matches = query === null ? [] : people.filter((p) => p.display_name.toLowerCase().startsWith(query) || p.display_name.toLowerCase().includes(" " + query)).slice(0, 5);

  function pick(p: MentionPerson) {
    const start = caret - (m ? m[2].length + 1 : 0);
    const next = `${value.slice(0, start)}@${p.display_name} ${value.slice(caret)}`.slice(0, maxLength);
    onChange(next);
    const pos = start + p.display_name.length + 2;
    requestAnimationFrame(() => { ref.current?.focus(); ref.current?.setSelectionRange(pos, pos); setCaret(pos); });
  }

  useEffect(() => {
    const el = ref.current;
    if (autoFocus && el) el.setSelectionRange(el.value.length, el.value.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!autoGrow || !el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 150)}px`;
  }, [value, autoGrow]);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <textarea ref={ref} id={id} maxLength={maxLength} value={value} placeholder={placeholder} className={className} rows={rows}
        autoFocus={autoFocus} aria-label={label} onKeyDown={onKeyDown} onBlur={onBlur}
        aria-describedby={people.length && hint ? `${id}-hint` : undefined}
        onChange={(e) => { onChange(e.target.value); setCaret(e.target.selectionStart); }}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
        onKeyUp={(e) => setCaret(e.currentTarget.selectionStart)} />
      {matches.length > 0 ? (
        <div role="listbox" aria-label="People to mention" className="flex flex-col overflow-hidden rounded-2xl border border-line-soft bg-surface">
          {matches.map((p) => (
            <button key={p.id} type="button" role="option" aria-selected="false" onClick={() => pick(p)}
              className="flex min-h-11 items-center gap-2.5 px-3 text-left text-[14px] font-semibold hover:bg-ground">
              <Avatar id={p.id} name={p.display_name} url={null} size={24} radius={999} />{p.display_name}
            </button>
          ))}
        </div>
      ) : people.length > 0 && hint && (
        <span id={`${id}-hint`} className="text-xs text-muted">Type @ to mention someone in this question.</span>
      )}
    </div>
  );
}
