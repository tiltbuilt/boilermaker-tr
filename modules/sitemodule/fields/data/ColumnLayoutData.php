<?php

namespace modules\sitemodule\fields\data;

use JsonSerializable;

/**
 * A column's width, order and vertical alignment per breakpoint.
 *
 * Stored as `{"df":{"w":12},"md":{"w":6,"o":"last"},"lg":{"w":4,"a":"center"}}`. A breakpoint only
 * holds what it sets; anything it leaves out is inherited from the nearest smaller breakpoint.
 */
class ColumnLayoutData implements JsonSerializable
{
    /** Breakpoint keys, smallest first. `df` is the default (no prefix). */
    public const BREAKPOINTS = ['df', 'xs', 'sm', 'md', 'lg', 'xl', '2xl'];

    /** Highest numbered order allowed (order-1 … order-12), matching the most columns a row can hold. */
    public const MAX_ORDER = 12;

    public const ORDERS = ['first', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', 'last'];

    public const ALIGNMENTS = ['stretch', 'start', 'center', 'end'];

    public const COLUMNS = 12;

    /** @var array<string, array{w?: int, o?: string, a?: string}> */
    private array $values = [];

    public function __construct(array $values = [])
    {
        foreach (self::BREAKPOINTS as $bp) {
            $set = $values[$bp] ?? null;

            if (!is_array($set)) {
                continue;
            }

            $clean = [];

            if (isset($set['w']) && is_numeric($set['w'])) {
                $clean['w'] = max(1, min(self::COLUMNS, (int)$set['w']));
            }

            if (isset($set['o']) && in_array((string)$set['o'], self::ORDERS, true)) {
                $clean['o'] = (string)$set['o'];
            }

            if (isset($set['a']) && in_array((string)$set['a'], self::ALIGNMENTS, true)) {
                $clean['a'] = (string)$set['a'];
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

    /** The value in effect at a breakpoint, inherited from smaller breakpoints. */
    public function resolve(string $bp, string $key): int|string|null
    {
        $index = array_search($bp, self::BREAKPOINTS, true);

        for ($i = $index === false ? 0 : $index; $i >= 0; $i--) {
            $value = $this->values[self::BREAKPOINTS[$i]][$key] ?? null;

            if ($value !== null) {
                return $value;
            }
        }

        return null;
    }

    /** Effective span (out of 12) at a breakpoint. Unset means full width. */
    public function span(string $bp = 'df'): int
    {
        return (int)($this->resolve($bp, 'w') ?? self::COLUMNS);
    }

    /** Effective span at every breakpoint, keyed like `sizeTracker`: `['df' => 12, 'md' => 6, ...]`. */
    public function spans(): array
    {
        $spans = [];

        foreach (self::BREAKPOINTS as $bp) {
            $spans[$bp] = $this->span($bp);
        }

        return $spans;
    }

    /** Tailwind classes for the column, e.g. `col-span-12 md:col-span-6 md:order-last lg:self-center`. */
    public function getClasses(): string
    {
        $classes = [];

        foreach ($this->values as $bp => $set) {
            $prefix = $bp === 'df' ? '' : $bp . ':';

            if (isset($set['w'])) {
                $classes[] = $prefix . 'col-span-' . $set['w'];
            }

            if (isset($set['o'])) {
                $classes[] = $prefix . 'order-' . $set['o'];
            }

            if (isset($set['a'])) {
                $classes[] = $prefix . 'self-' . $set['a'];
            }
        }

        return implode(' ', $classes);
    }

    /** Short summary for previews and revisions, e.g. `12 · md 6, last · lg 4, middle`. */
    public function getSummary(): string
    {
        $alignLabels = ['stretch' => 'match heights', 'start' => 'top', 'center' => 'middle', 'end' => 'bottom'];
        $parts = [];

        foreach ($this->values as $bp => $set) {
            $bits = [];

            if (isset($set['w'])) {
                $bits[] = $set['w'] . '/12';
            }

            if (isset($set['o'])) {
                $bits[] = 'order ' . $set['o'];
            }

            if (isset($set['a'])) {
                $bits[] = $alignLabels[$set['a']];
            }

            $parts[] = ($bp === 'df' ? '' : $bp . ' ') . implode(', ', $bits);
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

    public function __toString(): string
    {
        return $this->getClasses();
    }
}
