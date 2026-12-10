import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/** Who's signed in, asked of Supabase Auth once per request: the layout, the page and the tab bar share
 *  the answer (each used to ask again, one network trip after another). */
export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
});
