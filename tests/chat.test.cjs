const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
const React = require("react");
const { create, act } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;
const compile = (path, mocks) => {
  const exports = {};
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync(path, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.React,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    {
      exports,
      require: (name) => {
        if (name in mocks) return mocks[name];
        throw Error("Missing mock " + name);
      },
      requestAnimationFrame: (callback) => {
        callback();
        return 1;
      },
      URL,
      setTimeout,
      clearTimeout,
    },
  );
  return exports;
};
const messaging = compile("src/api/messaging.ts", {});
const routing = compile("src/notificationRouting.ts", {});
const msg = (id, extra = {}) => ({
  id,
  content: id,
  createdAt: new Date(Date.now() - 60000).toISOString(),
  direction: "INCOMING",
  messageType: "TEXT",
  senderType: "contact",
  externalMessageId: "external-" + id,
  ...extra,
});
async function harness(data, params = { id: "chat" }, pages = []) {
  const scrolls = [],
    posts = [],
    gets = [];
  const resource = { data, loading: !data, refresh: async () => {} };
  const Scroll = React.forwardRef((props, ref) => {
    React.useImperativeHandle(ref, () => ({
      scrollToEnd: (options) => scrolls.push({ end: true, ...options }),
      scrollTo: (options) => scrolls.push(options),
    }));
    return React.createElement("ScrollView", props, props.children);
  });
  const names = [
    "Alert",
    "Image",
    "Modal",
    "Platform",
    "Pressable",
    "RefreshControl",
    "Switch",
    "View",
    "Keyboard",
  ];
  const native = Object.fromEntries(names.map((name) => [name, name]));
  native.Alert = { alert: () => {} };
  native.Keyboard = { dismiss: () => {} };
  const ui = new Proxy({}, { get: () => "#123456" });
  const liveUi = Object.fromEntries(
    [
      "AccessNotice",
      "Avatar",
      "Button",
      "Feedback",
      "Field",
      "ReadOnlyNotice",
    ].map((name) => [name, name]),
  );
  const mocks = {
    react: React,
    "react-native": native,
    "./KeyboardLayout": { ScrollView: Scroll, KeyboardFrame: "KeyboardFrame" },
    "./themedText": { Text: "Text", TextInput: "TextInput" },
    "./WorkspaceScreen": {},
    "./InboxTools": {
      ConversationCalls: "ConversationCalls",
      ForwardDialog: "ForwardDialog",
      ChatImage: "ChatImage",
      CommercePreview: "CommercePreview",
    },
    "./api/workspace": {},
    "./notificationRouting": routing,
    "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
    "@expo/vector-icons": { MaterialCommunityIcons: "Icon" },
    "expo-document-picker": {},
    "expo-image-picker": {},
    "./figmaComponents": {},
    "./api": {
      api: {
        get: async (path) => {
          gets.push(path);
          return pages.shift();
        },
        post: async (path, body) => {
          posts.push({ path, body });
          return msg("sent", { direction: "OUTGOING" });
        },
      },
    },
    "./MobilePreferences": {},
    "./Language": { useLabels: () => (value) => value },
    "./api/client": { errorMessage: (error) => String(error) },
    "./api/messaging": messaging,
    "./api/templatePreview": compile("src/api/templatePreview.ts", {}),
    "./api/replyWindow": compile("src/api/replyWindow.ts", {}),
    "./api/types": {
      can: () => true,
      canMutate: () => true,
      contactName: () => "Demo",
      humanize: (value) => value,
    },
    "./access": { canAccessTab: () => true, canAccessRoute: () => false },
    "./mobileServices": { syncNotificationBadge: async () => {} },
    "./store": {
      useAppStore: (selector) => selector({ user: { id: "user" } }),
    },
    "./useResource": {
      useResource: (path) =>
        path === "/integrations/channels/my-access"
          ? {
              data: {
                channels: { WHATSAPP: { canRead: true, canReply: true } },
              },
            }
          : resource,
    },
    "./liveUi": { ...liveUi, l: {}, dateLabel: (value) => value },
    "./figmaTheme": { ui },
    "./EmojiPicker": { EmojiPicker: "EmojiPicker" },
  };
  const { FigmaConversation } = compile("src/liveScreens.tsx", mocks);
  const props = { route: { params }, navigation: { goBack: () => {} } };
  let renderer;
  await act(async () => {
    renderer = create(React.createElement(FigmaConversation, props));
  });
  return {
    renderer,
    resource,
    scrolls,
    posts,
    gets,
    update: async () =>
      act(async () =>
        renderer.update(React.createElement(FigmaConversation, props)),
      ),
    close: async () => act(async () => renderer.unmount()),
  };
}
test("initial message load stays pinned despite pre-layout scroll events; reading older messages stops auto-scroll", async () => {
  const h = await harness(null);
  let scroll = h.renderer.root.findByType("ScrollView");
  await act(async () =>
    scroll.props.onScroll({
      nativeEvent: {
        contentOffset: { y: 0 },
        contentSize: { height: 2000 },
        layoutMeasurement: { height: 500 },
      },
    }),
  );
  h.resource.data = {
    id: "chat",
    channelType: "WHATSAPP",
    messages: [msg("latest")],
  };
  await h.update();
  scroll = h.renderer.root.findByType("ScrollView");
  await act(async () => scroll.props.onContentSizeChange());
  assert.equal(h.scrolls.at(-1).end, true);
  await act(async () => {
    scroll.props.onScrollBeginDrag();
    scroll.props.onScroll({
      nativeEvent: {
        contentOffset: { y: 0 },
        contentSize: { height: 2000 },
        layoutMeasurement: { height: 500 },
      },
    });
  });
  const count = h.scrolls.length;
  await act(async () => scroll.props.onContentSizeChange());
  assert.equal(h.scrolls.length, count);
  await h.close();
});
test("an alert loads older pages and scrolls to its message instead of the bottom", async () => {
  const h = await harness(
    {
      id: "chat",
      channelType: "WHATSAPP",
      messages: [msg("latest")],
      messagesMeta: { totalPages: 2 },
    },
    { id: "chat", messageId: "old" },
    [{ items: [msg("old")], meta: { totalPages: 2 } }],
  );
  assert.equal(h.gets.length, 1);
  assert.match(h.gets[0], /page=2/);
  const target = h.renderer.root
    .findAllByType("View")
    .find((node) => node.props.onLayout && node.props.style?.borderWidth === 2);
  assert.ok(target);
  await act(async () =>
    target.props.onLayout({ nativeEvent: { layout: { y: 320 } } }),
  );
  assert.equal(h.scrolls.at(-1).y, 296);
  assert.equal(
    h.scrolls.some((value) => value.end),
    false,
  );
  await h.close();
});
test("reply keeps its message reference and reaction uses the existing API", async () => {
  const h = await harness({
    id: "chat",
    channelType: "WHATSAPP",
    messages: [msg("customer")],
  });
  await act(async () =>
    h.renderer.root
      .findByProps({ accessibilityLabel: "Reply to message" })
      .props.onPress(),
  );
  await act(async () =>
    h.renderer.root
      .findByProps({ accessibilityLabel: "Message" })
      .props.onChangeText("Thanks"),
  );
  await act(async () =>
    h.renderer.root.findByProps({ title: "Send" }).props.onPress(),
  );
  assert.equal(h.posts[0].body.replyToMessageId, "customer");
  assert.equal(h.posts[0].body.content, "Thanks");
  await act(async () =>
    h.renderer.root
      .findByProps({ accessibilityLabel: "React to message" })
      .props.onPress(),
  );
  await act(async () =>
    h.renderer.root.findByType("EmojiPicker").props.onSelect("\u{1f44d}"),
  );
  assert.match(h.posts[1].path, /messages\/customer\/reaction$/);
  assert.equal(h.posts[1].body.emoji, "\u{1f44d}");
  await h.close();
});
test("message links validate both conversation and message IDs; internal notes never send reply context", () => {
  assert.equal(
    routing.notificationMessageId("/app/inbox?conversation=c-1&message=m-2"),
    "m-2",
  );
  assert.equal(
    routing.notificationMessageId(
      "https://evil.test/app/inbox?conversation=c-1&message=m-2",
    ),
    undefined,
  );
  assert.equal(
    routing.notificationMessageId(
      "/app/inbox?conversation=c-1&message=../secret",
    ),
    undefined,
  );
  assert.equal(
    messaging.messagePayload("note", true, undefined, "m-2").replyToMessageId,
    undefined,
  );
});

