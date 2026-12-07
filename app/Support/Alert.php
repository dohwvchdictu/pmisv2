<?php

namespace App\Support;

use Inertia\Inertia;

/**
 * Server-side equivalent of PMIS v1's LivewireAlert calls, e.g.
 *   LivewireAlert::title('Saved!')->success()->text('...')->toast()->position('top-end')->show();
 * becomes
 *   Alert::success('Saved!', '...');
 *
 * Shown in the browser by resources/js/hooks/use-flash-alert.ts with v1's
 * defaults (SweetAlert2, 3 seconds, no buttons).
 */
final class Alert
{
    /** v1's usual toast placement. */
    public const string TOP_END = 'top-end';

    public static function success(string $title, ?string $text = null, bool $toast = true, string $position = self::TOP_END): void
    {
        self::flash('success', $title, $text, $toast, $position);
    }

    public static function error(string $title, ?string $text = null, bool $toast = true, string $position = self::TOP_END): void
    {
        self::flash('error', $title, $text, $toast, $position);
    }

    public static function warning(string $title, ?string $text = null, bool $toast = true, string $position = self::TOP_END): void
    {
        self::flash('warning', $title, $text, $toast, $position);
    }

    public static function info(string $title, ?string $text = null, bool $toast = true, string $position = self::TOP_END): void
    {
        self::flash('info', $title, $text, $toast, $position);
    }

    /**
     * A toast an action returned (title, text and its icon).
     *
     * @param  array{title: string, text: string, icon: string}  $alert
     */
    public static function show(array $alert): void
    {
        $icon = in_array($alert['icon'], ['success', 'error', 'warning', 'info'], true) ? $alert['icon'] : 'info';
        self::flash($icon, $alert['title'], $alert['text'], true, self::TOP_END);
    }

    private static function flash(string $icon, string $title, ?string $text, bool $toast, string $position): void
    {
        Inertia::flash('alert', [
            'title' => $title,
            'text' => $text,
            'icon' => $icon,
            'toast' => $toast,
            'position' => $toast ? $position : 'center',
        ]);
    }
}
