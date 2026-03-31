"use client"

/**
 * 앱 전역 클라이언트 프로바이더를 묶는 컴포넌트이다.
 */

import * as React from "react"

import { AuthProvider } from "@/components/auth/AuthProvider"

/**
 * 전역 프로바이더로 자식을 감싼다.
 * @returns 프로바이더 트리
 */
export const Providers = ({ children }: { children: React.ReactNode }): React.JSX.Element => {
  return <AuthProvider>{children}</AuthProvider>
}
