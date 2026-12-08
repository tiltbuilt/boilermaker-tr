<?php

namespace craft\contentmigrations;

use Craft;
use craft\db\Migration;
use craft\db\Query;
use craft\db\Table;
use craft\elements\Entry;
use craft\helpers\Json;
use yii\base\Exception;

/**
 * Copies each column's old Column Layout Matrix rows (Device Size + Column Width / Column Order / Column
 * Vertical Alignment) into the Column Layout field, so column.twig uses the new field.
 *
 * Porting it to another project: keep this filename (Craft runs any migration it hasn't recorded, whatever
 * its date, and the same name stops a project that has run it from running it again), then check the
 * constants below against that project. Everything project-specific is there.
 *
 * Assumes:
 * - Craft 5 (values live in elements_sites.content, keyed by field layout element UID).
 * - The Column Layout field type is installed and on the column entry type (in project config at least;
 *   step 2 below applies it if needed).
 * - The old Matrix's rows use Dropdowns with the boilerplate's values: widths like '1/2', orders like
 *   'order-last', alignments like 'items-center', device sizes '' (default) or xs–2xl. Unknown widths become
 *   full width; unknown orders and alignments are ignored.
 * - One site, or columns whose layout is the same on every site (the new field isn't translatable).
 *
 * It doesn't depend on whether project config has been applied when it runs (Servd can run migrations before
 * applying config, unlike `craft up`):
 *
 * 1. Reads every column's old Matrix values while the Matrix still exists, and saves them to BACKUP_FILE.
 * 2. If the new field isn't there yet, applies the pending project config itself (all of it, not just the
 *    field). That may also delete the Matrix if its removal ships in the same deploy; the values are already
 *    read. Content migrations that run after this one see the new config.
 * 3. Writes the values straight into each column's stored content, keyed by the new field's layout element UID
 *    from project config. No element caches are involved, so it works in the process that just applied config.
 * 4. If the field still isn't there, or the column entry type doesn't have it, it throws, so Craft doesn't
 *    record the migration as done and the deploy stops instead of silently losing the values. A re-run reads
 *    BACKUP_FILE if the Matrix has gone in the meantime.
 *
 * Also:
 * - Where a breakpoint has more than one row, the last one wins.
 * - Columns that already have a Column Layout value are left alone, so it's safe to re-run.
 * - Only enabled Matrix rows are read, as the old template only rendered those. Drafts are migrated; revisions
 *   aren't (restoring an old revision after the Matrix is gone gives an empty layout).
 * - Alignment carries over as self-*, which actually aligns the column. The old template read
 *   `verticalAlignment` (the field's handle is `columnVerticalAlignment`) and output items-*, so old alignment
 *   values never had any effect. Check for set values first if you want no visual change.
 */
class m261120_120000_column_layout_visual extends Migration
{
    /** Handle of the entry type the columns use. */
    private const COLUMN_ENTRY_TYPE = 'column';

    /** Handle of the old Matrix on the column entry type. */
    private const OLD_MATRIX = 'columnLayout';

    /** Handles of the Dropdown fields on the old Matrix's rows. */
    private const ROW_DEVICE_SIZE = 'deviceSize';
    private const ROW_WIDTH = 'columnWidth';
    private const ROW_ORDER = 'columnOrder';
    private const ROW_ALIGNMENT = 'columnVerticalAlignment';

    /** Handle of the new Column Layout field. */
    private const NEW_FIELD = 'columnLayoutVisual';

    /** Old width option → span out of 12 (the old column.twig's colSpans). Anything else → FULL_WIDTH. */
    private const WIDTHS = ['1/6' => 2, '1/4' => 3, '1/3' => 4, '5/12' => 5, '1/2' => 6, '7/12' => 7, '2/3' => 8, '3/4' => 9, '5/6' => 10];
    private const FULL_WIDTH = 12;

    /** Old order and alignment values are these prefixes plus the new value ('order-last' → 'last'). */
    private const ORDER_PREFIX = 'order-';
    // BOILERPLATE: this project's Column Vertical Alignment options are already `self-stretch|start|center|end` (the
    // package was written for a site whose values were `items-*`). With 'items-' every alignment would be dropped.
    private const ALIGNMENT_PREFIX = 'self-';

