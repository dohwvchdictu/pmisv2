<?php

/*
|--------------------------------------------------------------------------
| DMAS (infoRouter document management web service)
|--------------------------------------------------------------------------
|
| BAC Approved PR uploads each signed PDF to DMAS through its SOAP service
| ({base_url}/srv.asmx) with one service account, and stores the resulting
| /docs/... link in bac_approved_prs.filepath (the same links v1 holds).
|
| The service allows a limited number of concurrent sessions (LicenseCount),
| so the login ticket is cached and reused instead of signing in per upload.
|
*/

return [

    'base_url' => rtrim((string) env('DMAS_BASE_URL', 'http://192.168.100.8'), '/'),

    'user' => env('DMAS_USER'),

    'password' => env('DMAS_PASSWORD'),

    'timeout' => (int) env('DMAS_TIMEOUT', 30),

    // How long a login ticket is reused (DMAS re-login happens automatically on expiry).
    'ticket_cache_minutes' => (int) env('DMAS_TICKET_CACHE_MINUTES', 10),

    // infoRouter folder that holds one "Approved PRs <year>" sub-folder per year.
    'approved_pr_root' => env('DMAS_APPROVED_PR_ROOT', 'Bids and Awards Committee/Approved Purchase Request'),

    // infoRouter folder that holds one "<year>" sub-folder per year of PMU PO / NTP PDFs.
    'pmu_root' => env('DMAS_PMU_ROOT', 'Bids and Awards Committee/PMU'),

    // The PDF is sent base64 inside one SOAP request (+33%); ASP.NET's default request
    // limit is 4 MB, so keep this conservative unless DMAS's maxRequestLength is raised.
    'max_upload_kb' => (int) env('DMAS_MAX_UPLOAD_KB', 3072),

];
