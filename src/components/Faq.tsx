/** The public FAQ, shown on the Help page. One list, one wording. */
export const FAQ_ITEMS: [string, string][] = [
  ["Who is Nayboro for?", "Anyone 18 or older who wants to meet people from their hometown nearby. Nayboro is built for Indian families and professionals, wherever they live now."],
  ["Where is Nayboro available?", "Everywhere. Join from wherever you live; Nayboro connects you with people from your hometown who live near you."],
  ["What does it cost?", "Nayboro is free. If paid features ever arrive, the core community stays free."],
  ["Is it an app?", "Nayboro works in your phone and desktop browser today. Native apps come later."],
  ["How do you keep people safe?", "Chats open only after a hello is accepted, exact locations are never shown, small group counts are never displayed, and blocking removes you from each other completely. Reports are reviewed by our team."],
  ["How do I get started?", "Tap Get started, create your account, and tell us your city and hometown. That is all it takes."],
];

export function FaqSection() {
  return (
    <section aria-labelledby="faq" className="flex flex-col gap-4">
      <h2 id="faq" className="m-0 font-display text-[26px] font-extrabold tracking-[-0.5px] xl:text-[32px]">Questions, answered</h2>
      <div className="grid gap-3 md:grid-cols-2">
        {FAQ_ITEMS.map(([q, a]) => (
          <div key={q} className="rounded-[24px] border border-teal-line bg-white p-5">
            <h3 className="m-0 text-[17px] font-bold">{q}</h3>
            <p className="m-0 mt-1.5 text-[15px] leading-relaxed text-muted">{a}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