    /** Breakpoint key for rows with no device size. */
    private const DEFAULT_BREAKPOINT = 'df';

    /** Where step 1 saves the values it read, for a re-run after a failure. */
    private const BACKUP_FILE = '@storage/runtime/column-layout-migration.json';

    /**
     * Like Craft's Migration::up(), but without wrapping the work in a transaction: applying project config
     * shouldn't happen inside one. Re-running is safe, as columns that already have a value are skipped.
     */
    public function up(bool $throwExceptions = false): bool
    {
        try {
            if (!$this->migrate()) {
                return false;
            }
        } catch (\Throwable $e) {
            echo '    > ' . get_class($e) . ': ' . $e->getMessage() . "\n";

            if ($throwExceptions) {
                throw $e;
            }

            return false;
        }

        $this->afterUp();
        return true;
    }

    private function migrate(): bool
    {
        // 1. Read the old values (or a previous run's saved copy, if the Matrix has gone since)
        $layouts = $this->readOldLayouts();

        if ($layouts === null) {
            echo '    > The old ' . self::OLD_MATRIX . " Matrix doesn't exist and there's no saved copy; nothing to migrate.\n";
            return true;
        }

        if (!$layouts) {
            echo "    > No columns have old layout rows; nothing to migrate.\n";
            return true;
        }

        // 2. Make sure the new field exists, applying pending project config if it doesn't yet
        $this->ensureField();

        // 3. Write into each column's stored content
        $key = $this->contentKey();
        $migrated = $skipped = 0;
        $done = [];

        $rows = (new Query())
            ->select(['id', 'elementId', 'content'])
            ->from(Table::ELEMENTS_SITES)
            ->where(['elementId' => array_keys($layouts)])
            ->all($this->db);

        foreach ($rows as $row) {
            $content = Json::decodeIfJson($row['content'] ?? '');
            $content = is_array($content) ? $content : [];
            $first = !isset($done[$row['elementId']]);
            $done[$row['elementId']] = true;

            if (!empty($content[$key])) {
                $skipped += $first ? 1 : 0;
                continue;
            }

            $content[$key] = $layouts[$row['elementId']];
            $this->update(Table::ELEMENTS_SITES, ['content' => $content], ['id' => $row['id']], [], false);
            $migrated += $first ? 1 : 0;
        }

        Craft::$app->getElements()->invalidateCachesForElementType(Entry::class);
        @unlink($this->backupPath());

        echo "    > Migrated {$migrated} columns; {$skipped} already had a Column Layout value.\n";

        return true;
    }

    /**
     * @return array<int, array>|null Column ID → layout. Null if there's no Matrix and no saved copy.
     */
    private function readOldLayouts(): ?array
    {
        if (!Craft::$app->getFields()->getFieldByHandle(self::OLD_MATRIX)) {
            $saved = is_file($this->backupPath()) ? Json::decode(file_get_contents($this->backupPath())) : null;

            if (is_array($saved)) {
                echo '    > The Matrix is gone; using the values saved by a previous run (' . count($saved) . " columns).\n";
                return $saved;
            }

            return null;
        }

        $layouts = [];

        foreach ($this->columns() as $column) {
            if (!$column->getFieldLayout()?->getFieldByHandle(self::OLD_MATRIX)) {
                continue;
            }

            $layout = $this->convert($column->getFieldValue(self::OLD_MATRIX)->all());

            if ($layout) {
                $layouts[$column->id] = $layout;
            }
        }

        echo '    > Read old layouts for ' . count($layouts) . " columns.\n";

        if ($layouts) {
            @mkdir(dirname($this->backupPath()), 0775, true);
            file_put_contents($this->backupPath(), Json::encode($layouts));
        }

        return $layouts;
    }

