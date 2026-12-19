"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { QueryState } from "@/components/ui/data-state";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SectionShell, SettingCard } from "@/components/settings/section-shell";
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from "@/lib/api/v3-categories";
import type { Category, CategoryKind } from "@/lib/types";

const selectClass = "h-11 w-full rounded-md border border-input bg-background px-3 text-sm";

export function CategoriesManager() {
  const t = useTranslations("v3Categories");
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["v3-categories"], queryFn: listCategories });
  const [name, setName] = useState("");
  const [kind, setKind] = useState<CategoryKind>("expense");
  const [parentId, setParentId] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editParent, setEditParent] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<Category | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["v3-categories"] });

  const create = useMutation({
    mutationFn: () =>
      createCategory({
        name,
        kind,
        parentId: parentId ? Number(parentId) : null,
      }),
    onSuccess: () => {
      setName("");
      setParentId("");
      void refresh();
      toast.success(t("saved"));
    },
    onError: (error: Error) => toast.error(error.message || t("failed")),
  });
  const update = useMutation({
    mutationFn: (input: { id: number; name?: string; parentId?: number | null }) =>
      updateCategory(input.id, input),
    onSuccess: () => {
      setEditing(null);
      void refresh();
      toast.success(t("saved"));
    },
    onError: (error: Error) => toast.error(error.message || t("failed")),
  });
  const toggle = useMutation({
    mutationFn: (category: Category) =>
      updateCategory(category.id, {
        budgetMode: category.budgetMode === "budgeted" ? "tracking" : "budgeted",
      }),
    onSuccess: refresh,
    onError: (error: Error) => toast.error(error.message || t("failed")),
  });
  const remove = useMutation({
    mutationFn: (id: number) => deleteCategory(id),
    onSuccess: () => {
      setConfirmDelete(null);
      void refresh();
      toast.success(t("deleted"));
    },
    onError: (error: Error) => toast.error(error.message || t("failed")),
  });

  const categories = query.data ?? [];
  const groups = categories.filter((category) => category.parentId == null);
  const childrenOf = (id: number) => categories.filter((category) => category.parentId === id);
  const groupOptions = groups.filter((group) => group.kind === kind);
  const labels: Labels = {
    name: t("name"),
    parent: t("parent"),
    none: t("none"),
    save: t("save"),
    budgeted: t("budgeted"),
    tracking: t("tracking"),
    edit: (value) => t("edit", { name: value }),
    remove: (value) => t("delete", { name: value }),
    toggleBudget: (value) => t("toggleBudget", { name: value }),
  };

  return (
    <SectionShell title={t("title")} description={t("subtitle")}>
      <SettingCard title={t("add")}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim() && !create.isPending) create.mutate();
          }}
          className="grid gap-3 sm:grid-cols-4"
        >
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="v3-category-name">{t("name")}</Label>
            <Input
              id="v3-category-name"
              value={name}
              maxLength={40}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="v3-category-kind">{t("kind")}</Label>
            <select
              id="v3-category-kind"
              className={selectClass}
              value={kind}
              onChange={(event) => {
                setKind(event.target.value as CategoryKind);
                setParentId("");
              }}
            >
              <option value="expense">{t("expense")}</option>
              <option value="income">{t("income")}</option>
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="v3-category-parent">{t("parent")}</Label>
            <select
              id="v3-category-parent"
              className={selectClass}
              value={parentId}
              onChange={(event) => setParentId(event.target.value)}
            >
              <option value="">{labels.none}</option>
              {groupOptions.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-4">
            <IconButton
              showLabel
              variant="default"
              type="submit"
              label={t("add")}
              disabled={create.isPending}
            >
              <Plus className="size-4" aria-hidden />
            </IconButton>
          </div>
        </form>
      </SettingCard>

      <SettingCard title={t("title")}>
        <QueryState
          bare
          loading={query.isLoading}
          error={query.isError}
          onRetry={() => void query.refetch()}
          empty={categories.length === 0}
          emptyState={<p className="text-footnote text-muted-foreground">{t("empty")}</p>}
        >
          <ul className="divide-y divide-border">
            {groups.map((group) => (
              <li key={group.id}>
                <Row
                  category={group}
                  depth={0}
                  labels={labels}
                  editing={editing}
                  editName={editName}
                  editParent={editParent}
                  groups={groups.filter((candidate) => candidate.kind === group.kind)}
                  onEdit={(category) => {
                    setEditing(category.id);
                    setEditName(category.name);
                    setEditParent(category.parentId == null ? "" : String(category.parentId));
                  }}
                  onSave={() =>
                    update.mutate({
                      id: group.id,
                      name: editName,
                      parentId: editParent ? Number(editParent) : null,
                    })
                  }
                  onName={setEditName}
                  onParent={setEditParent}
                  onToggle={() => toggle.mutate(group)}
                  onDelete={() => setConfirmDelete(group)}
                />
                {childrenOf(group.id).map((child) => (
                  <Row
                    key={child.id}
                    category={child}
                    depth={1}
                    labels={labels}
                    editing={editing}
                    editName={editName}
                    editParent={editParent}
                    groups={groups.filter((candidate) => candidate.kind === child.kind)}
                    onEdit={(category) => {
                      setEditing(category.id);
                      setEditName(category.name);
                      setEditParent(category.parentId == null ? "" : String(category.parentId));
                    }}
                    onSave={() =>
                      update.mutate({
                        id: child.id,
                        name: editName,
                        parentId: editParent ? Number(editParent) : null,
                      })
                    }
                    onName={setEditName}
                    onParent={setEditParent}
                    onToggle={() => toggle.mutate(child)}
                    onDelete={() => setConfirmDelete(child)}
                  />
                ))}
              </li>
            ))}
          </ul>
        </QueryState>
      </SettingCard>

      <Dialog
        open={confirmDelete !== null}
        onOpenChange={(open) => !open && setConfirmDelete(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t("confirmDeleteTitle", { name: confirmDelete?.name ?? "" })}
            </DialogTitle>
            <DialogDescription>{t("confirmDeleteDescription")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <IconButton
              label={tCommon("cancel")}
              variant="outline"
              onClick={() => setConfirmDelete(null)}
            >
              <X className="size-4" aria-hidden />
            </IconButton>
            <IconButton
              showLabel
              label={remove.isPending ? tCommon("deleting") : tCommon("delete")}
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => confirmDelete && remove.mutate(confirmDelete.id)}
            >
              <Trash2 className="size-4" aria-hidden />
            </IconButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionShell>
  );
}

