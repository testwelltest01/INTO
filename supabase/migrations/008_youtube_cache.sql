-- =====================================================================
--  008: 유튜브 실시간 예배·영상 목록 (이미 운영 중인 DB에 1회 실행)
--   youtube_cache: 유튜브에서 받아 온 결과를 잠깐 저장해 모두가 나눠 씀
--   (유튜브의 하루 사용량을 아끼기 위한 것. 지워도 다시 채워짐)
-- =====================================================================
create table if not exists public.youtube_cache (
  id          text primary key,
  data        jsonb,                                          -- 받아 온 결과
  fetched_at  timestamptz,                                    -- 결과를 받은 시각
  tried_at    timestamptz not null default 'epoch'            -- 마지막으로 유튜브에 물어본 시각
);

-- 정책을 두지 않고 권한도 거둠 → 서버 함수(service_role)만 읽고 씀
alter table public.youtube_cache enable row level security;
revoke all on public.youtube_cache from anon, authenticated;
grant select, insert, update, delete on public.youtube_cache to service_role;
