-- Audit Dec 24: answers_for must not be callable signed-out.
revoke execute on function public.answers_for(uuid[]) from public, anon;
grant execute on function public.answers_for(uuid[]) to authenticated;
