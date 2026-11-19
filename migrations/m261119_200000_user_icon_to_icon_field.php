<?php

namespace craft\contentmigrations;

use Craft;
use craft\db\Migration;
use craft\db\Query;
use craft\db\Table;
use craft\fields\Icon;
use craft\helpers\Json;

/**
 * ICON CONTENT BLOCK: move `userIcon` uploads into the Icon field before `userIcon` is deleted
 * -----------------------------------------------------------------------------------------------------------------
 * WHY: The icon content block had two icon fields: `userIcon` (an Assets field for uploading an SVG) and `iconSelect`
 * (Craft's Icon field). The Icon field now offers the Icons volume as its "Uploaded Icons" set
 * (modules/iconvolumesvg/icons/VolumeIconSet.php), so `userIcon` is being removed and editors upload to the Icons
 * volume instead. Deleting the field would drop its relations, so blocks that used an upload would lose their icon.
 *
 * WHAT IT DOES: for every element related through `userIcon` (live entries, drafts and revisions alike), it sets the
 * same element's Icon field to `uploads:<file name without .svg>`, the value the Uploaded Icons set uses for that
 * file. The template used to show the upload in preference to the Icon field, so this keeps every block showing the
 * same icon as before. Files that aren't SVGs in the Icons volume can't be offered by that set and are listed instead.
 *
 * ORDER: must run BEFORE the project config change that deletes the field (on deploy, `craft up` runs migrations
 * first). If the field is already gone, it does nothing. Running it again just writes the same values.
 *
 * Content is written straight to elements_sites.content (keyed by the field's layout element UID), so drafts and
 * revisions are updated without creating new revisions. NOT reversible: safeDown() returns false.
 */
class m261119_200000_user_icon_to_icon_field extends Migration
{
    /** The `userIcon` Assets field. */
    private const USER_ICON_FIELD_UID = 'b7f31543-c171-44e2-9ac2-6c4e54afab38';

    /** The Uploaded Icons set handle (registered in modules/iconvolumesvg/IconVolumeSvg.php) and its volume. */
    private const UPLOADS_SET = 'uploads';
    private const ICONS_VOLUME = 'icons';

    public function safeUp(): bool
    {
        $fieldId = (new Query())->select('id')->from(Table::FIELDS)->where(['uid' => self::USER_ICON_FIELD_UID])->scalar($this->db);
        if (!$fieldId) {
            echo "    > userIcon field not found; nothing to move.\n";
            return true;
        }

        // Every element that has a userIcon upload, with the uploaded file and its volume.
        $rows = (new Query())
            ->select(['r.sourceId', 'r.sourceSiteId', 'a.filename', 'v.handle AS volume', 'e.fieldLayoutId'])
            ->from(['r' => Table::RELATIONS])
            ->innerJoin(['a' => Table::ASSETS], '[[a.id]] = [[r.targetId]]')
            ->innerJoin(['v' => Table::VOLUMES], '[[v.id]] = [[a.volumeId]]')
            ->innerJoin(['e' => Table::ELEMENTS], '[[e.id]] = [[r.sourceId]]')
            ->where(['r.fieldId' => $fieldId])
            ->all($this->db);

        $moved = 0;
        $skipped = [];

        foreach ($rows as $row) {
            $isSvg = strtolower(pathinfo($row['filename'], PATHINFO_EXTENSION)) === 'svg';
            if ($row['volume'] !== self::ICONS_VOLUME || !$isSvg) {
                $skipped[] = sprintf('element %d: %s (volume "%s")', $row['sourceId'], $row['filename'], $row['volume']);
                continue;
            }

            // Where this element's layout stores the Icon field (content is keyed by the layout element UID).
            $layoutElementUid = $this->iconFieldLayoutElementUid((int)$row['fieldLayoutId']);
            if ($layoutElementUid === null) {
                $skipped[] = sprintf('element %d: its layout has no Icon field', $row['sourceId']);
                continue;
            }

            $value = self::UPLOADS_SET . ':' . pathinfo($row['filename'], PATHINFO_FILENAME);

            // sourceSiteId is null for relations that apply to every site, so update all of the element's sites.
            $siteRows = (new Query())
                ->select(['id', 'content'])
                ->from(Table::ELEMENTS_SITES)
                ->where(['elementId' => $row['sourceId']])
                ->andFilterWhere(['siteId' => $row['sourceSiteId']])
                ->all($this->db);

            foreach ($siteRows as $siteRow) {
                $content = Json::decodeIfJson($siteRow['content'] ?? '');
                $content = is_array($content) ? $content : [];
                $content[$layoutElementUid] = $value;
                // Pass the array, not an encoded string: `content` is a JSON column and gets encoded for us
                // (a pre-encoded string would be stored double-encoded).
                $this->update(Table::ELEMENTS_SITES, ['content' => $content], ['id' => $siteRow['id']], [], false);
            }
            $moved++;
        }

        echo sprintf("    > Moved %d userIcon upload(s) into the Icon field.\n", $moved);
        if ($skipped) {
            echo "    > Not moved (re-pick these in the Icon field):\n";
            foreach ($skipped as $line) {
                echo "      - $line\n";
            }
        }

        return true;
    }

    public function safeDown(): bool
    {
        echo "    > m261119_200000_user_icon_to_icon_field cannot be reverted. Restore a database backup instead.\n";
        return false;
    }

    /**
     * The UID of the Icon field's placement in a field layout, or null if the layout has none.
     */
    private function iconFieldLayoutElementUid(int $layoutId): ?string
    {
        $layout = Craft::$app->getFields()->getLayoutById($layoutId);
        foreach ($layout?->getCustomFieldElements() ?? [] as $element) {
            if ($element->getField() instanceof Icon) {
                return $element->uid;
            }
        }
        return null;
    }
}
