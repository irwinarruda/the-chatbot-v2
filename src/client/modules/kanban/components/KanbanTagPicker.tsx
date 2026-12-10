import { Check, Plus } from "lucide-react";
import { type KeyboardEvent, useState } from "react";
import { Button } from "~/client/shared/components/ui/button";
import { Input } from "~/client/shared/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "~/client/shared/components/ui/popover";
import type { Dictionary } from "~/client/shared/i18n/dictionary";
import type { KanbanTagResponseDTO } from "~/contracts/http/kanban/kanban";
import { MAX_KANBAN_TAG_NAME_LENGTH } from "~/domain/kanban/kanban-tag";
import {
  KanbanTagColor,
  type KanbanTagColor as KanbanTagColorType,
} from "~/domain/kanban/kanban-tag-color";
import { KanbanTagChip, KanbanTagColorPicker } from "./KanbanTagChip";

export function KanbanTagPicker({
  onCreateTag,
  onToggleTag,
  selectedTagIds,
  t,
  tags,
}: {
  onCreateTag: (input: {
    name: string;
    color: KanbanTagColorType;
  }) => Promise<KanbanTagResponseDTO | undefined>;
  onToggleTag: (tagId: string) => void;
  selectedTagIds: string[];
  t: Dictionary["kanbanPage"];
  tags: KanbanTagResponseDTO[];
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [newTagColor, setNewTagColor] = useState<KanbanTagColorType>(
    KanbanTagColor.Blue,
  );
  const [isCreatingTag, setIsCreatingTag] = useState(false);

  const newTagName = query.trim();
  const normalizedQuery = newTagName.toLocaleLowerCase();
  const matchingTags = tags.filter((tag) =>
    tag.name.toLocaleLowerCase().includes(normalizedQuery),
  );
  const hasExactMatch = tags.some(
    (tag) => tag.name.toLocaleLowerCase() === normalizedQuery,
  );
  const canCreateTag = newTagName !== "" && !hasExactMatch;

  function onOpenChange(nextOpen: boolean) {
    setIsOpen(nextOpen);
    if (!nextOpen) setQuery("");
  }

  async function onCreateNewTag() {
    try {
      if (!canCreateTag || isCreatingTag) return;
      setIsCreatingTag(true);
      const created = await onCreateTag({
        name: newTagName,
        color: newTagColor,
      });
      if (!created) return;
      setQuery("");
      if (!selectedTagIds.includes(created.id)) onToggleTag(created.id);
    } finally {
      setIsCreatingTag(false);
    }
  }

  function onQueryKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (matchingTags.length === 0) void onCreateNewTag();
  }

  return (
    <Popover onOpenChange={onOpenChange} open={isOpen}>
      <PopoverTrigger
        render={<Button size="xs" type="button" variant="outline" />}
      >
        <Plus />
        {t.cardAddTag}
      </PopoverTrigger>
      <PopoverContent align="start" className="gap-2">
        <PopoverTitle className="sr-only">{t.cardTagsLabel}</PopoverTitle>
        <Input
          aria-label={t.tagSearchPlaceholder}
          maxLength={MAX_KANBAN_TAG_NAME_LENGTH}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onQueryKeyDown}
          placeholder={t.tagSearchPlaceholder}
          value={query}
        />
        {matchingTags.length > 0 && (
          <ul className="m-0 flex max-h-56 list-none flex-col gap-0.5 overflow-y-auto overscroll-contain p-0">
            {matchingTags.map((tag) => {
              const isAttached = selectedTagIds.includes(tag.id);
              return (
                <li key={tag.id}>
                  <button
                    aria-pressed={isAttached}
                    className="flex min-h-11 pointer-fine:min-h-8 w-full cursor-pointer items-center justify-between gap-2 rounded-md px-1.5 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => onToggleTag(tag.id)}
                    type="button"
                  >
                    <KanbanTagChip color={tag.color} name={tag.name} />
                    {isAttached && (
                      <Check
                        aria-hidden="true"
                        className="size-4 shrink-0 text-brand-text"
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {tags.length === 0 && !canCreateTag && (
          <p className="m-0 px-1.5 py-2 text-muted-foreground text-xs">
            {t.tagsEmpty}
          </p>
        )}
        {canCreateTag && (
          <div className="flex flex-col gap-2 border-border border-t pt-2">
            <KanbanTagColorPicker
              label={t.tagColorLabel}
              onChange={setNewTagColor}
              t={t.tagColors}
              value={newTagColor}
            />
            <Button
              className="w-full justify-start"
              disabled={isCreatingTag}
              onClick={() => void onCreateNewTag()}
              size="sm"
              type="button"
              variant="secondary"
            >
              <Plus />
              <span className="truncate">
                {t.tagCreateNamed.replace("{name}", newTagName)}
              </span>
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
