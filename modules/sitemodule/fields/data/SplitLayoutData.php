<?php

namespace modules\sitemodule\fields\data;

use JsonSerializable;

/**
 * Layout of a split section (the Side by Side Media section: content on one side, full-bleed media on the other),
 * per breakpoint. The value of the Split Layout field (fields/SplitLayout.php).
 *
 * Stored as `{"df":{"o":"media","f":"video"},"md":{"w":5,"s":"right"},"lg":{"a":"start","p":"left"}}`. A breakpoint
 * only holds what it sets; anything it leaves out is inherited from the nearest smaller breakpoint, and anything set
 * nowhere uses the default below.
 *
 * Breakpoints: `df` is phones (both columns full width, stacked); md and up are side by side.
 * - `o` (df only)  order on phones: 'content' (content first) or 'media'. Also the HTML source order.
 * - `w` (md+)      content column width in grid columns, 2-10 of 12. The media column gets the rest.
 * - `s` (md+)      content side: 'left' | 'right'. Default: follows the phone order (content first → left).
 * - `a` (md+)      content vertical alignment in the row: 'start' | 'center' | 'end' (self-* classes).
 * - `f` (all)      media frame's MINIMUM aspect ratio: auto | square | video | 4/3 | 3/2 | 2/1 | 3/1 | 4/1.
 *                  The media always covers its side; the frame only stops it getting shorter than this ratio, and
 *                  the side grows with the content when the content is taller. `auto` = the media's own ratio.
 * - `p` (all)      media position (focal point for the cover crop): left-top, top, right-top, left, center, right,
 *                  left-bottom, bottom, right-bottom (object-* classes).
 */
class SplitLayoutData implements JsonSerializable
{
    /** Breakpoint keys, smallest first. Only phones (df) stack; side by side from md (tablet) up. */
    public const BREAKPOINTS = ['df', 'md', 'lg', 'xl', '2xl'];

    public const ORDERS = ['content', 'media'];
    public const SIDES = ['left', 'right'];
    public const ALIGNMENTS = ['start', 'center', 'end'];
    public const FRAMES = ['auto', 'square', 'video', '4/3', '3/2', '2/1', '3/1', '4/1'];
    public const POSITIONS = ['left-top', 'top', 'right-top', 'left', 'center', 'right', 'left-bottom', 'bottom', 'right-bottom'];

    public const COLUMNS = 12;
    public const MIN_WIDTH = 2;
    public const MAX_WIDTH = 10;

    /** Defaults when nothing is set. `s` has no fixed default: it follows the phone order (see resolve()). */
    public const DEFAULTS = ['o' => 'content', 'w' => 6, 'a' => 'center', 'f' => 'video', 'p' => 'center'];

    /** @var array<string, array<string, int|string>> */
    private array $values = [];

    public function __construct(array $values = [])
    {
        foreach (self::BREAKPOINTS as $bp) {
            $set = $values[$bp] ?? null;

            if (!is_array($set)) {
                continue;
            }

            $clean = [];
            $sideBySide = $bp !== 'df';

            if (!$sideBySide && isset($set['o']) && in_array((string)$set['o'], self::ORDERS, true)) {
                $clean['o'] = (string)$set['o'];
            }

            if ($sideBySide && isset($set['w']) && is_numeric($set['w'])) {
                $clean['w'] = max(self::MIN_WIDTH, min(self::MAX_WIDTH, (int)$set['w']));
            }

            if ($sideBySide && isset($set['s']) && in_array((string)$set['s'], self::SIDES, true)) {
                $clean['s'] = (string)$set['s'];
            }

            if ($sideBySide && isset($set['a']) && in_array((string)$set['a'], self::ALIGNMENTS, true)) {
                $clean['a'] = (string)$set['a'];
            }

            if (isset($set['f']) && in_array((string)$set['f'], self::FRAMES, true)) {
                $clean['f'] = (string)$set['f'];
            }

            if (isset($set['p']) && in_array((string)$set['p'], self::POSITIONS, true)) {
                $clean['p'] = (string)$set['p'];
            }

            if ($clean) {
                $this->values[$bp] = $clean;
            }
        }
    }

    public function isEmpty(): bool
    {
        return !$this->values;
    }

    /** What a breakpoint sets itself, without inheritance. */
    public function own(string $bp, string $key): int|string|null
    {
        return $this->values[$bp][$key] ?? null;
    }

    /** The value in effect at a breakpoint: own, else inherited from smaller breakpoints, else the default. */
    public function resolve(string $bp, string $key): int|string|null
    {
        $index = array_search($bp, self::BREAKPOINTS, true);

        for ($i = $index === false ? 0 : $index; $i >= 0; $i--) {
            $value = $this->values[self::BREAKPOINTS[$i]][$key] ?? null;

            if ($value !== null) {
                return $value;
            }
        }

        if ($key === 's') {
            // Content side follows the phone order unless a breakpoint sets it: content first → left.
            return $this->contentFirst() ? 'left' : 'right';
        }

        return self::DEFAULTS[$key] ?? null;
    }

