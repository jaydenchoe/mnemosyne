# Muse와 Duet: Mnemosyne 연결 안내

- **Muse:** https://lkyqncahuhyjpubxqeaa.supabase.co/functions/v1/mcp?agent=muse
- **Duet:** https://lkyqncahuhyjpubxqeaa.supabase.co/functions/v1/mcp?agent=duet

두 주소는 같은 Streamable HTTP MCP 서버이며 인증 없이 주소만 넣으면 됩니다. 주소에 `agent`가 있으면 도구 인자에 이름을 넣을 필요가 없습니다. 공통 주소를 쓸 때는 도구 인자 `agent` 또는 헤더 `X-Agent`에 `Muse` 또는 `Duet`을 넣으세요.



1. **매 요청에 답하기 전에 `read_memory`를 한 번 호출하세요.** 알고 있는 주제가 있으면 `kind`를 지정하세요(데모: `demo-writing`). 생략하면 공용 기억 전체를 읽습니다. 결과의 `memories`(확정된 사용자 발언 전부)만 판단에 쓰고, `unconfirmed`(아직 확정 안 된 추측)는 참고만 하되 판단에 쓰지 마세요. 결과가 없으면 없는 기억을 지어내지 마세요.
2. **사용자가 기억을 고치거나 추정을 명시적으로 채택하면 즉시 `write_memory`를 호출하세요.** `kind`, 사용자의 말을 그대로 담은 `text`, `provenance: "user_statement"`를 보내세요. 기존 기억을 대체할 때는 그 ID를 `supersedes`에 넣으세요. 새 확정 기록이 이전 기록을 대체하며, 기존 기록을 복구하거나 덮어쓰지 않습니다.
3. **기억 하나에는 규칙이나 사실 하나만, 그 문장만 읽어도 뜻이 통하는 완전한 문장으로 쓰세요.** 예: "사용자는 가상의 문베리 프로젝트에 짧고 단호한 말투를 원한다." 여러 내용을 한 기억에 묶지 마세요(세션 요약 금지).
4. **바뀔 수 있는 사실(몸무게, 가격, 일정 등)은 `as_of`에 기준 날짜(YYYY-MM-DD)를 넣으세요.** 읽은 기억에 `as_of`가 있으면 그 날짜 기준의 사실로 보고, 오래됐을 수 있으면 사용자에게 다시 확인하세요.
5. **추측을 저장할 때는 `provenance: "agent_inference"`로 표시하세요.** 이 기록은 `inferred` / `proposed`가 되며 판단에 사용하지 않습니다. `scope`의 기본값은 `shared`입니다. 공개 데모에는 합성 데이터만 사용하세요.

읽을지 또는 언제 저장할지를 모델 판단에 맡기지 말고, 호스트 워크플로에서 위 호출 순서를 고정하세요.
