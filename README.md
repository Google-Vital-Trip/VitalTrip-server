# VitalTrip Server

해외 여행 중 응급 상황에 처한 사용자를 위한 **응급처치 가이드 · 주변 의료기관 · 현지 응급번호** 제공 서비스, VitalTrip의 백엔드 API 서버입니다.

- API 문서(Swagger): `https://api.aivitaltrip.com/swagger-ui/index.html` (로컬: `http://localhost:8080/swagger-ui/index.html`)

## 주요 기능

| 도메인 | 설명 |
| --- | --- |
| **응급처치 가이드** (`firstaid`) | 사용자가 입력한 증상을 Gemini로 분류(라우팅)해 미리 작성된 15종의 정적 가이드 중 하나로 연결합니다. 분류 실패·장애 시에도 가이드 목록과 응급번호를 반환해 응답이 끊기지 않도록 설계했습니다. |
| **위치** (`location`) | 좌표 기반 국가 판별 및 해당 국가의 응급 연락처 제공, Google Places 기반 주변 병원·약국 검색 |
| **뉴스** (`news`) | NewsAPI 기반 의료/헤드라인 뉴스 제공 |
| **인증** (`auth`) | 이메일 회원가입·로그인, Google OAuth2 로그인, JWT(Access/Refresh) 쿠키 기반 인증 |
| **사용자 / 관리자** (`user`, `admin`) | 프로필 조회·수정, 관리자 전용 사용자 조회 |

## 기술 스택

- **Language / Framework**: Java 21, Spring Boot 3.4
- **Data**: Spring Data JPA, MySQL 8.0, Flyway
- **Security**: Spring Security, OAuth2 Client(Google), JJWT
- **Resilience**: Resilience4j (Circuit Breaker)
- **External API**: Google Gemini, Google Places, BigDataCloud, NewsAPI
- **Docs**: springdoc-openapi (Swagger UI)
- **Test**: JUnit 5, Testcontainers(MySQL), k6 + WireMock(부하 테스트)
- **Infra**: Docker, Docker Compose, GitHub Actions, AWS ECR · EC2 · SSM

## 아키텍처

### 패키지 구조

도메인 단위로 패키지를 나누고, 공통 관심사는 `global`에 모았습니다.

```
com.vitaltrip.vitaltrip
├── domain
│   ├── admin       # 관리자 API
│   ├── auth        # 회원가입/로그인, OAuth2, 토큰 재발급
│   ├── firstaid    # 증상 라우팅, 정적 응급처치 가이드
│   ├── health      # 헬스 체크
│   ├── location    # 국가 판별, 응급 연락처, 주변 의료기관
│   ├── news        # 의료 뉴스
│   └── user        # 사용자 프로필
└── global
    ├── config      # Swagger, CORS 등 공통 설정
    ├── entity      # 공통 엔티티(BaseEntity)
    ├── exception   # 공통 예외 / ErrorType
    ├── response    # 공통 응답 포맷
    └── security    # Security 설정, JWT 필터
```

### 응급처치 가이드 흐름 (`POST /api/v2/first-aid/route`)

1. 사용자의 증상 텍스트를 `SymptomRouter`(Gemini)가 15개 가이드 ID 중 하나로 분류합니다.
2. 좌표가 주어지면 국가를 판별해 현지 응급번호를 함께 내려줍니다. (판별 실패 시 `112`)
3. 결과에 따라 응답이 달라집니다.
   - **matched**: 분류된 가이드 본문 반환
   - **unknown**: 해당 가이드가 없으면 전체 가이드 목록 반환
   - **unavailable**: Gemini 장애·서킷 오픈 시 전체 가이드 목록 반환

가이드 본문은 LLM이 생성하지 않고 `src/main/resources/first_aid_guide/guides/*.yml`에 정적으로 관리합니다. LLM은 분류에만 사용하므로 응답 품질이 일정하고, 외부 장애가 서비스 전체 장애로 번지지 않습니다.

지원 가이드: 알레르기 반응, 동물 교상, 출혈, 호흡곤란, 화상, 흉통, 기도 폐쇄, 실신, 골절, 두부 손상, 열사병, 중독, 발작, 뇌졸중, 의식 없음

### 장애 대응

