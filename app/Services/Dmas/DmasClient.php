<?php

namespace App\Services\Dmas;

use App\Exceptions\DmasException;
use App\Support\Connections;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use SimpleXMLElement;

/**
 * DMAS (infoRouter 8.x) SOAP 1.1 client, over Laravel's Http (no ext-soap needed).
 * Every operation answers `<response success="true|false" error="[code]text" .../>`.
 *
 * One service account is shared by everyone; its ticket is cached because DMAS
 * limits concurrent sessions. Credentials and tickets are never logged.
 */
class DmasClient
{
    private const string NAMESPACE = 'http://tempuri.org/';

    private const string TICKET_KEY = 'dmas.ticket';

    /**
     * Upload $contents to the infoRouter $path (a new document, or a new version
     * of the existing one), creating the folder when it is missing; returns the
     * public /docs/ link.
     */
    public function upload(string $path, string $contents): string
    {
        try {
            $link = $this->store($path, $contents);
        } catch (DmasException $e) {
            // For System Health. Missing settings have neither, and are shown from the config.
            // A ticket still invalid after signing in again stops every upload.
            $problem = $e->dmasCode === DmasException::INVALID_TICKET ? Connections::SIGN_IN_REFUSED : $e->problem;

            if ($problem !== null) {
                Connections::failed(Connections::DMAS, Connections::UPLOAD, $problem);
            } elseif ($e->refused) {
                Connections::refused(Connections::DMAS, Connections::UPLOAD);
            }

            throw $e;
        }

        Connections::succeeded(Connections::DMAS, Connections::UPLOAD);

        return $link;
    }

    /**
     * "Check now": only whether the service answers. No sign-in, so neither the
     * account's password nor one of DMAS's limited sessions is used. Null when it
     * answered, else a Connections error code.
     */
    public function ping(): ?string
    {
        try {
            $response = Http::timeout(10)->get(config('dmas.base_url').'/srv.asmx');
        } catch (ConnectionException $e) {
            return Connections::transportCode($e);
        }

        return $response->successful() ? null : Connections::statusCode($response->status());
    }

    private function store(string $path, string $contents): string
    {
        $path = '/'.ltrim($path, '/');

        try {
            $this->send($path, $contents);
        } catch (DmasException $e) {
            // An unreachable server or a failed sign-in won't get better by retrying, and each
            // retry holds the save open (and may lock the shared account).
            throw_unless($e->refused, $e);

            if ($this->needsCheckout($e)) {
                $this->replace($path, $contents);

                return $this->url($path);
            }

            // Most likely a folder (e.g. a new year) doesn't exist yet: create the missing ones
            // from the top, then retry once. Folders that already exist are skipped over (DMAS
            // refuses them, which is ignored); if the retry fails, its error is the useful one.
            $this->createFolders(dirname($path));
            $this->send($path, $contents);
        }

        return $this->url($path);
    }

    /** DMAS takes a new version of an existing document only from whoever has it checked out. */
    private function needsCheckout(DmasException $e): bool
    {
        // 4092 on current infoRouter; older releases answer the generic 4000, so the text counts too.
        return $e->dmasCode === '4092' || preg_match('/not (been )?checked out/i', $e->getMessage()) === 1;
    }

    /**
     * Add a new version to an existing document: upload with check-out, then release it so it
     * isn't left locked to the service account. A document someone else has checked out is
     * refused by DMAS; their lock is never forced.
     */
    private function replace(string $path, string $contents): void
    {
        $this->send($path, $contents, checkout: true);

        try {
            $this->call('UnLock', ['Path' => $path, 'force' => 'false'], withTicket: true);
        } catch (DmasException $e) {
            // The new version is saved either way. "Not checked out" means DMAS already
            // released it; anything else may have left it locked, so record it.
            if (! $this->needsCheckout($e)) {
                report($e);
            }
        }
    }

    /** Create $folder and its parents below the library (the library itself must exist). */
    private function createFolders(string $folder): void
    {
        $segments = explode('/', trim(str_replace('\\', '/', $folder), '/'));

        for ($depth = 2; $depth <= count($segments); $depth++) {
            try {
                $this->call('CreateFolder1', [
                    'ParentFolderPath' => '/'.implode('/', array_slice($segments, 0, $depth - 1)),
                    'NewFolderName' => $segments[$depth - 1],
                    'Description' => '',
                ], withTicket: true);
            } catch (DmasException $e) {
                // Already there, or not allowed: the upload retry tells which.
                throw_unless($e->refused, $e);
            }
        }
    }