    /** True when content comes first on phones (and in the HTML). */
    public function contentFirst(): bool
    {
        return $this->resolve('df', 'o') !== 'media';
    }

    /** Content column width (grid columns of 12) at a breakpoint; phones are always full width. */
    public function contentSpan(string $bp): int
    {
        return $bp === 'df' ? self::COLUMNS : (int)$this->resolve($bp, 'w');
    }

    /** Media column width (grid columns of 12) at a breakpoint. */
    public function mediaSpan(string $bp): int
    {
        return $bp === 'df' ? self::COLUMNS : self::COLUMNS - $this->contentSpan($bp);
    }

    /** Numeric value of a frame ratio ('4/3' → 1.333), or null for 'auto'. */
    public static function ratio(string $frame): ?float
    {
        return match ($frame) {
            'auto' => null,
            'square' => 1.0,
            'video' => 16 / 9,
            default => (function () use ($frame) {
                [$w, $h] = array_map('floatval', explode('/', $frame));
                return $h ? $w / $h : null;
            })(),
        };
    }

    /**
     * Classes for the content column. md gets the full set (width, side, alignment: everything is resolved there,
     * including defaults); larger breakpoints only what they change, since md: classes already apply upward.
     */
    public function getContentClasses(): string
    {
        $classes = [];

        foreach (array_slice(self::BREAKPOINTS, 1) as $i => $bp) {
            $full = $i === 0;
            $own = fn(string $key) => $full ? $this->resolve($bp, $key) : $this->own($bp, $key);

            if ($w = $own('w')) {
                $classes[] = "$bp:col-span-$w";
            }

            if ($s = $own('s')) {
                $classes[] = "$bp:order-" . ($s === 'left' ? 'first' : 'last');
            }

            if ($a = $own('a')) {
                $classes[] = "$bp:self-$a";
            }
        }

        return implode(' ', $classes);
    }

    /** Classes for the media column: the remaining width and the opposite side. */
    public function getMediaClasses(): string
    {
        $classes = [];

        foreach (array_slice(self::BREAKPOINTS, 1) as $i => $bp) {
            $full = $i === 0;

            if ($full || $this->own($bp, 'w') !== null) {
                $classes[] = "$bp:col-span-" . $this->mediaSpan($bp);
            }

            $s = $full ? $this->resolve($bp, 's') : $this->own($bp, 's');

            if ($s) {
                $classes[] = "$bp:order-" . ($s === 'left' ? 'last' : 'first');
            }
        }

        return implode(' ', $classes);
    }

    /** Minimum aspect classes for the frame (the sizer that gives the media side its minimum height). */
    public function getFrameClasses(): string
    {
        $classes = [];

        foreach (self::BREAKPOINTS as $bp) {
            $f = $bp === 'df' ? $this->resolve('df', 'f') : $this->own($bp, 'f');

            if ($f) {
                // auto = the media's own ratio, which the template sets as --side-media-ratio on the frame
                $class = $f === 'auto' ? 'aspect-(--side-media-ratio)' : "aspect-$f";
                $classes[] = ($bp === 'df' ? '' : "$bp:") . $class;
            }
        }

        return implode(' ', $classes);
    }

    /** object-position classes for the media element (the focal point kept in view by the cover crop). */
    public function getPositionClasses(): string
    {
        $classes = [];

        foreach (self::BREAKPOINTS as $bp) {
            $p = $bp === 'df' ? $this->resolve('df', 'p') : $this->own($bp, 'p');

            if ($p) {
                $classes[] = ($bp === 'df' ? '' : "$bp:") . "object-$p";
            }
        }

        return implode(' ', $classes);
    }

    /** Short summary for previews and revisions. */
    public function getSummary(): string
    {
        $parts = [];

        foreach ($this->values as $bp => $set) {
            $bits = [];

            if (isset($set['o'])) {
                $bits[] = $set['o'] . ' first';
            }

            if (isset($set['w'])) {
                $bits[] = 'content ' . $set['w'] . '/12';
            }

            if (isset($set['s'])) {
                $bits[] = 'content ' . $set['s'];
            }

            if (isset($set['a'])) {
                $bits[] = ['start' => 'top', 'center' => 'middle', 'end' => 'bottom'][$set['a']];
            }

            if (isset($set['f'])) {
                $bits[] = 'frame ' . $set['f'];
            }

            if (isset($set['p'])) {
                $bits[] = 'media ' . $set['p'];
            }

            $parts[] = ($bp === 'df' ? 'phone ' : $bp . ' ') . implode(', ', $bits);
        }

        return implode(' · ', $parts);
    }

    public function toArray(): array
    {
        return $this->values;
    }

    public function jsonSerialize(): array
    {
        return $this->values;
    }
}