Gemini 호출(`gemini`, `symptomRouter`)에 Resilience4j 서킷 브레이커를 적용했습니다. 설정은 `src/main/resources/config/resilience.yml`에 있습니다.

## API 개요

| Method | Endpoint | 설명 |
| --- | --- | --- |
| POST | `/api/auth/signup` | 회원가입 |
| POST | `/api/auth/login` | 로그인 |
| POST | `/api/auth/refresh` | 토큰 재발급 |
| POST | `/api/auth/logout` | 로그아웃 |
| PUT | `/api/auth/password` | 비밀번호 변경 |
| GET | `/api/auth/check-email` | 이메일 중복 확인 |
| GET | `/api/oauth2/login-url` | Google 로그인 URL 조회 |
| POST | `/api/oauth2/complete-profile` | OAuth2 가입 후 프로필 입력 |
| GET / PUT | `/api/user/profile` | 프로필 조회 / 수정 |
| POST | `/api/v2/first-aid/route` | 증상 → 응급처치 가이드 라우팅 |
| GET | `/api/v2/first-aid/guides` | 가이드 목록 |
| GET | `/api/v2/first-aid/guides/{guideId}` | 가이드 상세 |
| POST | `/api/first-aid/advice` | (v1) Gemini 생성형 응급처치 조언 |
| GET | `/api/location/nearby` | 주변 의료기관 검색 |
| POST | `/api/location/identify-country` | 좌표 기반 국가 판별 · 응급 연락처 |
| GET | `/api/news/medical` | 의료 뉴스 |
| GET | `/api/news/headlines` | 헤드라인 뉴스 |
| GET | `/api/admin/users` | (관리자) 사용자 목록 |

자세한 요청/응답 스펙은 Swagger UI를 참고하세요.

## 로컬 실행

### 사전 요구사항

- JDK 21
- Docker / Docker Compose

### 1. 환경 변수 설정

프로젝트 루트에 `.env` 파일을 만들고 아래 값을 채웁니다.

```properties
# MySQL (docker compose)
MYSQL_ROOT_PASSWORD=
MYSQL_DATABASE=vitaltrip

# DB (prod 프로필)
DB_HOST=
DB_PORT=
DB_NAME=
DB_USERNAME=
DB_PASSWORD=
DB_POOL_MAX=

# Auth
JWT_SECRET=
COOKIE_DOMAIN=

# Google OAuth2
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_CALLBACK_URI=
FRONTEND_REDIRECT_URI=

# External API
GEMINI_API_KEY=
GOOGLE_PLACES_API_KEY=
NEWS_API_KEY=
```

### 2. 빌드 및 실행

```bash
./gradlew clean bootJar
docker compose up --build
```

`docker-compose.override.yml`이 자동으로 적용되어 `local` 프로필로 앱 이미지를 즉석 빌드하고 MySQL과 함께 실행합니다.

- API: `http://localhost:8080`
- MySQL: `localhost:3307` (DB 클라이언트 접속용)

DB 스키마는 애플리케이션 기동 시 Flyway(`src/main/resources/db/migration`)로 적용됩니다.

### 테스트

```bash
./gradlew test
```

통합 테스트는 Testcontainers로 MySQL 컨테이너를 띄우므로 Docker가 실행 중이어야 합니다.

## 부하 테스트

외부 API(Gemini, BigDataCloud)를 WireMock 스텁으로 대체한 환경에서 k6로 응급처치 API(v1 `/api/first-aid/advice`)의 기준 성능과 장애 격리를 검증합니다.

```bash
# 1. 테스트 환경 기동 (app:8080, actuator:9090, WireMock:8090, MySQL)
./gradlew clean bootJar
docker compose -f docker-compose.loadtest.yml up --build -d

# 2. k6 실행
k6 run k6/first-aid/baseline.js
k6 run k6/first-aid/fault-isolation.js
```

- `k6/first-aid/baseline.js`: 정상 상황 기준 성능 측정
- `k6/first-aid/fault-isolation.js`: 테스트 도중 스텁 응답을 지연시켜 외부 API 장애를 재현하고, 서킷 브레이커 동작과 다른 API로의 장애 전파 여부 확인
- `k6/wiremock`: 외부 API 스텁 매핑
