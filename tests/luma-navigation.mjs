import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import ts from "typescript";

const require = createRequire(import.meta.url);
const native = {
  Modal: "NativeModal", View: "View", Pressable: "Pressable", Text: "Text",
  FlatList: "FlatList", Image: "Image",
  Keyboard: { dismiss() { dismisses += 1; } },
  StyleSheet: { create: (obj) => obj, hairlineWidth: 1 },
};
const safeArea = { SafeAreaProvider: "SafeAreaProvider", SafeAreaView: "SafeAreaView" };
let dismisses = 0;
const src = (file) => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const options = { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 };
function load(path, imports = {}) {
  const { outputText } = ts.transpileModule(src(path), { compilerOptions: options, fileName: path });
  const result = { exports: {} };
  const lookup = (name) => {
    if (name in imports) return imports[name];
    if (name === "react-native") return native;
    if (name === "react-native-safe-area-context") return safeArea;
    if (name === "lucide-react-native") return { ArrowLeft: "BackIcon", Trash2: "TrashIcon" };
    return require(name);
  };
  new Function("require", "module", "exports", outputText)(lookup, result, result.exports);
  return result.exports;
}
const nav = load("platform/NavigationSurface.tsx");

test("Modal measures its own safe area; fixed header is a sibling of content", () => {
  const body = { kind: "scrollable mock content" };
  const el = nav.NavigationModal({ visible: true, title: "Test", onBack() {}, children: body });
  assert.equal(el.type, native.Modal);
  assert.equal(el.props.presentationStyle, "fullScreen");
  const provider = el.props.children;
  assert.equal(provider.type, safeArea.SafeAreaProvider);
  const surface = provider.props.children;
  assert.equal(surface.type, safeArea.SafeAreaView);
  assert.deepEqual(surface.props.edges, ["top", "bottom", "left", "right"]);
  const [header, content] = surface.props.children;
  assert.equal(header.type, nav.ScreenBackHeader);
  assert.equal(content.props.children, body);
  assert.equal(content.props.style.flex, 1);
});

test("Gallery's real back and system-close callbacks both exit without needing to touch the list", () => {
  const Gallery = load("platform/GalleryPanel.tsx", { "./NavigationSurface": nav }).default;
  let closed = 0;
  let selected = 0;
  const before = dismisses;
  const props = { visible: true, items: [], error: "", close: () => { closed += 1; },
    open: () => { selected += 1; }, remove() {} };
  const gal = Gallery(props);
  assert.equal(gal.type, nav.NavigationModal);
  assert.equal(gal.props.backTestID, "gallery-back");
  assert.equal(gal.props.children.type, native.FlatList);
  assert.equal(gal.props.children.props.contentInsetAdjustmentBehavior, "never");
  const modal = nav.NavigationModal(gal.props);
  const [header] = modal.props.children.props.children.props.children;
  const button = nav.ScreenBackHeader(header.props).props.children.props.children[0];
  assert.ok(button.props.style[0].minHeight >= 44 && button.props.style[0].minWidth >= 44);
  assert.equal(button.props.accessibilityLabel, "Вернуться в студию");
  button.props.onPress();
  modal.props.onRequestClose();
  assert.equal(closed, 2);
  assert.equal(selected, 0);
  assert.equal(dismisses - before, 2);
});

test("Result and users paths share the fixed header; locked actions do not close a result", () => {
  const studio = src("app/index.tsx"), admin = src("platform/access.native.tsx");
  assert.match(studio, /<ScreenBackHeader[^>]+testID="result-back"/);
  assert.match(studio, /<ScreenBackHeader[\s\S]*?<KeyboardAvoidingView/);
  assert.match(admin, /<NavigationModal[^>]+backTestID="users-back"/);
  assert.match(admin, /<NavigationModal[\s\S]*?<KeyboardAvoidingView/);
  let presses = 0;
  const locked = nav.ScreenBackHeader({ title: "Результат", onBack() { presses += 1; }, disabled: true });
  const unlocked = nav.ScreenBackHeader({ title: "Результат", onBack() { presses += 1; } });
  locked.props.children.props.children[0].props.onPress();
  unlocked.props.children.props.children[0].props.onPress();
  unlocked.props.onAccessibilityEscape();
  assert.equal(presses, 2);
});
