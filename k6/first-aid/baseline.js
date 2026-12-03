import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';

export const options = {
    vus: 1,
    duration: '2m',
    thresholds: {
        http_req_failed: ['rate<0.01'],
    },
    summaryTrendStats: ['min', 'med', 'avg', 'p(90)', 'p(95)', 'max'],
};

export default function () {
    const res = http.post(
        `${BASE_URL}/api/v2/first-aid/route`,
        JSON.stringify({
            symptomDetail: '계단에서 넘어져 다리에서 피가 많이 납니다',
            latitude: 37.5665,
            longitude: 126.978,
        }),
        { headers: { 'Content-Type': 'application/json', 'Accept-Language': 'ko' } }
    );

    check(res, {
        'status is 200': (r) => r.status === 200,
        'guide matched': (r) => r.json('data.status') === 'MATCHED',
        'emergency number resolved': (r) => r.json('data.emergencyNumber') === '119',
    });

    sleep(1);
}
