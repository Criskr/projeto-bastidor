import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

const admin = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const TABELAS = [
  "profiles",
  "channels",
  "channel_members",
  "content_types",
  "contents",
  "attachments",
  "comments",
  "invites",
] as const;

describe("schema: todas as tabelas existem e aceitam select vazio", () => {
  it.each(TABELAS)("%s", async (tabela) => {
    const { error } = await admin.from(tabela).select("*").limit(1);
    expect(error).toBeNull();
  });
});
