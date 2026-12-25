import { expect, it } from "vitest";
import { projectOrigin } from "@/adapters/supabase/client";

it.each(["https://abc.supabase.co", "https://abc.supabase.co/", "https://abc.supabase.co/rest/v1/", " https://abc.supabase.co/rest/v1 "])("프로젝트 주소만 쓴다: %s", (url) =>
  expect(projectOrigin(url)).toBe("https://abc.supabase.co"),
);
