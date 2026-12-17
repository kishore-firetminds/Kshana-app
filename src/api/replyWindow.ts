export const WHATSAPP_REPLY_WINDOW_MS = 24 * 60 * 60 * 1000;

export function whatsappReplyWindow(
  lastInboundAt: string | null | undefined,
  now: number,
) {
  const inbound = lastInboundAt ? Date.parse(lastInboundAt) : NaN;
  if (!Number.isFinite(inbound) || inbound > now) {
    return {
      open: false,
      closingSoon: false,
      remainingMs: 0,
      expiresAt: null,
      label: "Awaiting customer reply · Template required",
    };
  }
  const expiresAt = inbound + WHATSAPP_REPLY_WINDOW_MS;
  const remainingMs = Math.max(0, expiresAt - now);
  const minutes = Math.ceil(remainingMs / 60000);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return {
    open: remainingMs > 0,
    closingSoon: remainingMs > 0 && remainingMs <= 60 * 60 * 1000,
    remainingMs,
    expiresAt,
    label:
      remainingMs > 0
        ? `${remainingMs <= 60 * 60 * 1000 ? "Closing soon" : "24h reply window"} · ${hours ? `${hours}h ` : ""}${rest || !hours ? `${rest}m ` : ""}left`
        : "24h window closed · Template required",
  };
}

export function channelReplyWindow(
  channelType: string | null | undefined,
  lastInboundAt: string | null | undefined,
  now: number,
) {
  const normalized = channelType?.toUpperCase();
  if (!normalized || normalized === "WHATSAPP") {
    return whatsappReplyWindow(lastInboundAt, now);
  }
  const channelName = normalized === "INSTAGRAM" ? "Instagram" : "Messenger";
  const inbound = lastInboundAt ? Date.parse(lastInboundAt) : NaN;
  if (!Number.isFinite(inbound) || inbound > now) {
    return {
      open: false,
      closingSoon: false,
      remainingMs: 0,
      expiresAt: null,
      label: `${channelName} · Awaiting customer message`,
    };
  }
  const base = whatsappReplyWindow(lastInboundAt, now);
  const expiresAt = inbound + WHATSAPP_REPLY_WINDOW_MS;
  const remainingMs = Math.max(0, expiresAt - now);
  const minutes = Math.ceil(remainingMs / 60000);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (remainingMs > 0) {
    return {
      ...base,
      label: `${remainingMs <= 60 * 60 * 1000 ? "Closing soon" : `24h ${channelName} window`} · ${hours ? `${hours}h ` : ""}${rest || !hours ? `${rest}m ` : ""}left`,
    };
  }
  return {
    ...base,
    label: `24h ${channelName} window closed · Wait for customer reply`,
  };
}

export function latestCustomerMessageAt(
  saved: string | null | undefined,
  messages: Array<{
    inbound: boolean;
    sentAt?: string | null;
    createdAt?: string | null;
  }>,
) {
  return messages.reduce<string | null>((latest, message) => {
    if (!message.inbound) return latest;
    const at = message.sentAt ?? message.createdAt;
    if (!at || !Number.isFinite(Date.parse(at))) return latest;
    return !latest ||
      !Number.isFinite(Date.parse(latest)) ||
      Date.parse(at) > Date.parse(latest)
      ? at
      : latest;
  }, saved ?? null);
}
