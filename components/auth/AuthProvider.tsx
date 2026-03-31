"use client"

/**
 * Supabase 인증 상태를 구독하고 자식 트리에 제공하는 프로바이더이다.
 */

import * as React from "react"
import type { User } from "@supabase/supabase-js"

import { createClient } from "@/lib/supabse/client"

export type AuthContextValue = {
  user: User | null
  isLoading: boolean
}

const AuthContext = React.createContext<AuthContextValue | undefined>(undefined)

/**
 * 인증 컨텍스트를 제공하는 래퍼 컴포넌트이다.
 * @returns 자식을 감싼 프로바이더
 */
export const AuthProvider = ({
  children,
}: {
  children: React.ReactNode
}): React.JSX.Element => {
  const [user, setUser] = React.useState<User | null>(null)
  const [isLoading, setIsLoading] = React.useState(true)

  React.useEffect(() => {
    const supabase = createClient()

    /**
     * 초기 사용자 정보를 불러온다.
     */
    const init = async (): Promise<void> => {
      try {
        const { data } = await supabase.auth.getUser()
        setUser(data.user ?? null)
      } finally {
        setIsLoading(false)
      }
    }

    void init()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
      setIsLoading(false)
    })

    return () => subscription.unsubscribe()
  }, [])

  const value = React.useMemo<AuthContextValue>(() => ({ user, isLoading }), [user, isLoading])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

/**
 * 현재 Supabase 인증 사용자와 로딩 상태를 반환한다.
 * @returns 인증 컨텍스트 값
 */
export const useAuth = (): AuthContextValue => {
  const ctx = React.useContext(AuthContext)
  if (!ctx) {
    throw new Error("useAuth는 AuthProvider 내부에서만 사용해야 합니다.")
  }
  return ctx
}
