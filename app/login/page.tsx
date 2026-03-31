"use client"

/**
 * 사용자 로그인 화면을 렌더링한다.
 */

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { Lock, Mail, Sparkles } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAuth } from "@/components/auth/AuthProvider"
import { createClient } from "@/lib/supabse/client"

const LoginPage = (): React.JSX.Element => {
  /**
   * 로그인 폼의 제출 상태와 입력값을 관리한다.
   * @returns 로그인 UI
   */
  const router = useRouter()
  const { user, isLoading: isAuthLoading } = useAuth()
  const [email, setEmail] = React.useState<string>("")
  const [password, setPassword] = React.useState<string>("")
  const [isSubmitting, setIsSubmitting] = React.useState<boolean>(false)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!isAuthLoading && user) {
      router.replace("/")
    }
  }, [isAuthLoading, user, router])

  const validate = (): string | null => {
    if (!email.trim()) return "이메일을 입력해 주세요."
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return "올바른 이메일 형식을 입력해 주세요."
    if (!password.trim()) return "비밀번호를 입력해 주세요."
    return null
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault()
    setErrorMessage(null)

    const validationError = validate()
    if (validationError) {
      setErrorMessage(validationError)
      return
    }

    setIsSubmitting(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })

      if (error) {
        setErrorMessage("이메일 또는 비밀번호가 올바르지 않습니다.")
        return
      }

      router.refresh()
      router.push("/")
    } catch (err) {
      if (process.env.NODE_ENV !== "production") {
        console.error(err)
      }
      setErrorMessage("로그인 중 문제가 발생했어요. 다시 시도해 주세요.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center gap-3">
          <div className="size-11 rounded-xl bg-primary/10 ring-1 ring-primary/20 flex items-center justify-center">
            <Sparkles className="size-5 text-primary" />
          </div>
          <div>
            <div className="text-lg font-semibold text-foreground">Smart Todo AI</div>
            <div className="text-sm text-muted-foreground">AI로 더 빠르게 할 일을 정리하세요.</div>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>로그인</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={handleSubmit}>
              <div className="space-y-2">
                <Label htmlFor="email">이메일</Label>
                <div className="relative">
                  <Mail className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    disabled={isSubmitting}
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">비밀번호</Label>
                <div className="relative">
                  <Lock className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="비밀번호를 입력해 주세요"
                    autoComplete="current-password"
                    disabled={isSubmitting}
                    className="pl-9"
                  />
                </div>
              </div>

              {errorMessage ? (
                <p className="text-sm text-destructive" role="alert">
                  {errorMessage}
                </p>
              ) : null}

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? "로그인 중..." : "로그인"}
              </Button>

              <div className="text-center text-sm">
                <span className="text-muted-foreground">회원이 아니신가요? </span>
                <Link
                  href="/signup"
                  className="text-primary hover:underline underline-offset-4"
                  aria-disabled={isSubmitting}
                >
                  회원 가입
                </Link>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default LoginPage