    /**
     * Where a PR's signed copy lives: "<root>/Approved PRs <year>/<pr_number>.pdf",
     * the year being the PR number's prefix ("2027-0428" → 2027), as in v1's links.
     */
    public function approvedPrPath(string $prNumber): string
    {
        if (preg_match('/^(\d{4})-/', $prNumber, $m) !== 1) {
            throw new DmasException("PR number \"{$prNumber}\" has no year prefix, so its DMAS folder cannot be chosen.");
        }

        $file = preg_replace('/[^A-Za-z0-9._-]/', '-', $prNumber);

        return trim((string) config('dmas.approved_pr_root'), '/')."/Approved PRs {$m[1]}/{$file}.pdf";
    }

    /**
     * A PMU PO / Contract PDF: "<root>/<year>/PO/PO <PO number> <PO date> <supplier> <amount>.pdf".
     * Missing parts are left out; the year is the 20xx in the PO number, else the PO date's.
     */
    public function pmuPoPath(string $poNumber, ?string $poDate, ?string $supplier, string|int|float|null $amount): string
    {
        $date = $this->isoDate($poDate);
        $amount = $amount === null || $amount === '' || ! is_numeric($amount) ? null : number_format((float) $amount, 2);

        return $this->pmuPath('PO', $poNumber, [$poNumber, $date, $supplier, $amount], $date);
    }

    /**
     * A PMU NTP PDF: "<root>/<year>/NTP/NTP <PO number> <NTP date> <supplier>.pdf" (the PO number
     * keeps two NTPs of one supplier on one date apart). Year: the PO number's, else the NTP date's,
     * else the PO date's.
     */
    public function pmuNtpPath(string $poNumber, ?string $ntpDate, ?string $supplier, ?string $poDate = null): string
    {
        $date = $this->isoDate($ntpDate);

        return $this->pmuPath('NTP', $poNumber, [$poNumber, $date, $supplier], $date ?? $this->isoDate($poDate));
    }

    /**
     * @param  list<string|null>  $parts  after the prefix, in file-name order
     */
    private function pmuPath(string $kind, string $poNumber, array $parts, ?string $fallbackDate): string
    {
        if (trim($poNumber) === '') {
            throw new DmasException('A PO / Contract Number is needed to name the uploaded file.');
        }

        if (preg_match('/(?<!\d)(20\d{2})(?!\d)/', $poNumber, $m) === 1) {
            $year = $m[1];
        } elseif ($fallbackDate !== null) {
            $year = substr($fallbackDate, 0, 4);
        } else {
            throw new DmasException("PO number \"{$poNumber}\" has no year (e.g. 2026-03-0052); fill in the date so the DMAS folder can be chosen.");
        }

        $name = implode(' ', array_filter(
            [$kind, ...array_map($this->fileNamePart(...), $parts)],
            fn (string $p): bool => $p !== '',
        ));

        return trim((string) config('dmas.pmu_root'), '/')."/{$year}/{$kind}/".rtrim($name, '. ').'.pdf';
    }

    /** "2026-03-15" (or a longer date-time) as 2026-03-15; null when it isn't a date. */
    private function isoDate(?string $date): ?string
    {
        return $date !== null && preg_match('/^(\d{4}-\d{2}-\d{2})/', $date, $m) === 1 ? $m[1] : null;
    }

    /** One piece of a file name: only characters DMAS paths take, one space between words, bounded length. */
    private function fileNamePart(?string $part): string
    {
        $clean = (string) preg_replace('/[^A-Za-z0-9 .,&()\'_-]+/u', '-', (string) $part);

        return mb_substr(trim((string) preg_replace('/\s+/', ' ', $clean)), 0, 80);
    }

    /** The link users open: {base}/docs/ + each path segment URL-encoded (as v1's links). */
    public function url(string $path): string
    {
        $segments = array_map(rawurlencode(...), explode('/', trim($path, '/')));

        return config('dmas.base_url').'/docs/'.implode('/', $segments);
    }