test("reactions attach to their message while failures and unloaded targets remain visible", () => {
  const result = messaging.messageTimeline([
    msg("a"),
    msg("r", { reaction: { emoji: "ok", messageId: "external-a" } }),
    msg("failed", {
      status: "failed",
      reaction: { emoji: "no", messageId: "external-a" },
    }),
    msg("orphan", { reaction: { emoji: "ok", messageId: "missing" } }),
  ]);
  assert.deepEqual(
    Array.from(result.visible, (item) => item.id),
    ["a", "failed", "orphan"],
  );
  assert.deepEqual(Array.from(result.reactions.get("a")), ["ok"]);
  assert.equal(result.reactionTargets.get("r"), "a");
});
test("emoji catalog preserves web search names and complete skin-tone sequences", () => {
  const emojis = JSON.parse(fs.readFileSync("src/emojiData.json", "utf8"));
  const thumbs = emojis.find((item) => item.id === "1f44d");
  assert.ok(thumbs.keywords.includes("thumbs up"));
  assert.equal(thumbs.emoji, String.fromCodePoint(0x1f44d));
  assert.equal(thumbs.variations[4], String.fromCodePoint(0x1f44d, 0x1f3ff));
  assert.ok(emojis.length > 1800);
});
test("account-level access separates view-only, reply and denied conversations", () => {
  const access = {
    channels: {
      INSTAGRAM: {
        canRead: true,
        canReply: true,
        accountIds: ["a", "b"],
        replyAccountIds: ["b"],
      },
    },
  };
  const chat = { channelType: "INSTAGRAM", channelAccountId: "a" };
  assert.equal(messaging.channelAllows(access, chat), true);
  assert.equal(messaging.channelAllows(access, chat, true), false);
  assert.equal(
    messaging.channelAllows(access, { ...chat, channelAccountId: "b" }, true),
    true,
  );
  assert.equal(
    messaging.channelAllows(access, { ...chat, channelAccountId: "c" }),
    false,
  );
  assert.equal(messaging.channelAllows(null, chat, true), false);
  assert.equal(
    messaging.channelAllows(access, { ...chat, channelAccountId: null }, true),
    false,
  );
});
test("channel, search and status filters combine and reset cleanly", () => {
  assert.equal(
    messaging.listPath(2, " a&b ", "OPEN", "MESSENGER"),
    "/conversations?page=2&limit=30&search=a%26b&status=OPEN&channelType=MESSENGER",
  );
  assert.equal(
    messaging.listPath(1, ""),
    "/conversations?page=1&limit=30&search=",
  );
});
test("only eligible messages are forwarded", () => {
  for (const messageType of ["TEXT", "IMAGE", "VIDEO", "AUDIO", "DOCUMENT"])
    assert.equal(messaging.forwardable(msg("x", { messageType })), true);
  for (const props of [
    { messageType: "TEMPLATE" },
    { reaction: {} },
    { status: "FAILED" },
    { direction: "INTERNAL_NOTE" },
    { commerce: { kind: "PRODUCT" } },
    { content: "https://kshanaapi.com/order-pay/abcd" },
  ])
    assert.equal(messaging.forwardable(msg("x", props)), false);
});
test("template previews keep captions and hide signed media and checkout tokens", () => {
  assert.equal(
    messaging.preview("https://scontent.whatsapp.net/image?sig=abc\n\nHello!"),
    "Hello!",
  );
  assert.equal(
    messaging.preview("https://kshanaapi.com/order-pay/a_b.123"),
    "Order checkout",
  );
  assert.equal(
    messaging.preview("https://example.org/file"),
    "https://example.org/file",
  );
});
test("closed reply windows keep template guidance specific to WhatsApp", () => {
  const { channelReplyWindow } = compile("src/api/replyWindow.ts", {});
  const now = Date.parse("2026-12-18T10:00:00Z");
  assert.equal(
    channelReplyWindow("WHATSAPP", "2026-12-17T10:00:00Z", now).open,
    false,
  );
  assert.equal(
    channelReplyWindow("WHATSAPP", "2026-12-17T10:01:00Z", now).closingSoon,
    true,
  );
  assert.match(
    channelReplyWindow("WHATSAPP", null, now).label,
    /Template required/,
  );
  assert.doesNotMatch(
    channelReplyWindow("MESSENGER", null, now).label,
    /Template/,
  );
});
test("an example template image is separate from the delivery artwork", () => {
  const { getTemplateHeaderMedia } = compile("src/api/templatePreview.ts", {});
  const template = {
    headerType: "IMAGE",
    samplePayload: {
      components: [
        { type: "HEADER", example: { header_handle: ["/sample.jpg"] } },
      ],
    },
  };
  assert.equal(getTemplateHeaderMedia(template).url, "/sample.jpg");
  assert.equal(getTemplateHeaderMedia(template).deliveryUrl, undefined);
  template.samplePayload.composer = { mediaUrl: "/actual.jpg" };
  assert.equal(getTemplateHeaderMedia(template).url, "/actual.jpg");
});
function toolHarness(items = [], posts = []) {
  return compile("src/InboxTools.tsx", {
    react: React,
    "react-native": {
      Modal: "Modal",
      View: "View",
      Pressable: "Pressable",
      Image: "Image",
      ScrollView: "ScrollView",
      Alert: { alert: () => {} },
    },
    "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
    "@expo/vector-icons": { MaterialCommunityIcons: "Icon" },
    "./themedText": { Text: "Text" },
    "./figmaTheme": { ui: {} },
    "./liveUi": { Button: "Button", Feedback: "Feedback", l: {} },
    "./figmaComponents": { SearchBox: "SearchBox" },
    "./api": {
      api: {
        post: async (path, data) => {
          posts.push([path, data.targetConversationId]);
        },
      },
    },
    "./api/client": { errorMessage: String },
    "./api/types": { contactName: (c) => c.firstName, humanize: String },
    "./api/messaging": messaging,
    "./useResource": {
      useResource: () => ({ data: { items, meta: { totalPages: 1 } } }),
    },
  });
}
test("forward dialog excludes the source, view-only and opted-out chats, and sends once after confirmation", async () => {
  const posts = [];
  const items = ["source", "readonly", "optedout", "target"].map((id) => ({
    id,
    channelType: "WHATSAPP",
    channelAccountId: id,
    contact: {
      firstName: id,
      whatsappConsentStatus: id === "optedout" ? "OPTED_OUT" : "OPTED_IN",
    },
  }));
  const { ForwardDialog } = toolHarness(items, posts);
  const access = {
    channels: {
      WHATSAPP: {
        canRead: true,
        canReply: true,
        accountIds: null,
        replyAccountIds: ["source", "target", "optedout"],
      },
    },
  };
  let view;
  await act(async () => {
    view = create(
      React.createElement(ForwardDialog, {
        sourceId: "source",
        message: msg("m1"),
        access,
        close: () => {},
      }),
    );
  });
  const targets = view.root.findAllByProps({ accessibilityRole: "radio" });
  assert.equal(targets.length, 1);
  await act(async () => targets[0].props.onPress());
  assert.equal(posts.length, 0);
  const confirm = view.root.findByProps({ title: "Forward to target" });
  await act(async () =>
    Promise.all([confirm.props.onPress(), confirm.props.onPress()]),
  );
  assert.deepEqual(posts, [
    ["/conversations/source/messages/m1/forward", "target"],
  ]);
  await act(async () => view.unmount());
});
test("catalog shows two product images in a horizontal list and order action opens the right ID", async () => {
  const { CommercePreview } = toolHarness();
  let view, opened;
  const products = ["one", "two"].map((title) => ({
    title,
    imageUrl: "https://example.org/" + title + ".jpg",
  }));
  await act(async () => {
    view = create(
      React.createElement(CommercePreview, {
        card: { kind: "CATALOG", title: "Items", products },
      }),
    );
  });
  assert.equal(view.root.findByType("ScrollView").props.horizontal, true);
  assert.equal(view.root.findAllByType("Image").length, 2);
  await act(async () =>
    view.update(
      React.createElement(CommercePreview, {
        card: { kind: "CHECKOUT", orderId: "order1", title: "Order" },
        onOrder: (id) => {
          opened = id;
        },
      }),
    ),
  );
  view.root.findByProps({ title: "View order" }).props.onPress();
  assert.equal(opened, "order1");
  await act(async () => view.unmount());
});
