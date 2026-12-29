"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  Monitor,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  TriangleAlert,
  Wifi,
} from "lucide-react";
import { toast } from "sonner";
import QRCode from "qrcode";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api } from "@/lib/client";
import { useT } from "@/components/i18n/i18n-provider";

type FirewallState = "allowed" | "unknown" | "unsupported";

type LanState = {
  enabled: boolean;
  /** Secret in the player link; null while sharing is off. */
  shareToken: string | null;
  addresses: string[];
  port: number;
  /** The running server is bound to the network, not just to loopback. */
  active: boolean;
  firewall: FirewallState;
};

/**
 * Local-network sharing for the player view: players open the read-only screen
 * on their own phones over the same Wi-Fi, with nothing leaving the LAN.
 *
 * Off by default. With it on, other devices reach only the player view, and
 * only through a link carrying the share token (scripts/lan-guard.cjs).
 */
export function PlayerViewSharing({ campaignId }: { campaignId: number }) {
  const t = useT();
  const [state, setState] = useState<LanState | null>(null);
  const [regenerating, setRegenerating] = useState(false);
  const [address, setAddress] = useState<string>("");
  // Keyed by the URL it encodes, so a stale code is never shown next to a new
  // address while the replacement renders.
  const [qr, setQr] = useState<{ url: string; dataUrl: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [allowing, setAllowing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await api.get<LanState>("/api/lan");
        if (cancelled) return;
        setState(data);
        setAddress((current) =>
          current && data.addresses.includes(current) ? current : (data.addresses[0] ?? ""),
        );
      } catch {
        if (!cancelled) toast.error(t("sharing.readFailed"));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [t]);

  // Only offered once the server is really listening on the network. Handing
  // out a QR code that cannot resolve is what made this look broken: the phone
  // spins on a blank page and then says the site can't be reached.
  // Other devices are refused while sharing is off, whatever the server binds
  // to, so a link only exists once it's on and has a token.
  const reachable = state?.active === true && state.enabled && !!state.shareToken;
  const url =
    reachable && address && state?.shareToken
      ? `http://${address}:${state.port}/screen/${campaignId}?token=${encodeURIComponent(state.shareToken)}`
      : "";

  // Render the QR locally with the bundled library — no image service involved.
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    void (async () => {
      try {
        const dataUrl = await QRCode.toDataURL(url, {
          width: 320,
          margin: 1,
          color: { dark: "#000000", light: "#ffffff" },
        });
        if (!cancelled) setQr({ url, dataUrl });
      } catch {
        // Leave whatever was there; the address is shown as text regardless.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [url]);

  const qrSrc = qr && qr.url === url ? qr.dataUrl : null;

  async function toggle(enabled: boolean) {
    setSaving(true);
    try {
      const res = await api.put<{ shareToken: string | null }>("/api/lan", { enabled });
      setState((s) => (s ? { ...s, enabled, shareToken: res.shareToken } : s));
      toast.success(
        enabled
          ? t("sharing.enabled")
          : t("sharing.disabled"),
      );
    } catch {
      toast.error(t("update.settingFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function allowThroughFirewall() {
    setAllowing(true);
    try {
      // Windows shows a UAC prompt here, so this can sit for a while.
      const { firewall } = await api.post<{ firewall: FirewallState }>("/api/lan/firewall");
      setState((s) => (s ? { ...s, firewall } : s));
      if (firewall === "allowed") toast.success(t("sharing.firewallOk"));
      else toast.error(t("sharing.firewallNotAdded"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("sharing.firewallFailed"));
    } finally {
      setAllowing(false);
    }
  }

  async function regenerate() {
    setRegenerating(true);
    try {
      const res = await api.put<{ shareToken: string | null }>("/api/lan", {
        regenerateToken: true,
      });
      setState((s) => (s ? { ...s, shareToken: res.shareToken } : s));
      toast.success(t("sharing.regenerated"));
    } catch {
      toast.error(t("sharing.regenerateFailed"));
    } finally {
      setRegenerating(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error(t("sharing.copyFailed"));
    }
  }

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 font-heading text-lg font-semibold">
            <Wifi className="size-4 text-primary" /> {t("sharing.title")}
          </h2>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            {t("sharing.hint")}
          </p>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-sm">
          <Switch
            checked={state?.enabled ?? false}
            onCheckedChange={toggle}
            disabled={!state || saving}
            aria-label={t("sharing.toggle")}
          />
          {state?.enabled ? t("sharing.on") : t("sharing.off")}
        </label>
      </div>

      {state?.enabled && !state.active && (
        <p className="mt-4 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">
          <RefreshCw className="mt-0.5 size-4 shrink-0" />
          {t("sharing.restartNeeded")}
        </p>
      )}

      {/* Only reachable here: a `next dev`/`next start` server listens on every
          interface of its own accord, so players can connect with the switch
          still off. The packaged app binds loopback until it is turned on. */}
      {state && !state.enabled && state.active && (
        <p className="mt-4 flex items-start gap-2 rounded-lg border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
          <Wifi className="mt-0.5 size-4 shrink-0" />
          {t("sharing.listeningButOff")}
        </p>
      )}

      {state && !state.enabled && !state.active && (
        <p className="mt-4 flex items-start gap-2 rounded-lg border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          {t("sharing.offHint")}
        </p>
      )}

      {/* Reachable on the network, but Windows drops inbound connections until
          the firewall is told otherwise, and it drops them silently. */}
      {reachable && state?.firewall === "unknown" && (
        <div className="mt-4 rounded-lg border border-border bg-muted/30 p-3">
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <ShieldAlert className="mt-0.5 size-4 shrink-0" />
            {t("sharing.firewallHint")}
          </p>
          <Button
            size="sm"
            variant="outline"
            className="mt-3"
            onClick={allowThroughFirewall}
            disabled={allowing}
          >
            <ShieldCheck className="size-3.5" />
            {allowing ? t("sharing.firewallWaiting") : t("sharing.firewallAllow")}
          </Button>
          <p className="mt-2 text-xs text-muted-foreground">
            {t("sharing.firewallRuleHint")}
          </p>
        </div>
      )}

      {reachable && state?.firewall === "allowed" && (
        <p className="mt-4 flex items-start gap-2 text-sm text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-400" />
          {t("sharing.firewallAllowed")}
        </p>
      )}

      {state?.enabled && (
        <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
          {t("sharing.onlyPlayerView")}
        </p>
      )}

      {!state ? (
        <p className="mt-4 text-sm text-muted-foreground">{t("sharing.checking")}</p>
      ) : !reachable ? null : state.addresses.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          {t("sharing.noAddress")}
        </p>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-[auto_1fr]">
          <div className="flex justify-center">
            {qrSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qrSrc} alt={t("sharing.qrAlt", { url })} className="size-40 rounded-lg bg-white p-2" />
            ) : (
              <div className="size-40 rounded-lg border border-dashed border-border" />
            )}
          </div>

          <div className="space-y-3">
            {state.addresses.length > 1 && (
              <div>
                <p className="mb-1.5 text-xs font-medium uppercase text-muted-foreground">
                  {t("sharing.address")}
                </p>
                <Select value={address} onValueChange={setAddress}>
                  <SelectTrigger className="w-full sm:max-w-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {state.addresses.map((a) => (
                      <SelectItem key={a} value={a}>{a}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("sharing.addressHint")}
                </p>
              </div>
            )}

            <div>
              <p className="mb-1.5 text-xs font-medium uppercase text-muted-foreground">
                {t("sharing.playersOpen")}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <code className="rounded-md border border-border bg-muted/40 px-2.5 py-1.5 text-sm">
                  {url || "-"}
                </code>
                <Button size="sm" variant="outline" onClick={copy} disabled={!url}>
                  {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                  {copied ? t("action.copied") : t("action.copy")}
                </Button>
                <Button size="sm" variant="ghost" asChild>
                  <a href={`/screen/${campaignId}`} target="_blank" rel="noopener noreferrer">
                    <Monitor className="size-3.5" /> {t("sharing.openHere")}
                  </a>
                </Button>
              </div>
            </div>

            <div>
              <Button
                size="sm"
                variant="outline"
                onClick={regenerate}
                disabled={regenerating}
                data-testid="regenerate-share-token"
              >
                <KeyRound className="size-3.5" /> {t("sharing.regenerate")}
              </Button>
              <p className="mt-1 text-xs text-muted-foreground">{t("sharing.regenerateHint")}</p>
            </div>

            <p className="text-sm text-muted-foreground">
              {t("sharing.scanHint")}
            </p>
          </div>
        </div>
      )}

      {/* The DM's own screen works whether or not sharing is on. */}
      {!reachable && (
        <div className="mt-4">
          <Button size="sm" variant="ghost" asChild>
            <a href={`/screen/${campaignId}`} target="_blank" rel="noopener noreferrer">
              <Monitor className="size-3.5" /> {t("sharing.openPlayerView")}
            </a>
          </Button>
        </div>
      )}
    </div>
  );
}
