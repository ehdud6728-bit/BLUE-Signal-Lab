# FVG 코스피100 과거 구성종목 원본 확보 — 2025-01-09~2025-03-31

## 실행 정보

- GitHub Actions: [47498825186](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/actions/runs/47498825186)
- Workflow: BLUE FVG KOSPI100 dated source (READ ONLY)
- Main commit: `cfde3c78ba8e6b802fc647f6a4ef4cb5da0e773f`
- Artifact: `BLUE_FVG_KOSPI100_SOURCE` / ID `15923822924`
- Source: `KRX_VIA_PYKRX_1_2_9`, index `1034`
- Requested period: 2025-01-09 through 2025-03-31

## 실제 수집 결과

| 항목 | 결과 |
|---|---:|
| 요청 거래일 | 53 |
| 수신 거래일 | 53 |
| 거래일별 구성종목 | 매일 100개 |
| 종목-일 관측치 | 5,300 |
| 기간 내 고유 종목코드 | 101 |
| 중복 구성종목 | 0 |
| 자동 단위 테스트 | 7/7 통과 |
| DB 쓰기 | 0 |

2025-03-10 기준 KRX 반환 구성목록에서 005070이 추가되고 001570이 제외됐다. 이는 공급자가 반환한 날짜별 목록에서 관찰된 변화이며, 독립 공식 편입 이력으로 인증된 결과는 아니다.

## 기존 R8 원본과 대조

R8 고정 코호트 원본 ZIP(`BLUE_WAVE_R8_FIXED_COHORT.zip`, SHA-256 `8913c9fc016301966b09a78660771044a19f85e77468f8b1377f418e8a267204`)의 일봉과 종목코드·거래일별 종가를 비교했다.

| 항목 | 결과 |
|---|---:|
| R8에 대응 가격 행이 존재하고 종가가 일치 | 5,193 |
| R8 가격 행 미보유 | 107 |
| 종가 불일치 | 0 |
| KOSPI 지수 종가 일치 | 53/53일 |

미보유 107건은 002790 53일(BELOW_AMOUNT), 004990 53일(PREVIOUSLY_REVIEWED), 001570 2025-03-05 1일(R8에 해당 날짜 행 없음)이다. R8은 550개 고정 연구 코호트로, 코스피100 전체 모집단이 아니다. 따라서 R8에 행이 없다는 이유만으로 새 원본 행을 오류 처리하지 않는다.

앞선 2025-01-02~01-08 테스트 배치(500행, R8 종가 일치 490, 미보유 10)까지 합산하면 2025-01-02~03-31 누적 58거래일, 5,800 종목-일 행 중 5,683개 종가 일치, 117개 R8 행 미보유, 불일치 0건이다.

## 무결성 해시 및 보관

- Artifact ZIP SHA-256: `2030124e8e9222b2e67800942575e69d46f709adeea3bba3a9d3804fa48ade71`
- `source.json` SHA-256: `fec7007ecbfa71284173b29553ae89641e8330be6ed4d16cb0db5ff66ada7893`
- Canonical rows SHA-256: `73a65623df27af02bd52c4b843c8946cf9b08ba949f9ea809679e6395a37f009`
- Calendar SHA-256: `7780ca94477fe16cf6a5b86f1563c3705208c6787eb7f0028851d426decde502`
- R8 index history ZIP SHA-256: `e018cbfec1c8d77f8ba4e0746ac5575c967f495c98d3b755087ab65772c279ea`

원본 ZIP과 세부 감사 JSON은 개인 Library의 `/BLUE Signal Lab/2026-12-02 frozen research/`에 보관했다. 이 문서에는 공개 원시 가격을 포함하지 않는다.

## 한계 및 다음 단계

- Workflow는 53개 요청 거래일 모두에서 100개 구성종목과 양수 종가를 수신했지만, 각 행의 상태는 `REQUESTED_DATE_RECEIVED_NOT_INDEPENDENTLY_VERIFIED`다.
- R8 감사 상태는 `COMPUTED_NOT_INDEPENDENTLY_CERTIFIED`이며, R8 가격과 새 가격의 일치는 같은 KRX/pykrx 계열 자료 간 내부 일치성 검사다. 독립 공급자 가격 및 기업행위 검증을 대신하지 않는다.
- 공식 과거 편입 이력의 독립 확인과 독립 가격 대조가 끝나기 전 FVG 성과를 다시 계산하거나 전략으로 승격하지 않는다.
- 다음 read-only 수집 배치: **2025-04-01~2025-06-30**. 기존 검증 규칙과 R8 대조를 유지하고, 독립 검증 자료 확보를 병행한다.
- DB, 검색기, 매매 규칙, 기존 FVG 진입·손절·목표 기준은 변경하지 않았다.


## 1~3월 통합 원본 고정본
2025-01-02~03-31의 두 수집 배치(47498424271 및 47498825186)를 거래일 중복 없이 결합한 통합 ZIP을 생성하고 CRC, 58거래일/5,800 종목-일 행, 일별 100개 고유 구성원, rows/calendar canonical SHA, provenance를 재검증했다. 통합 ZIP SHA-256 `52dd6bd24e639df56eaa3c34fb4a75fdc66bfe06dfeda7586a76543ab1ebd6f0`, source.json SHA `f8b475a56e33099bcfeff989480079d6e80e1a30e4bfe496da4404bdbea4b3b2`, rows SHA `f3fbc0a7b7de573f4f109a8811a69404a1e9ee314c2fee92cea7facddb861682`, calendar SHA `1fc57e9abd6f14cfdc32d9d95180acaed8ab154640592aea1d857be63eaadaf7`. 개인 Library: `/BLUE Signal Lab/2026-12-02 frozen research/BLUE_FVG_KOSPI100_SOURCE_20250102_20250331_COMBINED.zip`, 세부 감사 `BLUE_FVG_KOSPI100_COMBINED_AUDIT_20250102_20250331.json`. R8 동일 공급원 대조 5,683 일치/117 미보유/0 불일치, 지수 58/58 일치. 독립 인증이 아니라는 기존 제한 유지.
