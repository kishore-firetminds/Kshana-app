import React, { useState, useEffect, useRef } from "react";
import { View, Image, Modal, Pressable, ScrollView, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Text } from "./themedText";
import { Button, Feedback, l, openUrl } from "./liveUi";
import { ui } from "./figmaTheme";
import { SearchBox } from "./figmaComponents";
import { api, SITE_URL } from "./api";
import { errorMessage } from "./api/client";
import { useResource } from "./useResource";
import { channelAllows, listPath, preview } from "./api/messaging";
import {
  contactName,
  humanize,
  type Message,
  type ProductCard,
  type CommerceCard,
  type Conversation,
  type Paginated,
  type ChannelAccess,
} from "./api/types";

export function ForwardDialog({
  sourceId,
  message,
  access,
  close,
}: {
  sourceId: string;
  message: Message;
  access: ChannelAccess;
  close: () => void;
}) {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(query.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [query]);
  const results = useResource<Paginated<Conversation>>(listPath(page, search));
  const items =
    results.data?.items.filter(
      (c) =>
        c.id !== sourceId &&
        channelAllows(access, c, true) &&
        !(
          c.channelType === "WHATSAPP" &&
          c.contact?.whatsappConsentStatus === "OPTED_OUT"
        ),
    ) || [];
  const chosen = items.find((c) => c.id === target);
  async function send() {
    if (!chosen || lock.current || query.trim() !== search) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await api.post(
        "/conversations/" +
          encodeURIComponent(sourceId) +
          "/messages/" +
          encodeURIComponent(message.id) +
          "/forward",
        { targetConversationId: chosen.id },
      );
      close();
      Alert.alert("Message forwarded", contactName(chosen.contact));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  return (
    <Modal
      visible
      animationType="slide"
      onRequestClose={() => {
        if (!lock.current) close();
      }}
    >
      <SafeAreaView style={l.page}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={l.content}
        >
          <Text style={l.title}>Forward message</Text>
          <Text style={l.muted} numberOfLines={3}>
            {preview(message.content, message.mediaUrl) ||
              humanize(message.messageType)}
          </Text>
          <SearchBox
            value={query}
            onChangeText={(value) => {
              if (!busy) {
                setQuery(value);
                setTarget("");
                setError("");
              }
            }}
          />
          <Feedback
            {...results}
            retry={results.refresh}
            empty={
              !!results.data &&
              !items.length &&
              "No eligible conversations on this page."
            }
          />
          {items.map((c) => (
            <Pressable
              key={c.id}
              disabled={busy || query.trim() !== search}
              accessibilityRole="radio"
              accessibilityState={{ checked: target === c.id }}
              style={[l.card, target === c.id && { borderColor: ui.primary }]}
              onPress={() => {
                setTarget(c.id);
                setError("");
              }}
            >
              <View style={l.row}>
                <MaterialCommunityIcons
                  name={target === c.id ? "radiobox-marked" : "radiobox-blank"}
                  size={20}
                  color={ui.primary}
                />
                <View style={{ flex: 1 }}>
                  <Text style={l.heading}>{contactName(c.contact)}</Text>
                  <Text style={l.muted}>
                    {humanize(c.channelType)} ·{" "}
                    {c.contact?.whatsappNumber ||
                      c.contact?.phone ||
                      preview(c.lastMessagePreview).slice(0, 30)}
                  </Text>
                </View>
              </View>
            </Pressable>
          ))}
          {results.data && results.data.meta.totalPages > 1 && (
            <View style={l.between}>
              {[page - 1, page + 1].map((p) => (
                <Button
                  key={p}
                  secondary
                  disabled={busy || p < 1 || p > results.data!.meta.totalPages}
                  title={p < page ? "Previous" : "Next"}
                  onPress={() => {
                    setTarget("");
                    setPage(p);
                  }}
                />
              ))}
            </View>
          )}
        </ScrollView>
        <View style={{ padding: 12, gap: 8 }}>
          {!!error && <Text style={l.error}>{error}</Text>}
          <Button
            disabled={!chosen || busy || query.trim() !== search}
            title={
              busy
                ? "Forwarding…"
                : chosen
                  ? "Forward to " + contactName(chosen.contact)
                  : "Choose a conversation"
            }
            onPress={send}
          />
          <Button disabled={busy} secondary title="Cancel" onPress={close} />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

export function ChatImage({
  url,
  label = "Photo",
  onFailure,
}: {
  url: string;
  label?: string;
  onFailure?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setOpen(false);
    setFailed(false);
  }, [url]);
  if (failed || !/^https?:\/\//i.test(url))
    return (
      <View style={{ alignItems: "center", padding: 16 }}>
        <MaterialCommunityIcons
          name="image-off-outline"
          color={ui.muted}
          size={26}
        />
        <Text style={l.muted}>Image unavailable</Text>
      </View>
    );
  return (
    <>
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel={"Preview " + label}
        onPress={() => setOpen(true)}
      >
        <Image
          source={{ uri: url }}
          accessibilityLabel={label}
          style={{
            width: "100%",
            aspectRatio: 1.4,
            borderRadius: 12,
            backgroundColor: ui.bg,
          }}
          resizeMode="contain"
          onError={() => {
            setFailed(true);
            onFailure?.();
          }}
        />
      </Pressable>
      {open && (
        <Modal
          visible
          animationType="fade"
          onRequestClose={() => setOpen(false)}
        >
          <SafeAreaView style={{ flex: 1, backgroundColor: "#101916" }}>
            <View style={[l.between, { padding: 16 }]}>
              <Text style={{ color: "white", flex: 1 }} numberOfLines={1}>
                {label}
              </Text>
              <Pressable
                accessibilityLabel="Close image"
                accessibilityRole="button"
                style={{ padding: 10 }}
                onPress={() => setOpen(false)}
              >
                <MaterialCommunityIcons name="close" size={25} color="white" />
              </Pressable>
            </View>
            <ScrollView
              maximumZoomScale={4}
              minimumZoomScale={1}
              centerContent
              contentContainerStyle={{ flexGrow: 1 }}
            >
              <Image
                source={{ uri: url }}
                resizeMode="contain"
                style={{ flex: 1, width: "100%" }}
                accessibilityLabel={label}
              />
            </ScrollView>
            <View style={{ padding: 16 }}>
              <Button
                secondary
                title="Open original"
                onPress={() => openUrl(url)}
              />
            </View>
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}

function price(item: ProductCard) {
  if (
    typeof item.amount !== "number" ||
    !Number.isFinite(item.amount) ||
    !item.currency
  )
    return "";
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: item.currency,
    }).format(item.amount);
  } catch {
    return item.currency + " " + item.amount;
  }
}
export function CommercePreview({
  card,
  onOrder,
  onProducts,
}: {
  card: CommerceCard;
  onOrder?: (id: string) => void;
  onProducts?: () => void;
}) {
  const products =
    card.kind === "CATALOG" && card.products?.length ? card.products : [card];
  return (
    <View style={{ gap: 8 }}>
      {products[0] !== card && <Text style={l.heading}>{card.title}</Text>}
      <ScrollView
        horizontal={products.length > 1}
        scrollEnabled={products.length > 1}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
        snapToInterval={202}
        decelerationRate="fast"
      >
        {products.map((item, i) => (
          <View
            style={[l.card, products.length > 1 && { width: 194 }]}
            key={item.productId || i}
          >
            {item.imageUrl ? (
              <ChatImage
                url={
                  /^\/(?![\/\\])/.test(item.imageUrl)
                    ? SITE_URL + item.imageUrl
                    : item.imageUrl
                }
                label={item.title}
              />
            ) : (
              <MaterialCommunityIcons
                name={card.kind === "CHECKOUT" ? "receipt" : "shopping-outline"}
                color={ui.primary}
                size={24}
              />
            )}
            <Text style={l.heading}>{item.title}</Text>
            {!!item.description && (
              <Text style={l.body}>{item.description}</Text>
            )}
            {!!price(item) && <Text style={l.label}>{price(item)}</Text>}
          </View>
        ))}
      </ScrollView>
      {products.length > 1 && (
        <Text style={l.muted}>Swipe to see all {products.length} products</Text>
      )}
      {card.kind === "CHECKOUT" ? (
        card.orderId && onOrder ? (
          <Button
            secondary
            title="View order"
            onPress={() => onOrder(card.orderId!)}
          />
        ) : null
      ) : (
        onProducts && (
          <Button
            title="Product and order tools"
            secondary
            onPress={onProducts}
          />
        )
      )}
    </View>
  );
}
type Call = {
  id: string;
  conversationId?: string;
  direction: string;
  status: string;
  agentName?: string;
  durationSeconds?: number;
  note?: string;
};
export function ConversationCalls({
  id,
  onOpen,
}: {
  id: string;
  onOpen: () => void;
}) {
  const [visible, setVisible] = useState(false);
  const calls = useResource<{ mode: string; calls: Call[] }>(
    visible ? "/whatsapp-calls" : null,
  );
  const recent =
    calls.data?.calls.filter((item) => item.conversationId === id) ?? [];
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="WhatsApp call history"
        onPress={() => setVisible(true)}
        style={{ padding: 9 }}
      >
        <MaterialCommunityIcons
          name="phone-clock"
          color={ui.primary}
          size={22}
        />
      </Pressable>
      {visible && (
        <Modal
          transparent
          visible
          animationType="slide"
          onRequestClose={() => setVisible(false)}
        >
          <SafeAreaView
            style={{
              flex: 1,
              justifyContent: "flex-end",
              backgroundColor: "#10251e77",
            }}
          >
            <Pressable
              accessibilityLabel="Close call history"
              onPress={() => setVisible(false)}
              style={{ flex: 1 }}
            />
            <View
              style={{
                backgroundColor: ui.white,
                borderTopLeftRadius: 24,
                borderTopRightRadius: 24,
                maxHeight: "85%",
                gap: 14,
                padding: 20,
              }}
            >
              <Text style={l.heading}>WhatsApp call history</Text>
              <Feedback
                {...calls}
                retry={calls.refresh}
                empty={
                  !!calls.data &&
                  !recent.length &&
                  (calls.data.mode === "disabled"
                    ? "Calling is disabled for this workspace."
                    : "No recent calls for this conversation.")
                }
              />
              <ScrollView contentContainerStyle={{ gap: 8 }}>
                {recent.map((call) => (
                  <View key={call.id} style={l.card}>
                    <Text style={l.heading}>
                      {humanize(call.direction)} · {humanize(call.status)}
                    </Text>
                    <Text style={l.muted}>
                      {call.agentName || "Unanswered"} ·{" "}
                      {Math.floor((call.durationSeconds || 0) / 60)}:
                      {String((call.durationSeconds || 0) % 60).padStart(
                        2,
                        "0",
                      )}
                    </Text>
                    {!!call.note && <Text style={l.body}>{call.note}</Text>}
                  </View>
                ))}
              </ScrollView>
              {calls.data && calls.data.mode !== "disabled" && (
                <Button
                  title="View customer calls"
                  onPress={() => {
                    setVisible(false);
                    onOpen();
                  }}
                />
              )}
              <Button
                title="Close"
                secondary
                onPress={() => setVisible(false)}
              />
            </View>
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}
