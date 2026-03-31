/**
 * 서버 컴포넌트에서 사용할 Supabase 클라이언트를 생성한다.
 */

import { cookies } from "next/headers"
import { createServerClient } from "@supabase/ssr"
import type { CookieOptions } from "@supabase/ssr"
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
 * 서버 컴포넌트(또는 서버 액션)용 Supabase 클라이언트를 생성한다.
 * @returns Supabase 클라이언트
 */
export const createClient = async (): Promise<SupabaseClient> => {
  const { url, anonKey } = getPublicEnv()
  const cookieStore = await cookies()

  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        cookiesToSet.forEach(({ name, value, options }) => {
          cookieStore.set(name, value, options as CookieOptions)
        })
      },
    },
  })
}

