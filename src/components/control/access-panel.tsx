"use client";
import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getAccess, accessAction, listWorkspaces } from "@/lib/api";
import { setActiveWorkspaceId } from "@/lib/workspace-store";
export function AccessPanel() {
  const tr = useTranslations("access"),
    qc = useQueryClient();
  const q = useQuery({ queryKey: ["access"], queryFn: getAccess }),
    workspaces = useQuery({
      queryKey: ["workspaces"],
      queryFn: listWorkspaces,
      enabled: !!q.data?.user,
    });
  const [name, setName] = useState(""),
    [username, setUsername] = useState(""),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [ack, setAck] = useState(false),
    [challenge, setChallenge] = useState<string | null>(null),
    [twoFactorCode, setTwoFactorCode] = useState(""),
    [setup, setSetup] = useState<{
      secret: string;
      otpauthUrl: string;
      recoveryCodes: string[];
    } | null>(null),
    [disableOpen, setDisableOpen] = useState(false);
  async function submit(body: Record<string, unknown>, reload = false) {
    setBusy(true);
    try {
      const result = await accessAction(body);
      if (result.twoFactor && result.challenge) {
        setChallenge(result.challenge);
        setPassword("");
        setTwoFactorCode("");
        return;
      }
      setPassword("");
      setName("");
      setUsername("");
      await qc.invalidateQueries();
      if (reload) {
        setActiveWorkspaceId(null);
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full reload drops the old workspace's cached data
        window.location.assign("/");
      } else toast.success(tr("saved"));
    } catch {
      toast.error(tr("couldNotCompleteCheck"));
    } finally {
      setBusy(false);
    }
  }
  async function finishTwoFactor() {
    if (!challenge) return;
    setBusy(true);
    try {
      await accessAction({ action: "login-2fa", challenge, code: twoFactorCode });
      setChallenge(null);
      setTwoFactorCode("");
      setActiveWorkspaceId(null);
      await qc.invalidateQueries();
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full reload drops the old workspace's cached data
      window.location.assign("/");
    } catch {
      toast.error(tr("invalidCode"));
    } finally {
      setBusy(false);
    }
  }
  async function startTwoFactorSetup() {
    setBusy(true);
    try {
      const result = await accessAction({ action: "2fa-setup" });
      if (result.secret && result.otpauthUrl && result.recoveryCodes) {
        setSetup({
          secret: result.secret,
          otpauthUrl: result.otpauthUrl,
          recoveryCodes: result.recoveryCodes,
        });
        setTwoFactorCode("");
      }
    } catch {
      toast.error(tr("couldNotCompleteCheck"));
    } finally {
      setBusy(false);
    }
  }
  async function enableTwoFactor() {
    setBusy(true);
    try {
      await accessAction({ action: "2fa-enable", code: twoFactorCode });
      setSetup(null);
      setTwoFactorCode("");
      await qc.invalidateQueries();
      toast.success(tr("enabledNow"));
    } catch {
      toast.error(tr("invalidCode"));
    } finally {
      setBusy(false);
    }
  }
  async function disableTwoFactor() {
    setBusy(true);
    try {
      await accessAction({ action: "2fa-disable", password, code: twoFactorCode });
      setDisableOpen(false);
      setPassword("");
      setTwoFactorCode("");
      await qc.invalidateQueries();
      toast.success(tr("disabledNow"));
    } catch {
      toast.error(tr("invalidCode"));
    } finally {
      setBusy(false);
    }
  }
  if (q.isPending) return <p>{tr("loading")}</p>;
  if (q.isError) return <Button onClick={() => void q.refetch()}>{tr("retry")}</Button>;
  const data = q.data,
    isSetup = !data.enabled,
    isLogin = data.enabled && !data.user,
    canCreate = isSetup || data.user?.isAdmin;
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold">
        {isLogin ? tr("signIn") : tr("peoplePermissionsAndDevices")}
      </h1>
      {!isLogin && <p className="text-muted-foreground">{tr("permissionsApplyToA")}</p>}
      {isSetup && <p className="rounded-2xl bg-muted p-4">{tr("creatingTheFirstUser")}</p>}
      {challenge && (
        <form
          className="space-y-4 rounded-3xl border bg-card p-6"
          onSubmit={(e) => {
            e.preventDefault();
            void finishTwoFactor();
          }}
        >
          <h2 className="text-lg font-semibold">{tr("twoFactorRequired")}</h2>
          <p className="text-sm text-muted-foreground">{tr("twoFactorPrompt")}</p>
          <label className="grid gap-2 text-sm">
            {tr("codeLabel")}
            <Input
              required
              autoComplete="one-time-code"
              inputMode="numeric"
              value={twoFactorCode}
              onChange={(e) => setTwoFactorCode(e.target.value)}
            />
          </label>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy || twoFactorCode.trim().length < 6}>
              {tr("verify")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setChallenge(null);
                setTwoFactorCode("");
              }}
            >
              {tr("cancel")}
            </Button>
          </div>
        </form>
      )}
      {(canCreate || isLogin) && !challenge && (
        <form
          className="space-y-4 rounded-3xl border bg-card p-6"
          onSubmit={(e) => {
            e.preventDefault();
            void submit(
              {
                action: isSetup ? "bootstrap" : isLogin ? "login" : "create-user",
                name,
                username,
                password,
              },
              isSetup || isLogin,
            );
          }}
        >
          {!isLogin && (
            <label className="grid gap-2 text-sm">
              {tr("displayName")}
              <Input
                required
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
          )}
          <label className="grid gap-2 text-sm">
            {tr("usernameLatinLettersAnd")}
            <Input
              required
              minLength={3}
              maxLength={50}
              pattern="[a-zA-Z0-9_.-]+"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
          <label className="grid gap-2 text-sm">
            {tr("passwordAtLeast12")}
            <Input
              required
              type="password"
              minLength={isLogin ? 1 : 12}
              maxLength={200}
              autoComplete={isLogin ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {isSetup && (
            <label className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                required
                checked={ack}
                onChange={(e) => setAck(e.target.checked)}
              />
              {tr("iHaveSavedMy")}
            </label>
          )}
          <Button type="submit" disabled={busy || (isSetup && !ack)}>
            {isSetup
              ? tr("createOwnerAndEnable")
              : isLogin
                ? tr("signIn2")
                : tr("createAnotherUser")}
          </Button>
        </form>
      )}
      {data.user && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p>
            {tr("signedInAs")}
            {data.user.name}
          </p>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void submit({ action: "logout" }, true)}
          >
            {tr("signOut")}
          </Button>
        </div>
      )}
      {data.user && (
        <section className="space-y-3 rounded-2xl border bg-card p-5">
          <h2 className="text-xl font-semibold">{tr("twoFactor")}</h2>
          {data.twoFactor?.enabled ? (
            <>
              <p className="text-sm text-muted-foreground">
                {tr("twoFactorEnabled", { count: data.twoFactor.recoveryCodesLeft })}
              </p>
              {!disableOpen ? (
                <Button variant="outline" disabled={busy} onClick={() => setDisableOpen(true)}>
                  {tr("disableTwoFactor")}
                </Button>
              ) : (
                <form
                  className="grid gap-3 sm:grid-cols-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void disableTwoFactor();
                  }}
                >
                  <label className="grid gap-2 text-sm">
                    {tr("passwordLabel")}
                    <Input
                      type="password"
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </label>
                  <label className="grid gap-2 text-sm">
                    {tr("codeLabel")}
                    <Input
                      required
                      autoComplete="one-time-code"
                      value={twoFactorCode}
                      onChange={(e) => setTwoFactorCode(e.target.value)}
                    />
                  </label>
                  <div className="flex gap-2 sm:col-span-2">
                    <Button type="submit" variant="destructive" disabled={busy}>
                      {tr("deactivate")}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        setDisableOpen(false);
                        setPassword("");
                        setTwoFactorCode("");
                      }}
                    >
                      {tr("cancel")}
                    </Button>
                  </div>
                </form>
              )}
            </>
          ) : setup ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">{tr("twoFactorSetupHint")}</p>
              <p className="text-sm">
                {tr("secretKey")}{" "}
                <code className="rounded bg-muted px-2 py-1 text-xs">{setup.secret}</code>
              </p>
              <a
                className="text-sm underline underline-offset-4"
                href={setup.otpauthUrl}
                rel="noreferrer"
              >
                {tr("openAuthenticator")}
              </a>
              <div>
                <p className="text-sm font-medium">{tr("recoveryCodes")}</p>
                <p className="text-xs text-muted-foreground">{tr("recoveryCodesHint")}</p>
                <ul className="mt-2 grid grid-cols-2 gap-1 font-mono text-sm">
                  {setup.recoveryCodes.map((code) => (
                    <li key={code}>{code}</li>
                  ))}
                </ul>
              </div>
              <form
                className="flex flex-wrap items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void enableTwoFactor();
                }}
              >
                <label className="grid gap-2 text-sm">
                  {tr("codeLabel")}
                  <Input
                    required
                    autoComplete="one-time-code"
                    value={twoFactorCode}
                    onChange={(e) => setTwoFactorCode(e.target.value)}
                  />
                </label>
                <Button type="submit" disabled={busy || twoFactorCode.trim().length < 6}>
                  {tr("activate")}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setSetup(null);
                    setTwoFactorCode("");
                  }}
                >
                  {tr("cancel")}
                </Button>
              </form>
            </div>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">{tr("twoFactorDesc")}</p>
              <Button disabled={busy} onClick={() => void startTwoFactorSetup()}>
                {tr("enableTwoFactor")}
              </Button>
            </>
          )}
        </section>
      )}
      {data.user?.isAdmin && (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold">{tr("workspaceAccess")}</h2>
          {data.users
            .filter((u) => !u.isAdmin)
            .map((u) => (
              <div key={u.id} className="rounded-2xl border bg-card p-5">
                <h3 className="font-semibold">
                  {u.name} · {u.username}
                </h3>
                <div className="mt-4 space-y-3">
                  {workspaces.data?.map((ws) => (
                    <label
                      key={ws.id}
                      className="flex flex-wrap items-center justify-between gap-3 text-sm"
                    >
                      {ws.name}
                      <select
                        disabled={busy}
                        className="min-h-11 rounded-lg border bg-background px-3"
                        value={
                          data.members.find((m) => m.userId === u.id && m.workspaceId === ws.id)
                            ?.role ?? "none"
                        }
                        onChange={(e) =>
                          void submit({
                            action: "membership",
                            userId: u.id,
                            workspaceId: ws.id,
                            role: e.target.value,
                          })
                        }
                      >
                        <option value="none">{tr("noAccess")}</option>
                        <option value="viewer">{tr("viewer")}</option>
                        <option value="editor">{tr("editor")}</option>
                      </select>
                    </label>
                  ))}
                </div>
                <Button
                  className="mt-3"
                  disabled={busy}
                  variant="ghost"
                  onClick={() => void submit({ action: "revoke-sessions", userId: u.id })}
                >
                  {tr("signOutThisUser")}
                </Button>
              </div>
            ))}
        </section>
      )}
      <section className="rounded-2xl bg-muted p-5">
        <h2 className="font-semibold">{tr("usingAnotherDevice")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{tr("preferencesAreStoredOn")}</p>
      </section>
      {data.audit.length > 0 && (
        <details>
          <summary className="min-h-11 cursor-pointer py-3">{tr("accessHistory")}</summary>
          <ul className="divide-y text-sm">
            {data.audit.map((a) => (
              <li key={a.id} className="py-3">
                {a.createdAt} · {a.name} · {a.action}
              </li>
            ))}
          </ul>
        </details>
      )}
      {!isLogin && (
        <Link href="/control" className="inline-block min-h-11 py-3 text-primary underline">
          {tr("backToFinancialControl")}
        </Link>
      )}
    </div>
  );
}