    private function send(string $path, string $contents, bool $checkout = false): void
    {
        $this->call('UploadDocument3', [
            'Path' => $path,
            'FileContent' => base64_encode($contents),
            'VersionComment' => 'Uploaded from PMISv2',
            'Checkout' => $checkout ? 'true' : 'false',
        ], withTicket: true);
    }

    /**
     * @param  array<string, string>  $params
     */
    private function call(string $operation, array $params, bool $withTicket = false, bool $retried = false): SimpleXMLElement
    {
        if ($withTicket) {
            $params = ['AuthenticationTicket' => $this->ticket(), ...$params];
        }

        try {
            $result = $this->request($operation, $params);
        } catch (DmasException $e) {
            // The cached ticket expired or was dropped: sign in again, once.
            if ($withTicket && ! $retried && $e->dmasCode === DmasException::INVALID_TICKET) {
                Cache::forget(self::TICKET_KEY);

                return $this->call($operation, array_slice($params, 1), true, true);
            }

            throw $e;
        }

        return $result;
    }

    private function ticket(): string
    {
        $cached = Cache::get(self::TICKET_KEY);
        if (is_string($cached) && $cached !== '') {
            return $cached;
        }

        $user = config('dmas.user');
        $password = config('dmas.password');
        if (! is_string($user) || $user === '' || ! is_string($password) || $password === '') {
            throw new DmasException('DMAS is not configured (set DMAS_USER and DMAS_PASSWORD).');
        }

        try {
            $response = $this->request('AuthenticateUser', ['UID' => $user, 'PWD' => $password]);
        } catch (DmasException $e) {
            // A refused sign-in is not a refused operation.
            throw new DmasException($e->getMessage(), $e->dmasCode, problem: $e->problem ?? Connections::SIGN_IN_REFUSED);
        }

        $ticket = null;
        foreach ($response->attributes() ?? [] as $name => $value) {
            if (in_array(strtolower($name), ['ticket', 'authenticationticket'], true)) {
                $ticket = (string) $value;
            }
        }

        if ($ticket === null || $ticket === '') {
            throw new DmasException('DMAS sign-in did not return a ticket.', problem: Connections::UNEXPECTED);
        }

        Cache::put(self::TICKET_KEY, $ticket, now()->addMinutes(max(1, (int) config('dmas.ticket_cache_minutes'))));

        return $ticket;
    }

    /** @param array<string, string> $params */
    private function request(string $operation, array $params): SimpleXMLElement
    {
        $body = '';
        foreach ($params as $name => $value) {
            $body .= "<{$name}>".htmlspecialchars($value, ENT_XML1 | ENT_QUOTES, 'UTF-8')."</{$name}>";
        }

        $envelope = '<?xml version="1.0" encoding="utf-8"?>'
            .'<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>'
            ."<{$operation} xmlns=\"".self::NAMESPACE."\">{$body}</{$operation}>"
            .'</soap:Body></soap:Envelope>';

        try {
            $http = Http::timeout((int) config('dmas.timeout', 30))
                ->withHeaders(['SOAPAction' => '"'.self::NAMESPACE.$operation.'"'])
                ->withBody($envelope, 'text/xml; charset=utf-8')
                ->post(config('dmas.base_url').'/srv.asmx');
        } catch (ConnectionException $e) {
            throw new DmasException('Unable to reach DMAS. Please try again shortly.', problem: Connections::transportCode($e));
        }

        $xml = @simplexml_load_string($http->body());
        // The result is a nested <response .../> element (namespace-free), wherever it sits.
        $response = $xml === false ? [] : $xml->xpath('//*[local-name()="response"]');

        if (! is_array($response) || $response === []) {
            // DMAS was reached, so this counts as a refusal: an upload into a missing folder
            // may answer this way (a SOAP fault), and the folder must still be created.
            throw new DmasException('DMAS returned an unexpected answer (HTTP '.$http->status().').', refused: true, problem: Connections::statusCode($http->status()));
        }

        $node = $response[0];
        if (strtolower((string) $node['success']) !== 'true') {
            $error = (string) $node['error'];
            $code = preg_match('/^\[(\d+)\]/', $error, $m) === 1 ? $m[1] : null;

            throw new DmasException('DMAS: '.(trim((string) preg_replace('/^\[\d+\]/', '', $error)) ?: 'the request failed.'), $code, refused: true);
        }

        return $node;
    }
}
