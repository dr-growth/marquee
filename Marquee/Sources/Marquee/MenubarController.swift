import AppKit

// Owns the NSStatusItem in the menubar.

final class MenubarController: NSObject {
    private var statusItem: NSStatusItem?

    func install() {
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        item.button?.title = "▌▌"
        item.button?.toolTip = "Marquee"
        let menu = NSMenu()
        menu.addItem(withTitle: "Quit Marquee", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        item.menu = menu
        self.statusItem = item
    }
}