    /**
     * Applies pending project config if the new field doesn't exist yet. Throws if it still doesn't.
     */
    private function ensureField(): void
    {
        $fields = Craft::$app->getFields();

        if ($fields->getFieldByHandle(self::NEW_FIELD)) {
            return;
        }

        $projectConfig = Craft::$app->getProjectConfig();

        if ($projectConfig->areChangesPending(null, true)) {
            echo '    > ' . self::NEW_FIELD . " doesn't exist yet; applying pending project config ...\n";
            $projectConfig->applyExternalChanges();
            $fields->refreshFields();
        }

        if (!$fields->getFieldByHandle(self::NEW_FIELD)) {
            throw new Exception('The ' . self::NEW_FIELD . ' field doesn\'t exist, and applying project config didn\'t create it. Create the field, then re-run this migration (it will use the values saved in ' . $this->backupPath() . ').');
        }
    }

    /**
     * The key the new field's values are stored under in a column's content: the UID of its element in the
     * column entry type's field layout, read from project config.
     */
    private function contentKey(): string
    {
        $fieldUid = Craft::$app->getFields()->getFieldByHandle(self::NEW_FIELD)->uid;

        foreach (Craft::$app->getProjectConfig()->get('entryTypes') ?? [] as $entryType) {
            if (($entryType['handle'] ?? null) !== self::COLUMN_ENTRY_TYPE) {
                continue;
            }

            foreach ($entryType['fieldLayouts'] ?? [] as $fieldLayout) {
                foreach ($fieldLayout['tabs'] ?? [] as $tab) {
                    foreach ($tab['elements'] ?? [] as $element) {
                        if (($element['fieldUid'] ?? null) === $fieldUid && !empty($element['uid'])) {
                            return $element['uid'];
                        }
                    }
                }
            }
        }

        throw new Exception('The ' . self::COLUMN_ENTRY_TYPE . ' entry type doesn\'t have the ' . self::NEW_FIELD . ' field. Add it, then re-run this migration (it will use the values saved in ' . $this->backupPath() . ').');
    }

    private function backupPath(): string
    {
        return Craft::getAlias(self::BACKUP_FILE);
    }

    /**
     * @return Entry[] Every column, drafts included.
     */
    private function columns(): array
    {
        return Entry::find()
            ->type(self::COLUMN_ENTRY_TYPE)
            ->status(null)
            ->drafts(null)
            ->provisionalDrafts(null)
            ->revisions(false)
            ->site('*')
            ->unique()
            ->all();
    }

    /**
     * Matrix rows → {"df":{"w":12},"md":{"w":6,"o":"last"},…}. Empty array when nothing is set.
     */
    private function convert(array $rows): array
    {
        $layout = [];

        foreach ($rows as $row) {
            $bp = $this->dropdown($row, self::ROW_DEVICE_SIZE) ?: self::DEFAULT_BREAKPOINT;
            $set = $layout[$bp] ?? [];

            $width = $this->dropdown($row, self::ROW_WIDTH);
            if ($width !== '') {
                $set['w'] = self::WIDTHS[$width] ?? self::FULL_WIDTH;
            }

            $order = $this->dropdown($row, self::ROW_ORDER);
            if (str_starts_with($order, self::ORDER_PREFIX)) {
                $set['o'] = substr($order, strlen(self::ORDER_PREFIX));
            }

            $align = $this->dropdown($row, self::ROW_ALIGNMENT);
            if (str_starts_with($align, self::ALIGNMENT_PREFIX)) {
                $set['a'] = substr($align, strlen(self::ALIGNMENT_PREFIX));
            }

            if ($set) {
                $layout[$bp] = $set;
            }
        }

        return $layout;
    }

    /**
     * A Dropdown's stored value, or '' if the row's layout doesn't have that field.
     */
    private function dropdown(Entry $row, string $handle): string
    {
        if (!$row->getFieldLayout()?->getFieldByHandle($handle)) {
            return '';
        }

        return (string)($row->getFieldValue($handle)?->value ?? '');
    }

    public function down(bool $throwExceptions = false): bool
    {
        echo "m261120_120000_column_layout_visual cannot be reverted.\n";
        return false;
    }
}
