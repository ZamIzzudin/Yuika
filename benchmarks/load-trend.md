# Load test trend log (P1-QUA-2)

Gerbang rilis: `node scripts/load-test.mjs --url <api> --sessions 100`
keluar exit code 2 bila p95 turn-start >= 2 dtk. Jalankan MELAWAN stack
lokal dengan mock provider (biaya nol, deterministik):

```
rm -rf .tmp-load && mkdir -p .tmp-load
E2E_MOCK_PORT=3299 node e2e/mock-provider.mjs &           # terminal 1
YUI_OPENAI_BASE_URL=http://127.0.0.1:3299/v1 YUI_OPENAI_API_KEY=x \
  YUI_MODEL=mock-model YUI_API_PORT=3391 YUI_DB_PATH=.tmp-load/load.db \
  YUI_AUTH_DB=.tmp-load/auth.db YUI_PORTAL_DEVICE_DB=.tmp-load/portal-device.db \
  YUI_WORKSPACE_DIR=.tmp-load/ws YUI_MCP_CONFIG= YUI_LEARN=0 \
  npx tsx apps/api/src/server.ts &                        # terminal 2
node scripts/load-test.mjs --url http://127.0.0.1:3391 --sessions 100
```

Catat SATU baris per run rilis (tanggal, mesin, angka, verdict). Target:
p95 turn-start < 2 dtk @ 100 sesi paralel. Gagal = rilis DITUNDA
(sama kerasnya dengan gerbang `npm audit`).

## Riwayat

| Tanggal | Mesin / stack | N | p50 start | p95 start | p99 start | wall | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-19 | dev Windows (repo D:/projects/your-yui, tsx dev, mock provider lokal, 1 proses api) | 100 | 1.30s | 2.37s | 2.49s | 33.9s | **FAIL** |

> Baseline pertama: gerbang jujur MENANGKAP masalah nyata - p95 2.37s
> melewati target 2s. Item kerja optimasi jalur turn-start (session create +
> SSE + appendMessage di bawah 100 sesi paralel) DIBUKA; rilis berikut
> ditunda sampai lulus, atau target direvisi atas keputusan eksplisit user
> dengan catatan di baris tabel ini.
