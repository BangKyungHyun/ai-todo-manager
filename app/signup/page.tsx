"use client"

/**
 * 사용자 회원가입 화면을 렌더링한다.
 */

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Lock, Mail, Sparkles, User } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAuth } from "@/components/auth/AuthProvider"
import { createClient } from "@/lib/supabse/client"

const SignupPage = (): React.JSX.Element => {
  /**
   * 회원가입 입력값과 제출 상태를 관리한다.
   * @returns 회원가입 UI
   */
  const router = useRouter()
  const { user, isLoading: isAuthLoading } = useAuth()
  const [fullName, setFullName] = React.useState<string>("")
  const [email, setEmail] = React.useState<string>("")
  const [password, setPassword] = React.useState<string>("")
  const [isSubmitting, setIsSubmitting] = React.useState<boolean>(false)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!isAuthLoading && user) {
      router.replace("/")
    }
  }, [isAuthLoading, user, router])

  const validate = (): string | null => {
    if (!fullName.trim()) return "이름을 입력해 주세요."
    if (!email.trim()) return "이메일을 입력해 주세요."
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return "올바른 이메일 형식을 입력해 주세요."
    if (!password) return "비밀번호를 입력해 주세요."
    if (password.length < 6) return "비밀번호는 최소 6자 이상 입력해 주세요."
    return null
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)

    const validationError = validate()
    if (validationError) {
      setErrorMessage(validationError)
      return
    }

    setIsSubmitting(true)
    try {
      const supabase = createClient()
      const emailRedirectTo =
        typeof window !== "undefined" ? `${window.location.origin}/login` : undefined

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
          },
          emailRedirectTo,
        },
      })

      if (error) {
        setErrorMessage("회원가입에 실패했어요. 입력 정보를 확인하고 다시 시도해 주세요.")
        return
      }

      if (data.session) {
        router.refresh()
        router.push("/")
        return
      }

      setSuccessMessage("회원가입이 완료되었습니다. 이메일 인증 후 로그인해 주세요.")
      setPassword("")
    } catch (error) {
      if (process.env.NODE_ENV !== "production") {
        console.error(error)
      }
      setErrorMessage("회원가입 중 문제가 발생했어요. 다시 시도해 주세요.")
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
            <CardTitle>회원가입</CardTitle>
          </CardHeader>

          <CardContent>
            <form className="space-y-4" onSubmit={handleSubmit}>
              <div className="space-y-2">
                <Label htmlFor="signup-name">이름</Label>
                <div className="relative">
                  <User className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                  <Input
                    id="signup-name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="홍길동"
                    autoComplete="name"
                    disabled={isSubmitting}
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="signup-email">이메일</Label>
                <div className="relative">
                  <Mail className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                  <Input
                    id="signup-email"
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
                <Label htmlFor="signup-password">비밀번호</Label>
                <div className="relative">
                  <Lock className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                  <Input
                    id="signup-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="비밀번호를 입력해 주세요"
                    autoComplete="new-password"
                    disabled={isSubmitting}
                    className="pl-9"
                  />
                </div>
              </div>

              {successMessage ? (
                <p className="text-sm text-primary" role="status">
                  {successMessage}
                </p>
              ) : null}

              {errorMessage ? (
                <p className="text-sm text-destructive" role="alert">
                  {errorMessage}
                </p>
              ) : null}

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? "가입 중..." : "회원가입"}
              </Button>

              <div className="text-center text-sm">
                <span className="text-muted-foreground">이미 계정이 있으신가요? </span>
                <Link
                  href="/login"
                  className="text-primary hover:underline underline-offset-4"
                  aria-disabled={isSubmitting}
                >
                  로그인
                </Link>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default SignupPage

