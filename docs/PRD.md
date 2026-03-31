📄 PRD.md — AI 기반 할 일 관리 서비스
1. 📌 제품 개요
1.1 제품명

AI 기반 스마트 할 일 관리 서비스 (가칭: Smart Todo AI)

1.2 목표

사용자의 할 일을 효율적으로 관리하고, AI를 활용해 자동 생성 및 분석 기능을 제공하여 생산성을 향상시킨다.

1.3 핵심 가치
간편한 할 일 관리 (CRUD + 필터/검색/정렬)
AI 기반 자동화 (할 일 생성 및 요약)
직관적인 UI/UX
2. 🎯 주요 기능 (Features)
2.1 인증 기능 (Authentication)
이메일/비밀번호 기반 회원가입 및 로그인
Supabase Auth 활용
기능 요구사항
회원가입 (email, password)
로그인 / 로그아웃
세션 유지
인증 실패 처리 (에러 메시지)
2.2 할 일 관리 (CRUD)
데이터 필드
필드명	타입	설명
id	uuid	PK
user_id	uuid	사용자 ID (FK)
title	string	할 일 제목
description	text	상세 설명
created_at	timestamp	생성일
due_date	timestamp	마감일
priority	enum	high / medium / low
category	string[]	카테고리
completed	boolean	완료 여부
기능 요구사항
할 일 생성(Create)
할 일 목록 조회(Read)
할 일 수정(Update)
할 일 삭제(Delete)
2.3 검색 / 필터 / 정렬
검색
title, description 기반 full-text 검색
필터
우선순위: high / medium / low
카테고리: 업무 / 개인 / 학습 등
상태:
진행중 (completed = false && due_date >= now)
완료 (completed = true)
지연 (completed = false && due_date < now)
정렬
우선순위순
마감일순
생성일순
2.4 AI 할 일 생성 기능
설명

사용자가 자연어로 입력하면 AI가 구조화된 데이터로 변환

입력 예
내일 오전 10시에 팀 회의 준비
출력 예
{
  "title": "팀 회의 준비",
  "description": "내일 오전 10시에 있을 팀 회의를 위해 자료 작성하기",
  "created_date": "2026-03-26T09:00:00",
  "due_date": "2026-03-27T10:00:00",
  "priority": "high",
  "category": ["업무"],
  "completed": false
}
처리 로직
사용자 입력
Gemini API 호출
JSON 파싱
유효성 검사
DB 저장
2.5 AI 요약 및 분석
기능
일일 요약
주간 분석
일일 요약
오늘 완료된 작업
남은 작업
주간 분석
총 작업 수
완료율 (%)
카테고리별 분포
3. 🖥 화면 구성 (UI/UX)
3.1 로그인 / 회원가입 페이지
이메일 입력
비밀번호 입력
로그인 / 회원가입 버튼
에러 메시지
3.2 메인 할 일 관리 화면
구성 요소
헤더 (사용자 정보, 로그아웃)
할 일 입력 폼
AI 입력창
검색 바
필터 드롭다운
정렬 옵션
할 일 리스트
AI 요약 버튼
3.3 (확장) 통계 및 분석 화면
주간 완료율 차트
카테고리별 비율
활동량 그래프
4. 🛠 기술 스택
Frontend
Next.js (App Router)
Tailwind CSS
shadcn/ui
Backend
Supabase (DB + Auth)
AI
Google Gemini API
5. 🗄 데이터베이스 설계 (Supabase)
5.1 users (Supabase Auth 사용)

기본 제공 테이블 사용

5.2 todos 테이블
create table todos (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references auth.users(id) on delete cascade,
  title text not null,
  description text,
  created_at timestamp default now(),
  due_date timestamp,
  priority text check (priority in ('high', 'medium', 'low')),
  category text[],
  completed boolean default false
);
5.3 인덱스
create index idx_todos_user_id on todos(user_id);
create index idx_todos_due_date on todos(due_date);
create index idx_todos_priority on todos(priority);
6. 🔌 API 설계
6.1 Auth
Supabase Auth 사용
6.2 Todos API
GET /todos
목록 조회
POST /todos
생성
PUT /todos/:id
수정
DELETE /todos/:id
삭제
6.3 AI API
POST /api/ai/generate
자연어 → 할 일 변환
POST /api/ai/summary
요약 및 분석
7. 🔐 권한 및 보안
Row Level Security (RLS) 적용
create policy "Users can manage their todos"
on todos
for all
using (auth.uid() = user_id);
8. ⚙️ 상태 관리
React Query or Zustand 사용 권장
9. 🚀 향후 확장
캘린더 연동
알림 기능 (Push, Email)
협업 기능 (공유 Todo)
모바일 앱