<?php

namespace Tests\Feature\Administrator;

use App\Exceptions\DmasException;
use App\Models\User;
use App\Services\Dmas\DmasClient;
use App\Services\Hris\HrisClient;
use App\Support\Connections;
use GuzzleHttp\Promise\PromiseInterface;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/** What System Health shows about the outside systems, taken from real calls. */
class ConnectionsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Cache::flush();
    }

    /**
     * @return array{status: string, lastSuccess: string|null, lastError: string|null}
     */
    private function hris(): array
    {
        return Connections::all()[0];
    }

    private function signIn(): void
    {
        resolve(HrisClient::class)->login('someone@example.test', 'secret-password');
    }

    public function test_nothing_recorded_is_no_recent_calls_and_asks_nobody(): void
    {
        Http::fake();

        $this->assertSame('idle', $this->hris()['status']);
        Http::assertNothingSent();
    }

    public function test_a_wrong_password_means_hris_is_working(): void
    {
        Http::fake(['*' => Http::response(['message' => 'Invalid'], 401)]);
        $this->signIn();

        $this->assertSame('working', $this->hris()['status']);
        $this->assertNull($this->hris()['lastError']);
    }

    public function test_a_server_error_is_a_problem_until_the_next_success(): void
    {
        Http::fake(['*' => Http::sequence()
            ->push('', 500)
            ->push('', 500)
            ->push(['employeesList' => [['id' => 1]]])]);
        $this->signIn();

        $this->assertSame('problem', $this->hris()['status']);
        $this->assertStringContainsString('had an error on its side (sign-in)', (string) $this->hris()['lastError']);

        resolve(HrisClient::class)->employees();

        $this->assertSame('working', $this->hris()['status']);
        $this->assertStringContainsString('employee directory', (string) $this->hris()['lastSuccess']);
        $this->assertNotNull($this->hris()['lastError']);
    }

    public function test_only_plain_words_are_kept(): void
    {
        Http::fake(fn (): never => throw new ConnectionException('cURL error 60: certificate problem for https://hris.example/api?token=abc'));
        $this->signIn();

        $this->assertStringContainsString('could not verify', (string) $this->hris()['lastError']);
        $kept = json_encode(Cache::get('connection.hris'));
        $this->assertStringNotContainsString('token=abc', (string) $kept);
        $this->assertStringNotContainsString('secret-password', (string) $kept);
    }

    public function test_too_many_requests_shows_paused(): void
    {
        Http::fake(['*' => Http::response('', 429)]);
        $this->signIn();

        $this->assertSame('paused', $this->hris()['status']);
        $this->assertStringContainsString('slow down', (string) $this->hris()['lastError']);
    }

    public function test_an_ended_session_on_refresh_means_hris_is_working(): void
    {
        Http::fake(['*' => Http::response(['message' => 'Expired'], 401)]);
        resolve(HrisClient::class)->refresh('cookie-value');

        $this->assertSame('working', $this->hris()['status']);
    }

    public function test_a_refresh_that_keeps_failing_is_a_problem(): void
    {
        Http::fake(['*' => Http::response('', 500)]);
        resolve(HrisClient::class)->refresh('cookie-value');

        $this->assertSame('problem', $this->hris()['status']);
        $this->assertStringContainsString('(session refresh)', (string) $this->hris()['lastError']);
    }

    private function upload(mixed $response): array
    {
        config(['dmas.user' => 'service', 'dmas.password' => 'dmas-secret']);
        Http::fake($response);

        try {
            resolve(DmasClient::class)->upload('Library/file.pdf', 'pdf');
        } catch (DmasException) {
        }

        return Connections::all()[1];
    }

    private function soap(string $attributes): PromiseInterface
    {
        return Http::response("<Envelope><response {$attributes}/></Envelope>");
    }

    public function test_an_upload_records_dmas_as_working(): void
    {
        $dmas = $this->upload(['*' => Http::sequence([$this->soap('success="true" ticket="t"'), $this->soap('success="true"')])]);

        $this->assertSame('working', $dmas['status']);
        $this->assertStringContainsString('PDF upload', (string) $dmas['lastSuccess']);
    }

    public function test_a_refused_service_account_is_a_problem(): void
    {
        $dmas = $this->upload(['*' => $this->soap('success="false" error="[100]Invalid password"')]);

        $this->assertSame('problem', $dmas['status']);
        $this->assertStringContainsString('service account sign-in', (string) $dmas['lastError']);
        $this->assertStringNotContainsString('dmas-secret', (string) json_encode(Cache::get('connection.dmas')));
    }

    public function test_a_refused_upload_is_noted_without_turning_red(): void
    {
        $refusal = 'success="false" error="[1]Access denied"';
        $dmas = $this->upload(['*' => Http::sequence([$this->soap('success="true" ticket="t"'), $this->soap($refusal), $this->soap($refusal)])]);

        $this->assertSame('working', $dmas['status']);
        $this->assertStringContainsString('refused an upload', (string) $dmas['lastError']);
        $this->assertNull($dmas['lastSuccess']);
    }

    public function test_a_ticket_refused_twice_is_a_problem(): void
    {
        $expired = $this->soap('success="false" error="[901]Invalid ticket"');
        $ticket = $this->soap('success="true" ticket="t"');
        $dmas = $this->upload(fn (Request $request): PromiseInterface => str_contains($request->body(), '<AuthenticateUser ') ? $ticket : $expired);

        $this->assertSame('problem', $dmas['status']);
    }

    public function test_an_unreachable_dmas_is_a_problem(): void
    {
        $dmas = $this->upload(fn (): never => throw new ConnectionException('cURL error 7: refused'));

        $this->assertSame('problem', $dmas['status']);
        $this->assertStringContainsString('could not reach DMAS', (string) $dmas['lastError']);
    }

    public function test_dmas_without_an_account_is_not_set_up(): void
    {
        config(['dmas.user' => null]);

        $this->assertSame('unset', Connections::all()[1]['status']);
    }

    private function configureDmas(): void
    {
        config(['dmas.user' => 'service', 'dmas.password' => 'dmas-secret']);
    }

    public function test_a_check_asks_without_a_password_and_only_once_in_a_while(): void
    {
        $this->configureDmas();
        Http::fake(['*' => Http::response('ok')]);

        $this->assertTrue(Connections::check(Connections::DMAS)['ok']);
        $this->assertFalse(Connections::check(Connections::DMAS)['ok']);

        Http::assertSentCount(1);
        Http::assertSent(fn (Request $r): bool => $r->method() === 'GET' && $r->body() === '');
        $this->assertSame('reachable', Connections::all()[1]['status']);
        $this->assertNull(Connections::all()[1]['lastSuccess']);
        $this->assertGreaterThan(0, Connections::all()[1]['retryIn']);

        $this->travel(61)->seconds();
        $this->assertTrue(Connections::check(Connections::DMAS)['ok']);
    }

    public function test_a_check_does_not_hide_a_refused_sign_in(): void
    {
        $this->configureDmas();
        Connections::failed(Connections::DMAS, Connections::UPLOAD, Connections::SIGN_IN_REFUSED);
        Http::fake(['*' => Http::response('ok')]);
        Connections::check(Connections::DMAS);

        $this->assertSame('problem', Connections::all()[1]['status']);
    }

    public function test_a_check_clears_an_outage_and_a_failed_check_shows_one(): void
    {
        $this->configureDmas();
        Connections::failed(Connections::DMAS, Connections::UPLOAD, Connections::UNREACHABLE);
        Http::fake(['*' => Http::sequence()->push('ok')->push('', 500)]);
        Connections::check(Connections::DMAS);
        $this->assertSame('reachable', Connections::all()[1]['status']);

        $this->travel(61)->seconds();
        Connections::check(Connections::DMAS);
        $this->assertSame('problem', Connections::all()[1]['status']);
    }

    public function test_an_hris_check_stays_away_while_hris_has_pmis_paused(): void
    {
        Cache::put(HrisClient::COOLDOWN_KEY, true, 60);
        Http::fake();

        $this->assertFalse(Connections::check(Connections::HRIS)['ok']);
        Http::assertNothingSent();
    }

    public function test_too_many_requests_on_a_check_does_not_block_sign_in(): void
    {
        Http::fake(['*' => Http::response('', 429)]);
        Connections::check(Connections::HRIS);

        $this->assertFalse(Cache::has(HrisClient::COOLDOWN_KEY));
        $this->assertSame('paused', $this->hris()['status']);
    }

    public function test_only_a_super_admin_may_check(): void
    {
        Http::fake();

        $this->actingAs(User::factory()->create())
            ->post('/administrator/system/connections/hris/check')
            ->assertForbidden();
        Http::assertNothingSent();
    }

    public function test_an_old_refused_sign_in_never_turns_reachable(): void
    {
        $this->configureDmas();
        Connections::failed(Connections::DMAS, Connections::UPLOAD, Connections::SIGN_IN_REFUSED);
        $this->travel(25)->hours();
        Http::fake(['*' => Http::response('ok')]);
        Connections::check(Connections::DMAS);

        $this->assertSame('idle', Connections::all()[1]['status']);
    }

    public function test_a_super_admin_check_asks_hris_past_the_cached_directory(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole(Role::findOrCreate('super_admin', 'web'));
        Cache::put(HrisClient::DIRECTORY_KEY, [['id' => 1]], 60);
        Http::fake(['*' => Http::response(['employeesList' => [['id' => 1]]])]);

        $this->actingAs($admin)->post('/administrator/system/connections/hris/check')->assertRedirect();

        Http::assertSentCount(1);
        $this->assertSame('working', $this->hris()['status']);
        $this->assertStringContainsString('manual check', (string) $this->hris()['lastSuccess']);
    }

    public function test_an_old_success_no_longer_counts(): void
    {
        Connections::succeeded(Connections::HRIS, Connections::SIGN_IN);
        $this->travel(25)->hours();

        $this->assertSame('idle', $this->hris()['status']);
    }
}
