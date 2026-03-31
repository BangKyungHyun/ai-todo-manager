"use client"

/**
 * 클라이언트 컴포넌트에서 사용할 Supabase 클라이언트를 생성한다.
 */

import { createBrowserClient } from "@supabase/ssr"
import type { SupabaseClient } from "@supabase/supabase-js"

const getPublicEnv = (): { url: string; anonKey: string } => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

  if (!url || !anonKey) {
    throw new Error(
      "Supabase 환경변수가 설정되지 않았습니다. NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY를 확인해 주세요."
    )
  }

  return { url, anonKey }
}

/**
 * 클라이언트 컴포넌트용 Supabase 클라이언트를 생성한다.
 * @returns Supabase 클라이언트
 */
export const createClient = (): SupabaseClient => {
  const { url, anonKey } = getPublicEnv()
  return createBrowserClient(url, anonKey)
}

