window.__ModuleLoader__.load({id:"@civilization/deepseek-harness-playwright",factory:(require)=>{
var module={exports:{}};var exports=module.exports;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.jsx
var index_exports = {};
__export(index_exports, {
  PlaywrightIcon: () => PlaywrightIcon,
  PlaywrightPage: () => PlaywrightPage,
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);
var import_react = require("react");

// src/client/controller.js
var BrowserController = class {
  state = {
    configured: {
      browser: "auto",
      headless: false,
      timeoutMs: 1e4,
      width: 1280,
      height: 800,
      connectionMode: "launch",
      cdpEndpoint: "",
      ignoreHTTPSErrors: false,
      exposeAuthFields: false,
      trustedOrigins: [],
      visionBaseUrl: "",
      visionApiKey: "",
      visionModel: "",
      visualHighlight: true
    },
    browsers: [],
    selected: "",
    launch: "unchecked",
    activePages: 0,
    connectionMode: "launch",
    cdpConnected: false,
    runbooks: [],
    selectedRunbook: void 0,
    runbookVersions: [],
    loading: true,
    saving: false,
    error: "",
    saved: false,
    lastAction: ""
  };
  listeners = /* @__PURE__ */ new Set();
  lifetime = new AbortController();
  requestId = 0;
  silentPending = false;
  constructor(call) {
    this.call = call;
  }
  getSnapshot = () => this.state;
  subscribe = (listener) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  publish(patch) {
    if (this.lifetime.signal.aborted) return;
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }
  async request(endpoint, args = {}, options = {}) {
    const silent = endpoint === "status" && options.silent === true;
    if (endpoint === "status" && this.state.saving) return false;
    if (silent && this.silentPending) return false;
    if (silent) this.silentPending = true;
    const requestId = ++this.requestId;
    const saving = endpoint !== "status";
    if (!silent) this.publish({ loading: !saving, saving, error: "", saved: false, lastAction: endpoint });
    try {
      const result = await this.call(endpoint, args, this.lifetime.signal);
      if (this.lifetime.signal.aborted || requestId !== this.requestId) return false;
      if (!result.ok) {
        if (!silent) this.publish({ loading: false, saving: false, error: "failed", saved: false });
        return false;
      }
      this.publish(silent ? result.value : { ...result.value, loading: false, saving: false, saved: endpoint === "save" || endpoint === "launch-cdp" || endpoint === "runbook-revise" });
      return true;
    } catch {
      if (!silent && requestId === this.requestId) this.publish({ loading: false, saving: false, error: "failed", saved: false });
      return false;
    } finally {
      if (silent) this.silentPending = false;
    }
  }
  dispose() {
    this.lifetime.abort();
    this.listeners.clear();
  }
};

// src/client/locales.js
var zh = {
  panel: "\u6D4F\u89C8\u5668\u9A71\u52A8",
  nav: "\u6D4F\u89C8\u5668\u81EA\u52A8\u5316",
  title: "Playwright \u6D4F\u89C8\u5668",
  intro: "\u57FA\u4E8E\u672C\u673A Chrome / Edge \u7684\u5B89\u5168\u7F51\u9875\u81EA\u52A8\u5316\u9A71\u52A8\u4E0E\u64CD\u4F5C\u624B\u518C\u3002",
  tabSettings: "\u914D\u7F6E",
  tabRunbooks: "\u64CD\u4F5C\u624B\u518C",
  browser: "\u9996\u9009\u6D4F\u89C8\u5668",
  browserSection: "\u6D4F\u89C8\u5668\u4E0E\u8FD0\u884C",
  browserSectionIntro: "\u9009\u62E9\u72EC\u7ACB\u542F\u52A8\u6D4F\u89C8\u5668\uFF0C\u6216\u901A\u8FC7 CDP \u63A5\u5165\u65E5\u5E38\u5DF2\u767B\u5F55\u7684 Chrome / Edge\u3002",
  connectionMode: "\u8FDE\u63A5\u6A21\u5F0F",
  connectionLaunch: "\u72EC\u7ACB\u542F\u52A8",
  connectionCdp: "\u8FDE\u63A5\u5DF2\u6709\u6D4F\u89C8\u5668 (CDP)",
  cdpEndpoint: "CDP \u7AEF\u70B9\u5730\u5740",
  cdpEndpointPlaceholder: "http://127.0.0.1:9222",
  cdpHintTitle: "\u5148\u5E26\u8C03\u8BD5\u7AEF\u53E3\u542F\u52A8 Chrome\uFF08\u793A\u4F8B\uFF09\uFF1A",
  cdpCommandWin: 'chrome.exe --remote-debugging-port=9222 --user-data-dir="%TEMP%\\chrome-cdp"',
  cdpSafeNote: "\u65AD\u5F00\u8FDE\u63A5\u6216\u505C\u6B62 DSH \u65F6\u53EA\u4F1A\u89E3\u9664 CDP \u9644\u7740\uFF0C\u4E0D\u4F1A\u5173\u95ED\u4F60\u6B63\u5728\u4F7F\u7528\u7684\u6D4F\u89C8\u5668\u4E0E\u6807\u7B7E\u9875\u3002",
  launchDebugBrowser: "\u4E00\u952E\u542F\u52A8\u8C03\u8BD5\u6D4F\u89C8\u5668",
  launchingDebugBrowser: "\u542F\u52A8\u4E2D\u2026",
  cdpLabel: "CDP",
  cdpProfile: "CDP \u9644\u7740\u6A21\u5F0F\uFF1A\u76F4\u63A5\u590D\u7528\u5DF2\u6253\u5F00\u6D4F\u89C8\u5668\u7684\u767B\u5F55\u6001\u4E0E Cookie\uFF0C\u65AD\u5F00\u65F6\u4E0D\u5173\u95ED\u6D4F\u89C8\u5668\u3002",
  auto: "\u81EA\u52A8\uFF08\u4F18\u5148 Chrome\uFF09",
  chrome: "Google Chrome",
  msedge: "Microsoft Edge",
  mode: "\u8FD0\u884C\u6A21\u5F0F",
  headed: "\u6709\u5934\u6A21\u5F0F",
  headless: "\u65E0\u5934\u6A21\u5F0F",
  timeout: "\u64CD\u4F5C\u8D85\u65F6\uFF08\u6BEB\u79D2\uFF09",
  viewport: "\u9ED8\u8BA4\u89C6\u53E3",
  width: "\u5BBD",
  height: "\u9AD8",
  save: "\u4FDD\u5B58\u8BBE\u7F6E",
  saved: "\u5DF2\u4FDD\u5B58",
  saving: "\u4FDD\u5B58\u4E2D\u2026",
  unsaved: "\u6709\u672A\u4FDD\u5B58\u66F4\u6539",
  resetDraft: "\u8FD8\u539F",
  probe: "\u8FD0\u884C\u68C0\u67E5",
  probing: "\u68C0\u67E5\u4E2D\u2026",
  checks: "\u8FD0\u884C\u72B6\u6001",
  found: "\u5DF2\u53D1\u73B0",
  missing: "\u672A\u53D1\u73B0",
  launch_unchecked: "\u672A\u68C0\u67E5",
  launch_available: "\u542F\u52A8\u6B63\u5E38",
  launch_failed: "\u542F\u52A8\u5931\u8D25",
  launch_missing: "\u65E0\u53EF\u7528\u6D4F\u89C8\u5668",
  selected: "\u5F53\u524D\u9A71\u52A8",
  activePages: "\u6D3B\u52A8\u9875\u9762",
  detectedPaths: "\u5DF2\u68C0\u6D4B\u6D4F\u89C8\u5668\u8DEF\u5F84",
  profile: "\u4F7F\u7528\u72EC\u7ACB\u6570\u636E\u76EE\u5F55\uFF0C\u4E0D\u4F1A\u8BFB\u53D6\u4F60\u7684\u65E5\u5E38 Chrome Profile\u3002",
  failed: "\u64CD\u4F5C\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u6D4F\u89C8\u5668\u5B89\u88C5\u548C\u670D\u52A1\u7AEF\u65E5\u5FD7\u3002",
  runbooks: "\u64CD\u4F5C\u624B\u518C",
  runbooksIntro: "\u5BA1\u9605\u3001\u4FEE\u8BA2\u548C\u542F\u7528 Agent \u53EF\u590D\u7528\u7684\u7AD9\u70B9\u6D41\u7A0B\u3002",
  runbooksEmpty: "\u8FD8\u6CA1\u6709\u64CD\u4F5C\u624B\u518C",
  runbooksEmptyHint: "\u5B8C\u6210\u4E00\u6B21\u7F51\u9875\u6D41\u7A0B\u540E\uFF0C\u53EF\u4EE5\u8BA9 Agent \u5C06\u5176\u4FDD\u5B58\u4E3A\u53EF\u590D\u7528\u624B\u518C\u3002",
  runbooksNoMatch: "\u6CA1\u6709\u7B26\u5408\u7B5B\u9009\u6761\u4EF6\u7684\u624B\u518C",
  runbooksNoMatchHint: "\u5C1D\u8BD5\u8C03\u6574\u641C\u7D22\u8BCD\u6216\u5207\u6362\u72B6\u6001\u7B5B\u9009\u3002",
  runbooksNote: "\u5217\u8868\u6309\u6D41\u7A0B\u5F52\u5E76\u7248\u672C\uFF1B\u542F\u7528\u67D0\u4E2A\u7248\u672C\u540E\uFF0CAgent \u624D\u80FD\u5728\u5339\u914D\u4EFB\u52A1\u4E2D\u4F7F\u7528\u3002",
  version: "\u7248\u672C",
  versions: "\u7248\u672C\u5386\u53F2",
  steps: "\u6B65\u9AA4",
  enable: "\u542F\u7528",
  enableVersion: "\u542F\u7528\u6B64\u7248\u672C",
  disable: "\u505C\u7528",
  delete: "\u5220\u9664",
  active: "\u5DF2\u542F\u7528",
  draft: "\u8349\u7A3F",
  searchRunbooks: "\u641C\u7D22\u624B\u518C\u540D\u79F0\u3001\u4EFB\u52A1\u6216\u7AD9\u70B9\u2026",
  clearSearch: "\u6E05\u9664\u641C\u7D22",
  filterRunbooks: "\u7B5B\u9009\u64CD\u4F5C\u624B\u518C",
  filter_all: "\u5168\u90E8",
  filter_active: "\u5DF2\u542F\u7528",
  filter_draft: "\u5F85\u5BA1\u9605",
  close: "\u5173\u95ED",
  edit: "\u7F16\u8F91",
  cancel: "\u53D6\u6D88",
  runbookName: "\u624B\u518C\u540D\u79F0",
  runbookTask: "\u9002\u7528\u4EFB\u52A1",
  inputs: "\u8F93\u5165\u53C2\u6570",
  preconditions: "\u524D\u7F6E\u6761\u4EF6",
  instructions: "\u6267\u884C\u8BF4\u660E",
  successCriteria: "\u6210\u529F\u6807\u51C6",
  onePerLine: "\u6BCF\u884C\u4E00\u9879",
  noRecordedSteps: "\u6B64\u7248\u672C\u53EA\u6709\u6587\u5B57\u8BF4\u660E\uFF0C\u6CA1\u6709\u5DF2\u8BB0\u5F55\u6B65\u9AA4\u3002",
  action: "\u64CD\u4F5C",
  open: "\u6253\u5F00\u9875\u9762",
  wait: "\u7B49\u5F85\u9A8C\u8BC1",
  saveRevision: "\u4FDD\u5B58\u4E3A\u65B0\u7248\u672C",
  deleteRunbook: "\u5220\u9664\u8FD9\u4E2A\u624B\u518C\u7248\u672C\uFF1F",
  deleteRunbookHint: "\u4EC5\u5220\u9664\u5F53\u524D\u7248\u672C\uFF1B\u540C\u4E00\u6D41\u7A0B\u7684\u5176\u4ED6\u7248\u672C\u4F1A\u4FDD\u7559\u3002\u6B64\u64CD\u4F5C\u65E0\u6CD5\u64A4\u9500\u3002",
  confirmDelete: "\u786E\u8BA4\u5220\u9664",
  trustedSettings: "\u53D7\u4FE1\u4EFB\u73AF\u5883\u4E0E\u8C03\u8BD5",
  trustedSettingsIntro: "\u9002\u7528\u4E8E\u672C\u5730\u5F00\u53D1\u6216\u5185\u7F51\u6D4B\u8BD5\u7684\u9AD8\u7EA7\u9009\u9879\uFF0C\u751F\u4EA7\u73AF\u5883\u8BF7\u4FDD\u6301\u5173\u95ED\u3002",
  ignoreHTTPSErrors: "\u4FE1\u4EFB\u81EA\u7B7E\u540D\u8BC1\u4E66",
  ignoreHTTPSErrorsDesc: "\u5141\u8BB8\u8BBF\u95EE\u5177\u6709\u81EA\u7B7E\u540D\u6216\u65E0\u6548 SSL \u8BC1\u4E66\u7684\u672C\u5730 / \u5185\u7F51 HTTPS \u670D\u52A1\u3002",
  exposeAuthFields: "\u66B4\u9732\u8BA4\u8BC1\u654F\u611F\u5B57\u6BB5",
  exposeAuthFieldsDesc: "\u5411\u6A21\u578B\u5F00\u653E Authorization\u3001Cookie \u7B49\u654F\u611F Header \u4EE5\u4FBF\u8C03\u8BD5\u53D7\u4FE1\u4EFB\u63A5\u53E3\u3002",
  exposeAuthFieldsWarning: "\u5F00\u542F\u540E\u4F1A\u5C06\u654F\u611F\u51ED\u8BC1\u66B4\u9732\u7ED9\u6A21\u578B\u4E0A\u4E0B\u6587\uFF0C\u4EC5\u9650\u53D7\u4FE1\u4EFB\u7684\u672C\u5730\u6216\u5185\u7F51\u73AF\u5883\u4F7F\u7528\u3002",
  trustedOrigins: "\u53D7\u4FE1\u4EFB Origin \u767D\u540D\u5355",
  trustedOriginsDesc: "\u82E5\u586B\u5199\uFF0C\u4EC5\u5BF9\u5217\u8868\u4E2D\u7684\u6E90\u751F\u6548\u3002\u6BCF\u884C\u4E00\u4E2A Origin\u3002",
  trustedOriginsPlaceholder: "https://localhost:8443\nhttps://127.0.0.1:9000",
  enabled: "\u5DF2\u5F00\u542F",
  disabled: "\u5DF2\u5173\u95ED",
  visionSettings: "\u89C6\u89C9\u6A21\u578B\u4E0E\u9AD8\u4EAE",
  visionSettingsIntro: "\u914D\u7F6E OpenAI \u517C\u5BB9\u7684\u89C6\u89C9\u6A21\u578B\uFF08VLM\uFF09\u5B9A\u4F4D\u590D\u6742\u9875\u9762\uFF1B\u7559\u7A7A\u5219\u4F7F\u7528\u672C\u5730 DOM \u89C6\u89C9\u515C\u5E95\u3002",
  visualHighlight: "\u89C6\u89C9\u4EA4\u4E92\u8109\u51B2\u9AD8\u4EAE",
  visualHighlightDesc: "\u5750\u6807\u70B9\u51FB\u6216\u89C6\u89C9\u5B9A\u4F4D\u65F6\u77ED\u6682\u663E\u793A\u9AD8\u4EAE\u6807\u8BB0\uFF0C\u4FBF\u4E8E\u89C2\u6D4B\u76EE\u6807\u4F4D\u7F6E\u3002",
  visionBaseUrl: "Base URL",
  visionBaseUrlPlaceholder: "https://api.openai.com/v1",
  visionModel: "\u6A21\u578B\u540D\u79F0",
  visionModelPlaceholder: "gpt-4o",
  visionApiKey: "API Key",
  visionApiKeyPlaceholder: "\u7559\u7A7A\u5219\u8BFB\u53D6 VISION_API_KEY / OPENAI_API_KEY",
  showSecret: "\u663E\u793A\u5BC6\u94A5",
  hideSecret: "\u9690\u85CF\u5BC6\u94A5",
  copy: "\u590D\u5236",
  copied: "\u5DF2\u590D\u5236"
};
var en = {
  panel: "Playwright",
  nav: "Browser automation",
  title: "Playwright browser",
  intro: "Safe web automation powered by local Chrome or Edge with reusable manuals.",
  tabSettings: "Settings",
  tabRunbooks: "Manuals",
  browser: "Preferred browser",
  browserSection: "Browser & Runtime",
  browserSectionIntro: "Launch an isolated browser or attach via CDP to your signed-in Chrome / Edge.",
  connectionMode: "Connection mode",
  connectionLaunch: "Launch isolated",
  connectionCdp: "Attach via CDP",
  cdpEndpoint: "CDP endpoint",
  cdpEndpointPlaceholder: "http://127.0.0.1:9222",
  cdpHintTitle: "Start Chrome with a debugging port (example):",
  cdpCommandWin: 'chrome.exe --remote-debugging-port=9222 --user-data-dir="%TEMP%\\chrome-cdp"',
  cdpSafeNote: "Disconnecting or stopping DSH only detaches CDP and never closes your running browser.",
  launchDebugBrowser: "Launch debug browser",
  launchingDebugBrowser: "Launching\u2026",
  cdpLabel: "CDP",
  cdpProfile: "CDP attach mode: reuses your running browser session and cookies without closing it.",
  auto: "Auto (prefer Chrome)",
  chrome: "Google Chrome",
  msedge: "Microsoft Edge",
  mode: "Run mode",
  headed: "Headed",
  headless: "Headless",
  timeout: "Timeout (ms)",
  viewport: "Default viewport",
  width: "W",
  height: "H",
  save: "Save changes",
  saved: "Saved",
  saving: "Saving\u2026",
  unsaved: "Unsaved changes",
  resetDraft: "Discard",
  probe: "Run check",
  probing: "Checking\u2026",
  checks: "Runtime status",
  found: "Found",
  missing: "Not found",
  launch_unchecked: "Unchecked",
  launch_available: "Ready",
  launch_failed: "Failed",
  launch_missing: "Unavailable",
  selected: "Driver",
  activePages: "Active pages",
  detectedPaths: "Detected browser paths",
  profile: "Uses an isolated data directory and never reads your personal Chrome profile.",
  failed: "Operation failed. Check the browser installation and server logs.",
  runbooks: "Operation manuals",
  runbooksIntro: "Review, revise, and enable reusable site workflows for the Agent.",
  runbooksEmpty: "No operation manuals yet",
  runbooksEmptyHint: "After finishing a workflow, ask the Agent to save it as a reusable manual.",
  runbooksNoMatch: "No matching manuals",
  runbooksNoMatchHint: "Try adjusting your search query or switching status filters.",
  runbooksNote: "Versions are grouped by workflow. Enable a version before the Agent can match it.",
  version: "Version",
  versions: "Version history",
  steps: "steps",
  enable: "Enable",
  enableVersion: "Enable version",
  disable: "Disable",
  delete: "Delete",
  active: "Enabled",
  draft: "Draft",
  searchRunbooks: "Search manual name, task, or site\u2026",
  clearSearch: "Clear search",
  filterRunbooks: "Filter operation manuals",
  filter_all: "All",
  filter_active: "Enabled",
  filter_draft: "Review",
  close: "Close",
  edit: "Edit",
  cancel: "Cancel",
  runbookName: "Manual name",
  runbookTask: "Matching task",
  inputs: "Inputs",
  preconditions: "Preconditions",
  instructions: "Instructions",
  successCriteria: "Success criteria",
  onePerLine: "One item per line",
  noRecordedSteps: "This version contains written guidance only.",
  action: "Action",
  open: "Open page",
  wait: "Wait for evidence",
  saveRevision: "Save new version",
  deleteRunbook: "Delete this manual version?",
  deleteRunbookHint: "Only this version is deleted; other versions remain. This cannot be undone.",
  confirmDelete: "Delete",
  trustedSettings: "Trusted Environments & Debugging",
  trustedSettingsIntro: "Advanced options for local dev or internal labs. Keep disabled in production.",
  ignoreHTTPSErrors: "Trust self-signed certificates",
  ignoreHTTPSErrorsDesc: "Allow local or internal HTTPS services with self-signed or invalid SSL certificates.",
  exposeAuthFields: "Expose authentication fields",
  exposeAuthFieldsDesc: "Expose sensitive headers like Authorization and Cookie for trusted debugging.",
  exposeAuthFieldsWarning: "Exposing credentials puts secrets in model context. Use only in trusted local/internal environments.",
  trustedOrigins: "Trusted origins allowlist",
  trustedOriginsDesc: "If set, applies only to listed origins. One origin per line.",
  trustedOriginsPlaceholder: "https://localhost:8443\nhttps://127.0.0.1:9000",
  enabled: "Enabled",
  disabled: "Disabled",
  visionSettings: "Vision Grounding & Highlight",
  visionSettingsIntro: "Configure an OpenAI-compatible VLM for complex UI grounding; falls back to DOM matching when unset.",
  visualHighlight: "Visual action highlight",
  visualHighlightDesc: "Briefly show a pulse ring at target coordinates during visual actions.",
  visionBaseUrl: "Base URL",
  visionBaseUrlPlaceholder: "https://api.openai.com/v1",
  visionModel: "Model",
  visionModelPlaceholder: "gpt-4o",
  visionApiKey: "API Key",
  visionApiKeyPlaceholder: "Optional; falls back to VISION_API_KEY / OPENAI_API_KEY",
  showSecret: "Show key",
  hideSecret: "Hide key",
  copy: "Copy",
  copied: "Copied"
};

// src/client/styles.css
var styles_default = "/* dsh-playwright \u2014 Minimal & Refined Design System (aligned with dsh-skill-mcp) */\n\n.dsh-pw-page {\n  box-sizing: border-box;\n  height: 100%;\n  overflow: auto;\n  padding: 28px clamp(20px, 4vw, 48px) 64px;\n  color: var(--dsw-alias-label-primary);\n  font: inherit;\n  -webkit-font-smoothing: antialiased;\n}\n\n[data-platform=darwin] .dsh-pw-page {\n  padding-top: calc(28px + var(--dsh-frame-top-clearance, 0px));\n}\n\n.dsh-pw-shell {\n  width: 100%;\n  max-width: 980px;\n  margin: 0 auto;\n  display: flex;\n  flex-direction: column;\n  gap: 18px;\n}\n\n/* \u2500\u2500 Topbar & Segmented Tabs \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */\n\n.dsh-pw-topbar {\n  display: flex;\n  align-items: flex-end;\n  justify-content: space-between;\n  gap: 20px;\n  padding-bottom: 18px;\n  border-bottom: 1px solid var(--dsw-alias-border-l2);\n}\n\n.dsh-pw-brand {\n  min-width: 0;\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n}\n\n.dsh-pw-title-row {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  min-height: 28px;\n  flex-wrap: wrap;\n}\n\n.dsh-pw-page-title {\n  margin: 0;\n  font-size: 22px;\n  font-weight: 600;\n  line-height: 1.25;\n  letter-spacing: -0.025em;\n  color: var(--dsw-alias-label-primary);\n}\n\n.dsh-pw-page-intro {\n  margin: 0;\n  font-size: 13px;\n  line-height: 1.5;\n  color: var(--dsw-alias-label-tertiary);\n}\n\n.dsh-pw-segmented {\n  display: inline-flex;\n  align-items: center;\n  gap: 2px;\n  padding: 3px;\n  border-radius: 10px;\n  background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, var(--dsw-alias-bg-layer-2));\n  border: 1px solid var(--dsw-alias-border-l2);\n  flex-shrink: 0;\n}\n\n.dsh-pw-segmented button {\n  display: inline-flex;\n  align-items: center;\n  gap: 7px;\n  font: inherit;\n  font-size: 13px;\n  font-weight: 500;\n  cursor: pointer;\n  border: 0;\n  border-radius: 7px;\n  padding: 6px 14px;\n  background: transparent;\n  color: var(--dsw-alias-label-secondary);\n  transition: background 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;\n}\n\n.dsh-pw-segmented button:hover:not(.is-active) {\n  color: var(--dsw-alias-label-primary);\n}\n\n.dsh-pw-segmented button.is-active {\n  background: var(--dsw-alias-bg-layer-1);\n  color: var(--dsw-alias-label-primary);\n  font-weight: 600;\n  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1), 0 0 0 1px var(--dsw-alias-border-l2);\n}\n\n.dsh-pw-tab-count {\n  font-size: 11px;\n  font-weight: 500;\n  font-variant-numeric: tabular-nums;\n  padding: 1px 6px;\n  border-radius: 999px;\n  background: color-mix(in srgb, var(--dsw-alias-label-tertiary) 14%, transparent);\n  color: var(--dsw-alias-label-secondary);\n}\n\n.dsh-pw-segmented button.is-active .dsh-pw-tab-count {\n  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #4176e6)) 14%, transparent);\n  color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #4176e6));\n}\n\n/* \u2500\u2500 Toast & Unsaved Pill \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */\n\n.dsh-pw-toast,\n.dsh-pw-dirty-pill {\n  display: inline-flex;\n  align-items: center;\n  gap: 5px;\n  padding: 3px 10px;\n  border-radius: 999px;\n  font-size: 12px;\n  font-weight: 500;\n  line-height: 1.4;\n  animation: dsh-pw-fade-in 0.18s ease;\n}\n\n.dsh-pw-toast.is-success {\n  color: var(--dsw-alias-state-success-primary, #16a34a);\n  background: color-mix(in srgb, var(--dsw-alias-state-success-primary, #22c55e) 12%, transparent);\n}\n\n.dsh-pw-toast.is-error {\n  color: var(--dsw-alias-state-error-primary, #ef4444);\n  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #ef4444) 12%, transparent);\n}\n\n.dsh-pw-dirty-pill {\n  color: var(--dsw-alias-state-warn-primary, #d97706);\n  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 12%, transparent);\n}\n\n@keyframes dsh-pw-fade-in {\n  from { opacity: 0; transform: translateY(-2px); }\n  to { opacity: 1; transform: translateY(0); }\n}\n\n@keyframes dsh-pw-spin {\n  to { transform: rotate(360deg); }\n}\n\n.dsh-pw-spin {\n  animation: dsh-pw-spin 0.8s linear infinite;\n}\n\n/* \u2500\u2500 Action Bar \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */\n\n.dsh-pw-actionbar {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 16px;\n}\n\n.dsh-pw-actionbar-hint {\n  margin: 0;\n  font-size: 13px;\n  color: var(--dsw-alias-label-tertiary);\n}\n\n.dsh-pw-actionbar-btns {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  flex-shrink: 0;\n}\n\n/* \u2500\u2500 Buttons & Controls \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */\n\n.dsh-pw-btn {\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  gap: 6px;\n  height: 32px;\n  padding: 0 12px;\n  font: inherit;\n  font-size: 12.5px;\n  font-weight: 500;\n  cursor: pointer;\n  white-space: nowrap;\n  border-radius: 8px;\n  border: 1px solid var(--dsw-alias-border-l4);\n  background: var(--dsw-alias-bg-layer-2);\n  color: var(--dsw-alias-label-primary);\n  transition: background 0.14s ease, border-color 0.14s ease, opacity 0.14s ease;\n}\n\n.dsh-pw-btn:hover:not(:disabled) {\n  background: var(--dsw-alias-interactive-bg-hover);\n  border-color: var(--dsw-alias-label-tertiary);\n}\n\n.dsh-pw-btn:disabled {\n  opacity: 0.44;\n  cursor: default;\n}\n\n.dsh-pw-btn-primary {\n  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #4176e6)));\n  color: var(--dsw-alias-label-primary-foreground, #fff);\n  border-color: transparent;\n}\n\n.dsh-pw-btn-primary:hover:not(:disabled) {\n  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #4176e6)));\n  border-color: transparent;\n  opacity: 0.9;\n}\n\n.dsh-pw-btn-danger {\n  color: var(--dsw-alias-state-error-primary, #ef4444);\n  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary, #ef4444) 28%, var(--dsw-alias-border-l4));\n  background: transparent;\n}\n\n.dsh-pw-btn-danger:hover:not(:disabled) {\n  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #ef4444) 10%, transparent);\n  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary, #ef4444) 48%, transparent);\n}\n\n.dsh-pw-btn-solid-danger {\n  background: var(--dsw-alias-state-error-primary, #dc2626);\n  border-color: transparent;\n  color: #fff;\n}\n\n.dsh-pw-btn-solid-danger:hover:not(:disabled) {\n  background: var(--dsw-alias-state-error-primary, #dc2626);\n  opacity: 0.9;\n}\n\n.dsh-pw-icon-btn {\n  display: inline-grid;\n  place-items: center;\n  width: 28px;\n  height: 28px;\n  padding: 0;\n  border: 0;\n  border-radius: 7px;\n  background: transparent;\n  color: var(--dsw-alias-label-tertiary);\n  cursor: pointer;\n  transition: background 0.14s ease, color 0.14s ease;\n}\n\n.dsh-pw-icon-btn:hover:not(:disabled) {\n  background: var(--dsw-alias-interactive-bg-hover);\n  color: var(--dsw-alias-label-primary);\n}\n\n.dsh-pw-icon-btn.is-copied {\n  color: var(--dsw-alias-state-success-primary, #22c55e);\n}\n\n.dsh-pw-icon-btn.is-danger:hover:not(:disabled) {\n  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #ef4444) 12%, transparent);\n  color: var(--dsw-alias-state-error-primary, #ef4444);\n}\n\n.dsh-pw-disclosure-btn {\n  display: inline-flex;\n  align-items: center;\n  gap: 5px;\n  height: 28px;\n  padding: 0 10px;\n  font: inherit;\n  font-size: 12px;\n  font-weight: 500;\n  color: var(--dsw-alias-label-secondary);\n  background: var(--dsw-alias-bg-layer-3);\n  border: 1px solid transparent;\n  border-radius: 7px;\n  cursor: pointer;\n  white-space: nowrap;\n  transition: color 0.14s ease, border-color 0.14s ease;\n}\n\n.dsh-pw-disclosure-btn:hover {\n  color: var(--dsw-alias-label-primary);\n  border-color: var(--dsw-alias-border-l4);\n}\n\n.dsh-pw-chevron {\n  transition: transform 0.18s ease;\n}\n\n.dsh-pw-disclosure-btn[aria-expanded=true] .dsh-pw-chevron {\n  transform: rotate(90deg);\n}\n\n.dsh-pw-page :is(button, input, select, textarea):focus-visible {\n  outline: 2px solid var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #4176e6));\n  outline-offset: 2px;\n}\n\n/* \u2500\u2500 Unified Toggle Switch \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */\n\n.dsh-pw-switch {\n  position: relative;\n  display: inline-flex;\n  align-items: center;\n  width: 34px;\n  height: 19px;\n  padding: 0;\n  border-radius: 999px;\n  border: 1px solid var(--dsw-alias-border-l4);\n  background: var(--dsw-alias-bg-layer-3);\n  cursor: pointer;\n  flex-shrink: 0;\n  transition: background 0.18s ease, border-color 0.18s ease;\n}\n\n.dsh-pw-switch.is-on {\n  background: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #4176e6));\n  border-color: transparent;\n}\n\n.dsh-pw-switch:disabled {\n  opacity: 0.42;\n  cursor: default;\n}\n\n.dsh-pw-switch-thumb {\n  width: 13px;\n  height: 13px;\n  border-radius: 50%;\n  background: var(--dsw-alias-switch-thumb, #fff);\n  transform: translateX(2px);\n  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.22);\n  transition: transform 0.18s cubic-bezier(0.2, 0.8, 0.2, 1);\n}\n\n.dsh-pw-switch.is-on .dsh-pw-switch-thumb {\n  transform: translateX(17px);\n}\n\n/* \u2500\u2500 Main Stack & KPI Strip \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */\n\n.dsh-pw-main,\n.dsh-pw-stack {\n  display: flex;\n  flex-direction: column;\n  gap: 14px;\n}\n\n.dsh-pw-stats {\n  display: grid;\n  grid-template-columns: repeat(3, 1fr);\n  gap: 10px;\n}\n\n.dsh-pw-stat {\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n  padding: 13px 15px;\n  border-radius: 12px;\n  border: 1px solid var(--dsw-alias-border-l2);\n  background: var(--dsw-alias-bg-layer-2);\n}\n\n.dsh-pw-stat-top {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  font-size: 12px;\n  font-weight: 500;\n  color: var(--dsw-alias-label-tertiary);\n}\n\n.dsh-pw-stat strong {\n  font-size: 16px;\n  font-weight: 600;\n  letter-spacing: -0.015em;\n  line-height: 1.25;\n}\n\n.dsh-pw-stat strong.is-num {\n  font-size: 21px;\n  font-variant-numeric: tabular-nums;\n  line-height: 1.1;\n}\n\n.dsh-pw-stat strong.is-error {\n  color: var(--dsw-alias-state-error-primary, #ef4444);\n}\n\n/* \u2500\u2500 Status Dots \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */\n\n.dsh-pw-dot {\n  width: 7px;\n  height: 7px;\n  border-radius: 50%;\n  flex: 0 0 auto;\n  background: var(--dsw-alias-label-tertiary, #858585);\n}\n\n.dsh-pw-dot.dot-success {\n  background: var(--dsw-alias-state-success-primary, #22c55e);\n  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-success-primary, #22c55e) 16%, transparent);\n}\n\n.dsh-pw-dot.dot-warn {\n  background: var(--dsw-alias-state-warn-primary, #f59e0b);\n  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 16%, transparent);\n}\n\n.dsh-pw-dot.dot-error {\n  background: var(--dsw-alias-state-error-primary, #ef4444);\n  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-error-primary, #ef4444) 16%, transparent);\n}\n\n/* \u2500\u2500 Surface Cards & Setting Rows \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */\n\n.dsh-pw-surface {\n  border: 1px solid var(--dsw-alias-border-l2);\n  border-radius: 14px;\n  background: var(--dsw-alias-bg-layer-2);\n  overflow: hidden;\n}\n\n.dsh-pw-surface-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 14px;\n  padding: 15px 18px;\n  border-bottom: 1px solid var(--dsw-alias-border-l2);\n}\n\n.dsh-pw-head-copy {\n  display: flex;\n  flex-direction: column;\n  gap: 3px;\n  min-width: 0;\n}\n\n.dsh-pw-head-copy h3 {\n  margin: 0;\n  display: inline-flex;\n  align-items: center;\n  gap: 7px;\n  font-size: 14px;\n  font-weight: 600;\n  color: var(--dsw-alias-label-primary);\n}\n\n.dsh-pw-head-copy p {\n  margin: 0;\n  font-size: 12.5px;\n  color: var(--dsw-alias-label-tertiary);\n  line-height: 1.45;\n}\n\n.dsh-pw-paths {\n  display: flex;\n  flex-direction: column;\n  padding: 6px 18px;\n  background: var(--dsw-alias-bg-layer-1);\n  border-bottom: 1px solid var(--dsw-alias-border-l2);\n}\n\n.dsh-pw-path-row {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  padding: 8px 0;\n  border-bottom: 1px solid var(--dsw-alias-border-l2);\n}\n\n.dsh-pw-path-row:last-child {\n  border-bottom: 0;\n}\n\n.dsh-pw-path-row strong {\n  font-size: 12.5px;\n  font-weight: 600;\n  flex-shrink: 0;\n  min-width: 118px;\n}\n\n.dsh-pw-path-row code {\n  flex: 1;\n  min-width: 0;\n  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;\n  font-size: 11.5px;\n  color: var(--dsw-alias-label-secondary);\n  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n\n.dsh-pw-grid {\n  display: grid;\n  grid-template-columns: 1fr 1fr;\n  gap: 15px;\n  padding: 18px;\n}\n\n.dsh-pw-grid.is-nested {\n  border-top: 1px solid var(--dsw-alias-border-l2);\n}\n\n.dsh-pw-field {\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n  min-width: 0;\n}\n\n.dsh-pw-field.is-wide {\n  grid-column: 1 / -1;\n}\n\n.dsh-pw-field > span,\n.dsh-pw-label-text {\n  font-size: 12px;\n  font-weight: 500;\n  color: var(--dsw-alias-label-secondary);\n}\n\n.dsh-pw-field > small {\n  font-size: 11.5px;\n  color: var(--dsw-alias-label-tertiary);\n}\n\n.dsh-pw-field input,\n.dsh-pw-field select,\n.dsh-pw-field textarea {\n  box-sizing: border-box;\n  width: 100%;\n  min-width: 0;\n  font: inherit;\n  font-size: 13px;\n  color: var(--dsw-alias-label-primary);\n  background: var(--dsw-alias-bg-layer-1);\n  border: 1px solid var(--dsw-alias-border-l4);\n  border-radius: 8px;\n  padding: 0 11px;\n  height: 36px;\n  transition: border-color 0.14s ease;\n}\n\n.dsh-pw-field textarea {\n  height: auto;\n  padding: 8px 11px;\n}\n\n.dsh-pw-field input:hover,\n.dsh-pw-field select:hover,\n.dsh-pw-field textarea:hover {\n  border-color: var(--dsw-alias-label-tertiary);\n}\n\n.dsh-pw-field textarea {\n  resize: vertical;\n  line-height: 1.5;\n}\n\n.dsh-pw-field .is-mono {\n  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;\n  font-size: 12.5px;\n}\n\n.dsh-pw-seg-control {\n  box-sizing: border-box;\n  display: flex;\n  align-items: center;\n  height: 36px;\n  gap: 2px;\n  padding: 3px;\n  border-radius: 9px;\n  background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, var(--dsw-alias-bg-layer-2));\n  border: 1px solid var(--dsw-alias-border-l2);\n}\n\n.dsh-pw-seg-control button {\n  flex: 1;\n  height: 28px;\n  padding: 0 12px;\n  border: 0;\n  border-radius: 6px;\n  background: transparent;\n  color: var(--dsw-alias-label-secondary);\n  font: inherit;\n  font-size: 12.5px;\n  font-weight: 500;\n  cursor: pointer;\n  white-space: nowrap;\n  transition: background 0.14s ease, color 0.14s ease, box-shadow 0.14s ease;\n}\n\n.dsh-pw-seg-control button.is-active {\n  background: var(--dsw-alias-bg-layer-1);\n  color: var(--dsw-alias-label-primary);\n  font-weight: 600;\n  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1), 0 0 0 1px var(--dsw-alias-border-l2);\n}\n\n.dsh-pw-viewport {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n}\n\n.dsh-pw-affix-input {\n  box-sizing: border-box;\n  flex: 1;\n  display: flex;\n  align-items: center;\n  height: 36px;\n  padding: 0 10px;\n  gap: 6px;\n  border-radius: 8px;\n  border: 1px solid var(--dsw-alias-border-l4);\n  background: var(--dsw-alias-bg-layer-1);\n  transition: border-color 0.14s ease;\n}\n\n.dsh-pw-affix-input:focus-within {\n  border-color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #4176e6));\n}\n\n.dsh-pw-affix-input > span {\n  font-size: 11px;\n  font-weight: 600;\n  color: var(--dsw-alias-label-tertiary);\n}\n\n.dsh-pw-affix-input input {\n  border: 0;\n  padding: 0;\n  background: transparent;\n  height: 100%;\n  outline: none;\n}\n\n.dsh-pw-times {\n  font-size: 13px;\n  color: var(--dsw-alias-label-tertiary);\n}\n\n.dsh-pw-rows {\n  display: flex;\n  flex-direction: column;\n}\n\n.dsh-pw-setting-row {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 20px;\n  padding: 14px 18px;\n  border-bottom: 1px solid var(--dsw-alias-border-l2);\n}\n\n.dsh-pw-setting-row:last-child {\n  border-bottom: 0;\n}\n\n.dsh-pw-setting-copy {\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n  min-width: 0;\n}\n\n.dsh-pw-setting-copy strong {\n  font-size: 13px;\n  font-weight: 600;\n  color: var(--dsw-alias-label-primary);\n}\n\n.dsh-pw-setting-copy p {\n  margin: 0;\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary);\n  line-height: 1.5;\n}\n\n.dsh-pw-setting-block {\n  padding: 14px 18px 18px;\n}\n\n.dsh-pw-security-note {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  margin: 12px 18px 0;\n  padding: 9px 12px;\n  border-radius: 9px;\n  font-size: 12px;\n  line-height: 1.45;\n  color: var(--dsw-alias-state-warn-primary, #d97706);\n  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 10%, transparent);\n  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 28%, transparent);\n}\n\n.dsh-pw-cdp-hint {\n  grid-column: 1 / -1;\n  display: flex;\n  flex-direction: column;\n  gap: 7px;\n  padding: 12px 14px;\n  border-radius: 10px;\n  border: 1px solid var(--dsw-alias-border-l2);\n  background: var(--dsw-alias-bg-layer-1);\n}\n\n.dsh-pw-cdp-hint-top {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px;\n  font-size: 12px;\n  font-weight: 500;\n  color: var(--dsw-alias-label-secondary);\n}\n\n.dsh-pw-cdp-hint-actions {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n}\n\n.dsh-pw-btn-sm {\n  height: 28px;\n  padding: 0 10px;\n  font-size: 12px;\n}\n\n.dsh-pw-cdp-hint code {\n  display: block;\n  padding: 8px 10px;\n  border-radius: 7px;\n  background: var(--dsw-alias-bg-layer-2);\n  border: 1px solid var(--dsw-alias-border-l2);\n  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;\n  font-size: 12px;\n  color: var(--dsw-alias-label-primary);\n  overflow-wrap: anywhere;\n}\n\n.dsh-pw-cdp-hint p {\n  margin: 0;\n  font-size: 11.5px;\n  line-height: 1.5;\n  color: var(--dsw-alias-label-tertiary);\n}\n\n.dsh-pw-secret-wrap {\n  position: relative;\n  display: flex;\n  align-items: center;\n}\n\n.dsh-pw-secret-wrap input {\n  padding-right: 38px;\n}\n\n.dsh-pw-secret-btn {\n  position: absolute;\n  right: 4px;\n}\n\n/* \u2500\u2500 Runbooks Library \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */\n\n.dsh-pw-filterbar {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  flex-wrap: wrap;\n}\n\n.dsh-pw-search {\n  display: flex;\n  align-items: center;\n  flex: 1 1 260px;\n  min-width: 200px;\n  height: 36px;\n  padding: 0 11px;\n  gap: 8px;\n  border-radius: 9px;\n  border: 1px solid var(--dsw-alias-border-l2);\n  background: var(--dsw-alias-bg-layer-2);\n  color: var(--dsw-alias-label-tertiary);\n}\n\n.dsh-pw-search:focus-within {\n  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #4176e6)) 55%, var(--dsw-alias-border-l4));\n  color: var(--dsw-alias-label-primary);\n}\n\n.dsh-pw-search input {\n  flex: 1;\n  min-width: 0;\n  border: 0;\n  padding: 0;\n  background: transparent;\n  font: inherit;\n  font-size: 13px;\n  color: var(--dsw-alias-label-primary);\n  outline: none;\n}\n\n.dsh-pw-search input::-webkit-search-cancel-button {\n  display: none;\n}\n\n.dsh-pw-search-clear {\n  display: grid;\n  place-items: center;\n  width: 20px;\n  height: 20px;\n  padding: 0;\n  border: 0;\n  border-radius: 50%;\n  background: transparent;\n  color: var(--dsw-alias-label-tertiary);\n  cursor: pointer;\n}\n\n.dsh-pw-search-clear:hover {\n  background: var(--dsw-alias-interactive-bg-hover);\n  color: var(--dsw-alias-label-primary);\n}\n\n.dsh-pw-filter-seg {\n  flex-shrink: 0;\n}\n\n.dsh-pw-runbook-grid {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  gap: 12px;\n}\n\n.dsh-pw-runbook {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  min-height: 176px;\n  padding: 16px 18px;\n  border-radius: 14px;\n  border: 1px solid var(--dsw-alias-border-l2);\n  background: var(--dsw-alias-bg-layer-2);\n  cursor: pointer;\n  transition: border-color 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;\n}\n\n.dsh-pw-runbook:hover {\n  transform: translateY(-1px);\n  border-color: var(--dsw-alias-border-l4);\n  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.08);\n}\n\n.dsh-pw-runbook-top {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px;\n}\n\n.dsh-pw-runbook-origin {\n  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary);\n  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n\n.dsh-pw-badge {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  width: max-content;\n  padding: 2px 8px;\n  border-radius: 999px;\n  font-size: 11px;\n  font-weight: 500;\n  background: var(--dsw-alias-bg-layer-3);\n  color: var(--dsw-alias-label-secondary);\n  flex-shrink: 0;\n}\n\n.dsh-pw-badge.is-active {\n  color: var(--dsw-alias-state-success-primary, #16a34a);\n  background: color-mix(in srgb, var(--dsw-alias-state-success-primary, #22c55e) 12%, transparent);\n}\n\n.dsh-pw-runbook-title {\n  margin: 2px 0 0;\n  font-size: 15px;\n  font-weight: 600;\n  letter-spacing: -0.015em;\n  color: var(--dsw-alias-label-primary);\n}\n\n.dsh-pw-runbook-task {\n  margin: 0;\n  font-size: 13px;\n  line-height: 1.5;\n  color: var(--dsw-alias-label-secondary);\n}\n\n.dsh-pw-runbook-instructions {\n  margin: 0;\n  font-size: 12px;\n  line-height: 1.5;\n  color: var(--dsw-alias-label-tertiary);\n  display: -webkit-box;\n  -webkit-line-clamp: 2;\n  -webkit-box-orient: vertical;\n  overflow: hidden;\n}\n\n.dsh-pw-runbook-footer {\n  margin-top: auto;\n  padding-top: 10px;\n  border-top: 1px solid var(--dsw-alias-border-l2);\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px;\n}\n\n.dsh-pw-runbook-meta {\n  display: flex;\n  align-items: center;\n  flex-wrap: wrap;\n  gap: 5px;\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary);\n  font-variant-numeric: tabular-nums;\n}\n\n.dsh-pw-runbook-meta .is-stat-ok {\n  color: var(--dsw-alias-state-success-primary, #16a34a);\n}\n\n.dsh-pw-runbook-meta .is-stat-err {\n  color: var(--dsw-alias-state-error-primary, #ef4444);\n}\n\n.dsh-pw-runbook-actions {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n}\n\n.dsh-pw-empty {\n  display: flex;\n  flex-direction: column;\n  align-items: center;\n  gap: 8px;\n  padding: 56px 24px;\n  text-align: center;\n}\n\n.dsh-pw-empty-icon {\n  display: grid;\n  place-items: center;\n  width: 38px;\n  height: 38px;\n  margin-bottom: 4px;\n  border-radius: 11px;\n  background: var(--dsw-alias-bg-layer-3);\n  color: var(--dsw-alias-label-secondary);\n}\n\n.dsh-pw-empty strong {\n  font-size: 14px;\n  font-weight: 600;\n}\n\n.dsh-pw-empty p {\n  margin: 0;\n  max-width: 420px;\n  font-size: 13px;\n  line-height: 1.55;\n  color: var(--dsw-alias-label-tertiary);\n}\n\n.dsh-pw-footnote {\n  margin: 2px 2px 0;\n  font-size: 12px;\n  line-height: 1.5;\n  color: var(--dsw-alias-label-tertiary);\n}\n\n/* \u2500\u2500 Modals & Confirm Dialog \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */\n\n.dsh-pw-overlay {\n  position: fixed;\n  z-index: 1200;\n  inset: 0;\n  display: grid;\n  place-items: center;\n  padding: 24px;\n  background: rgba(10, 12, 16, 0.54);\n  backdrop-filter: blur(4px);\n}\n\n.dsh-pw-overlay.is-confirm {\n  z-index: 1210;\n}\n\n.dsh-pw-dialog {\n  display: flex;\n  flex-direction: column;\n  width: min(760px, calc(100vw - 36px));\n  max-height: min(820px, calc(100vh - 48px));\n  border-radius: 16px;\n  border: 1px solid var(--dsw-alias-border-l4);\n  background: var(--dsw-alias-bg-layer-1);\n  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.36);\n  overflow: hidden;\n}\n\n.dsh-pw-dialog-head {\n  display: flex;\n  align-items: flex-start;\n  justify-content: space-between;\n  gap: 16px;\n  padding: 18px 20px;\n  border-bottom: 1px solid var(--dsw-alias-border-l2);\n}\n\n.dsh-pw-dialog-head > div {\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n  min-width: 0;\n}\n\n.dsh-pw-dialog-head h3 {\n  margin: 0;\n  font-size: 18px;\n  font-weight: 600;\n  letter-spacing: -0.015em;\n}\n\n.dsh-pw-dialog-sub {\n  margin: 0;\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary);\n}\n\n.dsh-pw-dialog-sub code {\n  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;\n}\n\n.dsh-pw-dialog-body {\n  display: flex;\n  flex-direction: column;\n  gap: 18px;\n  padding: 20px;\n  overflow: auto;\n}\n\n.dsh-pw-dialog-body.dsh-pw-grid {\n  display: grid;\n}\n\n.dsh-pw-detail-sec {\n  display: flex;\n  flex-direction: column;\n  gap: 7px;\n}\n\n.dsh-pw-detail-sec h4 {\n  margin: 0;\n  font-size: 11.5px;\n  font-weight: 600;\n  color: var(--dsw-alias-label-secondary);\n}\n\n.dsh-pw-detail-sec p {\n  margin: 0;\n  font-size: 13px;\n  line-height: 1.6;\n  color: var(--dsw-alias-label-secondary);\n}\n\n.dsh-pw-preserve {\n  white-space: pre-wrap;\n}\n\n.dsh-pw-muted {\n  color: var(--dsw-alias-label-tertiary);\n}\n\n.dsh-pw-bullets {\n  margin: 0;\n  padding-left: 18px;\n  font-size: 13px;\n  line-height: 1.6;\n  color: var(--dsw-alias-label-secondary);\n}\n\n.dsh-pw-sec-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n}\n\n.dsh-pw-chips {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 6px;\n}\n\n.dsh-pw-chips code {\n  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;\n  font-size: 11.5px;\n  padding: 3px 8px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-border-l2);\n  background: var(--dsw-alias-bg-layer-2);\n  color: var(--dsw-alias-label-secondary);\n}\n\n.dsh-pw-steps {\n  margin: 0;\n  padding: 0;\n  list-style: none;\n  border: 1px solid var(--dsw-alias-border-l2);\n  border-radius: 10px;\n  overflow: hidden;\n  background: var(--dsw-alias-bg-layer-2);\n}\n\n.dsh-pw-steps li {\n  display: grid;\n  grid-template-columns: 32px 1fr auto;\n  align-items: center;\n  gap: 10px;\n  padding: 9px 12px;\n  border-bottom: 1px solid var(--dsw-alias-border-l2);\n}\n\n.dsh-pw-steps li:last-child {\n  border-bottom: 0;\n}\n\n.dsh-pw-step-idx {\n  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary);\n}\n\n.dsh-pw-step-copy strong {\n  font-size: 12.5px;\n  font-weight: 550;\n}\n\n.dsh-pw-step-copy p {\n  margin: 2px 0 0;\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary);\n}\n\n.dsh-pw-step-status {\n  font-style: normal;\n  font-size: 11px;\n  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;\n  color: var(--dsw-alias-label-tertiary);\n}\n\n.dsh-pw-versions {\n  display: flex;\n  gap: 8px;\n  overflow-x: auto;\n}\n\n.dsh-pw-versions button {\n  display: flex;\n  flex-direction: column;\n  align-items: flex-start;\n  gap: 2px;\n  min-width: 82px;\n  padding: 8px 10px;\n  border-radius: 9px;\n  border: 1px solid var(--dsw-alias-border-l2);\n  background: var(--dsw-alias-bg-layer-2);\n  color: var(--dsw-alias-label-primary);\n  font: inherit;\n  cursor: pointer;\n}\n\n.dsh-pw-versions button strong {\n  font-size: 12.5px;\n}\n\n.dsh-pw-versions button small {\n  font-size: 10.5px;\n  color: var(--dsw-alias-label-tertiary);\n}\n\n.dsh-pw-versions button.is-active {\n  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #4176e6)) 55%, var(--dsw-alias-border-l4));\n  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #4176e6)) 10%, var(--dsw-alias-bg-layer-2));\n}\n\n.dsh-pw-dialog-foot {\n  display: flex;\n  align-items: center;\n  justify-content: flex-end;\n  gap: 8px;\n  padding: 13px 20px;\n  border-top: 1px solid var(--dsw-alias-border-l2);\n  background: var(--dsw-alias-bg-layer-2);\n}\n\n.dsh-pw-spacer {\n  flex: 1;\n}\n\n.dsh-pw-confirm {\n  width: min(420px, calc(100vw - 32px));\n}\n\n.dsh-pw-confirm-body {\n  padding: 22px 22px 18px;\n}\n\n.dsh-pw-confirm-icon {\n  display: grid;\n  place-items: center;\n  width: 36px;\n  height: 36px;\n  margin-bottom: 14px;\n  border-radius: 10px;\n  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #ef4444) 12%, transparent);\n  color: var(--dsw-alias-state-error-primary, #ef4444);\n}\n\n.dsh-pw-confirm-body h3 {\n  margin: 0;\n  font-size: 16px;\n  font-weight: 600;\n}\n\n.dsh-pw-confirm-body p {\n  margin: 8px 0 0;\n  font-size: 13px;\n  line-height: 1.6;\n  color: var(--dsw-alias-label-tertiary);\n}\n\n/* \u2500\u2500 Responsive \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */\n\n@media (max-width: 720px) {\n  .dsh-pw-topbar,\n  .dsh-pw-actionbar,\n  .dsh-pw-surface-head,\n  .dsh-pw-setting-row {\n    flex-direction: column;\n    align-items: flex-start;\n    gap: 12px;\n  }\n\n  .dsh-pw-stats {\n    grid-template-columns: repeat(3, 1fr);\n  }\n\n  .dsh-pw-grid,\n  .dsh-pw-runbook-grid {\n    grid-template-columns: 1fr;\n  }\n\n  .dsh-pw-path-row {\n    flex-wrap: wrap;\n  }\n\n  .dsh-pw-overlay {\n    padding: 12px;\n  }\n}\n";

// src/client/index.jsx
var import_jsx_runtime = require("react/jsx-runtime");
var inject = ["slots", "locale", "connection"];
var namespace = "settings.playwright-browser";
var pollIntervalMs = 3e3;
function apply(ctx) {
  const controller = new BrowserController((endpoint, args, signal) => ctx.connection.rpc.call("/playwright-browser", endpoint, args, signal));
  ctx.effect(() => ctx.locale.register(namespace, { zh, en }));
  ctx.effect(() => () => controller.dispose());
  ctx.effect(() => {
    const style = document.createElement("style");
    style.textContent = styles_default;
    document.head.append(style);
    return () => style.remove();
  });
  ctx.on("connection/reset", () => {
    void controller.request("status");
  });
  const t = ctx.locale.bind(namespace);
  const PANEL_ID = "playwright-browser";
  const face = () => ({ hooks: { browser: controller }, request: (endpoint, args, options) => controller.request(endpoint, args, options) });
  ctx.slots.inject("main", () => ctx.slots.register({
    name: "main",
    key: PANEL_ID,
    locale: namespace,
    inject: face
  }, PlaywrightPage));
  ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
    name: "sidebar.panellist",
    id: PANEL_ID,
    order: 22,
    locale: namespace,
    label: () => t("panel")
  }, PlaywrightIcon));
}
var IconProps = { viewBox: "0 0 16 16", width: 14, height: 14, fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" };
var Icons = {
  search: () => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { ...IconProps, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "7", cy: "7", r: "4.5" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m10.5 10.5 3 3" })
  ] }),
  refresh: ({ spinning = false } = {}) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { ...IconProps, className: spinning ? "dsh-pw-spin" : void 0, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M13 8a5 5 0 1 1-1.35-3.42" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M13 2.75V5.5h-2.75" })
  ] }),
  chevron: () => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { ...IconProps, width: 13, height: 13, className: "dsh-pw-chevron", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m6 4 4 4-4 4" }) }),
  check: () => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { ...IconProps, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m3.5 8.5 3 3 6-6.5" }) }),
  x: () => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { ...IconProps, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m4.25 4.25 7.5 7.5M11.75 4.25l-7.5 7.5" }) }),
  alert: () => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { ...IconProps, width: 15, height: 15, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M8 2.25 14 13H2L8 2.25Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M8 6.5v3M8 11.2h.01" })
  ] }),
  eye: () => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { ...IconProps, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M1.75 8S4 3.75 8 3.75 14.25 8 14.25 8 12 12.25 8 12.25 1.75 8 1.75 8Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "8", cy: "8", r: "1.75" })
  ] }),
  eyeOff: () => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { ...IconProps, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M2.25 2.25l11.5 11.5M6.6 6.66A2 2 0 0 0 9.34 9.4M4.1 4.82C2.65 6 1.75 8 1.75 8s2.25 4.25 6.25 4.25c1.1 0 2.08-.29 2.93-.75M11.7 10.6c1.58-1.1 2.55-2.6 2.55-2.6S12 3.75 8 3.75c-.55 0-1.08.08-1.57.22" }) }),
  shield: () => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { ...IconProps, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M8 1.9 13 3.75V7.9c0 3.05-2.08 5.28-5 6.2-2.92-.92-5-3.15-5-6.2V3.75L8 1.9Z" }) }),
  sparkles: () => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { ...IconProps, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M8 2.25 9.25 6l3.75 1.25L9.25 8.5 8 12.25 6.75 8.5 3 7.25 6.75 6 8 2.25Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12.5 10.5l.5 1.5 1.5.5-1.5.5-.5 1.5-.5-1.5-1.5-.5 1.5-.5.5-1.5Z", strokeWidth: "1.2" })
  ] }),
  browser: () => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { ...IconProps, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "2", y: "2.75", width: "12", height: "10.5", rx: "2" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M2 5.75h12" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4.5 4.25h.01M6.75 4.25h.01", strokeWidth: "1.8" })
  ] }),
  book: () => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { ...IconProps, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M3 2.75h7.25A2 2 0 0 1 12.25 4.75v8.5H4.75A1.75 1.75 0 0 1 3 11.5v-8.75Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M3 11.5h9.25" })
  ] }),
  copy: () => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { ...IconProps, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "5.5", y: "5.5", width: "7.75", height: "7.75", rx: "1.25" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M10.5 5.5V4A1.25 1.25 0 0 0 9.25 2.75H4A1.25 1.25 0 0 0 2.75 4v5.25A1.25 1.25 0 0 0 4 10.5h1.5" })
  ] }),
  trash: () => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { ...IconProps, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M3 4.5h10M6 4.5V3.25a.75.75 0 0 1 .75-.75h2.5a.75.75 0 0 1 .75.75V4.5m1.75 0-.55 8a1.25 1.25 0 0 1-1.25 1.15H6.05A1.25 1.25 0 0 1 4.8 12.5l-.55-8" }) }),
  edit: () => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { ...IconProps, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M11.3 2.7a1.3 1.3 0 0 1 1.85 1.85L5.8 11.9l-2.6.65.65-2.6 7.45-7.25Z" }) })
};
function PlaywrightIcon({ size = 16 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { viewBox: "0 0 16 16", width: size, height: size, fill: "none", "aria-hidden": "true", className: "dsh-pw-nav-icon", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "1.75", y: "2.5", width: "12.5", height: "11", rx: "2.5", stroke: "currentColor", strokeWidth: "1.35" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M1.75 6h12.5", stroke: "currentColor", strokeWidth: "1.35" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "4.25", cy: "4.25", r: "0.75", fill: "currentColor" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "6.75", cy: "4.25", r: "0.75", fill: "currentColor" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M5.5 9.5l2 2 3.5-3.5", stroke: "currentColor", strokeWidth: "1.35", strokeLinecap: "round", strokeLinejoin: "round" })
  ] });
}
function ToggleSwitch({ checked, disabled, label, onChange }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "button",
    {
      type: "button",
      role: "switch",
      "aria-checked": checked,
      "aria-label": label,
      disabled,
      className: `dsh-pw-switch${checked ? " is-on" : ""}`,
      onClick: onChange,
      children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsh-pw-switch-thumb", "aria-hidden": "true" })
    }
  );
}
function CopyButton({ value, t }) {
  const [copied, setCopied] = (0, import_react.useState)(false);
  const timerRef = (0, import_react.useRef)();
  (0, import_react.useEffect)(() => () => window.clearTimeout(timerRef.current), []);
  const onCopy = async (event) => {
    event.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: `dsh-pw-icon-btn${copied ? " is-copied" : ""}`, title: t(copied ? "copied" : "copy"), "aria-label": t(copied ? "copied" : "copy"), onClick: onCopy, children: copied ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icons.check, {}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icons.copy, {}) });
}
function ToastBar({ state, t }) {
  const [showSaved, setShowSaved] = (0, import_react.useState)(false);
  (0, import_react.useEffect)(() => {
    if (!state.saved) {
      setShowSaved(false);
      return;
    }
    setShowSaved(true);
    const timer = window.setTimeout(() => setShowSaved(false), 2400);
    return () => window.clearTimeout(timer);
  }, [state.saved]);
  if (state.error) {
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-toast is-error", role: "alert", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icons.alert, {}),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("failed") })
    ] });
  }
  if (showSaved) {
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-toast is-success", role: "status", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icons.check, {}),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("saved") })
    ] });
  }
  return null;
}
function PlaywrightPage({ t, useBrowser, request }) {
  const state = useBrowser((value) => value);
  const [activeTab, setActiveTab] = (0, import_react.useState)("settings");
  const [draft, setDraft] = (0, import_react.useState)(state.configured);
  const [dirty, setDirty] = (0, import_react.useState)(false);
  const [showApiKey, setShowApiKey] = (0, import_react.useState)(false);
  const [pathsOpen, setPathsOpen] = (0, import_react.useState)(false);
  const tabRefs = (0, import_react.useRef)([]);
  const dirtyRef = (0, import_react.useRef)(false);
  (0, import_react.useEffect)(() => {
    dirtyRef.current = dirty;
  }, [dirty]);
  (0, import_react.useEffect)(() => {
    if (!dirtyRef.current) setDraft(state.configured);
  }, [state.configured]);
  (0, import_react.useEffect)(() => {
    void request("status");
    let timer;
    const poll = () => {
      if (document.visibilityState === "visible") void request("status", {}, { silent: true });
      timer = window.setTimeout(poll, pollIntervalMs);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void request("status", {}, { silent: true });
    };
    timer = window.setTimeout(poll, pollIntervalMs);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [request]);
  const edit = (patch) => {
    dirtyRef.current = true;
    setDirty(true);
    setDraft((current) => ({ ...current, ...patch }));
  };
  const discard = () => {
    dirtyRef.current = false;
    setDirty(false);
    setDraft(state.configured);
  };
  const save = async () => {
    const normalized = {
      ...draft,
      trustedOrigins: (draft.trustedOrigins ?? []).map((item) => item.trim()).filter(Boolean)
    };
    if (await request("save", normalized)) {
      dirtyRef.current = false;
      setDirty(false);
    }
  };
  const tabs = [
    { id: "settings", label: t("tabSettings") },
    { id: "runbooks", label: t("tabRunbooks"), count: state.runbooks.length }
  ];
  const onTabKeyDown = (event, index) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const next = (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    setActiveTab(tabs[next].id);
    tabRefs.current[next]?.focus();
  };
  const found = (id) => state.browsers.some((item) => item.id === id);
  const browserPath = (id) => state.browsers.find((item) => item.id === id)?.path;
  const launchTone = state.launch === "available" ? "success" : state.launch === "failed" || state.launch === "missing" ? "error" : "neutral";
  const probing = state.saving && state.lastAction === "probe";
  const launchingCdp = state.saving && state.lastAction === "launch-cdp";
  const launchDebugBrowser = async () => {
    let port = 9222;
    try {
      const raw = (draft.cdpEndpoint || "").trim();
      if (raw) {
        const parsed = new URL(raw);
        if (parsed.port) port = Number(parsed.port);
      }
    } catch {
    }
    if (await request("launch-cdp", { port })) {
      dirtyRef.current = false;
      setDirty(false);
    }
  };
  const isCdp = (draft.connectionMode || "launch") === "cdp";
  const driverLabel = state.selected === "cdp" ? t("cdpLabel") : state.selected === "chrome" ? "Chrome" : state.selected === "msedge" ? "Edge" : t("missing");
  const driverTone = state.selected ? state.selected === "cdp" && !state.cdpConnected && state.launch !== "available" ? "warn" : "success" : "neutral";
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsh-pw-page", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-shell", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "dsh-pw-topbar", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-brand", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-title-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", { className: "dsh-pw-page-title", children: t("title") }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ToastBar, { state, t }),
          dirty && !state.saving && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dsh-pw-dirty-pill", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsh-pw-dot dot-warn", "aria-hidden": "true" }),
            t("unsaved")
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "dsh-pw-page-intro", children: t("intro") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsh-pw-segmented", role: "tablist", "aria-label": t("title"), children: tabs.map((tab, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
        "button",
        {
          ref: (el) => {
            tabRefs.current[index] = el;
          },
          type: "button",
          role: "tab",
          "aria-selected": activeTab === tab.id,
          tabIndex: activeTab === tab.id ? 0 : -1,
          className: activeTab === tab.id ? "is-active" : void 0,
          onClick: () => setActiveTab(tab.id),
          onKeyDown: (event) => onTabKeyDown(event, index),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: tab.label }),
            typeof tab.count === "number" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsh-pw-tab-count", children: tab.count })
          ]
        },
        tab.id
      )) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-actionbar", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "dsh-pw-actionbar-hint", children: t(activeTab === "settings" ? isCdp ? "cdpProfile" : "profile" : "runbooksIntro") }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-actionbar-btns", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
          "button",
          {
            type: "button",
            className: "dsh-pw-btn",
            disabled: state.saving,
            onClick: () => void request("probe"),
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icons.refresh, { spinning: probing }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t(probing ? "probing" : "probe") })
            ]
          }
        ),
        activeTab === "settings" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
          dirty && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "dsh-pw-btn", disabled: state.saving, onClick: discard, children: t("resetDraft") }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "dsh-pw-btn dsh-pw-btn-primary", disabled: state.saving || !dirty, onClick: () => void save(), children: t(state.saving && state.lastAction === "save" ? "saving" : "save") })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", { className: "dsh-pw-main", children: activeTab === "settings" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsh-pw-stack", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-stats", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-stat", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dsh-pw-stat-top", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `dsh-pw-dot dot-${driverTone}`, "aria-hidden": "true" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("selected") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: driverLabel })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-stat", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dsh-pw-stat-top", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `dsh-pw-dot dot-${launchTone}`, "aria-hidden": "true" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("checks") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { className: launchTone === "error" ? "is-error" : void 0, children: t(`launch_${state.launch}`) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-stat", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsh-pw-stat-top", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("activePages") }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { className: "is-num", children: state.activePages })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsh-pw-surface", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "dsh-pw-surface-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-head-copy", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icons.browser, {}),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("browserSection") })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: t("browserSectionIntro") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "dsh-pw-disclosure-btn", "aria-expanded": pathsOpen, onClick: () => setPathsOpen((prev) => !prev), children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("detectedPaths") }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icons.chevron, {})
          ] })
        ] }),
        pathsOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-paths", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-path-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `dsh-pw-dot dot-${found("chrome") ? "success" : "neutral"}`, "aria-hidden": "true" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: t("chrome") }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { title: browserPath("chrome") || t("missing"), children: browserPath("chrome") || t("missing") }),
            browserPath("chrome") && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CopyButton, { value: browserPath("chrome"), t })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-path-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `dsh-pw-dot dot-${found("msedge") ? "success" : "neutral"}`, "aria-hidden": "true" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: t("msedge") }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { title: browserPath("msedge") || t("missing"), children: browserPath("msedge") || t("missing") }),
            browserPath("msedge") && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CopyButton, { value: browserPath("msedge"), t })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-grid", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-field is-wide", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsh-pw-label-text", children: t("connectionMode") }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-seg-control", role: "radiogroup", "aria-label": t("connectionMode"), children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", role: "radio", "aria-checked": !isCdp, className: !isCdp ? "is-active" : void 0, onClick: () => edit({ connectionMode: "launch" }), children: t("connectionLaunch") }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", role: "radio", "aria-checked": isCdp, className: isCdp ? "is-active" : void 0, onClick: () => edit({ connectionMode: "cdp" }), children: t("connectionCdp") })
            ] })
          ] }),
          isCdp ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dsh-pw-field", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("cdpEndpoint") }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { type: "text", className: "is-mono", value: draft.cdpEndpoint || "", placeholder: t("cdpEndpointPlaceholder"), onChange: (event) => edit({ cdpEndpoint: event.target.value }) })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dsh-pw-field", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("timeout") }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { type: "number", min: "1000", max: "120000", step: "500", className: "is-mono", value: draft.timeoutMs, onChange: (event) => edit({ timeoutMs: Number(event.target.value) }) })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-cdp-hint is-wide", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-cdp-hint-top", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("cdpHintTitle") }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-cdp-hint-actions", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
                    "button",
                    {
                      type: "button",
                      className: "dsh-pw-btn dsh-pw-btn-primary dsh-pw-btn-sm",
                      disabled: state.saving,
                      onClick: () => void launchDebugBrowser(),
                      children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icons.browser, {}),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t(launchingCdp ? "launchingDebugBrowser" : "launchDebugBrowser") })
                      ]
                    }
                  ),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CopyButton, { value: t("cdpCommandWin"), t })
                ] })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: t("cdpCommandWin") }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: t("cdpSafeNote") })
            ] })
          ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dsh-pw-field", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("browser") }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", { value: draft.browser, onChange: (event) => edit({ browser: event.target.value }), children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "auto", children: t("auto") }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "chrome", children: t("chrome") }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "msedge", children: t("msedge") })
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-field", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsh-pw-label-text", children: t("mode") }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-seg-control", role: "radiogroup", "aria-label": t("mode"), children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", role: "radio", "aria-checked": !draft.headless, className: !draft.headless ? "is-active" : void 0, onClick: () => edit({ headless: false }), children: t("headed") }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", role: "radio", "aria-checked": draft.headless, className: draft.headless ? "is-active" : void 0, onClick: () => edit({ headless: true }), children: t("headless") })
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dsh-pw-field", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("timeout") }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { type: "number", min: "1000", max: "120000", step: "500", className: "is-mono", value: draft.timeoutMs, onChange: (event) => edit({ timeoutMs: Number(event.target.value) }) })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-field", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsh-pw-label-text", children: t("viewport") }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-viewport", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-affix-input", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("width") }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { "aria-label": "width", type: "number", min: "320", max: "7680", className: "is-mono", value: draft.width, onChange: (event) => edit({ width: Number(event.target.value) }) })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsh-pw-times", "aria-hidden": "true", children: "\xD7" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-affix-input", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("height") }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { "aria-label": "height", type: "number", min: "240", max: "4320", className: "is-mono", value: draft.height, onChange: (event) => edit({ height: Number(event.target.value) }) })
                ] })
              ] })
            ] })
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsh-pw-surface", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("header", { className: "dsh-pw-surface-head", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-head-copy", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icons.shield, {}),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("trustedSettings") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: t("trustedSettingsIntro") })
        ] }) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-rows", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-setting-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-setting-copy", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: t("ignoreHTTPSErrors") }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: t("ignoreHTTPSErrorsDesc") })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              ToggleSwitch,
              {
                checked: Boolean(draft.ignoreHTTPSErrors),
                label: t("ignoreHTTPSErrors"),
                onChange: () => edit({ ignoreHTTPSErrors: !draft.ignoreHTTPSErrors })
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-setting-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-setting-copy", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: t("exposeAuthFields") }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: t("exposeAuthFieldsDesc") })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              ToggleSwitch,
              {
                checked: Boolean(draft.exposeAuthFields),
                label: t("exposeAuthFields"),
                onChange: () => edit({ exposeAuthFields: !draft.exposeAuthFields })
              }
            )
          ] }),
          draft.exposeAuthFields && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-security-note", role: "alert", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icons.alert, {}),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("exposeAuthFieldsWarning") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsh-pw-setting-block", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dsh-pw-field", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("trustedOrigins") }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: t("trustedOriginsDesc") }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "textarea",
              {
                rows: 3,
                className: "is-mono",
                value: (draft.trustedOrigins || []).join("\n"),
                placeholder: t("trustedOriginsPlaceholder"),
                onChange: (event) => edit({ trustedOrigins: event.target.value.split("\n") })
              }
            )
          ] }) })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsh-pw-surface", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("header", { className: "dsh-pw-surface-head", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-head-copy", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icons.sparkles, {}),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("visionSettings") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: t("visionSettingsIntro") })
        ] }) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-rows", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-setting-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-setting-copy", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: t("visualHighlight") }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: t("visualHighlightDesc") })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              ToggleSwitch,
              {
                checked: draft.visualHighlight !== false,
                label: t("visualHighlight"),
                onChange: () => edit({ visualHighlight: draft.visualHighlight === false })
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-grid is-nested", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dsh-pw-field", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("visionBaseUrl") }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { type: "url", className: "is-mono", value: draft.visionBaseUrl || "", placeholder: t("visionBaseUrlPlaceholder"), onChange: (event) => edit({ visionBaseUrl: event.target.value }) })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dsh-pw-field", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("visionModel") }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { type: "text", className: "is-mono", value: draft.visionModel || "", placeholder: t("visionModelPlaceholder"), onChange: (event) => edit({ visionModel: event.target.value }) })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dsh-pw-field is-wide", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("visionApiKey") }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-secret-wrap", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                  "input",
                  {
                    type: showApiKey ? "text" : "password",
                    autoComplete: "off",
                    className: "is-mono",
                    value: draft.visionApiKey || "",
                    placeholder: t("visionApiKeyPlaceholder"),
                    onChange: (event) => edit({ visionApiKey: event.target.value })
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                  "button",
                  {
                    type: "button",
                    className: "dsh-pw-icon-btn dsh-pw-secret-btn",
                    "aria-label": t(showApiKey ? "hideSecret" : "showSecret"),
                    title: t(showApiKey ? "hideSecret" : "showSecret"),
                    onClick: () => setShowApiKey((prev) => !prev),
                    children: showApiKey ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icons.eyeOff, {}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icons.eye, {})
                  }
                )
              ] })
            ] })
          ] })
        ] })
      ] })
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RunbookWorkbench, { state, request, t }) })
  ] }) });
}
function RunbookWorkbench({ state, request, t }) {
  const [query, setQuery] = (0, import_react.useState)("");
  const deferredQuery = (0, import_react.useDeferredValue)(query);
  const [filter, setFilter] = (0, import_react.useState)("all");
  const [openId, setOpenId] = (0, import_react.useState)("");
  const [editing, setEditing] = (0, import_react.useState)(false);
  const [deleteId, setDeleteId] = (0, import_react.useState)("");
  const needle = deferredQuery.trim().toLocaleLowerCase();
  const visible = state.runbooks.filter(
    (item) => (filter === "all" || filter === "active" && item.activeId || filter === "draft" && item.activeId !== item.id) && (!needle || `${item.name} ${item.task} ${item.origin}${item.path}`.toLocaleLowerCase().includes(needle))
  );
  const open = async (id) => {
    setOpenId(id);
    setEditing(false);
    if (!await request("runbook-detail", { id })) setOpenId("");
  };
  const close = () => {
    setOpenId("");
    setEditing(false);
  };
  const toggle = (event, item) => {
    event?.stopPropagation();
    const activeLatest = item.activeId === item.id;
    void request("runbook-enable", { id: activeLatest ? item.activeId : item.id, enabled: !activeLatest });
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsh-pw-stack", children: [
    state.runbooks.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-filterbar", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-search", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icons.search, {}),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "input",
          {
            type: "search",
            "aria-label": t("searchRunbooks"),
            value: query,
            onChange: (event) => setQuery(event.target.value),
            placeholder: t("searchRunbooks")
          }
        ),
        query && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "dsh-pw-search-clear", "aria-label": t("clearSearch"), onClick: () => setQuery(""), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icons.x, {}) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsh-pw-seg-control dsh-pw-filter-seg", role: "group", "aria-label": t("filterRunbooks"), children: ["all", "active", "draft"].map((value) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "button",
        {
          type: "button",
          "aria-pressed": filter === value,
          className: filter === value ? "is-active" : void 0,
          onClick: () => setFilter(value),
          children: t(`filter_${value}`)
        },
        value
      )) })
    ] }),
    !state.runbooks.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsh-pw-surface dsh-pw-empty", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsh-pw-empty-icon", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icons.book, {}) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: t("runbooksEmpty") }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: t("runbooksEmptyHint") })
    ] }) : !visible.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsh-pw-surface dsh-pw-empty", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsh-pw-empty-icon", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icons.search, {}) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: t("runbooksNoMatch") }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: t("runbooksNoMatchHint") })
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsh-pw-runbook-grid", children: visible.map((item) => {
      const isLatestActive = item.activeId === item.id;
      const hasActive = Boolean(item.activeId);
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: "dsh-pw-runbook", onClick: () => open(item.id), children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-runbook-top", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: `dsh-pw-badge${hasActive ? " is-active" : ""}`, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `dsh-pw-dot dot-${hasActive ? "success" : "neutral"}`, "aria-hidden": "true" }),
            isLatestActive ? t("active") : hasActive ? `${t("active")} v${item.activeVersion}` : t("draft")
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("code", { className: "dsh-pw-runbook-origin", title: `${item.origin}${item.path}`, children: [
            item.origin,
            item.path
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { className: "dsh-pw-runbook-title", children: item.name }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "dsh-pw-runbook-task", children: item.task }),
        item.instructionsPreview ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "dsh-pw-runbook-instructions", children: item.instructionsPreview }) : null,
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-runbook-footer", onClick: (event) => event.stopPropagation(), children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-runbook-meta", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
              "v",
              item.version,
              item.versionCount > 1 ? ` / ${item.versionCount}` : ""
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\xB7" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
              item.stepCount,
              " ",
              t("steps")
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\xB7" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "is-stat-ok", children: [
              item.successCount,
              " ok"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: item.failureCount > 0 ? "is-stat-err" : void 0, children: [
              item.failureCount,
              " fail"
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-runbook-actions", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "dsh-pw-icon-btn is-danger", title: t("delete"), "aria-label": `${t("delete")} ${item.name}`, onClick: () => setDeleteId(item.id), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icons.trash, {}) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              ToggleSwitch,
              {
                checked: isLatestActive,
                disabled: state.saving,
                label: `${t(isLatestActive ? "disable" : "enableVersion")} ${item.name}`,
                onChange: (event) => toggle(event, item)
              }
            )
          ] })
        ] })
      ] }, item.id);
    }) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "dsh-pw-footnote", children: t("runbooksNote") }),
    openId && state.selectedRunbook?.id === openId && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      RunbookDetail,
      {
        item: state.selectedRunbook,
        versions: state.runbookVersions ?? [],
        busy: state.saving,
        editing,
        setEditing,
        request,
        onOpen: open,
        onClose: close,
        onDelete: setDeleteId,
        t
      }
    ),
    deleteId && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      ConfirmDialog,
      {
        title: t("deleteRunbook"),
        body: t("deleteRunbookHint"),
        busy: state.saving,
        onCancel: () => setDeleteId(""),
        onConfirm: async () => {
          if (await request("runbook-delete", { id: deleteId })) {
            if (openId === deleteId) close();
            setDeleteId("");
          }
        },
        t
      }
    )
  ] });
}
function RunbookDetail({ item, versions, busy, editing, setEditing, request, onOpen, onClose, onDelete, t }) {
  const [draft, setDraft] = (0, import_react.useState)(() => editableRunbook(item));
  (0, import_react.useEffect)(() => setDraft(editableRunbook(item)), [item.id]);
  useDialogDismiss(onClose);
  const set = (key, value) => setDraft((current) => ({ ...current, [key]: value }));
  const save = async () => {
    const ok = await request("runbook-revise", {
      id: item.id,
      name: draft.name,
      task: draft.task,
      instructions: draft.instructions,
      inputs: lines(draft.inputs),
      preconditions: lines(draft.preconditions),
      successCriteria: draft.successCriteria
    });
    if (ok) onClose();
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsh-pw-overlay", role: "presentation", onMouseDown: (event) => {
    if (event.target === event.currentTarget) onClose();
  }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsh-pw-dialog", role: "dialog", "aria-modal": "true", "aria-labelledby": "dsh-pw-runbook-title", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "dsh-pw-dialog-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: `dsh-pw-badge${item.enabled ? " is-active" : ""}`, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `dsh-pw-dot dot-${item.enabled ? "success" : "neutral"}`, "aria-hidden": "true" }),
          t(item.enabled ? "active" : "draft")
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { id: "dsh-pw-runbook-title", children: item.name }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "dsh-pw-dialog-sub", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("code", { children: [
            item.origin,
            item.path
          ] }),
          " \xB7 ",
          t("version"),
          " ",
          item.version
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { className: "dsh-pw-icon-btn", type: "button", onClick: onClose, "aria-label": t("close"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icons.x, {}) })
    ] }),
    editing ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-dialog-body dsh-pw-grid", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dsh-pw-field", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("runbookName") }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { value: draft.name, onChange: (event) => set("name", event.target.value) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dsh-pw-field", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("runbookTask") }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { value: draft.task, onChange: (event) => set("task", event.target.value) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dsh-pw-field", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("inputs") }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", { rows: 3, className: "is-mono", value: draft.inputs, onChange: (event) => set("inputs", event.target.value), placeholder: t("onePerLine") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dsh-pw-field", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("preconditions") }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", { rows: 3, value: draft.preconditions, onChange: (event) => set("preconditions", event.target.value), placeholder: t("onePerLine") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dsh-pw-field is-wide", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("instructions") }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", { rows: 7, className: "is-mono", value: draft.instructions, onChange: (event) => set("instructions", event.target.value) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dsh-pw-field is-wide", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("successCriteria") }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", { rows: 3, value: draft.successCriteria, onChange: (event) => set("successCriteria", event.target.value) })
      ] })
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-dialog-body", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsh-pw-detail-sec", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", { children: t("runbookTask") }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: item.task })
      ] }),
      item.inputs.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsh-pw-detail-sec", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", { children: t("inputs") }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsh-pw-chips", children: item.inputs.map((value) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: value }, value)) })
      ] }),
      item.preconditions.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsh-pw-detail-sec", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", { children: t("preconditions") }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { className: "dsh-pw-bullets", children: item.preconditions.map((value) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: value }, value)) })
      ] }),
      item.instructions && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsh-pw-detail-sec", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", { children: t("instructions") }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "dsh-pw-preserve", children: item.instructions })
      ] }),
      item.successCriteria && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsh-pw-detail-sec", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", { children: t("successCriteria") }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "dsh-pw-preserve", children: item.successCriteria })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsh-pw-detail-sec", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-sec-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", { children: t("steps") }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsh-pw-tab-count", children: item.steps.length })
        ] }),
        item.steps.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ol", { className: "dsh-pw-steps", children: item.steps.map((step, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RunbookStep, { step, index, t }, `${step.type}-${index}`)) }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "dsh-pw-muted", children: t("noRecordedSteps") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsh-pw-detail-sec", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-sec-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", { children: t("versions") }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsh-pw-tab-count", children: versions.length })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsh-pw-versions", children: versions.map((version) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: version.id === item.id ? "is-active" : void 0, "aria-pressed": version.id === item.id, onClick: () => onOpen(version.id), children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
            "v",
            version.version
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: version.enabled ? t("active") : formatDate(version.updatedAt) })
        ] }, version.id)) })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("footer", { className: "dsh-pw-dialog-foot", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "dsh-pw-btn dsh-pw-btn-danger", onClick: () => onDelete(item.id), children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icons.trash, {}),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("delete") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsh-pw-spacer" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "dsh-pw-btn", onClick: () => setEditing(!editing), children: [
        !editing && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icons.edit, {}),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t(editing ? "cancel" : "edit") })
      ] }),
      editing ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "dsh-pw-btn dsh-pw-btn-primary", disabled: busy || !draft.name.trim() || !draft.task.trim(), onClick: save, children: t(busy ? "saving" : "saveRevision") }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "dsh-pw-btn dsh-pw-btn-primary", disabled: busy, onClick: () => request("runbook-enable", { id: item.id, enabled: !item.enabled }), children: t(item.enabled ? "disable" : "enableVersion") })
    ] })
  ] }) });
}
function RunbookStep({ step, index, t }) {
  const title = step.type === "act" ? `${step.action ?? t("action")} \xB7 ${step.role ?? ""} ${step.name ?? ""}` : step.type === "request" ? `${step.method ?? "GET"} ${step.path ?? ""}` : step.type === "open" ? step.url ?? t("open") : step.type === "wait" ? t("wait") : step.type;
  const detail = step.type === "request" ? [...step.queryKeys ?? [], ...step.bodyKeys ?? []].join(" \xB7 ") : step.frameUrl ?? "";
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsh-pw-step-idx", children: String(index + 1).padStart(2, "0") }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-step-copy", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: title }),
      detail ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: detail }) : null
    ] }),
    step.status ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("em", { className: "dsh-pw-step-status", children: step.status }) : null
  ] });
}
function ConfirmDialog({ title, body, busy, onCancel, onConfirm, t }) {
  useDialogDismiss(onCancel);
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsh-pw-overlay is-confirm", role: "presentation", onMouseDown: (event) => {
    if (event.target === event.currentTarget && !busy) onCancel();
  }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsh-pw-dialog dsh-pw-confirm", role: "alertdialog", "aria-modal": "true", "aria-labelledby": "dsh-pw-confirm-title", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsh-pw-confirm-body", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsh-pw-confirm-icon", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icons.alert, {}) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { id: "dsh-pw-confirm-title", children: title }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: body })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("footer", { className: "dsh-pw-dialog-foot", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "dsh-pw-btn", disabled: busy, onClick: onCancel, children: t("cancel") }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "dsh-pw-btn dsh-pw-btn-solid-danger", disabled: busy, onClick: onConfirm, children: t("confirmDelete") })
    ] })
  ] }) });
}
var editableRunbook = (item) => ({
  name: item.name,
  task: item.task,
  instructions: item.instructions ?? "",
  inputs: (item.inputs ?? []).join("\n"),
  preconditions: (item.preconditions ?? []).join("\n"),
  successCriteria: item.successCriteria ?? ""
});
var lines = (value) => value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
var formatDate = (value) => new Date(value).toLocaleDateString();
function useDialogDismiss(onDismiss) {
  (0, import_react.useEffect)(() => {
    const listener = (event) => {
      if (event.key === "Escape") onDismiss();
    };
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, [onDismiss]);
}

return module.exports;}});
