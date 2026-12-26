"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import {
  CalendarClock,
  Link2,
  Download,
  FileText,
  LockKeyhole,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  deleteVaultDocument,
  getVaultDocuments,
  uploadVaultDocument,
  type VaultDocument,
} from "@/lib/api";

const CATEGORIES = [
  "identity",
  "tax",
  "property",
  "insurance",
  "pension",
  "contract",
  "receipt",
  "estate",
  "legacy",
  "care",
  "other",
] as const;

function sizeLabel(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function VaultView() {
  const t = useTranslations("vault");
  const tInbox = useTranslations("inbox");
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>("other");
  const [tags, setTags] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [owner, setOwner] = useState("");
  const [linkedType, setLinkedType] = useState<string>("none");
  const [linkedId, setLinkedId] = useState("");
  const [search, setSearch] = useState("");
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const documents = useQuery({ queryKey: ["vault"], queryFn: getVaultDocuments });

  const upload = useMutation({
    mutationFn: () =>
      uploadVaultDocument(file!, category, {
        name: name.trim() || undefined,
        tags: tags.trim() || undefined,
        expiresAt: expiresAt || undefined,
        owner: owner.trim() || undefined,
        linkedType:
          linkedType === "none"
            ? undefined
            : (linkedType as "account" | "policy" | "property" | "person"),
        linkedId: Number(linkedId) || undefined,
      }),
    onSuccess: () => {
      setFile(null);
      setName("");
      setTags("");
      setExpiresAt("");
      setOwner("");
      setLinkedType("none");
      setLinkedId("");
      setCategory("other");
      if (input.current) input.current.value = "";
      toast.success(t("uploaded"));
      void qc.invalidateQueries({ queryKey: ["vault"] });
    },
    onError: () => toast.error(t("uploadFailed")),
  });
  const remove = useMutation({
    mutationFn: (id: number) => deleteVaultDocument(id),
    onSuccess: () => {
      setConfirmId(null);
      toast.success(t("deleted"));
      void qc.invalidateQueries({ queryKey: ["vault"] });
    },
    onError: () => toast.error(t("deleteFailed")),
  });

  const all: VaultDocument[] = documents.data?.documents ?? [];
  const expiring = documents.data?.expiring ?? [];
  const needle = search.trim().toLowerCase();
  const rows = needle
    ? all.filter((doc) =>
        [doc.name, doc.category, doc.owner ?? "", doc.tags.join(" ")]
          .join(" ")
          .toLowerCase()
          .includes(needle),
      )
    : all;

  return (
    <div className="space-y-5">
      <section className="rounded-3xl bg-card p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-selection text-primary">
            <LockKeyhole className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="font-semibold text-strong">{t("encryptedTitle")}</h2>
            <p className="text-sm text-muted-foreground">{t("encryptedHint")}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t("accessHint")}</p>
          </div>
        </div>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (file) upload.mutate();
          }}
        >
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-3">
            <input
              ref={input}
              type="file"
              className="sr-only"
              aria-hidden
              tabIndex={-1}
              accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.csv,.docx,.xlsx"
              onChange={(e) => {
                const next = e.target.files?.[0] ?? null;
                setFile(next);
                if (next && !name) setName(next.name.replace(/\.[^.]+$/, ""));
              }}
            />
            <Button
              type="button"
              variant={file ? "outline" : "default"}
              onClick={() => input.current?.click()}
            >
              <Upload className="size-4" aria-hidden />
              {tInbox("chooseFile")}
            </Button>
            <span className="min-w-0 truncate text-sm text-muted-foreground" role="status">
              {file ? file.name : tInbox("noFileChosen")}
            </span>
          </div>
          {file && (
            <>
              <label className="grid gap-1 text-sm">
                {t("displayName")}
                <Input
                  value={name}
                  maxLength={200}
                  placeholder={t("displayNamePlaceholder")}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label className="grid gap-1 text-sm">
                {t("category")}
                <Select value={category} onValueChange={(v) => v && setCategory(v)}>
                  <SelectTrigger aria-label={t("category")}>
                    <SelectValue>{(v: string) => t(`categories.${v}`)}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((value) => (
                      <SelectItem key={value} value={value}>
                        {t(`categories.${value}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label className="grid gap-1 text-sm">
                {t("tags")}
                <Input
                  value={tags}
                  maxLength={200}
                  placeholder={t("tagsPlaceholder")}
                  onChange={(e) => setTags(e.target.value)}
                />
              </label>
              <label className="grid gap-1 text-sm">
                {t("expiresAt")}
                <Input
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                />
              </label>
              <label className="grid gap-1 text-sm">
                {t("owner")}
                <Input
                  value={owner}
                  maxLength={80}
                  placeholder={t("ownerPlaceholder")}
                  onChange={(e) => setOwner(e.target.value)}
                />
              </label>
              <label className="grid gap-1 text-sm">
                {t("linkedTo")}
                <Select value={linkedType} onValueChange={(v) => v && setLinkedType(v)}>
                  <SelectTrigger aria-label={t("linkedTo")}>
                    <SelectValue>{(v: string) => t(`linkTypes.${v}`)}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {["none", "account", "policy", "property", "person"].map((value) => (
                      <SelectItem key={value} value={value}>
                        {t(`linkTypes.${value}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              {linkedType !== "none" && (
                <label className="grid gap-1 text-sm">
                  {t("linkedId")}
                  <Input
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={linkedId}
                    onChange={(e) => setLinkedId(e.target.value)}
                  />
                </label>
              )}
              <div className="flex items-end">
                <Button type="submit" disabled={!file || upload.isPending} className="w-full">
                  <Upload className="size-4" aria-hidden />
                  {upload.isPending ? t("uploading") : t("upload")}
                </Button>
              </div>
            </>
          )}
        </form>
      </section>

      {expiring.length > 0 && (
        <section
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm"
        >
          <CalendarClock className="mt-0.5 size-5 shrink-0" aria-hidden />
          <div>
            <p className="font-medium">{t("expiringTitle")}</p>
            <p className="text-muted-foreground">
              {t("expiringBody", {
                names: expiring.map((doc) => `${doc.name} (${doc.expiresAt})`).join(", "),
              })}
            </p>
          </div>
        </section>
      )}

      <div className="relative max-w-sm">
        <Search
          className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground"
          aria-hidden
        />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchPlaceholder")}
          className="ps-9"
        />
      </div>

      {documents.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : documents.isError ? (
        <Card>
          <CardContent className="p-6">
            <p className="text-sm text-destructive">{t("loadFailed")}</p>
            <Button className="mt-3" variant="outline" onClick={() => void documents.refetch()}>
              {t("retry")}
            </Button>
          </CardContent>
        </Card>
      ) : rows.length === 0 ? (
        <EmptyState
          illustration={<ShieldCheck className="size-10" aria-hidden />}
          title={search ? t("noResultsTitle") : t("emptyTitle")}
          body={search ? t("noResultsHint") : t("emptyHint")}
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((doc) => (
            <li key={doc.id} className="rounded-3xl bg-card p-4">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted">
                  <FileText className="size-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium" title={doc.name}>
                    {doc.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t(`categories.${doc.category}`)} · {sizeLabel(doc.size)} ·{" "}
                    {new Date(doc.createdAt).toLocaleDateString()}
                  </p>
                  {doc.owner && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                      <UserRound className="size-3" aria-hidden />
                      {doc.owner}
                    </p>
                  )}
                  {doc.expiresAt && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                      <CalendarClock className="size-3" aria-hidden />
                      {t("expiresOn", { date: doc.expiresAt })}
                    </p>
                  )}
                  {doc.linkedType && doc.linkedId && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                      <Link2 className="size-3" aria-hidden />
                      {t(`linkTypes.${doc.linkedType}`)} #{doc.linkedId}
                    </p>
                  )}
                  {doc.tags.length > 0 && (
                    <ul className="mt-2 flex flex-wrap gap-1">
                      {doc.tags.map((tag) => (
                        <li
                          key={tag}
                          className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                        >
                          {tag}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <a
                  href={`/api/vault/${doc.id}`}
                  download={doc.name}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  <Download className="size-4" aria-hidden />
                  {t("download")}
                </a>
                {confirmId === doc.id ? (
                  <>
                    <Button
                      variant="destructive"
                      size="sm"
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(doc.id)}
                    >
                      {t("confirmDelete")}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setConfirmId(null)}>
                      {t("cancel")}
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={t("delete")}
                    onClick={() => setConfirmId(doc.id)}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
