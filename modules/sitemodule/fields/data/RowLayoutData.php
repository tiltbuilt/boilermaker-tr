<?php

namespace modules\sitemodule\fields\data;

use JsonSerializable;

/**
 * A layout row's column alignment and gutter per breakpoint (the value of the Row Layout field).
 *
 * Stored as `{"df":{"g":"base"},"md":{"a":"center","g":"2x"}}`. A breakpoint only holds what it sets; anything it
 * leaves out is inherited from the nearest smaller breakpoint, and anything set nowhere falls back to the row's
 * stylesheet defaults (.layout in src/css/components/layout.css: align-items: stretch, gap: var(--spacing-2x)).
 *
 * - `a` (align): how the columns sit in the row: items-start|center|end|stretch on the row's grid.
 * - `g` (gutter): space between columns: gap-0|quarter|half|base|2x|3x|4x, the --spacing-* scale.
 *
 * Same shape and inheritance rules as ColumnLayoutData, so the two fields behave alike in templates.
 */
class RowLayoutData implements JsonSerializable
{
    /** Breakpoint keys, smallest first. `df` is the default (no prefix). Same list as the Column Layout field. */
    public const BREAKPOINTS = ColumnLayoutData::BREAKPOINTS;

    public const ALIGNMENTS = ['stretch', 'start', 'center', 'end'];

    /** Gutter steps, smallest first. Each maps to a gap-<step> class (safelisted in src/css/app-safelist.css). */
    public const GUTTERS = ['0', 'quarter', 'half', 'base', '2x', '3x', '4x'];

    /** What the row does when nothing is set (from .layout in layout.css), shown in the editor as the default. */
    public const DEFAULT_ALIGNMENT = 'stretch';
    public const DEFAULT_GUTTER = '2x';

    /** @var array<string, array{a?: string, g?: string}> */
    private array $values = [];

    public function __construct(array $values = [])
    {
        foreach (self::BREAKPOINTS as $bp) {
            $set = $values[$bp] ?? null;

            if (!is_array($set)) {
                continue;
            }

            $clean = [];

            if (isset($set['a']) && in_array((string)$set['a'], self::ALIGNMENTS, true)) {
                $clean['a'] = (string)$set['a'];
            }

            if (isset($set['g']) && in_array((string)$set['g'], self::GUTTERS, true)) {
                $clean['g'] = (string)$set['g'];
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
    public function own(string $bp, string $key): ?string
    {
        return $this->values[$bp][$key] ?? null;
    }

    /** The value in effect at a breakpoint, inherited from smaller breakpoints (null = stylesheet default). */
    public function resolve(string $bp, string $key): ?string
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

    /** Tailwind classes for the row, e.g. `gap-base md:items-center md:gap-2x`. */
    public function getClasses(): string
    {
        $classes = [];

        foreach ($this->values as $bp => $set) {
            $prefix = $bp === 'df' ? '' : $bp . ':';

            if (isset($set['a'])) {
                $classes[] = $prefix . 'items-' . $set['a'];
            }

            if (isset($set['g'])) {
                $classes[] = $prefix . 'gap-' . $set['g'];
            }
        }

        return implode(' ', $classes);
    }

    /** Short summary for previews and revisions, e.g. `gutter base · md middle, gutter 2x`. */
    public function getSummary(): string
    {
        $alignLabels = ['stretch' => 'match heights', 'start' => 'top', 'center' => 'middle', 'end' => 'bottom'];
        $parts = [];

        foreach ($this->values as $bp => $set) {
            $bits = [];

            if (isset($set['a'])) {
                $bits[] = $alignLabels[$set['a']];
            }

            if (isset($set['g'])) {
                $bits[] = 'gutter ' . ($set['g'] === '0' ? 'none' : $set['g']);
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
