import AppKit
import CoreGraphics
import WebKit

// AppKit owns relative mouse input. Only events delivered to this game's
// window are handled, with no global event taps or accessibility permissions.
@MainActor
final class Kaskad: NSObject, NSApplicationDelegate, NSWindowDelegate, WKScriptMessageHandler,
  WKNavigationDelegate
{
  var window: NSWindow!
  var view: WKWebView!
  private var requested = false
  private var engaged = false
  private var listener: Any?
  private var dx = 0.0, dy = 0.0
  private var sending = false
  private var remembered: CGPoint?
  private let check =
    CommandLine.arguments.contains("--check") || CommandLine.arguments.contains("--check-visible")
  private var capturedInCheck = false

  func applicationDidFinishLaunching(_ notification: Notification) {
    let menu = NSMenu()
    let primary = menu.addItem(withTitle: "Игра", action: nil, keyEquivalent: "")
    let app = NSMenu()
    app.addItem(
      withTitle: "Завершить «Ниже крыш»", action: #selector(NSApplication.terminate(_:)),
      keyEquivalent: "q")
    primary.submenu = app
    let display = menu.addItem(withTitle: "Вид", action: nil, keyEquivalent: "")
    let screen = NSMenu()
    let full = screen.addItem(
      withTitle: "Полный экран", action: #selector(NSWindow.toggleFullScreen(_:)),
      keyEquivalent: "f")
    full.keyEquivalentModifierMask = [.control, .command]
    screen.addItem(
      withTitle: "Свернуть", action: #selector(NSWindow.miniaturize(_:)), keyEquivalent: "m")
    display.submenu = screen
    NSApp.mainMenu = menu
    let frame = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
    window = NSWindow(
      contentRect: NSRect(
        x: 0, y: 0, width: min(1440, frame.width * 0.93), height: min(900, frame.height * 0.9)),
      styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false
    )
    window.isReleasedWhenClosed = false
    window.title = "Ниже крыш  ·  Сосновый лог"
    window.minSize = NSSize(width: 840, height: 580)
    window.acceptsMouseMovedEvents = true
    window.delegate = self
    window.collectionBehavior.insert(.fullScreenPrimary)
    let config = WKWebViewConfiguration()
    config.mediaTypesRequiringUserActionForPlayback = []
    config.preferences.inactiveSchedulingPolicy = .none
    if check { config.websiteDataStore = .nonPersistent() }
    config.userContentController.add(self, name: "controls")
    if check {
      config.userContentController.add(self, name: "report")
      let js = """
        // WebKit suppresses RAF behind other windows. Drive detached checks only.
        const frame = window.requestAnimationFrame.bind(window)
        window.requestAnimationFrame=fn=>document.hidden ? setTimeout(()=>fn(performance.now()),16) : frame(fn)
        console.error=(...msg)=>window.webkit.messageHandlers.report.postMessage(msg.join(' ').slice(0,500))
        addEventListener('error',e=>window.webkit.messageHandlers.report.postMessage(e.message||'resource failure'))
        addEventListener('unhandledrejection',e=>window.webkit.messageHandlers.report.postMessage(String(e.reason)))
        """
      config.userContentController.addUserScript(
        WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }
    view = WKWebView(frame: window.contentView!.bounds, configuration: config)
    view.navigationDelegate = self
    window.contentView = view
    window.center()
    if check && !CommandLine.arguments.contains("--check-visible") {
      window.orderBack(nil)
    } else {
      window.makeKeyAndOrderFront(nil)
      NSApp.activate(ignoringOtherApps: true)
    }
    window.makeFirstResponder(view)
    listener = NSEvent.addLocalMonitorForEvents(matching: [
      .mouseMoved, .leftMouseDragged, .rightMouseDragged, .leftMouseDown, .leftMouseUp,
      .rightMouseDown, .rightMouseUp, .keyDown,
    ]) { [weak self] event in
      guard let self, event.window === self.window, self.engaged else { return event }
      switch event.type {
      case .mouseMoved, .leftMouseDragged, .rightMouseDragged:
        self.move(event.deltaX, event.deltaY)
      case .leftMouseDown, .leftMouseUp, .rightMouseDown, .rightMouseUp:
        self.button(
          event.buttonNumber == 1 ? 2 : 0,
          event.type == .leftMouseDown || event.type == .rightMouseDown)
      case .keyDown where event.keyCode == 53:
        self.pause()
      default: return event
      }
      return nil
    }
    guard let url = Bundle.main.url(forResource: "world", withExtension: "html") else {
      fatalError("Missing world")
    }
    view.loadFileURL(url, allowingReadAccessTo: url)
    if check {
      DispatchQueue.main.asyncAfter(deadline: .now() + 18) {
        print("CHECK timed out")
        exit(2)
      }
    }
  }
  func webView(
    _ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
    decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
  ) {
    let url = navigationAction.request.url
    decisionHandler(
      url?.isFileURL == true && url?.lastPathComponent == "world.html" ? .allow : .cancel)
  }
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    requested = false
    release()
    if check {
      print("CHECK renderer terminated")
      exit(3)
    }
    webView.reload()
  }
  func userContentController(
    _ userContentController: WKUserContentController, didReceive message: WKScriptMessage
  ) {
    guard message.frameInfo.isMainFrame else { return }
    if message.name == "report" {
      print("WEB", message.body)
      return
    }
    requested = message.body as? Bool ?? false
    if check {
      capturedInCheck = capturedInCheck || requested
      return
    }
    if requested { engage() } else { release() }
  }
  func engage() {
    guard !engaged, requested, window.isKeyWindow, NSApp.isActive, !check else { return }
    let frame = window.convertToScreen(view.convert(view.bounds, to: nil))
    remembered = CGEvent(source: nil)?.location
    let center = CGPoint(x: frame.midX, y: (NSScreen.screens.first?.frame.maxY ?? 0) - frame.midY)
    CGWarpMouseCursorPosition(center)
    CGAssociateMouseAndMouseCursorPosition(0)
    NSCursor.hide()
    engaged = true
  }
  func release() {
    guard engaged else { return }
    engaged = false
    dx = 0
    dy = 0
    CGAssociateMouseAndMouseCursorPosition(1)
    if let point = remembered { CGWarpMouseCursorPosition(point) }
    NSCursor.unhide()
    remembered = nil
  }
  func pause() {
    if requested {
      requested = false
      release()
      view.evaluateJavaScript("window.kaskadPause?.()")
    }
  }
  func move(_ x: Double, _ y: Double) {
    dx += x
    dy += y
    guard !sending, dx != 0 || dy != 0 else { return }
    let command = "window.kaskadLook?.(\(dx),\(dy))"
    dx = 0
    dy = 0
    sending = true
    view.evaluateJavaScript(command) { [weak self] _, _ in
      self?.sending = false
      self?.move(0, 0)
    }
  }
  func button(_ n: Int, _ down: Bool) {
    view.evaluateJavaScript("window.kaskadButton?.(\(n),\(down))")
  }
  func windowDidBecomeKey(_ n: Notification) { engage() }
  func applicationDidBecomeActive(_ n: Notification) { engage() }
  func windowDidResignKey(_ n: Notification) { pause() }
  func applicationWillResignActive(_ n: Notification) { pause() }
  func windowWillClose(_ n: Notification) { release() }
  func applicationWillTerminate(_ n: Notification) {
    release()
    if let token = listener { NSEvent.removeMonitor(token) }
  }
  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

  // Isolated smoke run never moves or hides the user's cursor or touches their saves.
  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    guard check else { return }
    let road = CommandLine.arguments.contains("--road")
    let start = road ? "overland" : CommandLine.arguments.contains("--camp") ? "settle" : "survive"
    view.evaluateJavaScript("document.getElementById('\(start)').click()")
    verify(0)
  }
  func verify(_ index: Int) {
    DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [self] in
      view.evaluateJavaScript(
        "document.getElementById('voyage').hidden ? document.body.innerText.slice(0,130) : 'RUN '+document.getElementById('bearing').textContent"
      ) { [self] value, error in
        let status = value as? String ?? String(describing: error)
        print("CHECK", index, status, window.occlusionState.rawValue)
        if !status.hasPrefix("RUN ") || status == "RUN " {
          verify(index + 1)
          return
        }
        // Sample the lowest observed stamina, not a particular animation
        // frame. WebKit may render a different number of frames offscreen.
        view.evaluateJavaScript("""
          window.minEnergy=100
          const e=document.getElementById('energy')
          new MutationObserver(()=>window.minEnergy=Math.min(window.minEnergy,Number(e.textContent)))
            .observe(e,{childList:true,subtree:true,characterData:true})
          """)
        move(245, 0)
        button(0, true)
        button(0, false)
        verifyInput()
      }
    }
  }

  // Cold shader compilation can delay the next rendered frame. Observe
  // the result of the single input pair, never resend it while polling.
  func verifyInput() {
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { [self] in
      view.evaluateJavaScript(
        "document.getElementById('bearing').textContent + ' ' + window.minEnergy + ' ' + document.querySelectorAll('#belt button').length"
      ) { [self] result, _ in
        let rotation = result as? String ?? ""
        print("CHECK mouse", rotation, capturedInCheck)
        if rotation.contains(" 100 ") {
          verifyInput()
          return
        }
        pause()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { [self] in
          view.evaluateJavaScript("document.getElementById('dialog').innerText.slice(0,80)") {
            [self] msg, _ in
            print("CHECK menu", msg ?? "")
            let ok =
              capturedInCheck && rotation.hasPrefix(CommandLine.arguments.contains("--road") ? "216" : "036")
              && rotation.hasSuffix("92 5")
              && (msg as? String ?? "").contains("Пауза")
            exit(ok ? 0 : 4)
          }
        }
      }
    }
  }
}
@main struct Entry {
  @MainActor static func main() {
    let app = NSApplication.shared
    let delegate = Kaskad()
    app.delegate = delegate
    app.setActivationPolicy(CommandLine.arguments.contains("--check") ? .accessory : .regular)
    app.run()

  }
}