interface Labels {
  name: string;
  parent: string;
  none: string;
  save: string;
  budgeted: string;
  tracking: string;
  edit: (name: string) => string;
  remove: (name: string) => string;
  toggleBudget: (name: string) => string;
}

type RowProps = {
  category: Category;
  depth: number;
  labels: Labels;
  editing: number | null;
  editName: string;
  editParent: string;
  groups: Category[];
  onEdit: (category: Category) => void;
  onSave: () => void;
  onName: (value: string) => void;
  onParent: (value: string) => void;
  onToggle: () => void;
  onDelete: () => void;
};

function Row({
  category,
  depth,
  labels,
  editing,
  editName,
  editParent,
  groups,
  onEdit,
  onSave,
  onName,
  onParent,
  onToggle,
  onDelete,
}: RowProps) {
  const isEditing = editing === category.id;
  return (
    <div
      className="flex min-h-11 items-center gap-2 py-1.5"
      style={{ paddingInlineStart: depth * 20 }}
    >
      {isEditing ? (
        <>
          <Input
            aria-label={labels.name}
            value={editName}
            maxLength={60}
            onChange={(event) => onName(event.target.value)}
            className="max-w-48"
          />
          <select
            aria-label={labels.parent}
            className={`${selectClass} max-w-40`}
            value={editParent}
            onChange={(event) => onParent(event.target.value)}
          >
            <option value="">{labels.none}</option>
            {groups
              .filter((group) => group.id !== category.id)
              .map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name}
                </option>
              ))}
          </select>
          <button type="button" className="text-sm text-primary" onClick={onSave}>
            {labels.save}
          </button>
        </>
      ) : (
        <>
          <span className="min-w-0 flex-1 break-words font-medium">{category.name}</span>
          <button
            type="button"
            className="text-footnote text-muted-foreground hover:text-foreground"
            onClick={onToggle}
            aria-label={labels.toggleBudget(category.name)}
          >
            {category.budgetMode === "budgeted" ? labels.budgeted : labels.tracking}
          </button>
          <IconButton label={labels.edit(category.name)} onClick={() => onEdit(category)}>
            <Pencil className="size-4" aria-hidden />
          </IconButton>
          <IconButton
            label={labels.remove(category.name)}
            className="text-destructive"
            onClick={onDelete}
          >
            <Trash2 className="size-4" aria-hidden />
          </IconButton>
        </>
      )}
    </div>
  );
}
