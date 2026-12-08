"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Download, FileText, LockKeyhole, ShieldCheck, Trash2, Upload } from "lucide-react";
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
  "other",
] as const;

function sizeLabel(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function VaultView() {
  const t = useTranslations("vault");
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>("other");
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const documents = useQuery({ queryKey: ["vault"], queryFn: getVaultDocuments });

  const upload = useMutation({
    mutationFn: () => uploadVaultDocument(file!, category, name.trim() || undefined),
    onSuccess: () => {
      setFile(null);
      setName("");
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

  const rows: VaultDocument[] = documents.data?.documents ?? [];

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-selection text-primary">
            <LockKeyhole className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="font-semibold text-strong">{t("encryptedTitle")}</h2>
            <p className="text-sm text-muted-foreground">{t("encryptedHint")}</p>
          </div>
        </div>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            if (file) upload.mutate();
          }}
        >
          <label className="grid gap-1 text-sm">
            {t("file")}
            <Input
              ref={input}
              type="file"
              required
              accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.csv,.docx,.xlsx"
              onChange={(e) => {
                const next = e.target.files?.[0] ?? null;
                setFile(next);
                if (next && !name) setName(next.name.replace(/\.[^.]+$/, ""));
              }}
            />
          </label>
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
          <div className="flex items-end">
            <Button type="submit" disabled={!file || upload.isPending} className="w-full">
              <Upload className="size-4" aria-hidden />
              {upload.isPending ? t("uploading") : t("upload")}
            </Button>
          </div>
        </form>
      </section>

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
          title={t("emptyTitle")}
          body={t("emptyHint")}
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((doc) => (
            <li key={doc.id} className="rounded-2xl border border-border bg-card p-4">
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
