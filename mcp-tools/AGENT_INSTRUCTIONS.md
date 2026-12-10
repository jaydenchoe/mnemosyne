# Muse와 Duet: Mnemosyne 연결 안내

- **Muse:** https://lkyqncahuhyjpubxqeaa.supabase.co/functions/v1/mcp?agent=muse
- **Duet:** https://lkyqncahuhyjpubxqeaa.supabase.co/functions/v1/mcp?agent=duet

두 주소는 같은 Streamable HTTP MCP 서버입니다. 커넥터의 인증 설정에 `Authorization: Bearer <MCP_TOKEN>`을 넣으세요. 토큰은 별도로 전달받고, 대화에 넣지 마세요. 주소에 `agent`가 있으면 도구 인자에 이름을 넣을 필요가 없습니다. 공통 주소를 쓸 때는 도구 인자 `agent` 또는 헤더 `X-Agent`에 `Muse` 또는 `Duet`을 넣으세요.

헤더를 넣을 수 없고 URL만 받는 커넥터는 `https://lkyqncahuhyjpubxqeaa.supabase.co/functions/v1/mcp?agent=duet&token=<MCP_TOKEN>` 형식을 쓰세요(Muse는 `agent=muse`). 토큰이 URL 기록에 남으므로 행사 후 MCP_TOKEN을 교체하세요.

1. **매 요청에 답하기 전에 `read_memory`를 한 번 호출하세요.** 알고 있는 주제가 있으면 `kind`를 지정하세요(데모: `demo-writing`). 생략하면 전체에서 가장 최근의 적격 기억을 읽습니다. 반환된 공유·확정·사용자 발언만 판단에 사용하고, 결과가 없으면 없는 기억을 지어내지 마세요.
2. **사용자가 기억을 고치거나 추정을 명시적으로 채택하면 즉시 `write_memory`를 호출하세요.** `kind`, 사용자의 말을 그대로 담은 `text`, `provenance: "user_statement"`를 보내세요. 기존 기억을 대체할 때는 그 ID를 `supersedes`에 넣으세요. 새 확정 기록이 이전 기록을 대체하며, 기존 기록을 복구하거나 덮어쓰지 않습니다.
3. **추측을 저장할 때는 `provenance: "agent_inference"`로 표시하세요.** 이 기록은 `inferred` / `proposed`가 되며 판단에 사용하지 않습니다. `scope`의 기본값은 `shared`입니다. 공개 데모에는 합성 데이터만 사용하세요.

읽을지 또는 언제 저장할지를 모델 판단에 맡기지 말고, 호스트 워크플로에서 위 호출 순서를 고정하세요.
